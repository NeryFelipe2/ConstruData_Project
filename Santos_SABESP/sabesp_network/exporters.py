"""Exportacao de artefatos do projeto."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import ezdxf
import folium
import geopandas as gpd
import ifcopenshell
import ifcopenshell.api
import matplotlib.pyplot as plt
import pandas as pd
import plotly.express as px
import xlsxwriter
from docx import Document
from matplotlib.backends.backend_pdf import PdfPages
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from sqlalchemy import create_engine

from .config import ProjectConfig
from .data_loader import PreparedData
from .network_analysis import NetworkOutputs
from .spatial_analysis import SpatialOutputs


def export_all(
    config: ProjectConfig,
    prepared_data: PreparedData,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
    logger: logging.Logger,
) -> dict[str, Path]:
    """Gera todos os artefatos do projeto."""
    output_dir = config.output.output_dir
    exported: dict[str, Path] = {}

    exported.update(
        _export_tables(output_dir, spatial_outputs, network_outputs, logger)
    )
    exported.update(
        _export_geospatial_layers(
            output_dir, prepared_data, spatial_outputs, network_outputs, logger
        )
    )
    exported.update(
        _create_visualizations(
            output_dir, prepared_data, spatial_outputs, network_outputs, logger
        )
    )
    exported["planning_workbook"] = _export_planning_workbook(
        output_dir, config, network_outputs
    )
    if config.output.create_sqlite:
        exported["sqlite_db"] = _export_sqlite(
            output_dir, spatial_outputs, network_outputs
        )
    if config.output.create_dxf:
        exported["dxf"] = _export_dxf(output_dir, network_outputs)
    if config.output.create_ifc:
        exported["ifc"] = _export_ifc(output_dir, config, network_outputs)
    exported.update(_create_reports(output_dir, config, prepared_data, network_outputs))
    exported["manifest"] = _write_manifest(
        output_dir, exported, config, prepared_data, network_outputs
    )
    logger.info("Artefatos exportados: %d arquivos principais", len(exported))
    return exported


def _export_tables(
    output_dir: Path,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
    logger: logging.Logger,
) -> dict[str, Path]:
    tables_dir = output_dir / "tables"
    tables_dir.mkdir(parents=True, exist_ok=True)
    attribute_csv = tables_dir / "attribute_table.csv"
    attribute_xlsx = tables_dir / "attribute_table.xlsx"
    cluster_csv = tables_dir / "cluster_nodes.csv"
    summary_csv = tables_dir / "quantitative_summary.csv"

    network_outputs.attribute_table.to_csv(
        attribute_csv, index=False, encoding="utf-8-sig"
    )
    network_outputs.attribute_table.to_excel(attribute_xlsx, index=False)
    spatial_outputs.cluster_nodes.drop(
        columns=["geometry", "cluster_wkt"], errors="ignore"
    ).to_csv(cluster_csv, index=False, encoding="utf-8-sig")
    pd.DataFrame(
        [
            {
                "metric": key,
                "value": json.dumps(value, ensure_ascii=False)
                if isinstance(value, dict)
                else value,
            }
            for key, value in network_outputs.quantitative_summary.items()
        ]
    ).to_csv(summary_csv, index=False, encoding="utf-8-sig")
    logger.info("Tabelas exportadas em %s", tables_dir)
    return {
        "attribute_csv": attribute_csv,
        "attribute_xlsx": attribute_xlsx,
        "cluster_csv": cluster_csv,
        "summary_csv": summary_csv,
    }


def _export_geospatial_layers(
    output_dir: Path,
    prepared_data: PreparedData,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
    logger: logging.Logger,
) -> dict[str, Path]:
    maps_dir = output_dir / "maps"
    networks_dir = output_dir / "networks"
    maps_dir.mkdir(parents=True, exist_ok=True)
    networks_dir.mkdir(parents=True, exist_ok=True)

    layers: dict[str, tuple[gpd.GeoDataFrame, Path]] = {
        "study_area_geojson": (
            prepared_data.study_area,
            maps_dir / "study_area.geojson",
        ),
        "nuclei_geojson": (prepared_data.nuclei, maps_dir / "nuclei.geojson"),
        "connections_geojson": (
            spatial_outputs.connections,
            maps_dir / "connections.geojson",
        ),
        "heatmap_polygons_geojson": (
            spatial_outputs.voronoi_polygons,
            maps_dir / "heatmap_polygons.geojson",
        ),
        "interpolation_grid_geojson": (
            spatial_outputs.interpolation_grid,
            maps_dir / "interpolation_grid.geojson",
        ),
        "water_lines_geojson": (
            network_outputs.water_lines,
            networks_dir / "water_lines.geojson",
        ),
        "water_ramals_geojson": (
            network_outputs.water_ramal_lines,
            networks_dir / "water_ramals.geojson",
        ),
        "sewer_lines_geojson": (
            network_outputs.sewer_lines,
            networks_dir / "sewer_lines.geojson",
        ),
        "sewer_ramals_geojson": (
            network_outputs.sewer_ramal_lines,
            networks_dir / "sewer_ramals.geojson",
        ),
        "booster_points_geojson": (
            network_outputs.booster_locations,
            networks_dir / "boosters.geojson",
        ),
        "pump_points_geojson": (
            network_outputs.pump_locations,
            networks_dir / "pumps.geojson",
        ),
        "cluster_nodes_geojson": (
            spatial_outputs.cluster_nodes,
            networks_dir / "cluster_nodes.geojson",
        ),
    }
    exported: dict[str, Path] = {}
    for key, (gdf, path) in layers.items():
        _safe_write_geodataframe(gdf, path)
        exported[key] = path

    shp_bundle = {
        "heatmap_polygons_shp": (
            spatial_outputs.voronoi_polygons,
            maps_dir / "heatmap_polygons.shp",
        ),
        "water_lines_shp": (
            network_outputs.water_lines,
            networks_dir / "water_lines.shp",
        ),
        "sewer_lines_shp": (
            network_outputs.sewer_lines,
            networks_dir / "sewer_lines.shp",
        ),
    }
    for key, (gdf, path) in shp_bundle.items():
        _safe_write_geodataframe(gdf, path)
        exported[key] = path
    logger.info("Camadas geoespaciais exportadas")
    return exported


def _create_visualizations(
    output_dir: Path,
    prepared_data: PreparedData,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
    logger: logging.Logger,
) -> dict[str, Path]:
    maps_dir = output_dir / "maps"
    plots_dir = output_dir / "reports"
    maps_dir.mkdir(parents=True, exist_ok=True)
    plots_dir.mkdir(parents=True, exist_ok=True)

    static_map = maps_dir / "heatmap_poligonal.png"
    network_diagram = maps_dir / "diagrama_rede.png"
    profile_png = maps_dir / "perfil_longitudinal.png"
    interactive_map = maps_dir / "heatmap_interativo.html"
    plotly_dashboard = maps_dir / "dashboard_interativo.html"

    _plot_heatmap(static_map, prepared_data, spatial_outputs, network_outputs)
    _plot_network_diagram(network_diagram, spatial_outputs, network_outputs)
    _plot_longitudinal_profile(profile_png, network_outputs)
    _create_folium_map(interactive_map, prepared_data, spatial_outputs, network_outputs)
    _create_plotly_dashboard(plotly_dashboard, spatial_outputs, network_outputs)
    logger.info("Mapas e visualizacoes criados")
    return {
        "heatmap_png": static_map,
        "network_diagram_png": network_diagram,
        "profile_png": profile_png,
        "interactive_map_html": interactive_map,
        "plotly_dashboard_html": plotly_dashboard,
    }


def _export_planning_workbook(
    output_dir: Path,
    config: ProjectConfig,
    network_outputs: NetworkOutputs,
) -> Path:
    path = output_dir / "tables" / "planejamento_1000_ligacoes_sabesp.xlsx"
    workbook = xlsxwriter.Workbook(path)
    fmt_title = workbook.add_format(
        {"bold": True, "font_size": 14, "bg_color": "#1F4E78", "font_color": "white"}
    )
    fmt_header = workbook.add_format({"bold": True, "bg_color": "#D9E2F3", "border": 1})
    fmt_value = workbook.add_format({"num_format": "#,##0.00", "border": 1})
    fmt_text = workbook.add_format({"border": 1})
    fmt_pct = workbook.add_format({"num_format": "0.00%", "border": 1})

    _write_sheet_premissas(
        workbook, fmt_title, fmt_header, fmt_text, fmt_value, config, network_outputs
    )
    _write_sheet_quantitativo(
        workbook, fmt_title, fmt_header, fmt_text, fmt_value, network_outputs
    )
    _write_sheet_cronograma(
        workbook, fmt_title, fmt_header, fmt_text, fmt_value, fmt_pct, network_outputs
    )
    _write_sheet_memoria(
        workbook, fmt_title, fmt_header, fmt_text, config, network_outputs
    )
    _write_sheet_riscos(workbook, fmt_title, fmt_header, fmt_text)
    _write_sheet_indicadores(
        workbook,
        fmt_title,
        fmt_header,
        fmt_text,
        fmt_value,
        fmt_pct,
        config,
        network_outputs,
    )
    _write_sheet_atributos(workbook, fmt_title, network_outputs.attribute_table)
    workbook.close()
    return path


def _export_sqlite(
    output_dir: Path,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
) -> Path:
    db_path = output_dir / "database" / "sabesp_network.sqlite"
    engine = create_engine(f"sqlite:///{db_path}")
    network_outputs.attribute_table.to_sql(
        "attribute_table", engine, if_exists="replace", index=False
    )
    spatial_outputs.cluster_nodes.drop(columns=["geometry"], errors="ignore").to_sql(
        "cluster_nodes", engine, if_exists="replace", index=False
    )
    pd.DataFrame(
        [
            {"metric": key, "value": json.dumps(value, ensure_ascii=False)}
            for key, value in network_outputs.quantitative_summary.items()
        ]
    ).to_sql("quantitative_summary", engine, if_exists="replace", index=False)
    return db_path


def _export_dxf(output_dir: Path, network_outputs: NetworkOutputs) -> Path:
    dxf_path = output_dir / "cad" / "pre_projeto_redes.dxf"
    doc = ezdxf.new(dxfversion="R2010")
    msp = doc.modelspace()
    for layer_name, color in [
        ("AGUA", 5),
        ("ESGOTO", 1),
        ("BOOSTER", 3),
        ("ELEVATORIA", 6),
    ]:
        if layer_name not in doc.layers:
            doc.layers.add(layer_name, color=color)

    for row in network_outputs.water_lines.itertuples(index=False):
        coords = list(row.geometry.coords)
        msp.add_lwpolyline([(x, y) for x, y in coords], dxfattribs={"layer": "AGUA"})
    for row in network_outputs.sewer_lines.itertuples(index=False):
        coords = list(row.geometry.coords)
        msp.add_lwpolyline([(x, y) for x, y in coords], dxfattribs={"layer": "ESGOTO"})
    for row in network_outputs.booster_locations.itertuples(index=False):
        msp.add_circle(
            (row.geometry.x, row.geometry.y), radius=8, dxfattribs={"layer": "BOOSTER"}
        )
    for row in network_outputs.pump_locations.itertuples(index=False):
        msp.add_circle(
            (row.geometry.x, row.geometry.y),
            radius=8,
            dxfattribs={"layer": "ELEVATORIA"},
        )
    doc.saveas(dxf_path)
    return dxf_path


def _export_ifc(
    output_dir: Path, config: ProjectConfig, network_outputs: NetworkOutputs
) -> Path:
    ifc_path = output_dir / "bim" / "pre_projeto_redes.ifc"
    model = ifcopenshell.api.run("project.create_file")
    project = ifcopenshell.api.run(
        "root.create_entity", model, ifc_class="IfcProject", name=config.project_name
    )
    ifcopenshell.api.run("unit.assign_unit", model)
    context = ifcopenshell.api.run("context.add_context", model, context_type="Model")
    site = ifcopenshell.api.run(
        "root.create_entity",
        model,
        ifc_class="IfcSite",
        name=f"{config.municipality} {config.state}",
    )
    ifcopenshell.api.run(
        "aggregate.assign_object", model, products=[site], relating_object=project
    )

    for row in network_outputs.water_lines.itertuples(index=False):
        seg = ifcopenshell.api.run(
            "root.create_entity", model, ifc_class="IfcPipeSegment", name=row.edge_id
        )
        ifcopenshell.api.run(
            "spatial.assign_container", model, products=[seg], relating_structure=site
        )
        pset = ifcopenshell.api.run(
            "pset.add_pset", model, product=seg, name="Pset_WaterSegment"
        )
        ifcopenshell.api.run(
            "pset.edit_pset",
            model,
            pset=pset,
            properties={
                "NetworkType": "Agua",
                "Diameter": float(row.diameter_mm),
                "Length": float(row.length_m),
                "FlowLS": float(row.flow_ls),
                "Material": row.material,
            },
        )
    for row in network_outputs.sewer_lines.itertuples(index=False):
        seg = ifcopenshell.api.run(
            "root.create_entity", model, ifc_class="IfcFlowSegment", name=row.edge_id
        )
        ifcopenshell.api.run(
            "spatial.assign_container", model, products=[seg], relating_structure=site
        )
        pset = ifcopenshell.api.run(
            "pset.add_pset", model, product=seg, name="Pset_SewerSegment"
        )
        ifcopenshell.api.run(
            "pset.edit_pset",
            model,
            pset=pset,
            properties={
                "NetworkType": "Esgoto",
                "Diameter": float(row.diameter_mm),
                "Length": float(row.length_m),
                "FlowLS": float(row.flow_ls),
                "SlopePct": float(row.design_slope_pct),
                "Material": row.material,
            },
        )
    for row in network_outputs.booster_locations.itertuples(index=False):
        pump = ifcopenshell.api.run(
            "root.create_entity",
            model,
            ifc_class="IfcPump",
            name=f"Booster_{row.cluster_id}",
        )
        ifcopenshell.api.run(
            "spatial.assign_container", model, products=[pump], relating_structure=site
        )
    for row in network_outputs.pump_locations.itertuples(index=False):
        pump = ifcopenshell.api.run(
            "root.create_entity",
            model,
            ifc_class="IfcPump",
            name=f"EEE_{row.cluster_id}",
        )
        ifcopenshell.api.run(
            "spatial.assign_container", model, products=[pump], relating_structure=site
        )

    model.write(ifc_path)
    return ifc_path


def _create_reports(
    output_dir: Path,
    config: ProjectConfig,
    prepared_data: PreparedData,
    network_outputs: NetworkOutputs,
) -> dict[str, Path]:
    reports_dir = output_dir / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)
    md_path = reports_dir / "relatorio_tecnico.md"
    pdf_path = reports_dir / "relatorio_tecnico.pdf"
    docx_path = reports_dir / "relatorio_tecnico.docx"
    _write_markdown_report(md_path, config, prepared_data, network_outputs)
    if config.output.create_docx:
        _write_docx_report(docx_path, config, network_outputs)
    if config.output.create_pdf:
        _write_pdf_report(
            pdf_path,
            config,
            network_outputs,
            output_dir / "maps" / "heatmap_poligonal.png",
        )
    return {
        "technical_report_md": md_path,
        "technical_report_pdf": pdf_path,
        "technical_report_docx": docx_path,
    }


def _write_manifest(
    output_dir: Path,
    exported: dict[str, Path],
    config: ProjectConfig,
    prepared_data: PreparedData,
    network_outputs: NetworkOutputs,
) -> Path:
    manifest = output_dir / "manifest.json"
    payload = {
        "project_name": config.project_name,
        "connection_count": int(len(network_outputs.attribute_table)),
        "nuclei_count": int(len(prepared_data.nuclei)),
        "exports": {key: str(path) for key, path in exported.items()},
        "quantitative_summary": network_outputs.quantitative_summary,
        "validation_summary": network_outputs.validation_summary,
    }
    manifest.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return manifest


def _plot_heatmap(
    path: Path,
    prepared_data: PreparedData,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
) -> None:
    fig, ax = plt.subplots(figsize=(14, 10))
    prepared_data.study_area.boundary.plot(ax=ax, color="black", linewidth=1.2)
    spatial_outputs.voronoi_polygons.plot(
        ax=ax,
        column="priority_score",
        cmap="YlOrRd",
        edgecolor="#666666",
        linewidth=0.4,
        legend=True,
    )
    network_outputs.water_lines.plot(
        ax=ax, color="#1f78b4", linewidth=1.4, label="Agua"
    )
    network_outputs.sewer_lines.plot(
        ax=ax, color="#e31a1c", linewidth=1.2, label="Esgoto"
    )
    network_outputs.booster_locations.plot(
        ax=ax, color="#33a02c", markersize=55, marker="^", label="Boosters"
    )
    network_outputs.pump_locations.plot(
        ax=ax, color="#6a3d9a", markersize=55, marker="s", label="Elevatorias"
    )
    ax.set_title("Mapa de calor poligonal e rede preliminar")
    ax.legend()
    ax.set_axis_off()
    fig.tight_layout()
    fig.savefig(path, dpi=220)
    plt.close(fig)


def _plot_network_diagram(
    path: Path,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
) -> None:
    fig, ax = plt.subplots(figsize=(14, 10))
    spatial_outputs.connections.plot(ax=ax, color="#9ecae1", markersize=4, alpha=0.35)
    spatial_outputs.cluster_nodes.plot(ax=ax, color="#08306b", markersize=18)
    network_outputs.water_lines.plot(ax=ax, color="#1f78b4", linewidth=1.4)
    network_outputs.sewer_lines.plot(
        ax=ax, color="#e31a1c", linewidth=1.2, linestyle="--"
    )
    ax.set_title("Diagrama de rede de agua e esgoto")
    ax.set_axis_off()
    fig.tight_layout()
    fig.savefig(path, dpi=220)
    plt.close(fig)


def _plot_longitudinal_profile(path: Path, network_outputs: NetworkOutputs) -> None:
    sewer = (
        network_outputs.sewer_lines.sort_values("flow_ls", ascending=False)
        .head(20)
        .copy()
    )
    if sewer.empty:
        return
    sewer["cum_length_m"] = sewer["length_m"].cumsum()
    sewer["terrain_profile"] = sewer["depth_downstream_m"] + sewer["design_slope_pct"]
    fig, ax = plt.subplots(figsize=(14, 6))
    ax.plot(
        sewer["cum_length_m"],
        sewer["terrain_profile"],
        color="#333333",
        label="Terreno ajustado",
    )
    ax.plot(
        sewer["cum_length_m"],
        sewer["depth_downstream_m"],
        color="#e31a1c",
        label="Profundidade",
    )
    ax.set_title("Perfil longitudinal preliminar do coletor principal")
    ax.set_xlabel("Comprimento acumulado (m)")
    ax.set_ylabel("Cota / profundidade estimada")
    ax.grid(True, alpha=0.3)
    ax.legend()
    fig.tight_layout()
    fig.savefig(path, dpi=220)
    plt.close(fig)


def _create_folium_map(
    path: Path,
    prepared_data: PreparedData,
    spatial_outputs: SpatialOutputs,
    network_outputs: NetworkOutputs,
) -> None:
    heatmap = spatial_outputs.voronoi_polygons.to_crs(4326)
    water = network_outputs.water_lines.to_crs(4326)
    sewer = network_outputs.sewer_lines.to_crs(4326)
    boosters = network_outputs.booster_locations.to_crs(4326)
    pumps = network_outputs.pump_locations.to_crs(4326)
    nuclei = prepared_data.nuclei.to_crs(4326)

    center = [float(nuclei.geometry.y.mean()), float(nuclei.geometry.x.mean())]
    fmap = folium.Map(location=center, zoom_start=13, tiles="cartodbpositron")
    folium.GeoJson(
        heatmap.to_json(),
        name="Heatmap Poligonal",
        style_function=lambda feature: {
            "fillColor": _folium_color(
                feature["properties"].get("priority_score", 0.0)
            ),
            "color": "#555555",
            "weight": 0.6,
            "fillOpacity": 0.65,
        },
        tooltip=folium.GeoJsonTooltip(
            fields=["cluster_id", "priority_score", "bairro_setor"]
        ),
    ).add_to(fmap)
    folium.GeoJson(
        water.to_json(),
        name="Rede Agua",
        style_function=lambda _: {"color": "#1f78b4", "weight": 2},
    ).add_to(fmap)
    folium.GeoJson(
        sewer.to_json(),
        name="Rede Esgoto",
        style_function=lambda _: {"color": "#e31a1c", "weight": 2},
    ).add_to(fmap)
    for _, row in boosters.iterrows():
        folium.CircleMarker(
            [row.geometry.y, row.geometry.x],
            radius=5,
            color="#33a02c",
            fill=True,
            popup=f"Booster {row.cluster_id}",
        ).add_to(fmap)
    for _, row in pumps.iterrows():
        folium.CircleMarker(
            [row.geometry.y, row.geometry.x],
            radius=5,
            color="#6a3d9a",
            fill=True,
            popup=f"EEE {row.cluster_id}",
        ).add_to(fmap)
    folium.LayerControl().add_to(fmap)
    fmap.save(path)


def _create_plotly_dashboard(
    path: Path, spatial_outputs: SpatialOutputs, network_outputs: NetworkOutputs
) -> None:
    frame = spatial_outputs.cluster_nodes.copy()
    frame = frame.merge(
        network_outputs.water_nodes[["cluster_id", "pressure_mca"]],
        on="cluster_id",
        how="left",
    )
    frame = frame.merge(
        network_outputs.sewer_nodes[["cluster_id", "depth_m"]],
        on="cluster_id",
        how="left",
    )
    fig = px.scatter(
        frame,
        x="avg_x",
        y="avg_y",
        color="pressure_mca",
        size="connection_count",
        hover_name="bairro_setor",
        title="Dashboard interativo dos clusters de atendimento",
        labels={"avg_x": "X", "avg_y": "Y", "pressure_mca": "Pressao (mca)"},
    )
    fig.write_html(path)


def _write_markdown_report(
    path: Path,
    config: ProjectConfig,
    prepared_data: PreparedData,
    network_outputs: NetworkOutputs,
) -> None:
    q = network_outputs.quantitative_summary
    h = network_outputs.hydraulic_summary
    e = network_outputs.elevation_summary
    v = network_outputs.validation_summary
    lines = [
        f"# Relatorio Tecnico - {config.project_name}",
        "",
        "## 1. Resumo executivo",
        f"- Nucleos reais processados: {len(prepared_data.nuclei)}",
        f"- Ligacoes consideradas no cenario de projeto: {len(network_outputs.attribute_table)}",
        f"- Boosters estimados: {q['booster_count']}",
        f"- Elevatorias estimadas: {q['pump_count']}",
        "",
        "## 2. Quantitativos principais",
        f"- Rede de agua por diametro: {json.dumps(q['water_main_length_by_diameter_m'], ensure_ascii=False)}",
        f"- Rede de esgoto por diametro: {json.dumps(q['sewer_main_length_by_diameter_m'], ensure_ascii=False)}",
        f"- Ramais agua: {q['water_ramal_total_m']} m",
        f"- Ramais esgoto: {q['sewer_ramal_total_m']} m",
        f"- Escavacao: {q['excavation_volume_m3']} m3",
        "",
        "## 3. Hidraulica",
        f"- Pressao minima de agua: {h['water_pressure_min_mca']} mca",
        f"- Pressao maxima de agua: {h['water_pressure_max_mca']} mca",
        f"- Velocidade minima de agua: {h['water_velocity_min_ms']} m/s",
        f"- Velocidade maxima de agua: {h['water_velocity_max_ms']} m/s",
        f"- Velocidade minima de esgoto: {h['sewer_velocity_min_ms']} m/s",
        f"- Velocidade maxima de esgoto: {h['sewer_velocity_max_ms']} m/s",
        "",
        "## 4. Altimetria",
        f"- Cota maxima estimada: {e['max_elevation_m']} m",
        f"- Cota minima estimada: {e['min_elevation_m']} m",
        f"- Maior desnivel: {e['max_relief_m']} m",
        "",
        "## 5. Validacoes",
        f"- Todas as ligacoes conectadas: {v['all_connections_assigned']}",
        f"- Razao de profundidades dentro do limite: {v['depth_ok_ratio']}",
        f"- Razao de pressoes adequadas: {v['pressure_ok_ratio']}",
        f"- Razao de velocidades de agua adequadas: {v['water_velocity_ok_ratio']}",
        f"- Razao de velocidades de esgoto adequadas: {v['sewer_velocity_ok_ratio']}",
        f"- Conflitos espaciais identificados: {v['spatial_conflict_count']}",
        "",
        "## 6. Observacao metodologica",
        "- O modelo altimetrico foi estimado a partir da distribuicao espacial e do tipo de terreno, pois nao ha MDT local versionado nesta pasta.",
        "- O caminhamento foi aproximado por grafo espacial k-nearest e arvore de minimo custo, usando as polylines reais de area para limitar a ocupacao.",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")


def _write_docx_report(
    path: Path, config: ProjectConfig, network_outputs: NetworkOutputs
) -> None:
    document = Document()
    document.add_heading(config.project_name, level=0)
    document.add_heading("Resumo executivo", level=1)
    document.add_paragraph(
        f"Ligacoes consideradas: {len(network_outputs.attribute_table)} | Boosters: {len(network_outputs.booster_locations)} | Elevatorias: {len(network_outputs.pump_locations)}"
    )
    document.add_heading("Quantitativos", level=1)
    table = document.add_table(rows=1, cols=2)
    hdr = table.rows[0].cells
    hdr[0].text = "Indicador"
    hdr[1].text = "Valor"
    for key, value in network_outputs.quantitative_summary.items():
        row = table.add_row().cells
        row[0].text = str(key)
        row[1].text = (
            json.dumps(value, ensure_ascii=False)
            if isinstance(value, dict)
            else str(value)
        )
    document.save(path)


def _write_pdf_report(
    path: Path,
    config: ProjectConfig,
    network_outputs: NetworkOutputs,
    heatmap_png: Path,
) -> None:
    styles = getSampleStyleSheet()
    story = [Paragraph(config.project_name, styles["Title"]), Spacer(1, 12)]
    story.append(Paragraph("Resumo executivo", styles["Heading2"]))
    story.append(
        Paragraph(
            f"Ligacoes: {len(network_outputs.attribute_table)} | Boosters: {len(network_outputs.booster_locations)} | Elevatorias: {len(network_outputs.pump_locations)}",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 12))
    data = [["Indicador", "Valor"]]
    for key, value in network_outputs.quantitative_summary.items():
        data.append(
            [
                str(key),
                json.dumps(value, ensure_ascii=False)
                if isinstance(value, dict)
                else str(value),
            ]
        )
    table = Table(data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F4E78")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ]
        )
    )
    story.append(table)
    if heatmap_png.exists():
        story.append(Spacer(1, 12))
        story.append(Image(str(heatmap_png), width=500, height=350))
    doc = SimpleDocTemplate(str(path), pagesize=A4)
    doc.build(story)


def _write_sheet_premissas(
    workbook: xlsxwriter.Workbook,
    fmt_title,
    fmt_header,
    fmt_text,
    fmt_value,
    config: ProjectConfig,
    network_outputs: NetworkOutputs,
) -> None:
    ws = workbook.add_worksheet("PREMISSAS_GERAIS")
    ws.write("A1", "PREMISSAS GERAIS", fmt_title)
    rows = [
        ("Total de ligacoes", len(network_outputs.attribute_table)),
        (
            "Populacao atendida",
            int(network_outputs.attribute_table["inhabitants"].sum()),
        ),
        ("Demanda per capita (l/hab.dia)", config.design.demand_l_hab_day),
        ("Coeficiente K1", config.design.k1),
        ("Coeficiente K2", config.design.k2),
        ("Perdas na rede (%)", (config.design.network_loss_factor - 1.0) * 100.0),
        ("Vida util do projeto (anos)", config.design.design_life_years),
        (
            "Taxa de crescimento populacional (%/ano)",
            config.design.growth_rate_pct_year,
        ),
    ]
    for idx, (label, value) in enumerate(rows, start=3):
        ws.write(idx, 0, label, fmt_header)
        ws.write(idx, 1, value, fmt_value)
    ws.set_column("A:A", 42)
    ws.set_column("B:B", 18)


def _write_sheet_quantitativo(
    workbook: xlsxwriter.Workbook,
    fmt_title,
    fmt_header,
    fmt_text,
    fmt_value,
    network_outputs: NetworkOutputs,
) -> None:
    ws = workbook.add_worksheet("RESUMO_QUANTITATIVO")
    ws.write("A1", "RESUMO QUANTITATIVO", fmt_title)
    rows = [
        ("Numero de elevatorias", network_outputs.quantitative_summary["pump_count"]),
        ("Numero de boosters", network_outputs.quantitative_summary["booster_count"]),
        (
            "Numero de poco de visita",
            network_outputs.quantitative_summary["manhole_count"],
        ),
        (
            "Numero de hidrometros",
            network_outputs.quantitative_summary["hydrometer_count"],
        ),
        (
            "Volume de escavacao (m3)",
            network_outputs.quantitative_summary["excavation_volume_m3"],
        ),
        (
            "Volume de reaterro (m3)",
            network_outputs.quantitative_summary["backfill_volume_m3"],
        ),
        (
            "Area de restauracao (m2)",
            network_outputs.quantitative_summary["restoration_area_m2"],
        ),
    ]
    for idx, (label, value) in enumerate(rows, start=3):
        ws.write(idx, 0, label, fmt_header)
        ws.write(idx, 1, value, fmt_value)
    row = 12
    ws.write(row, 0, "Rede de agua por diametro (m)", fmt_header)
    for diameter, value in network_outputs.quantitative_summary[
        "water_main_length_by_diameter_m"
    ].items():
        row += 1
        ws.write(row, 0, f"Agua DN {diameter}", fmt_text)
        ws.write(row, 1, value, fmt_value)
    row += 2
    ws.write(row, 0, "Rede de esgoto por diametro (m)", fmt_header)
    for diameter, value in network_outputs.quantitative_summary[
        "sewer_main_length_by_diameter_m"
    ].items():
        row += 1
        ws.write(row, 0, f"Esgoto DN {diameter}", fmt_text)
        ws.write(row, 1, value, fmt_value)
    ws.set_column("A:A", 42)
    ws.set_column("B:B", 18)


def _write_sheet_cronograma(
    workbook: xlsxwriter.Workbook,
    fmt_title,
    fmt_header,
    fmt_text,
    fmt_value,
    fmt_pct,
    network_outputs: NetworkOutputs,
) -> None:
    ws = workbook.add_worksheet("CRONOGRAMA_FISICO_FIN")
    ws.write("A1", "CRONOGRAMA FISICO-FINANCEIRO", fmt_title)
    headers = [
        "Mes",
        "Execucao",
        "Custo Direto",
        "Custo Indireto",
        "Reserva Tecnica",
        "Total Mes",
        "Acumulado",
    ]
    for col, header in enumerate(headers):
        ws.write(2, col, header, fmt_header)
    total_cost = (
        network_outputs.quantitative_summary["excavation_volume_m3"] * 120.0
        + network_outputs.quantitative_summary["restoration_area_m2"] * 45.0
        + network_outputs.quantitative_summary["water_ramal_total_m"] * 160.0
        + network_outputs.quantitative_summary["sewer_ramal_total_m"] * 210.0
    )
    accumulated = 0.0
    for month in range(1, 25):
        pct = month / sum(range(1, 25))
        direct = total_cost * pct
        indirect = direct * 0.12
        reserve = direct * 0.05
        total = direct + indirect + reserve
        accumulated += total
        row = month + 2
        ws.write(row, 0, month, fmt_text)
        ws.write(row, 1, pct, fmt_pct)
        ws.write(row, 2, direct, fmt_value)
        ws.write(row, 3, indirect, fmt_value)
        ws.write(row, 4, reserve, fmt_value)
        ws.write(row, 5, total, fmt_value)
        ws.write(row, 6, accumulated, fmt_value)
    ws.set_column("A:G", 18)


def _write_sheet_memoria(
    workbook: xlsxwriter.Workbook,
    fmt_title,
    fmt_header,
    fmt_text,
    config: ProjectConfig,
    network_outputs: NetworkOutputs,
) -> None:
    ws = workbook.add_worksheet("MEMORIA_DE_CALCULO")
    ws.write("A1", "MEMORIA DE CALCULO", fmt_title)
    rows = [
        ("Vazao de projeto", "Q = Pop * qpc * K1 * K2 / 86400"),
        ("Perda de carga agua", "Hf = 10.67 * L * Q^1.852 / (C^1.852 * D^4.871)"),
        ("Velocidade agua", "v = Q / A"),
        ("Velocidade esgoto", "V = (1/n) * R^(2/3) * S^(1/2)"),
        ("Lamina relativa", "y/D = Q / Qcap"),
        ("Profundidade minima", f"{config.design.min_depth_m} m"),
        ("Profundidade maxima", f"{config.design.max_depth_m} m"),
        ("NBR de referencia", "NBR 12218, NBR 9649, NBR 10844"),
        ("Observacao", "Altimetria estimada por falta de MDT local no repositorio"),
    ]
    for idx, (label, formula) in enumerate(rows, start=3):
        ws.write(idx, 0, label, fmt_header)
        ws.write(idx, 1, formula, fmt_text)
    ws.set_column("A:A", 28)
    ws.set_column("B:B", 80)


def _write_sheet_riscos(workbook, fmt_title, fmt_header, fmt_text) -> None:
    ws = workbook.add_worksheet("MAPA_DE_RISCOS")
    ws.write("A1", "MAPA DE RISCOS", fmt_title)
    headers = ["Categoria", "Risco", "Probabilidade", "Impacto", "Mitigacao"]
    for col, header in enumerate(headers):
        ws.write(2, col, header, fmt_header)
    rows = [
        (
            "Tecnico",
            "Profundidade excessiva em trechos de esgoto",
            "Alta",
            "Alto",
            "Prever elevatoria e ajustar caminhamento",
        ),
        (
            "Tecnico",
            "Baixa pressao em cotas altas",
            "Alta",
            "Alto",
            "Inserir booster ou reservatorio setorial",
        ),
        (
            "Ambiental",
            "Interferencia em area sensivel",
            "Media",
            "Alto",
            "Compatibilizar implantacao e restauracao",
        ),
        (
            "Social",
            "Conflito operacional em area ocupada",
            "Alta",
            "Medio",
            "Planejamento por frentes e comunicacao local",
        ),
        (
            "Custos",
            "Escavacao acima do previsto",
            "Media",
            "Medio",
            "Reserva tecnica e faseamento",
        ),
    ]
    for row_idx, row in enumerate(rows, start=3):
        for col_idx, value in enumerate(row):
            ws.write(row_idx, col_idx, value, fmt_text)
    ws.set_column("A:E", 24)


def _write_sheet_indicadores(
    workbook,
    fmt_title,
    fmt_header,
    fmt_text,
    fmt_value,
    fmt_pct,
    config: ProjectConfig,
    network_outputs: NetworkOutputs,
) -> None:
    ws = workbook.add_worksheet("INDICADORES")
    ws.write("A1", "INDICADORES", fmt_title)
    q = network_outputs.quantitative_summary
    total_cost = (
        q["excavation_volume_m3"] * 120.0
        + q["backfill_volume_m3"] * 65.0
        + q["restoration_area_m2"] * 45.0
        + q["water_ramal_total_m"] * 160.0
        + q["sewer_ramal_total_m"] * 210.0
        + q["pump_count"] * 250000.0
        + q["booster_count"] * 180000.0
    )
    total_network_m = (
        q["water_ramal_total_m"]
        + q["sewer_ramal_total_m"]
        + sum(q["water_main_length_by_diameter_m"].values())
        + sum(q["sewer_main_length_by_diameter_m"].values())
    )
    rows = [
        (
            "Custo por ligacao (R$)",
            total_cost / max(len(network_outputs.attribute_table), 1),
        ),
        ("Custo por metro de rede (R$/m)", total_cost / max(total_network_m, 1.0)),
        ("Indice de atendimento (%)", 1.0),
        (
            "Eficiencia hidraulica (%)",
            network_outputs.validation_summary["water_velocity_ok_ratio"],
        ),
        ("Pegada de carbono (tCO2)", total_network_m * 0.00012),
    ]
    for idx, (label, value) in enumerate(rows, start=3):
        ws.write(idx, 0, label, fmt_header)
        if label.endswith("(%)"):
            ws.write(idx, 1, value, fmt_pct)
        else:
            ws.write(idx, 1, value, fmt_value)
    ws.set_column("A:A", 32)
    ws.set_column("B:B", 18)


def _write_sheet_atributos(workbook, fmt_title, frame: pd.DataFrame) -> None:
    ws = workbook.add_worksheet("ATRIBUTOS")
    ws.write("A1", "TABELA DE ATRIBUTOS", fmt_title)
    for col_idx, column in enumerate(frame.columns):
        ws.write(2, col_idx, column)
    for row_idx, row in enumerate(frame.itertuples(index=False), start=3):
        for col_idx, value in enumerate(row):
            ws.write(row_idx, col_idx, value)
    ws.freeze_panes(3, 0)


def _safe_write_geodataframe(gdf: gpd.GeoDataFrame, path: Path) -> None:
    if gdf is None or gdf.empty:
        empty = (
            gdf.copy()
            if gdf is not None
            else gpd.GeoDataFrame(geometry=[], crs="EPSG:31983")
        )
        empty.to_file(
            path, driver="GeoJSON" if path.suffix.lower() == ".geojson" else None
        )
        return
    sanitized = gdf.copy()
    for column in sanitized.columns:
        if column == "geometry":
            continue
        sanitized[column] = sanitized[column].apply(_coerce_export_value)
    if path.suffix.lower() == ".geojson":
        sanitized.to_file(path, driver="GeoJSON")
    else:
        sanitized.to_file(path)


def _coerce_export_value(value):
    if isinstance(value, (dict, list, tuple, set)):
        return json.dumps(
            list(value) if isinstance(value, set) else value, ensure_ascii=False
        )
    return value


def _folium_color(value: float) -> str:
    if value >= 0.8:
        return "#b30000"
    if value >= 0.6:
        return "#e34a33"
    if value >= 0.4:
        return "#fc8d59"
    if value >= 0.2:
        return "#fdcc8a"
    return "#fef0d9"
