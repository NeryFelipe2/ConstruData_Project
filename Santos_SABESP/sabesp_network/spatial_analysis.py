"""Analise espacial, clusterizacao e superficies interpoladas."""

from __future__ import annotations

import logging
from dataclasses import dataclass

import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from shapely.geometry import MultiPoint, Point, box
from shapely.ops import voronoi_diagram
from sklearn.cluster import DBSCAN, KMeans

from .config import ProjectConfig
from .data_loader import PreparedData


@dataclass(slots=True)
class SpatialOutputs:
    cluster_nodes: gpd.GeoDataFrame
    voronoi_polygons: gpd.GeoDataFrame
    interpolation_grid: gpd.GeoDataFrame
    connections: gpd.GeoDataFrame


def run_spatial_analysis(
    prepared_data: PreparedData, config: ProjectConfig, logger: logging.Logger
) -> SpatialOutputs:
    """Executa clusterizacao espacial e cria geometrias auxiliares."""
    connections = prepared_data.connections.copy()
    cluster_nodes = _build_clusters(connections, config, logger)
    connections = connections.merge(
        cluster_nodes.drop(columns=["geometry"]),
        on="cluster_id",
        how="left",
        suffixes=("", "_cluster"),
    )
    cluster_geom_map = cluster_nodes.set_index("cluster_id")["geometry"].to_dict()
    connections["cluster_geometry"] = connections["cluster_id"].map(cluster_geom_map)
    connections["dist_to_cluster_m"] = connections.apply(
        lambda row: float(row.geometry.distance(row.cluster_geometry)),
        axis=1,
    )
    connections = connections.drop(columns=["cluster_geometry"])
    voronoi_polygons = _build_voronoi(cluster_nodes, prepared_data.study_area, config)
    interpolation_grid = _build_interpolation_grid(prepared_data.study_area, config)
    logger.info(
        "Analise espacial pronta: %d clusters, %d poligonos de Voronoi, %d celulas IDW",
        len(cluster_nodes),
        len(voronoi_polygons),
        len(interpolation_grid),
    )
    return SpatialOutputs(
        cluster_nodes=cluster_nodes,
        voronoi_polygons=voronoi_polygons,
        interpolation_grid=interpolation_grid,
        connections=connections,
    )


def finalize_heatmap_polygons(
    spatial_outputs: SpatialOutputs,
    prepared_data: PreparedData,
    attribute_table: pd.DataFrame,
    sewer_nodes: gpd.GeoDataFrame,
    water_nodes: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    """Injeta metricas finais de risco, pressao e profundidade nas camadas poligonais."""
    heatmap = spatial_outputs.voronoi_polygons.copy()
    grid = spatial_outputs.interpolation_grid.copy()

    cluster_metrics = (
        attribute_table.groupby("cluster_id")
        .agg(
            connection_count=("connection_id", "count"),
            total_flow_ls=("estimated_flow_ls", "sum"),
            avg_depth_m=("network_depth_m", "mean"),
            avg_pressure_mca=("pressure_available_mca", "mean"),
            avg_declivity_pct=("declivity_pct", "mean"),
        )
        .reset_index()
    )
    water_pressures = water_nodes[["cluster_id", "pressure_mca"]].rename(
        columns={"pressure_mca": "node_pressure_mca"}
    )
    sewer_depths = sewer_nodes[["cluster_id", "depth_m"]].rename(
        columns={"depth_m": "node_depth_m"}
    )
    cluster_metrics = cluster_metrics.merge(
        water_pressures, on="cluster_id", how="left"
    )
    cluster_metrics = cluster_metrics.merge(sewer_depths, on="cluster_id", how="left")

    heatmap = heatmap.merge(cluster_metrics, on="cluster_id", how="left")
    heatmap["area_ha"] = heatmap.geometry.area / 10000.0
    heatmap["density_conn_ha"] = heatmap["connection_count"].fillna(0) / heatmap[
        "area_ha"
    ].replace(0, np.nan)
    heatmap["density_conn_ha"] = heatmap["density_conn_ha"].fillna(0)
    heatmap["priority_score"] = _normalize(heatmap["density_conn_ha"]) * 0.40
    heatmap["priority_score"] += _normalize(heatmap["total_flow_ls"].fillna(0)) * 0.25
    heatmap["priority_score"] += (
        _normalize(
            config.design.target_pressure_mca
            - heatmap["avg_pressure_mca"].fillna(config.design.target_pressure_mca)
        )
        * 0.20
    )
    heatmap["priority_score"] += (
        _normalize(heatmap["avg_depth_m"].fillna(config.design.min_depth_m)) * 0.15
    )
    heatmap["heat_class"] = pd.qcut(
        heatmap["priority_score"].rank(method="first"),
        q=min(5, len(heatmap)),
        labels=["Muito Baixo", "Baixo", "Medio", "Alto", "Critico"][
            : min(5, len(heatmap))
        ],
    )

    drop_cols = [
        col
        for col in cluster_metrics.columns
        if col != "cluster_id" and col in spatial_outputs.cluster_nodes.columns
    ]
    points = spatial_outputs.cluster_nodes.drop(
        columns=drop_cols, errors="ignore"
    ).copy()
    points = points.merge(cluster_metrics, on="cluster_id", how="left")
    point_xy = np.c_[points.geometry.x.to_numpy(), points.geometry.y.to_numpy()]
    grid["density_idw"] = _idw_interpolate(
        point_xy,
        points["connection_count"].fillna(0).to_numpy(),
        grid.geometry.centroid,
    )
    grid["flow_idw_ls"] = _idw_interpolate(
        point_xy, points["total_flow_ls"].fillna(0).to_numpy(), grid.geometry.centroid
    )
    grid["pressure_idw_mca"] = _idw_interpolate(
        point_xy,
        points["node_pressure_mca"]
        .fillna(config.design.target_pressure_mca)
        .to_numpy(),
        grid.geometry.centroid,
    )
    grid["depth_idw_m"] = _idw_interpolate(
        point_xy,
        points["node_depth_m"].fillna(config.design.min_depth_m).to_numpy(),
        grid.geometry.centroid,
    )
    grid["priority_score"] = _normalize(grid["density_idw"]) * 0.40
    grid["priority_score"] += _normalize(grid["flow_idw_ls"]) * 0.25
    grid["priority_score"] += (
        _normalize(config.design.target_pressure_mca - grid["pressure_idw_mca"]) * 0.20
    )
    grid["priority_score"] += _normalize(grid["depth_idw_m"]) * 0.15

    return heatmap, grid


def _build_clusters(
    connections: gpd.GeoDataFrame, config: ProjectConfig, logger: logging.Logger
) -> gpd.GeoDataFrame:
    xy = np.c_[connections.geometry.x.to_numpy(), connections.geometry.y.to_numpy()]
    cluster_count = min(config.design.cluster_count, len(connections))
    kmeans = KMeans(
        n_clusters=cluster_count,
        random_state=config.design.random_seed,
        n_init="auto",
    )
    labels = kmeans.fit_predict(xy)
    connections["cluster_id"] = labels.astype(int)

    eps = max(
        np.sqrt(
            connections.geometry.total_bounds[2] - connections.geometry.total_bounds[0]
        ),
        80.0,
    )
    dbscan = DBSCAN(eps=eps, min_samples=6)
    connections["dbscan_cluster"] = dbscan.fit_predict(xy)

    grouped = connections.groupby("cluster_id", as_index=False).agg(
        connection_count=("connection_id", "count"),
        water_count=("network_type", lambda s: int((s == "agua").sum())),
        sewer_count=("network_type", lambda s: int((s == "esgoto").sum())),
        water_flow_ls=(
            "estimated_flow_ls",
            lambda s: float(
                s[connections.loc[s.index, "network_type"] == "agua"].sum()
            ),
        ),
        sewer_flow_ls=(
            "estimated_flow_ls",
            lambda s: float(
                s[connections.loc[s.index, "network_type"] == "esgoto"].sum()
            ),
        ),
        population=("inhabitants", "sum"),
        avg_z=("z", "mean"),
        min_z=("z", "min"),
        max_z=("z", "max"),
        avg_x=("x", "mean"),
        avg_y=("y", "mean"),
    )
    grouped["geometry"] = [
        Point(xy_pair)
        for xy_pair in zip(grouped["avg_x"], grouped["avg_y"], strict=True)
    ]
    cluster_nodes = gpd.GeoDataFrame(grouped, geometry="geometry", crs=connections.crs)
    cluster_nodes["cluster_wkt"] = cluster_nodes.geometry.to_wkt()
    cluster_nodes["terrain_type"] = _nearest_value(
        connections, cluster_nodes, "terrain_type"
    )
    cluster_nodes["bairro_setor"] = _nearest_value(
        connections, cluster_nodes, "bairro_setor"
    )
    cluster_nodes["dbscan_mode"] = _cluster_mode(
        connections, "dbscan_cluster", cluster_nodes
    )
    logger.info("Clusterizacao concluida com %d centroides", len(cluster_nodes))
    return cluster_nodes


def _build_voronoi(
    cluster_nodes: gpd.GeoDataFrame,
    study_area: gpd.GeoDataFrame,
    config: ProjectConfig,
) -> gpd.GeoDataFrame:
    study_geom = study_area.iloc[0].geometry.buffer(config.design.area_buffer_m)
    vor = voronoi_diagram(
        MultiPoint(cluster_nodes.geometry.tolist()), envelope=study_geom, edges=False
    )
    polygons = []
    for idx, geom in enumerate(vor.geoms):
        clipped = geom.intersection(study_geom)
        if clipped.is_empty:
            continue
        polygons.append({"vor_id": idx + 1, "geometry": clipped})
    voronoi = gpd.GeoDataFrame(polygons, crs=cluster_nodes.crs)
    centroids = voronoi.geometry.representative_point()
    nearest_idx = _nearest_indices(
        np.c_[cluster_nodes.geometry.x.to_numpy(), cluster_nodes.geometry.y.to_numpy()],
        np.c_[centroids.x.to_numpy(), centroids.y.to_numpy()],
    )
    voronoi["cluster_id"] = cluster_nodes.iloc[nearest_idx]["cluster_id"].to_numpy()
    voronoi["bairro_setor"] = cluster_nodes.iloc[nearest_idx]["bairro_setor"].to_numpy()
    return voronoi


def _build_interpolation_grid(
    study_area: gpd.GeoDataFrame, config: ProjectConfig
) -> gpd.GeoDataFrame:
    cell_size = 120.0
    study_geom = study_area.iloc[0].geometry.buffer(config.design.area_buffer_m)
    minx, miny, maxx, maxy = study_geom.bounds
    polygons = []
    idx = 1
    x_coords = np.arange(minx, maxx + cell_size, cell_size)
    y_coords = np.arange(miny, maxy + cell_size, cell_size)
    for x in x_coords[:-1]:
        for y in y_coords[:-1]:
            cell = box(x, y, x + cell_size, y + cell_size)
            if not cell.intersects(study_geom):
                continue
            polygons.append(
                {
                    "grid_id": f"GRID_{idx:05d}",
                    "geometry": cell.intersection(study_geom),
                }
            )
            idx += 1
    return gpd.GeoDataFrame(polygons, crs=study_area.crs)


def _nearest_value(
    source: gpd.GeoDataFrame,
    target: gpd.GeoDataFrame,
    column: str,
) -> list[object]:
    source_xy = np.c_[source.geometry.x.to_numpy(), source.geometry.y.to_numpy()]
    target_xy = np.c_[target.geometry.x.to_numpy(), target.geometry.y.to_numpy()]
    nearest_idx = _nearest_indices(source_xy, target_xy)
    return source.iloc[nearest_idx][column].tolist()


def _cluster_mode(
    connections: gpd.GeoDataFrame,
    column: str,
    cluster_nodes: gpd.GeoDataFrame,
) -> list[int]:
    grouped = (
        connections.groupby(["cluster_id", column])
        .size()
        .reset_index(name="count")
        .sort_values(["cluster_id", "count", column], ascending=[True, False, True])
        .drop_duplicates("cluster_id")
    )
    mapping = dict(zip(grouped["cluster_id"], grouped[column], strict=True))
    return [
        int(mapping.get(cluster_id, -1)) for cluster_id in cluster_nodes["cluster_id"]
    ]


def _nearest_indices(source_xy: np.ndarray, target_xy: np.ndarray) -> np.ndarray:
    tree = cKDTree(source_xy)
    _, idx = tree.query(target_xy, k=1)
    return np.asarray(idx, dtype=int)


def _idw_interpolate(
    source_xy: np.ndarray,
    values: np.ndarray,
    target_points: gpd.GeoSeries,
    power: float = 2.0,
) -> np.ndarray:
    target_xy = np.c_[target_points.x.to_numpy(), target_points.y.to_numpy()]
    tree = cKDTree(source_xy)
    distances, indices = tree.query(target_xy, k=min(8, len(source_xy)))
    distances = np.maximum(distances, 1.0)
    weights = 1.0 / np.power(distances, power)
    sampled = values[indices]
    return np.sum(weights * sampled, axis=1) / np.sum(weights, axis=1)


def _normalize(series: pd.Series | np.ndarray) -> np.ndarray:
    values = np.asarray(series, dtype=float)
    if np.allclose(values.max(), values.min()):
        return np.zeros_like(values)
    return (values - values.min()) / (values.max() - values.min())
