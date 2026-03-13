"""Carga e preparacao dos dados espaciais."""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from shapely.geometry import MultiPolygon, Point, Polygon
from shapely.ops import polygonize, unary_union

from .config import ProjectConfig


@dataclass(slots=True)
class PreparedData:
    nuclei: gpd.GeoDataFrame
    polygons: gpd.GeoDataFrame
    connections: gpd.GeoDataFrame
    study_area: gpd.GeoDataFrame
    metadata: dict[str, object]


def load_and_prepare_data(
    config: ProjectConfig, logger: logging.Logger
) -> PreparedData:
    """Carrega dados reais, monta area de estudo e cria 1000 ligacoes sinteticas."""
    nuclei = _load_nuclei(config, logger)
    polygons, study_area = _load_polygons(config, nuclei, logger)
    connections = _generate_connections(config, nuclei, polygons, logger)
    metadata = {
        "terrain_mode": "estimated" if config.data.optional_dem is None else "dem",
        "study_area_m2": float(study_area.geometry.area.sum()),
        "nuclei_count": int(len(nuclei)),
        "polygon_count": int(len(polygons)),
        "connection_count": int(len(connections)),
    }
    return PreparedData(
        nuclei=nuclei,
        polygons=polygons,
        connections=connections,
        study_area=study_area,
        metadata=metadata,
    )


def _load_nuclei(config: ProjectConfig, logger: logging.Logger) -> gpd.GeoDataFrame:
    gpkg_path = config.data.gpkg_path
    nuclei = gpd.read_file(gpkg_path, layer=config.data.nuclei_layer)
    nuclei = _fix_projected_crs(nuclei, config.data.target_crs)
    nuclei = nuclei.to_crs(config.data.target_crs)
    nuclei = nuclei[nuclei.geometry.notna()].copy()
    nuclei = nuclei.drop_duplicates(subset=["TAG"]).copy()

    required = {
        "TAG": "",
        "NOME": "",
        "SETOR": "",
        "LIG_AGUA": 0,
        "LIG_ESG": 0,
        "LIG_TOTAL": 0,
        "TIPO_TER": "Urbano",
        "DIFIC": 2,
        "COEF": 1.10,
    }
    for column, default in required.items():
        if column not in nuclei.columns:
            nuclei[column] = default
    numeric_columns = ["LIG_AGUA", "LIG_ESG", "LIG_TOTAL", "DIFIC", "COEF"]
    for column in numeric_columns:
        nuclei[column] = pd.to_numeric(nuclei[column], errors="coerce").fillna(0)

    if "LIG_TOTAL" in nuclei.columns:
        mask = nuclei["LIG_TOTAL"] <= 0
        nuclei.loc[mask, "LIG_TOTAL"] = (
            nuclei.loc[mask, "LIG_AGUA"] + nuclei.loc[mask, "LIG_ESG"]
        )
    nuclei["MUNICIPIO"] = nuclei.get("MUNICIPIO", config.municipality)
    nuclei["nucleo_x"] = nuclei.geometry.x
    nuclei["nucleo_y"] = nuclei.geometry.y
    logger.info("Nucleos carregados: %d", len(nuclei))
    return nuclei


def _load_polygons(
    config: ProjectConfig, nuclei: gpd.GeoDataFrame, logger: logging.Logger
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame]:
    gpkg_path = config.data.gpkg_path
    lines = gpd.read_file(gpkg_path, layer=config.data.area_line_layer)
    lines = _fix_projected_crs(lines, config.data.target_crs).to_crs(
        config.data.target_crs
    )
    lines = lines[lines.geometry.notna()].copy()
    if "layer" in lines.columns:
        lines = lines[
            lines["layer"]
            .astype(str)
            .str.contains(config.data.area_line_keyword, case=False, na=False)
        ].copy()

    merged = unary_union(lines.geometry.tolist())
    polys = list(polygonize(merged))
    polygons = gpd.GeoDataFrame({"geometry": polys}, crs=config.data.target_crs)
    polygons["area_m2"] = polygons.geometry.area

    nuclei_buffer = nuclei.to_crs(config.data.target_crs).buffer(
        config.design.area_buffer_m
    )
    study_polygon = gpd.GeoSeries(
        [unary_union(nuclei_buffer.tolist()).convex_hull], crs=config.data.target_crs
    )
    study_area = gpd.GeoDataFrame(
        {"geometry": study_polygon}, crs=config.data.target_crs
    )

    polygons = polygons[polygons["area_m2"] > 80].copy()
    polygons = polygons[polygons.intersects(study_area.iloc[0].geometry)].copy()
    polygons["polygon_id"] = [f"POLY_{idx:05d}" for idx in range(1, len(polygons) + 1)]
    polygons["representative_point"] = polygons.geometry.representative_point()

    rep_points = gpd.GeoDataFrame(
        polygons.drop(columns=["geometry"]).copy(),
        geometry=polygons["representative_point"],
        crs=polygons.crs,
    )
    joined = gpd.sjoin_nearest(
        rep_points,
        nuclei[
            [
                "TAG",
                "NOME",
                "SETOR",
                "TIPO_TER",
                "DIFIC",
                "COEF",
                "LIG_AGUA",
                "LIG_ESG",
                "LIG_TOTAL",
                "geometry",
            ]
        ].copy(),
        how="left",
        distance_col="dist_to_nucleus_m",
    )
    joined = joined.drop(columns=["index_right"])
    joined = joined.rename(columns={"geometry": "rep_geometry"})
    joined = joined.drop(columns=["rep_geometry", "representative_point"])
    attributes = joined.set_index("polygon_id")
    for column in attributes.columns:
        polygons[column] = polygons["polygon_id"].map(attributes[column])
    polygons["weight"] = np.maximum(polygons["area_m2"], 1.0) * np.maximum(
        polygons["LIG_TOTAL"].fillna(1), 1.0
    )
    polygons["weight"] = polygons["weight"] / polygons["weight"].sum()

    logger.info("Poligonos de estudo gerados: %d", len(polygons))
    return polygons, study_area


def _generate_connections(
    config: ProjectConfig,
    nuclei: gpd.GeoDataFrame,
    polygons: gpd.GeoDataFrame,
    logger: logging.Logger,
) -> gpd.GeoDataFrame:
    rng = np.random.default_rng(config.design.random_seed)
    allocations = _allocate_integer_counts(
        polygons["weight"].to_numpy(), config.design.target_connections
    )
    polygon_records: list[dict[str, object]] = []
    total_created = 0

    for polygon_row, allocation in zip(
        polygons.itertuples(index=False), allocations, strict=True
    ):
        if allocation <= 0:
            continue
        points = _sample_points_within_geometry(polygon_row.geometry, allocation, rng)
        water_ratio = float(
            (polygon_row.LIG_AGUA or 0) / max(polygon_row.LIG_TOTAL or 1, 1)
        )
        water_ratio = min(max(water_ratio, 0.15), 0.85)
        terrain_type = str(polygon_row.TIPO_TER or "Urbano")
        terrain_difficulty = float(polygon_row.DIFIC or 2)

        for point in points:
            service_type = "agua" if rng.random() <= water_ratio else "esgoto"
            occupation = _weighted_choice(config.design.occupation_mix, rng)
            inhabitants = config.design.inhabitants_by_occupation[occupation]
            elevation = _estimate_elevation(
                point=point,
                terrain_type=terrain_type,
                terrain_difficulty=terrain_difficulty,
                polygons=polygons,
                config=config,
                rng=rng,
            )
            demand_lps = _estimate_connection_flow(inhabitants, occupation, config)
            polygon_records.append(
                {
                    "connection_id": f"LIG_{total_created + 1:04d}",
                    "nucleus_tag": polygon_row.TAG,
                    "nucleus_name": polygon_row.NOME,
                    "polygon_id": polygon_row.polygon_id,
                    "network_type": service_type,
                    "occupation_type": occupation,
                    "inhabitants": inhabitants,
                    "bairro_setor": polygon_row.SETOR,
                    "terrain_type": terrain_type,
                    "terrain_difficulty": terrain_difficulty,
                    "estimated_flow_ls": demand_lps,
                    "status": "projeto",
                    "geometry": point,
                    "x": float(point.x),
                    "y": float(point.y),
                    "z": float(elevation),
                }
            )
            total_created += 1

    connections = gpd.GeoDataFrame(polygon_records, crs=config.data.target_crs)
    connections["connection_index"] = np.arange(1, len(connections) + 1)
    logger.info("Ligacoes sinteticas geradas: %d", len(connections))
    return connections


def _allocate_integer_counts(weights: np.ndarray, total: int) -> np.ndarray:
    raw = weights / weights.sum() * total
    base = np.floor(raw).astype(int)
    remainder = total - int(base.sum())
    if remainder > 0:
        order = np.argsort(-(raw - base))
        base[order[:remainder]] += 1
    return base


def _sample_points_within_geometry(
    geometry: Polygon | MultiPolygon,
    count: int,
    rng: np.random.Generator,
) -> list[Point]:
    if count <= 0:
        return []
    if isinstance(geometry, MultiPolygon):
        parts = [poly for poly in geometry.geoms if poly.area > 0]
        if not parts:
            return [geometry.representative_point()] * count
        areas = np.array([poly.area for poly in parts], dtype=float)
        allocations = _allocate_integer_counts(areas / areas.sum(), count)
        points: list[Point] = []
        for part, allocation in zip(parts, allocations, strict=True):
            points.extend(_sample_points_within_geometry(part, allocation, rng))
        return points

    minx, miny, maxx, maxy = geometry.bounds
    points: list[Point] = []
    attempts = 0
    max_attempts = max(count * 50, 200)
    while len(points) < count and attempts < max_attempts:
        attempts += 1
        candidate = Point(rng.uniform(minx, maxx), rng.uniform(miny, maxy))
        if geometry.contains(candidate):
            points.append(candidate)
    while len(points) < count:
        points.append(geometry.representative_point())
    return points


def _weighted_choice(weights: dict[str, float], rng: np.random.Generator) -> str:
    labels = list(weights.keys())
    probs = np.array(list(weights.values()), dtype=float)
    probs = probs / probs.sum()
    return str(rng.choice(labels, p=probs))


def _estimate_elevation(
    point: Point,
    terrain_type: str,
    terrain_difficulty: float,
    polygons: gpd.GeoDataFrame,
    config: ProjectConfig,
    rng: np.random.Generator,
) -> float:
    bounds = polygons.total_bounds
    x_norm = (point.x - bounds[0]) / max(bounds[2] - bounds[0], 1.0)
    y_norm = (point.y - bounds[1]) / max(bounds[3] - bounds[1], 1.0)
    base = config.design.terrain_base_elevation_m.get(terrain_type, 12.0)
    regional_gradient = (1.0 - y_norm) * 18.0 + x_norm * 6.0
    ruggedness = math.sin(point.x / 1800.0) * math.cos(point.y / 1500.0) * 4.5
    difficulty_gain = max(terrain_difficulty - 2.0, 0.0) * 6.0
    noise = float(rng.normal(0.0, 0.8))
    elevation = max(
        base + regional_gradient + ruggedness + difficulty_gain + noise, 0.5
    )
    return round(elevation, 3)


def _estimate_connection_flow(
    inhabitants: int,
    occupation_type: str,
    config: ProjectConfig,
) -> float:
    multiplier = {
        "residencial": 1.00,
        "comercial": 1.35,
        "industrial": 1.85,
    }.get(occupation_type, 1.0)
    daily_liters = inhabitants * config.design.demand_l_hab_day * multiplier
    peak_hour_lps = daily_liters * config.design.k1 * config.design.k2 / 86400.0
    return round(peak_hour_lps, 4)


def _fix_projected_crs(gdf: gpd.GeoDataFrame, target_crs: str) -> gpd.GeoDataFrame:
    if gdf.empty:
        return gdf.set_crs(target_crs, allow_override=True) if gdf.crs is None else gdf
    bounds = gdf.total_bounds
    projected_like = (
        abs(bounds[0]) > 180
        or abs(bounds[1]) > 90
        or abs(bounds[2]) > 180
        or abs(bounds[3]) > 90
    )
    if gdf.crs is None:
        return gdf.set_crs(target_crs, allow_override=True)
    if projected_like and str(gdf.crs).upper() == "EPSG:4326":
        return gdf.set_crs(target_crs, allow_override=True)
    return gdf
