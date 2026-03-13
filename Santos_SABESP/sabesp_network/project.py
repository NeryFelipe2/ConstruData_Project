"""Orquestracao do sistema de redes SABESP."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

from .config import ProjectConfig
from .data_loader import PreparedData, load_and_prepare_data
from .exporters import export_all
from .network_analysis import NetworkOutputs, run_network_analysis
from .spatial_analysis import (
    SpatialOutputs,
    finalize_heatmap_polygons,
    run_spatial_analysis,
)


@dataclass(slots=True)
class ProjectState:
    prepared_data: PreparedData | None = None
    spatial_outputs: SpatialOutputs | None = None
    network_outputs: NetworkOutputs | None = None
    attribute_table: object | None = None
    cluster_nodes: object | None = None
    heatmap_polygons: object | None = None
    interpolation_grid: object | None = None
    water_nodes: object | None = None
    water_lines: object | None = None
    water_ramal_lines: object | None = None
    sewer_nodes: object | None = None
    sewer_lines: object | None = None
    sewer_ramal_lines: object | None = None
    pump_locations: object | None = None
    booster_locations: object | None = None
    elevation_summary: dict | None = None
    hydraulic_summary: dict | None = None
    validation_summary: dict | None = None
    metadata: dict | None = None


class WaterSewageProject:
    """Sistema completo de pre-projeto modular."""

    def __init__(self, config_path: str | Path):
        self.config = ProjectConfig.from_json(config_path)
        self.logger = self._configure_logging()
        self.state = ProjectState()
        self._ensure_directories()

    def load_data(self) -> PreparedData:
        self.state.prepared_data = load_and_prepare_data(self.config, self.logger)
        self.state.metadata = dict(self.state.prepared_data.metadata)
        return self.state.prepared_data

    def generate_attribute_table(self):
        if self.state.network_outputs is None:
            self.calculate_network_length()
        self.state.attribute_table = self.state.network_outputs.attribute_table
        return self.state.attribute_table

    def create_heatmap_polygons(self):
        if self.state.prepared_data is None:
            self.load_data()
        self.state.spatial_outputs = run_spatial_analysis(
            self.state.prepared_data,
            self.config,
            self.logger,
        )
        self.state.cluster_nodes = self.state.spatial_outputs.cluster_nodes
        self.state.interpolation_grid = self.state.spatial_outputs.interpolation_grid
        self.state.heatmap_polygons = self.state.spatial_outputs.voronoi_polygons
        return self.state.heatmap_polygons

    def calculate_network_length(self):
        if self.state.prepared_data is None:
            self.load_data()
        if self.state.spatial_outputs is None:
            self.create_heatmap_polygons()
        self.state.network_outputs = run_network_analysis(
            self.state.prepared_data,
            self.state.spatial_outputs,
            self.config,
            self.logger,
        )
        self._sync_network_state()
        return self.state.network_outputs.quantitative_summary

    def analyze_elevations(self):
        if self.state.network_outputs is None:
            self.calculate_network_length()
        return self.state.network_outputs.elevation_summary

    def locate_pumping_stations(self):
        if self.state.network_outputs is None:
            self.calculate_network_length()
        return {
            "boosters": self.state.network_outputs.booster_locations,
            "pumps": self.state.network_outputs.pump_locations,
        }

    def hydraulic_analysis(self):
        if self.state.network_outputs is None:
            self.calculate_network_length()
        return self.state.network_outputs.hydraulic_summary

    def optimize_routing(self):
        if self.state.network_outputs is None:
            self.calculate_network_length()
        return {
            "water_lines": self.state.network_outputs.water_lines,
            "sewer_lines": self.state.network_outputs.sewer_lines,
        }

    def generate_bim_model(self):
        if self.state.network_outputs is None:
            self.calculate_network_length()
        return self.state.network_outputs

    def create_planning_spreadsheet(self):
        exported = self.run()
        return exported.get("planning_workbook")

    def run(self):
        self.logger.info("=" * 72)
        self.logger.info("INICIO DO PIPELINE MODULAR SABESP")
        self.logger.info("=" * 72)

        self.load_data()
        self.create_heatmap_polygons()
        self.calculate_network_length()

        heatmap, grid = finalize_heatmap_polygons(
            self.state.spatial_outputs,
            self.state.prepared_data,
            self.state.network_outputs.attribute_table,
            self.state.network_outputs.sewer_nodes,
            self.state.network_outputs.water_nodes,
            self.config,
        )
        self.state.spatial_outputs.voronoi_polygons = heatmap
        self.state.spatial_outputs.interpolation_grid = grid
        self.state.heatmap_polygons = heatmap
        self.state.interpolation_grid = grid

        exported = export_all(
            self.config,
            self.state.prepared_data,
            self.state.spatial_outputs,
            self.state.network_outputs,
            self.logger,
        )
        self.logger.info("=" * 72)
        self.logger.info("PIPELINE CONCLUIDO")
        self.logger.info("Manifesto: %s", exported.get("manifest"))
        self.logger.info("=" * 72)
        return exported

    def _ensure_directories(self) -> None:
        output_dir = self.config.output.output_dir
        output_dir.mkdir(parents=True, exist_ok=True)
        for subdir in [
            "cache",
            "tables",
            "maps",
            "networks",
            "bim",
            "cad",
            "reports",
            "database",
        ]:
            (output_dir / subdir).mkdir(parents=True, exist_ok=True)

    def _configure_logging(self) -> logging.Logger:
        logger = logging.getLogger("sabesp_network")
        logger.setLevel(logging.INFO)
        logger.handlers.clear()

        formatter = logging.Formatter(
            "%(asctime)s [%(levelname)s] %(message)s",
            datefmt="%H:%M:%S",
        )
        stream_handler = logging.StreamHandler()
        stream_handler.setFormatter(formatter)
        logger.addHandler(stream_handler)

        output_dir = self.config.output.output_dir
        output_dir.mkdir(parents=True, exist_ok=True)
        file_handler = logging.FileHandler(
            output_dir / "processing.log", encoding="utf-8"
        )
        file_handler.setFormatter(formatter)
        logger.addHandler(file_handler)
        return logger

    def _sync_network_state(self) -> None:
        outputs = self.state.network_outputs
        self.state.attribute_table = outputs.attribute_table
        self.state.water_nodes = outputs.water_nodes
        self.state.water_lines = outputs.water_lines
        self.state.water_ramal_lines = outputs.water_ramal_lines
        self.state.sewer_nodes = outputs.sewer_nodes
        self.state.sewer_lines = outputs.sewer_lines
        self.state.sewer_ramal_lines = outputs.sewer_ramal_lines
        self.state.pump_locations = outputs.pump_locations
        self.state.booster_locations = outputs.booster_locations
        self.state.elevation_summary = outputs.elevation_summary
        self.state.hydraulic_summary = outputs.hydraulic_summary
        self.state.validation_summary = outputs.validation_summary
