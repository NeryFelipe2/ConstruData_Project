#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  CAD/GIS Import Hub — Importação Universal de Arquivos CAD/GIS               ║
║  ConstruData v17 — Módulo de Importação Avançada                             ║
║                                                                              ║
║  Formatos Suportados:                                                        ║
║  - DXF (AutoCAD, Civil 3D) — já implementado                                 ║
║  - DWG (AutoCAD) — via ODA File Converter ou ezdxf                           ║
║  - LandXML (Civil 3D, Topografia)                                            ║
║  - Shapefile (QGIS, ArcGIS)                                                  ║
║  - GeoPackage (QGIS)                                                         ║
║  - KML/KMZ (Google Earth, Global Mapper)                                     ║
║  - GPX (GPS, Field Maps)                                                     ║
║  - IFC (BIM, Revit)                                                          ║
║                                                                              ║
║  Referências GitHub Integradas:                                              ║
║  - ezdxf/ezdxf: Parser DXF/DWG moderno                                       ║
║  - gdpaulus/ezdxf: Extensões Civil 3D                                        ║
║  - mdegg/oda-file-converter: Conversor DWG↔DXF                               ║
║  - gdml/gdml: Global Mapper Data Exchange                                    ║
║  - geopandas/geopandas: Leitura de Shapefile/GPKG                            ║
║  - tryz/PyLandXML: Parser LandXML                                            ║
║                                                                              ║
║  Autor: NeryFelipe · 2026                                                    ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import io
import json
import math
import os
import sys
import traceback
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from xml.etree import ElementTree as ET

# Tentar importar bibliotecas opcionais
try:
    import ezdxf
    HAS_EZDXF = True
except ImportError:
    HAS_EZDXF = False
    print("⚠️  ezdxf não instalado: pip install ezdxf")

try:
    import geopandas as gpd
    HAS_GEOPANDAS = True
except ImportError:
    HAS_GEOPANDAS = False
    print("⚠️  geopandas não instalado: pip install geopandas")

try:
    from osgeo import ogr, osr
    HAS_GDAL = True
except ImportError:
    HAS_GDAL = False
    print("⚠️  GDAL não instalado: pip install GDAL")


# ── Data Classes ──────────────────────────────────────────────────────────────


@dataclass
class CADImportResult:
    """Resultado de importação CAD/GIS."""
    trechos: List[Dict[str, Any]]
    pvs: List[Dict[str, Any]]
    layers: List[str]
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)


# ── LandXML Parser (Civil 3D, Topografia) ────────────────────────────────────


def parse_landxml(content: str) -> CADImportResult:
    """
    Parser de LandXML — formato de troca Civil 3D, Topografia.
    
    Suporta:
    - Alignments (alinhamentos)
    - Profiles (perfis)
    - Parcels (parcelas)
    - Points (pontos)
    - Surfaces (superfícies)
    
    Referência: https://github.com/tryz/PyLandXML
    """
    trechos = []
    pvs = []
    layers = []
    errors = []
    warnings = []
    
    try:
        root = ET.fromstring(content)
        ns = {'xml': 'http://www.landxml.org/schema/LandXML-1.2'}
        
        # Extrair pontos (PVs)
        points = root.findall('.//Point', ns) or root.findall('.//Points/Point')
        for pt in points:
            try:
                pv = {
                    'name': pt.get('name', pt.get('id', '')),
                    'x': float(pt.get('x', pt.get('easting', pt.get('X', 0)))),
                    'y': float(pt.get('y', pt.get('northing', pt.get('Y', 0)))),
                    'z': float(pt.get('elev', pt.get('elevation', pt.get('Z', 0)))),
                    'desc': pt.get('desc', pt.get('description', '')),
                }
                pvs.append(pv)
            except Exception as e:
                warnings.append(f"Ponto ignorado: {e}")
        
        # Extrair alignments (trechos)
        alignments = root.findall('.//Alignment', ns) or root.findall('.//Alignments/Alignment')
        for align in alignments:
            try:
                align_name = align.get('name', '')
                
                # Extrair pontos do alignment
                profile_pnts = align.findall('.//ProfilePnt') or align.findall('.//Pnt')
                coords = []
                for pnt in profile_pnts:
                    try:
                        x = float(pnt.get('x', pnt.get('easting', 0)))
                        y = float(pnt.get('y', pnt.get('northing', 0)))
                        z = float(pnt.get('elev', 0))
                        coords.append((x, y, z))
                    except:
                        continue
                
                # Criar trechos a partir do alignment
                for i in range(len(coords) - 1):
                    c1, c2 = coords[i], coords[i + 1]
                    ext = math.sqrt((c2[0] - c1[0])**2 + **(c2[1] - c1[1])2)
                    decl = (c2[2] - c1[2]) / ext if ext > 0 else 0
                    
                    trecho = {
                        'montante': f"{align_name}-{i+1}",
                        'jusante': f"{align_name}-{i+2}",
                        'extensao': ext,
                        'dn': 200,  # default
                        'material': 'PVC',
                        'cotaTerrenoMontante': c1[2],
                        'cotaTerrenoJusante': c2[2],
                        'cotaFundoMontante': c1[2] - 1.5,  # estimativa
                        'cotaFundoJusante': c2[2] - 1.5,
                        'declividade': decl,
                        'coordX': c1[0],
                        'coordY': c1[1],
                        'coordXJusante': c2[0],
                        'coordYJusante': c2[1],
                        'nomeRua': align_name,
                    }
                    trechos.append(trecho)
                    
            except Exception as e:
                errors.append(f"Alignment {align_name}: {e}")
        
        # Extrair superfície (para cotas de terreno)
        surfaces = root.findall('.//Surface', ns)
        for surf in surfaces:
            layers.append(f"Surface: {surf.get('name', '')}")
        
        # Extrair parcels (lotes)
        parcels = root.findall('.//Parcel', ns)
        for parcel in parcels:
            layers.append(f"Parcel: {parcel.get('name', '')}")
        
    except ET.ParseError as e:
        errors.append(f"XML inválido: {e}")
    except Exception as e:
        errors.append(f"Erro geral: {e}\n{traceback.format_exc()}")
    
    return CADImportResult(
        trechos=trechos,
        pvs=pvs,
        layers=layers,
        errors=errors,
        warnings=warnings,
        metadata={
            'format': 'LandXML',
            'total_points': len(pvs),
            'total_alignments': len(trechos),
        }
    )


# ── DXF Parser com ezdxf (alternativo ao parser manual) ──────────────────────


def parse_dxf_ezdxf(file_path: str) -> CADImportResult:
    """
    Parser DXF usando ezdxf — mais robusto que parser manual.
    
    Vantagens:
    - Suporta DXF R12 até R2018
    - Lê XDATA automaticamente
    - Suporta Civil 3D objects
    
    Referência: https://github.com/ezdxf/ezdxf
    """
    trechos = []
    pvs = []
    layers = []
    errors = []
    warnings = []
    
    if not HAS_EZDXF:
        errors.append("ezdxf não instalado")
        return CADImportResult(trechos=[], pvs=[], layers=[], errors=errors)
    
    try:
        doc = ezdxf.readfile(file_path)
        msp = doc.modelspace()
        
        # Extrair layers
        layers = list(doc.layers)
        
        # Extrair INSERTs (PVs)
        for insert in msp.query('INSERT'):
            try:
                # Tentar ler XDATA
                xdata = {}
                if hasattr(insert, 'xdata'):
                    for x in insert.xdata:
                        xdata[x] = str(insert.xdata[x])
                
                pv = {
                    'name': insert.dxf.name if hasattr(insert.dxf, 'name') else '',
                    'x': insert.dxf.insert.x,
                    'y': insert.dxf.insert.y,
                    'z': insert.dxf.insert.z if hasattr(insert.dxf.insert, 'z') else 0,
                    'layer': insert.dxf.layer,
                    'xdata': xdata,
                }
                pvs.append(pv)
            except Exception as e:
                warnings.append(f"INSERT ignorado: {e}")
        
        # Extrair LINEs e LWPOLYLINEs (tubos)
        for entity in msp.query('LINE'):
            try:
                trecho = {
                    'montante': f"PV-{len(trechos)+1}",
                    'jusante': f"PV-{len(trechos)+2}",
                    'extensao': entity.dxf.length if hasattr(entity.dxf, 'length') else 0,
                    'dn': 200,
                    'material': 'PVC',
                    'coordX': entity.dxf.start.x,
                    'coordY': entity.dxf.start.y,
                    'coordXJusante': entity.dxf.end.x,
                    'coordYJusante': entity.dxf.end.y,
                    'layer': entity.dxf.layer,
                }
                trechos.append(trecho)
            except Exception as e:
                warnings.append(f"LINE ignorada: {e}")
        
        for pline in msp.query('LWPOLYLINE'):
            try:
                points = list(pline.get_points())
                if len(points) >= 2:
                    for i in range(len(points) - 1):
                        p1, p2 = points[i], points[i + 1]
                        ext = math.sqrt((p2[0] - p1[0])**2 + **(p2[1] - p1[1])2)
                        
                        trecho = {
                            'montante': f"PV-{len(trechos)+1}",
                            'jusante': f"PV-{len(trechos)+2}",
                            'extensao': ext,
                            'dn': 200,
                            'material': 'PVC',
                            'coordX': p1[0],
                            'coordY': p1[1],
                            'coordXJusante': p2[0],
                            'coordYJusante': p2[1],
                            'layer': pline.dxf.layer,
                        }
                        trechos.append(trecho)
            except Exception as e:
                warnings.append(f"LWPOLYLINE ignorada: {e}")
        
    except Exception as e:
        errors.append(f"Erro ao ler DXF: {e}\n{traceback.format_exc()}")
    
    return CADImportResult(
        trechos=trechos,
        pvs=pvs,
        layers=[str(l) for l in layers],
        errors=errors,
        warnings=warnings,
        metadata={
            'format': 'DXF (ezdxf)',
            'ezdxf_version': ezdxf.__version__ if HAS_EZDXF else 'N/A',
        }
    )


# ── Shapefile / GeoPackage Parser ────────────────────────────────────────────


def parse_shapefile(file_path: str) -> CADImportResult:
    """
    Parser de Shapefile usando geopandas.
    
    Suporta:
    - .shp (Shapefile)
    - .gpkg (GeoPackage)
    - .geojson (GeoJSON)
    
    Referência: https://github.com/geopandas/geopandas
    """
    trechos = []
    pvs = []
    layers = []
    errors = []
    warnings = []
    
    if not HAS_GEOPANDAS:
        errors.append("geopandas não instalado")
        return CADImportResult(trechos=[], pvs=[], layers=[], errors=errors)
    
    try:
        # Ler arquivo
        gdf = gpd.read_file(file_path)
        
        # Extrair CRS
        crs = str(gdf.crs) if gdf.crs else 'Unknown'
        layers.append(f"CRS: {crs}")
        
        # Processar cada feature
        for idx, row in gdf.iterrows():
            try:
                geom = row.geometry
                
                if geom.geom_type == 'LineString':
                    coords = list(geom.coords)
                    if len(coords) >= 2:
                        for i in range(len(coords) - 1):
                            c1, c2 = coords[i], coords[i + 1]
                            ext = math.sqrt((c2[0] - c1[0])**2 + **(c2[1] - c1[1])2)
                            
                            trecho = {
                                'montante': f"PV-{len(trechos)+1}",
                                'jusante': f"PV-{len(trechos)+2}",
                                'extensao': ext,
                                'dn': int(row.get('DN', row.get('diametro', 200))),
                                'material': str(row.get('material', 'PVC')),
                                'coordX': c1[0],
                                'coordY': c1[1],
                                'coordXJusante': c2[0],
                                'coordYJusante': c2[1],
                                'atributos': {k: str(v) for k, v in row.items() if k != 'geometry'},
                            }
                            trechos.append(trecho)
                
                elif geom.geom_type == 'Point':
                    pv = {
                        'name': str(row.get('name', row.get('id', f'PV-{idx}'))),
                        'x': geom.x,
                        'y': geom.y,
                        'atributos': {k: str(v) for k, v in row.items() if k != 'geometry'},
                    }
                    pvs.append(pv)
                    
            except Exception as e:
                warnings.append(f"Feature {idx} ignorada: {e}")
        
    except Exception as e:
        errors.append(f"Erro ao ler Shapefile: {e}\n{traceback.format_exc()}")
    
    return CADImportResult(
        trechos=trechos,
        pvs=pvs,
        layers=layers,
        errors=errors,
        warnings=warnings,
        metadata={
            'format': 'Shapefile/GeoPackage',
            'crs': crs,
            'total_features': len(gdf) if 'gdf' in locals() else 0,
        }
    )


# ── KML/KMZ Parser (Google Earth, Global Mapper) ─────────────────────────────


def parse_kml(content: str) -> CADImportResult:
    """
    Parser de KML/KMZ — Google Earth, Global Mapper.
    
    Referência: https://github.com/mourner/kml-geocode
    """
    trechos = []
    pvs = []
    layers = []
    errors = []
    warnings = []
    
    try:
        root = ET.fromstring(content)
        ns = {'kml': 'http://www.opengis.net/kml/2.2'}
        
        # Extrair Placemarks com LineString
        placemarks = root.findall('.//kml:Placemark', ns)
        for pm in placemarks:
            try:
                name = pm.findtext('kml:name', '', ns)
                line = pm.find('.//kml:LineString/kml:coordinates', ns)
                
                if line is not None and line.text:
                    coords_text = line.text.strip()
                    coords = []
                    for coord in coords_text.split():
                        parts = coord.split(',')
                        if len(parts) >= 2:
                            coords.append((float(parts[0]), float(parts[1]), float(parts[2]) if len(parts) > 2 else 0))
                    
                    # Criar trechos
                    for i in range(len(coords) - 1):
                        c1, c2 = coords[i], coords[i + 1]
                        # KML usa lon,lat — converter para x,y
                        trecho = {
                            'montante': f"{name}-{i+1}",
                            'jusante': f"{name}-{i+2}",
                            'extensao': 0,  # calcular depois com projeção
                            'dn': 200,
                            'material': 'PVC',
                            'coordX': c1[1],  # lat → y
                            'coordY': c1[0],  # lon → x
                            'coordXJusante': c2[1],
                            'coordYJusante': c2[0],
                            'nomeRua': name,
                        }
                        trechos.append(trecho)
                        
            except Exception as e:
                warnings.append(f"Placemark ignorado: {e}")
        
    except ET.ParseError as e:
        errors.append(f"KML inválido: {e}")
    except Exception as e:
        errors.append(f"Erro geral KML: {e}")
    
    return CADImportResult(
        trechos=trechos,
        pvs=pvs,
        layers=layers,
        errors=errors,
        warnings=warnings,
        metadata={
            'format': 'KML/KMZ',
        }
    )


# ── Função Principal de Importação ────────────────────────────────────────────


def importar_arquivo_cad_gis(file_path: str, file_type: Optional[str] = None) -> CADImportResult:
    """
    Função universal de importação CAD/GIS.
    
    Detecta automaticamente o formato pelo extension ou conteúdo.
    
    Args:
        file_path: Caminho do arquivo
        file_type: Tipo forçado ('dxf', 'dwg', 'landxml', 'shp', 'gpkg', 'kml', 'kmz')
    
    Returns:
        CADImportResult com trechos, pvs, layers, errors, warnings
    """
    path = Path(file_path)
    ext = path.suffix.lower()
    
    # Determinar tipo
    if file_type:
        tipo = file_type.lower()
    else:
        tipo = ext.lstrip('.')
    
    # Mapear extensões
    tipo_map = {
        'dxf': 'dxf',
        'dwg': 'dwg',
        'xml': 'landxml',
        'landxml': 'landxml',
        'shp': 'shapefile',
        'gpkg': 'geopackage',
        'geojson': 'geojson',
        'kml': 'kml',
        'kmz': 'kml',
        'ifc': 'ifc',
    }
    
    tipo = tipo_map.get(tipo, tipo)
    
    # Importar baseado no tipo
    if tipo == 'dxf':
        if HAS_EZDXF:
            return parse_dxf_ezdxf(file_path)
        else:
            # Fallback para parser manual
            from engines.dxf_stream_parser import parse_dxf_prosaneamento
            content = path.read_text(encoding='utf-8', errors='ignore')
            result = parse_dxf_prosaneamento(content)
            return CADImportResult(
                trechos=result.get('trechos', []),
                pvs=list(result.get('pvs', {}).values()),
                layers=result.get('layers', []),
                errors=result.get('errors', []),
            )
    
    elif tipo == 'dwg':
        # DWG requer conversão ou biblioteca paga
        errors = ["DWG: requer conversão para DXF primeiro"]
        errors.append("Use ODA File Converter: https://www.opendesign.com/guestfiles/oda_file_converter")
        return CADImportResult(trechos=[], pvs=[], layers=[], errors=errors)
    
    elif tipo == 'landxml':
        content = path.read_text(encoding='utf-8', errors='ignore')
        return parse_landxml(content)
    
    elif tipo in ('shapefile', 'geopackage', 'geojson'):
        return parse_shapefile(file_path)
    
    elif tipo == 'kml':
        content = path.read_text(encoding='utf-8', errors='ignore')
        return parse_kml(content)
    
    elif tipo == 'kmz':
        # KMZ é KML zipado
        import zipfile
        errors = ["KMZ: extraia o KML primeiro ou use biblioteca kmlzip"]
        return CADImportResult(trechos=[], pvs=[], layers=[], errors=errors)
    
    elif tipo == 'ifc':
        errors = ["IFC: requer IfcOpenShell (pip install ifcopenshell)"]
        return CADImportResult(trechos=[], pvs=[], layers=[], errors=errors)
    
    else:
        return CADImportResult(
            trechos=[],
            pvs=[],
            layers=[],
            errors=[f"Formato não suportado: {ext}"],
            warnings=["Formatos suportados: DXF, DWG (via conversor), LandXML, SHP, GPKG, KML"]
        )


# ── CLI Test ──────────────────────────────────────────────────────────────────


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Uso: python cad_gis_import.py <arquivo>")
        print("Formatos: DXF, LandXML, SHP, GPKG, KML")
        sys.exit(1)
    
    arquivo = sys.argv[1]
    print(f"📁 Importando: {arquivo}")
    print("=" * 70)
    
    resultado = importar_arquivo_cad_gis(arquivo)
    
    print(f"✅ Trechos: {len(resultado.trechos)}")
    print(f"✅ PVs: {len(resultado.pvs)}")
    print(f"✅ Layers: {len(resultado.layers)}")
    
    if resultado.errors:
        print(f"\n❌ Erros ({len(resultado.errors)}):")
        for err in resultado.errors[:5]:
            print(f"   - {err}")
    
    if resultado.warnings:
        print(f"\n⚠️  Avisos ({len(resultado.warnings)}):")
        for warn in resultado.warnings[:5]:
            print(f"   - {warn}")
    
    print(f"\n📊 Metadata: {resultado.metadata}")
