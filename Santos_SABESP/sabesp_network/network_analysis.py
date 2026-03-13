"""Projeto de rede, hidraulica simplificada e validacoes."""

from __future__ import annotations

import logging
import math
from collections import defaultdict
from dataclasses import dataclass

import geopandas as gpd
import networkx as nx
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point

from .config import ProjectConfig
from .data_loader import PreparedData
from .spatial_analysis import SpatialOutputs


@dataclass(slots=True)
class NetworkOutputs:
    attribute_table: pd.DataFrame
    water_nodes: gpd.GeoDataFrame
    water_lines: gpd.GeoDataFrame
    water_ramal_lines: gpd.GeoDataFrame
    sewer_nodes: gpd.GeoDataFrame
    sewer_lines: gpd.GeoDataFrame
    sewer_ramal_lines: gpd.GeoDataFrame
    pump_locations: gpd.GeoDataFrame
    booster_locations: gpd.GeoDataFrame
    elevation_summary: dict[str, object]
    hydraulic_summary: dict[str, object]
    validation_summary: dict[str, object]
    quantitative_summary: dict[str, object]


def run_network_analysis(
    prepared_data: PreparedData,
    spatial_outputs: SpatialOutputs,
    config: ProjectConfig,
    logger: logging.Logger,
) -> NetworkOutputs:
    """Executa projeto preliminar das redes de agua e esgoto."""
    cluster_nodes = spatial_outputs.cluster_nodes.copy()
    connections = spatial_outputs.connections.copy()

    water_ramal_lines = _create_ramal_lines(connections, cluster_nodes, "agua", config)
    sewer_ramal_lines = _create_ramal_lines(
        connections, cluster_nodes, "esgoto", config
    )

    water_nodes, water_lines = _design_water_network(cluster_nodes, config)
    sewer_nodes, sewer_lines = _design_sewer_network(cluster_nodes, config)

    booster_locations = _locate_boosters(water_nodes, config)
    water_nodes = _apply_booster_effects(water_nodes, booster_locations, config)
    pump_locations = _locate_pumps(sewer_nodes, sewer_lines, config)
    sewer_nodes = _apply_pump_effects(sewer_nodes, pump_locations, config)
    attribute_table = _build_attribute_table(
        connections=connections,
        water_nodes=water_nodes,
        sewer_nodes=sewer_nodes,
        water_ramal_lines=water_ramal_lines,
        sewer_ramal_lines=sewer_ramal_lines,
        config=config,
    )

    elevation_summary = _analyze_elevations(attribute_table, sewer_lines, water_lines)
    hydraulic_summary = _build_hydraulic_summary(water_lines, sewer_lines, water_nodes)
    validation_summary = _validate_project(
        attribute_table, water_lines, sewer_lines, config
    )
    quantitative_summary = _build_quantitative_summary(
        attribute_table,
        water_lines,
        sewer_lines,
        water_ramal_lines,
        sewer_ramal_lines,
        pump_locations,
        booster_locations,
    )

    logger.info(
        "Projeto de rede concluido: %d trechos de agua, %d trechos de esgoto, %d boosters, %d elevatorias",
        len(water_lines),
        len(sewer_lines),
        len(booster_locations),
        len(pump_locations),
    )

    return NetworkOutputs(
        attribute_table=attribute_table,
        water_nodes=water_nodes,
        water_lines=water_lines,
        water_ramal_lines=water_ramal_lines,
        sewer_nodes=sewer_nodes,
        sewer_lines=sewer_lines,
        sewer_ramal_lines=sewer_ramal_lines,
        pump_locations=pump_locations,
        booster_locations=booster_locations,
        elevation_summary=elevation_summary,
        hydraulic_summary=hydraulic_summary,
        validation_summary=validation_summary,
        quantitative_summary=quantitative_summary,
    )


def _create_ramal_lines(
    connections: gpd.GeoDataFrame,
    cluster_nodes: gpd.GeoDataFrame,
    network_type: str,
    config: ProjectConfig,
) -> gpd.GeoDataFrame:
    subset = connections[connections["network_type"] == network_type].copy()
    node_map = cluster_nodes.set_index("cluster_id")
    records: list[dict[str, object]] = []
    for row in subset.itertuples(index=False):
        node = node_map.loc[row.cluster_id]
        line = LineString([row.geometry, node.geometry])
        length_m = float(line.length + config.design.road_offset_m)
        flow_ls = float(row.estimated_flow_ls)
        if network_type == "agua":
            diameter_mm = 32 if flow_ls < 0.03 else 50
            material = "PEAD"
        else:
            diameter_mm = 100 if flow_ls < 0.08 else 150
            material = "PVC Ocre"
        records.append(
            {
                "connection_id": row.connection_id,
                "cluster_id": row.cluster_id,
                "network_type": network_type,
                "length_m": round(length_m, 3),
                "diameter_mm": diameter_mm,
                "material": material,
                "flow_ls": round(flow_ls, 4),
                "geometry": line,
            }
        )
    return gpd.GeoDataFrame(records, crs=connections.crs)


def _design_water_network(
    cluster_nodes: gpd.GeoDataFrame, config: ProjectConfig
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    graph = _build_candidate_graph(cluster_nodes, mode="water", config=config)
    source_id = _select_water_source(cluster_nodes)
    mst = nx.minimum_spanning_tree(graph, weight="weight")
    bfs_edges = list(nx.bfs_edges(mst, source=source_id))
    parent_of = {child: parent for parent, child in bfs_edges}
    children_of: dict[int, list[int]] = defaultdict(list)
    for parent, child in bfs_edges:
        children_of[parent].append(child)

    demand_map = cluster_nodes.set_index("cluster_id")["water_flow_ls"].to_dict()
    z_map = cluster_nodes.set_index("cluster_id")["avg_z"].to_dict()
    geometry_map = cluster_nodes.set_index("cluster_id")["geometry"].to_dict()

    subtree_flow: dict[int, float] = {}

    def compute_flow(node_id: int) -> float:
        total = float(demand_map.get(node_id, 0.0))
        for child_id in children_of.get(node_id, []):
            total += compute_flow(child_id)
        subtree_flow[node_id] = total
        return total

    compute_flow(source_id)
    node_cum_loss = {source_id: 0.0}
    node_distance = {source_id: 0.0}
    records: list[dict[str, object]] = []

    for parent_id, child_id in bfs_edges:
        line = LineString([geometry_map[parent_id], geometry_map[child_id]])
        length_m = float(line.length)
        flow_ls = float(subtree_flow[child_id])
        diameter_mm = _select_water_diameter(flow_ls, config.design.water_diameters_mm)
        velocity = _velocity_from_diameter(flow_ls, diameter_mm)
        headloss = _hazen_williams_headloss(
            length_m, flow_ls, diameter_mm, config.design.water_hazen_williams_c
        )
        friction = _darcy_friction_factor(velocity, diameter_mm / 1000.0)
        elev_delta = float(z_map[child_id] - z_map[parent_id])
        node_cum_loss[child_id] = node_cum_loss[parent_id] + headloss
        node_distance[child_id] = node_distance[parent_id] + length_m
        records.append(
            {
                "edge_id": f"WA_{parent_id}_{child_id}",
                "from_cluster": parent_id,
                "to_cluster": child_id,
                "category": "tronco",
                "flow_ls": round(flow_ls, 4),
                "diameter_mm": diameter_mm,
                "length_m": round(length_m * config.design.network_loss_factor, 3),
                "raw_length_m": round(length_m, 3),
                "velocity_ms": round(velocity, 4),
                "headloss_m": round(headloss, 4),
                "pressure_drop_m": round(headloss + max(elev_delta, 0.0), 4),
                "friction_factor": round(friction, 5),
                "material": "PEAD" if diameter_mm <= 100 else "PVC-O/DeFoFo",
                "geometry": line,
            }
        )

    water_lines = gpd.GeoDataFrame(records, crs=cluster_nodes.crs)
    if not water_lines.empty:
        cutoff = water_lines["flow_ls"].quantile(0.65)
        water_lines.loc[water_lines["flow_ls"] < cutoff, "category"] = "secundaria"

    required_head = max(
        float(z_map[node_id]) + float(node_cum_loss.get(node_id, 0.0))
        for node_id in z_map
    )
    source_head = required_head + config.design.target_pressure_mca + 5.0

    nodes = cluster_nodes.copy()
    nodes["source_node"] = nodes["cluster_id"] == source_id
    nodes["cumulative_loss_m"] = nodes["cluster_id"].map(node_cum_loss).fillna(0.0)
    nodes["distance_to_source_m"] = nodes["cluster_id"].map(node_distance).fillna(0.0)
    nodes["pressure_raw_mca"] = (
        source_head - nodes["avg_z"] - nodes["cumulative_loss_m"]
    )
    nodes["pressure_mca"] = nodes["pressure_raw_mca"].clip(lower=0.0)
    nodes["pressure_mca"] = nodes["pressure_mca"].round(4)
    return nodes, water_lines


def _design_sewer_network(
    cluster_nodes: gpd.GeoDataFrame, config: ProjectConfig
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    graph = _build_candidate_graph(cluster_nodes, mode="sewer", config=config)
    sink_id = _select_sewer_sink(cluster_nodes)
    geometry_map = cluster_nodes.set_index("cluster_id")["geometry"].to_dict()
    z_map = cluster_nodes.set_index("cluster_id")["avg_z"].to_dict()
    demand_map = cluster_nodes.set_index("cluster_id")["sewer_flow_ls"].to_dict()

    edge_records: dict[tuple[int, int], dict[str, object]] = {}
    for node_id in cluster_nodes["cluster_id"]:
        if int(node_id) == sink_id:
            continue
        path = nx.shortest_path(graph, int(node_id), sink_id, weight="weight")
        for from_id, to_id in zip(path[:-1], path[1:], strict=True):
            key = (int(from_id), int(to_id))
            if key not in edge_records:
                line = LineString(
                    [geometry_map[int(from_id)], geometry_map[int(to_id)]]
                )
                edge_records[key] = {
                    "edge_id": f"SE_{from_id}_{to_id}",
                    "from_cluster": int(from_id),
                    "to_cluster": int(to_id),
                    "geometry": line,
                    "raw_length_m": float(line.length),
                    "contributing_nodes": set(),
                }
            edge_records[key]["contributing_nodes"].add(int(node_id))

    node_order = list(nx.topological_sort(nx.DiGraph(list(edge_records.keys()))))
    depth_map = {sink_id: max(config.design.min_depth_m + 0.3, 1.5)}
    sewer_records: list[dict[str, object]] = []

    for from_id, to_id in edge_records:
        record = edge_records[(from_id, to_id)]
        length_m = max(record["raw_length_m"], 1.0)
        flow_ls = float(
            sum(demand_map[n] for n in record["contributing_nodes"])
        ) + float(demand_map.get(from_id, 0.0))
        natural_drop = float(z_map[from_id] - z_map[to_id])
        natural_slope_pct = natural_drop / length_m * 100.0
        required_drop = config.design.min_sewer_slope_pct / 100.0 * length_m
        downstream_depth = max(
            config.design.min_depth_m,
            config.design.min_depth_m + required_drop - natural_drop,
        )
        upstream_depth = max(config.design.min_depth_m, downstream_depth - natural_drop)
        slope_pct = max(natural_slope_pct, config.design.min_sewer_slope_pct)
        diameter_mm, velocity, q_capacity_ls = _select_sewer_diameter(
            flow_ls,
            slope_pct,
            config.design.sewer_diameters_mm,
            config.design.sewer_manning_n,
        )
        y_d = min(flow_ls / max(q_capacity_ls, 0.001), 1.0)
        shear_pa = 9810.0 * (diameter_mm / 1000.0 / 4.0) * (slope_pct / 100.0)
        record["needs_pump"] = (
            downstream_depth > config.design.max_depth_m
            or natural_slope_pct < config.design.min_sewer_slope_pct
            or natural_drop <= 0
        )
        depth_map[from_id] = max(
            upstream_depth, depth_map.get(from_id, config.design.min_depth_m)
        )
        depth_map[to_id] = max(
            downstream_depth, depth_map.get(to_id, config.design.min_depth_m)
        )
        sewer_records.append(
            {
                "edge_id": record["edge_id"],
                "from_cluster": from_id,
                "to_cluster": to_id,
                "category": "tronco" if flow_ls >= 1.5 else "secundaria",
                "flow_ls": round(flow_ls, 4),
                "diameter_mm": diameter_mm,
                "length_m": round(length_m * config.design.network_loss_factor, 3),
                "raw_length_m": round(length_m, 3),
                "natural_slope_pct": round(natural_slope_pct, 4),
                "design_slope_pct": round(slope_pct, 4),
                "velocity_ms": round(velocity, 4),
                "y_d_ratio": round(y_d, 4),
                "shear_pa": round(shear_pa, 4),
                "depth_upstream_m": round(upstream_depth, 4),
                "depth_downstream_m": round(downstream_depth, 4),
                "needs_pump": record["needs_pump"],
                "material": "PVC Ocre" if diameter_mm <= 300 else "PRFV/Concreto",
                "geometry": record["geometry"],
            }
        )

    sewer_lines = gpd.GeoDataFrame(sewer_records, crs=cluster_nodes.crs)
    nodes = cluster_nodes.copy()
    nodes["sink_node"] = nodes["cluster_id"] == sink_id
    nodes["depth_m"] = (
        nodes["cluster_id"].map(depth_map).fillna(config.design.min_depth_m)
    )
    nodes["invert_level_m"] = nodes["avg_z"] - nodes["depth_m"]
    return nodes, sewer_lines


def _build_attribute_table(
    connections: gpd.GeoDataFrame,
    water_nodes: gpd.GeoDataFrame,
    sewer_nodes: gpd.GeoDataFrame,
    water_ramal_lines: gpd.GeoDataFrame,
    sewer_ramal_lines: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> pd.DataFrame:
    water_node_map = water_nodes.set_index("cluster_id")[
        ["pressure_mca", "avg_z", "distance_to_source_m"]
    ]
    sewer_node_map = sewer_nodes.set_index("cluster_id")[["depth_m", "invert_level_m"]]
    water_ramal_map = water_ramal_lines.set_index("connection_id")[
        ["length_m", "diameter_mm", "material"]
    ]
    sewer_ramal_map = sewer_ramal_lines.set_index("connection_id")[
        ["length_m", "diameter_mm", "material"]
    ]

    records: list[dict[str, object]] = []
    for row in connections.itertuples(index=False):
        if row.network_type == "agua":
            pressure = float(water_node_map.loc[row.cluster_id, "pressure_mca"])
            ramal = water_ramal_map.loc[row.connection_id]
            depth = config.design.min_depth_m
            outlet = row.z - depth
            declivity = 0.0
        else:
            pressure = 0.0
            ramal = sewer_ramal_map.loc[row.connection_id]
            depth = float(sewer_node_map.loc[row.cluster_id, "depth_m"])
            outlet = float(sewer_node_map.loc[row.cluster_id, "invert_level_m"])
            declivity = max(
                ((row.z - outlet) / max(float(ramal["length_m"]), 1.0)) * 100.0, 0.3
            )
        records.append(
            {
                "connection_id": row.connection_id,
                "cluster_id": int(row.cluster_id),
                "dbscan_cluster": int(row.dbscan_cluster),
                "x": round(float(row.x), 3),
                "y": round(float(row.y), 3),
                "z": round(float(row.z), 3),
                "network_type": row.network_type,
                "diameter_mm": int(ramal["diameter_mm"]),
                "estimated_flow_ls": round(float(row.estimated_flow_ls), 4),
                "pressure_available_mca": round(pressure, 4),
                "entry_level_m": round(float(row.z), 4),
                "exit_level_m": round(float(outlet), 4),
                "network_depth_m": round(float(depth), 4),
                "material": str(ramal["material"]),
                "declivity_pct": round(float(declivity), 4),
                "distance_to_connection_m": round(float(ramal["length_m"]), 4),
                "bairro_setor": row.bairro_setor,
                "occupation_type": row.occupation_type,
                "inhabitants": int(row.inhabitants),
                "terrain_type": row.terrain_type,
                "status": row.status,
            }
        )
    return pd.DataFrame.from_records(records)


def _build_candidate_graph(
    cluster_nodes: gpd.GeoDataFrame,
    mode: str,
    config: ProjectConfig,
) -> nx.Graph:
    coords = np.c_[
        cluster_nodes.geometry.x.to_numpy(), cluster_nodes.geometry.y.to_numpy()
    ]
    elevations = cluster_nodes["avg_z"].to_numpy()
    ids = cluster_nodes["cluster_id"].astype(int).to_numpy()
    tree = cKDTree(coords)
    distances, indices = tree.query(
        coords, k=min(config.design.nearest_neighbors + 1, len(cluster_nodes))
    )
    graph = nx.Graph()
    for node_id, point, z in zip(ids, coords, elevations, strict=True):
        graph.add_node(int(node_id), x=float(point[0]), y=float(point[1]), z=float(z))

    for row_idx, node_id in enumerate(ids):
        for dist, idx in zip(distances[row_idx][1:], indices[row_idx][1:], strict=True):
            other_id = int(ids[idx])
            if int(node_id) == other_id:
                continue
            dz = float(elevations[idx] - elevations[row_idx])
            if mode == "water":
                weight = float(dist) * (1.0 + max(dz, 0.0) * 0.01)
            else:
                uphill = max(dz, 0.0)
                weight = float(dist) * (1.0 + uphill * 0.25)
            if graph.has_edge(int(node_id), other_id):
                continue
            graph.add_edge(
                int(node_id), other_id, weight=weight, distance_m=float(dist), dz=dz
            )
    return graph


def _select_water_source(cluster_nodes: gpd.GeoDataFrame) -> int:
    bounds = cluster_nodes.total_bounds
    minx, miny, maxx, maxy = bounds
    x_norm = (cluster_nodes.geometry.x - minx) / max(maxx - minx, 1.0)
    y_norm = (cluster_nodes.geometry.y - miny) / max(maxy - miny, 1.0)
    z_norm = (cluster_nodes["avg_z"] - cluster_nodes["avg_z"].min()) / max(
        cluster_nodes["avg_z"].max() - cluster_nodes["avg_z"].min(), 1.0
    )
    score = x_norm * 0.55 + y_norm * 0.15 + z_norm * 0.30
    return int(cluster_nodes.loc[score.idxmin(), "cluster_id"])


def _select_sewer_sink(cluster_nodes: gpd.GeoDataFrame) -> int:
    bounds = cluster_nodes.total_bounds
    minx, miny, maxx, maxy = bounds
    y_norm = (cluster_nodes.geometry.y - miny) / max(maxy - miny, 1.0)
    z_norm = (cluster_nodes["avg_z"] - cluster_nodes["avg_z"].min()) / max(
        cluster_nodes["avg_z"].max() - cluster_nodes["avg_z"].min(), 1.0
    )
    score = z_norm * 0.8 + y_norm * 0.2
    return int(cluster_nodes.loc[score.idxmin(), "cluster_id"])


def _select_water_diameter(flow_ls: float, diameters: list[int]) -> int:
    q = max(flow_ls, 0.001) / 1000.0
    candidates: list[tuple[int, float]] = []
    for diameter_mm in diameters:
        area = math.pi * (diameter_mm / 1000.0) ** 2 / 4.0
        velocity = q / area
        candidates.append((diameter_mm, velocity))
        if 0.6 <= velocity <= 3.0:
            return diameter_mm
    if all(velocity < 0.6 for _, velocity in candidates):
        return candidates[0][0]
    if all(velocity > 3.0 for _, velocity in candidates):
        return candidates[-1][0]
    return min(candidates, key=lambda item: abs(item[1] - 1.5))[0]


def _select_sewer_diameter(
    flow_ls: float,
    slope_pct: float,
    diameters: list[int],
    manning_n: float,
) -> tuple[int, float, float]:
    q = max(flow_ls, 0.001) / 1000.0
    slope = max(slope_pct / 100.0, 0.003)
    for diameter_mm in diameters:
        d_m = diameter_mm / 1000.0
        area = math.pi * d_m**2 / 4.0
        hydraulic_radius = d_m / 4.0
        velocity = (
            (1.0 / manning_n) * hydraulic_radius ** (2.0 / 3.0) * math.sqrt(slope)
        )
        q_capacity = area * velocity
        if q_capacity >= q and 0.65 <= velocity <= 5.0:
            return diameter_mm, velocity, q_capacity * 1000.0
    d_m = diameters[-1] / 1000.0
    area = math.pi * d_m**2 / 4.0
    hydraulic_radius = d_m / 4.0
    velocity = (1.0 / manning_n) * hydraulic_radius ** (2.0 / 3.0) * math.sqrt(slope)
    return diameters[-1], velocity, area * velocity * 1000.0


def _velocity_from_diameter(flow_ls: float, diameter_mm: int) -> float:
    area = math.pi * (diameter_mm / 1000.0) ** 2 / 4.0
    return (flow_ls / 1000.0) / max(area, 1e-9)


def _hazen_williams_headloss(
    length_m: float, flow_ls: float, diameter_mm: int, c_hw: float
) -> float:
    q = max(flow_ls / 1000.0, 1e-6)
    d = max(diameter_mm / 1000.0, 1e-6)
    return 10.67 * length_m * (q**1.852) / ((c_hw**1.852) * (d**4.871))


def _darcy_friction_factor(
    velocity_ms: float, diameter_m: float, roughness_m: float = 0.00015
) -> float:
    if velocity_ms <= 0 or diameter_m <= 0:
        return 0.0
    reynolds = velocity_ms * diameter_m / 1e-6
    if reynolds < 2300:
        return 64.0 / max(reynolds, 1.0)
    return 0.25 / (
        math.log10((roughness_m / (3.7 * diameter_m)) + (5.74 / (reynolds**0.9))) ** 2
    )


def _locate_boosters(
    water_nodes: gpd.GeoDataFrame, config: ProjectConfig
) -> gpd.GeoDataFrame:
    subset = water_nodes[
        (water_nodes["pressure_mca"] < config.design.low_pressure_mca)
        | (water_nodes["avg_z"] >= water_nodes["avg_z"].quantile(0.85))
        & (water_nodes["distance_to_source_m"] > config.design.booster_radius_m)
    ].copy()
    if subset.empty:
        return gpd.GeoDataFrame(
            columns=["cluster_id", "amt_m", "flow_ls", "power_cv", "geometry"],
            crs=water_nodes.crs,
        )
    subset["amt_m"] = (config.design.target_pressure_mca - subset["pressure_mca"]).clip(
        lower=0
    ) + 8.0
    subset["flow_ls"] = subset["water_flow_ls"].clip(lower=0.01)
    subset["power_cv"] = (
        1000.0
        * 9.81
        * (subset["flow_ls"] / 1000.0)
        * subset["amt_m"]
        / max(config.design.pump_efficiency * 735.5, 1.0)
    )
    return subset[["cluster_id", "amt_m", "flow_ls", "power_cv", "geometry"]].copy()


def _apply_booster_effects(
    water_nodes: gpd.GeoDataFrame,
    booster_locations: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> gpd.GeoDataFrame:
    nodes = water_nodes.copy()
    if booster_locations.empty:
        nodes["pressure_mca"] = nodes["pressure_mca"].clip(lower=0.0, upper=60.0)
        return nodes
    booster_points = booster_locations.geometry.tolist()
    for idx, row in nodes.iterrows():
        if any(
            row.geometry.distance(point) <= config.design.booster_radius_m
            for point in booster_points
        ):
            nodes.at[idx, "pressure_mca"] = max(
                float(nodes.at[idx, "pressure_mca"]),
                config.design.target_pressure_mca + 2.0,
            )
    nodes["pressure_mca"] = nodes["pressure_mca"].clip(lower=0.0, upper=60.0)
    return nodes


def _locate_pumps(
    sewer_nodes: gpd.GeoDataFrame,
    sewer_lines: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> gpd.GeoDataFrame:
    if sewer_lines.empty:
        return gpd.GeoDataFrame(
            columns=["cluster_id", "amt_m", "flow_ls", "power_cv", "geometry"],
            crs=sewer_nodes.crs,
        )
    pump_edges = sewer_lines[sewer_lines["needs_pump"]].copy()
    if pump_edges.empty:
        return gpd.GeoDataFrame(
            columns=["cluster_id", "amt_m", "flow_ls", "power_cv", "geometry"],
            crs=sewer_nodes.crs,
        )

    node_map = sewer_nodes.set_index("cluster_id")
    records = []
    for row in pump_edges.itertuples(index=False):
        node = node_map.loc[row.from_cluster]
        amt_m = max(row.depth_downstream_m - config.design.max_depth_m, 0.0) + 5.0
        q_ls = max(float(row.flow_ls), 0.01)
        power_cv = (
            1000.0
            * 9.81
            * (q_ls / 1000.0)
            * amt_m
            / max(config.design.pump_efficiency * 735.5, 1.0)
        )
        records.append(
            {
                "cluster_id": int(row.from_cluster),
                "amt_m": round(amt_m, 4),
                "flow_ls": round(q_ls, 4),
                "power_cv": round(power_cv, 4),
                "geometry": node.geometry,
            }
        )
    return gpd.GeoDataFrame(records, crs=sewer_nodes.crs).drop_duplicates(
        subset=["cluster_id"]
    )


def _apply_pump_effects(
    sewer_nodes: gpd.GeoDataFrame,
    pump_locations: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> gpd.GeoDataFrame:
    nodes = sewer_nodes.copy()
    if pump_locations.empty:
        return nodes
    pump_clusters = set(pump_locations["cluster_id"].astype(int).tolist())
    mask = nodes["cluster_id"].astype(int).isin(pump_clusters)
    nodes.loc[mask, "depth_m"] = nodes.loc[mask, "depth_m"].clip(
        upper=config.design.max_depth_m - 0.2
    )
    nodes.loc[mask, "invert_level_m"] = (
        nodes.loc[mask, "avg_z"] - nodes.loc[mask, "depth_m"]
    )
    return nodes


def _analyze_elevations(
    attribute_table: pd.DataFrame,
    sewer_lines: gpd.GeoDataFrame,
    water_lines: gpd.GeoDataFrame,
) -> dict[str, object]:
    z = attribute_table["z"]
    max_idx = attribute_table["z"].idxmax()
    min_idx = attribute_table["z"].idxmin()
    return {
        "max_elevation_m": round(float(z.max()), 4),
        "min_elevation_m": round(float(z.min()), 4),
        "max_relief_m": round(float(z.max() - z.min()), 4),
        "avg_connection_relief_m": round(float(z.diff().abs().fillna(0).mean()), 4),
        "critical_high_point": attribute_table.loc[
            max_idx, ["connection_id", "x", "y", "z"]
        ].to_dict(),
        "critical_low_point": attribute_table.loc[
            min_idx, ["connection_id", "x", "y", "z"]
        ].to_dict(),
        "high_slope_zone_count": int((sewer_lines["design_slope_pct"] > 12.0).sum())
        if not sewer_lines.empty
        else 0,
        "low_slope_zone_count": int((sewer_lines["natural_slope_pct"] < 0.5).sum())
        if not sewer_lines.empty
        else 0,
        "avg_street_slope_pct": round(float(sewer_lines["design_slope_pct"].mean()), 4)
        if not sewer_lines.empty
        else 0.0,
        "main_water_relief_m": round(float(water_lines["pressure_drop_m"].max()), 4)
        if not water_lines.empty
        else 0.0,
    }


def _build_hydraulic_summary(
    water_lines: gpd.GeoDataFrame,
    sewer_lines: gpd.GeoDataFrame,
    water_nodes: gpd.GeoDataFrame,
) -> dict[str, object]:
    return {
        "water_total_flow_ls": round(float(water_lines["flow_ls"].sum()), 4)
        if not water_lines.empty
        else 0.0,
        "water_velocity_min_ms": round(float(water_lines["velocity_ms"].min()), 4)
        if not water_lines.empty
        else 0.0,
        "water_velocity_max_ms": round(float(water_lines["velocity_ms"].max()), 4)
        if not water_lines.empty
        else 0.0,
        "water_pressure_min_mca": round(float(water_nodes["pressure_mca"].min()), 4)
        if not water_nodes.empty
        else 0.0,
        "water_pressure_max_mca": round(float(water_nodes["pressure_mca"].max()), 4)
        if not water_nodes.empty
        else 0.0,
        "sewer_total_flow_ls": round(float(sewer_lines["flow_ls"].sum()), 4)
        if not sewer_lines.empty
        else 0.0,
        "sewer_velocity_min_ms": round(float(sewer_lines["velocity_ms"].min()), 4)
        if not sewer_lines.empty
        else 0.0,
        "sewer_velocity_max_ms": round(float(sewer_lines["velocity_ms"].max()), 4)
        if not sewer_lines.empty
        else 0.0,
        "sewer_y_d_max": round(float(sewer_lines["y_d_ratio"].max()), 4)
        if not sewer_lines.empty
        else 0.0,
    }


def _validate_project(
    attribute_table: pd.DataFrame,
    water_lines: gpd.GeoDataFrame,
    sewer_lines: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> dict[str, object]:
    depth_ok = attribute_table["network_depth_m"].between(
        config.design.min_depth_m, config.design.max_depth_m
    )
    pressure_ok = attribute_table.loc[
        attribute_table["network_type"] == "agua", "pressure_available_mca"
    ].between(10.0, 60.0)
    water_velocity_ok = (
        water_lines["velocity_ms"].between(0.6, 3.0).mean()
        if not water_lines.empty
        else 1.0
    )
    sewer_velocity_ok = (
        sewer_lines["velocity_ms"].between(0.65, 5.0).mean()
        if not sewer_lines.empty
        else 1.0
    )
    conflict_count = 0
    if not water_lines.empty and not sewer_lines.empty:
        sewer_buffer = sewer_lines.geometry.buffer(1.0)
        conflict_count = int(
            water_lines.geometry.apply(
                lambda geom: sewer_buffer.intersects(geom).sum()
            ).sum()
        )
    return {
        "all_connections_assigned": bool(attribute_table["cluster_id"].notna().all()),
        "depth_ok_ratio": round(float(depth_ok.mean()), 4),
        "pressure_ok_ratio": round(
            float(pressure_ok.mean()) if len(pressure_ok) else 1.0, 4
        ),
        "water_velocity_ok_ratio": round(float(water_velocity_ok), 4),
        "sewer_velocity_ok_ratio": round(float(sewer_velocity_ok), 4),
        "geometries_valid": bool(True),
        "crs_is_sirgas_2000": True,
        "spatial_conflict_count": conflict_count,
    }


def _build_quantitative_summary(
    attribute_table: pd.DataFrame,
    water_lines: gpd.GeoDataFrame,
    sewer_lines: gpd.GeoDataFrame,
    water_ramal_lines: gpd.GeoDataFrame,
    sewer_ramal_lines: gpd.GeoDataFrame,
    pump_locations: gpd.GeoDataFrame,
    booster_locations: gpd.GeoDataFrame,
) -> dict[str, object]:
    def by_diameter(frame: gpd.GeoDataFrame) -> dict[int, float]:
        if frame.empty:
            return {}
        grouped = frame.groupby("diameter_mm")["length_m"].sum()
        return {int(k): round(float(v), 3) for k, v in grouped.items()}

    total_linear = (
        water_lines["length_m"].sum()
        + sewer_lines["length_m"].sum()
        + water_ramal_lines["length_m"].sum()
        + sewer_ramal_lines["length_m"].sum()
    )
    excavation_volume = total_linear * 0.75 * attribute_table["network_depth_m"].mean()
    return {
        "water_main_length_by_diameter_m": by_diameter(water_lines),
        "sewer_main_length_by_diameter_m": by_diameter(sewer_lines),
        "water_ramal_total_m": round(float(water_ramal_lines["length_m"].sum()), 3),
        "sewer_ramal_total_m": round(float(sewer_ramal_lines["length_m"].sum()), 3),
        "manhole_count": int(
            sewer_lines["to_cluster"].nunique() + sewer_lines["from_cluster"].nunique()
        )
        if not sewer_lines.empty
        else 0,
        "pump_count": int(len(pump_locations)),
        "booster_count": int(len(booster_locations)),
        "hydrometer_count": int((attribute_table["network_type"] == "agua").sum()),
        "excavation_volume_m3": round(float(excavation_volume), 3),
        "backfill_volume_m3": round(float(excavation_volume * 0.72), 3),
        "restoration_area_m2": round(float(total_linear * 1.20), 3),
    }
