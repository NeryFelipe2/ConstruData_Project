"""Configuracao do sistema SABESP."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(slots=True)
class DataConfig:
    gpkg_path: Path
    nuclei_layer: str = "nucleos_enriquecido"
    geojson_path: Path = Path("AREAS_IRREGULARES_ENRIQUECIDO.geojson")
    area_line_layer: str = "polylines"
    area_line_keyword: str = "AREA"
    target_crs: str = "EPSG:31983"
    optional_dem: Path | None = None


@dataclass(slots=True)
class DesignConfig:
    target_connections: int = 1000
    random_seed: int = 42
    cluster_count: int = 50
    nearest_neighbors: int = 6
    area_buffer_m: float = 180.0
    road_offset_m: float = 15.0
    network_loss_factor: float = 1.10
    min_depth_m: float = 1.2
    max_depth_m: float = 6.0
    min_sewer_slope_pct: float = 0.3
    low_pressure_mca: float = 10.0
    target_pressure_mca: float = 18.0
    booster_radius_m: float = 500.0
    demand_l_hab_day: float = 180.0
    k1: float = 1.2
    k2: float = 1.5
    water_hazen_williams_c: float = 130.0
    sewer_manning_n: float = 0.013
    pump_efficiency: float = 0.70
    growth_rate_pct_year: float = 1.5
    design_life_years: int = 20
    water_diameters_mm: list[int] = field(
        default_factory=lambda: [50, 60, 75, 100, 150, 200, 300]
    )
    sewer_diameters_mm: list[int] = field(
        default_factory=lambda: [100, 150, 200, 250, 300, 400, 500, 600]
    )
    occupation_mix: dict[str, float] = field(
        default_factory=lambda: {
            "residencial": 0.78,
            "comercial": 0.17,
            "industrial": 0.05,
        }
    )
    inhabitants_by_occupation: dict[str, int] = field(
        default_factory=lambda: {
            "residencial": 4,
            "comercial": 7,
            "industrial": 12,
        }
    )
    terrain_base_elevation_m: dict[str, float] = field(
        default_factory=lambda: {
            "Montanhoso": 65.0,
            "Alagado/Dique": 2.5,
            "Urbano Denso": 14.0,
            "Urbano Misto": 18.0,
            "Urbano": 12.0,
        }
    )


@dataclass(slots=True)
class OutputConfig:
    output_dir: Path
    create_pdf: bool = True
    create_docx: bool = True
    create_ifc: bool = True
    create_dxf: bool = True
    create_sqlite: bool = True
    create_interactive_html: bool = True
    create_plots: bool = True


@dataclass(slots=True)
class ProjectConfig:
    base_dir: Path
    data: DataConfig
    design: DesignConfig
    output: OutputConfig
    project_name: str = "SABESP Santos - Pre-Projeto de Redes"
    municipality: str = "Santos"
    state: str = "SP"

    @classmethod
    def from_json(cls, config_path: str | Path) -> "ProjectConfig":
        path = Path(config_path).expanduser().resolve()
        payload = json.loads(path.read_text(encoding="utf-8"))
        base_dir = Path(payload["base_dir"]).expanduser().resolve()

        data_raw = payload["data"]
        data = DataConfig(
            gpkg_path=_resolve_path(base_dir, data_raw["gpkg_path"]),
            nuclei_layer=data_raw.get("nuclei_layer", "nucleos_enriquecido"),
            geojson_path=_resolve_path(
                base_dir,
                data_raw.get("geojson_path", "AREAS_IRREGULARES_ENRIQUECIDO.geojson"),
            ),
            area_line_layer=data_raw.get("area_line_layer", "polylines"),
            area_line_keyword=data_raw.get("area_line_keyword", "AREA"),
            target_crs=data_raw.get("target_crs", "EPSG:31983"),
            optional_dem=_resolve_optional_path(base_dir, data_raw.get("optional_dem")),
        )

        design = DesignConfig(**payload.get("design", {}))
        output = OutputConfig(
            output_dir=_resolve_path(base_dir, payload["output"]["output_dir"]),
            create_pdf=payload["output"].get("create_pdf", True),
            create_docx=payload["output"].get("create_docx", True),
            create_ifc=payload["output"].get("create_ifc", True),
            create_dxf=payload["output"].get("create_dxf", True),
            create_sqlite=payload["output"].get("create_sqlite", True),
            create_interactive_html=payload["output"].get(
                "create_interactive_html", True
            ),
            create_plots=payload["output"].get("create_plots", True),
        )
        return cls(
            base_dir=base_dir,
            data=data,
            design=design,
            output=output,
            project_name=payload.get(
                "project_name", "SABESP Santos - Pre-Projeto de Redes"
            ),
            municipality=payload.get("municipality", "Santos"),
            state=payload.get("state", "SP"),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "project_name": self.project_name,
            "municipality": self.municipality,
            "state": self.state,
            "base_dir": str(self.base_dir),
            "data": {
                "gpkg_path": str(self.data.gpkg_path),
                "nuclei_layer": self.data.nuclei_layer,
                "geojson_path": str(self.data.geojson_path),
                "area_line_layer": self.data.area_line_layer,
                "area_line_keyword": self.data.area_line_keyword,
                "target_crs": self.data.target_crs,
                "optional_dem": str(self.data.optional_dem)
                if self.data.optional_dem
                else None,
            },
            "design": {
                "target_connections": self.design.target_connections,
                "random_seed": self.design.random_seed,
                "cluster_count": self.design.cluster_count,
                "nearest_neighbors": self.design.nearest_neighbors,
                "area_buffer_m": self.design.area_buffer_m,
                "road_offset_m": self.design.road_offset_m,
                "network_loss_factor": self.design.network_loss_factor,
                "min_depth_m": self.design.min_depth_m,
                "max_depth_m": self.design.max_depth_m,
                "min_sewer_slope_pct": self.design.min_sewer_slope_pct,
                "low_pressure_mca": self.design.low_pressure_mca,
                "target_pressure_mca": self.design.target_pressure_mca,
                "booster_radius_m": self.design.booster_radius_m,
                "demand_l_hab_day": self.design.demand_l_hab_day,
                "k1": self.design.k1,
                "k2": self.design.k2,
                "water_hazen_williams_c": self.design.water_hazen_williams_c,
                "sewer_manning_n": self.design.sewer_manning_n,
                "pump_efficiency": self.design.pump_efficiency,
                "growth_rate_pct_year": self.design.growth_rate_pct_year,
                "design_life_years": self.design.design_life_years,
                "water_diameters_mm": self.design.water_diameters_mm,
                "sewer_diameters_mm": self.design.sewer_diameters_mm,
                "occupation_mix": self.design.occupation_mix,
                "inhabitants_by_occupation": self.design.inhabitants_by_occupation,
                "terrain_base_elevation_m": self.design.terrain_base_elevation_m,
            },
            "output": {
                "output_dir": str(self.output.output_dir),
                "create_pdf": self.output.create_pdf,
                "create_docx": self.output.create_docx,
                "create_ifc": self.output.create_ifc,
                "create_dxf": self.output.create_dxf,
                "create_sqlite": self.output.create_sqlite,
                "create_interactive_html": self.output.create_interactive_html,
                "create_plots": self.output.create_plots,
            },
        }


def _resolve_path(base_dir: Path, raw_path: str) -> Path:
    path = Path(raw_path)
    if path.is_absolute():
        return path
    return (base_dir / path).resolve()


def _resolve_optional_path(base_dir: Path, raw_path: str | None) -> Path | None:
    if not raw_path:
        return None
    return _resolve_path(base_dir, raw_path)
