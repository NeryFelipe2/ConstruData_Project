#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  SISTEMA DE ENGENHARIA SABESP — Python + HTML Dashboard                     ║
║  Versão: 6.0 | Autor: HydroNetwork / SABESP                                ║
║  Lê: DXF, DWG (via ezdxf), XML (LandXML), IFC, CSV, SHP                   ║
║  Gera: HTML Dashboard (plotly + folium) + Shapefile + Logs                  ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import os
import sys
import math
import logging
import traceback
from pathlib import Path
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional, Tuple

import yaml
import pandas as pd
import numpy as np
import geopandas as gpd
from shapely.geometry import Point, LineString
import plotly.graph_objects as go
import plotly.offline as pyo
import folium
from folium.plugins import MarkerCluster

# Opcional — fallback se não instalado
try:
    import ezdxf
    HAS_EZDXF = True
except ImportError:
    HAS_EZDXF = False

try:
    import ifcopenshell
    HAS_IFC = True
except ImportError:
    HAS_IFC = False

try:
    from lxml import etree
    HAS_LXML = True
except ImportError:
    HAS_LXML = False

# ══════════════════════════════════════════════════════════════════════════════
# LOGGING
# ══════════════════════════════════════════════════════════════════════════════

LOG_ENTRIES: List[Dict[str, str]] = []

def setup_logging(config: dict) -> logging.Logger:
    """Configura logging em arquivo e memória."""
    log_dir = Path(config.get('saidas', {}).get('pasta_logs', 'logs'))
    log_dir.mkdir(exist_ok=True)

    logger = logging.getLogger('sabesp_eng')
    logger.setLevel(logging.DEBUG)
    logger.handlers.clear()

    # File handler
    fh = logging.FileHandler(log_dir / 'processamento.log', mode='w', encoding='utf-8')
    fh.setLevel(logging.DEBUG)
    fh.setFormatter(logging.Formatter('%(asctime)s | %(levelname)-7s | %(message)s', datefmt='%H:%M:%S'))
    logger.addHandler(fh)

    # Error file handler
    eh = logging.FileHandler(log_dir / 'erros.log', mode='w', encoding='utf-8')
    eh.setLevel(logging.WARNING)
    eh.setFormatter(logging.Formatter('%(asctime)s | %(levelname)-7s | %(message)s', datefmt='%H:%M:%S'))
    logger.addHandler(eh)

    # Console handler
    ch = logging.StreamHandler()
    ch.setLevel(logging.INFO)
    ch.setFormatter(logging.Formatter('%(levelname)-7s | %(message)s'))
    logger.addHandler(ch)

    return logger


def log(level: str, module: str, message: str):
    """Log com captura em memória para HTML."""
    logger = logging.getLogger('sabesp_eng')
    entry = {
        'timestamp': datetime.now().strftime('%H:%M:%S'),
        'level': level,
        'module': module,
        'message': message,
    }
    LOG_ENTRIES.append(entry)
    
    msg = f"[{module}] {message}"
    if level == 'ERROR':
        logger.error(msg)
    elif level == 'WARNING':
        logger.warning(msg)
    elif level == 'DEBUG':
        logger.debug(msg)
    elif level == 'SUCCESS':
        logger.info(f"✅ {msg}")
    else:
        logger.info(msg)


# ══════════════════════════════════════════════════════════════════════════════
# CONFIGURAÇÃO
# ══════════════════════════════════════════════════════════════════════════════

def carregar_config(caminho: str = 'config_projeto.yaml') -> dict:
    """Carrega configuração YAML."""
    log('INFO', 'Config', f'Carregando: {caminho}')
    
    if not os.path.exists(caminho):
        log('WARNING', 'Config', f'Arquivo não encontrado: {caminho} — usando padrão')
        return get_config_padrao()
    
    try:
        with open(caminho, 'r', encoding='utf-8') as f:
            config = yaml.safe_load(f)
        log('SUCCESS', 'Config', f'Configuração carregada: {config.get("projeto", {}).get("nome", "?")}')
        return config
    except Exception as e:
        log('ERROR', 'Config', f'Erro ao ler YAML: {e}')
        return get_config_padrao()


def get_config_padrao() -> dict:
    """Retorna configuração padrão."""
    return {
        'projeto': {
            'nome': 'SABESP — Rede de Esgoto Sanitário',
            'contrato': 'CT-XXXX/2025',
            'cidade': 'Santos',
            'estado': 'SP',
            'data_inicio': '2025-03-01',
            'engenheiro': 'Felipe Nery',
            'construtora': 'SABESP',
            'versao': '6.0',
        },
        'vala': {
            'largura_minima': 0.80,
            'folga_lateral': 0.15,
            'talude': 0.0,
            'lastro_areia': 0.10,
            'envoltorio_areia': 0.30,
            'fator_empolamento': 1.30,
        },
        'pavimentacao': {
            'perc_asfalto': 0.55,
            'perc_passeio': 0.30,
            'perc_terra': 0.15,
        },
        'produtividades': {
            'escavacao_m3_dia': 80.0,
            'assentamento_m_dia': 80.0,
            'revestimento_m2_dia': 150.0,
        },
        'custos_unitarios': {
            'escavacao_m3': 50.0,
            'lastro_m3': 95.0,
            'envoltorio_m3': 95.0,
            'reaterro_m3': 35.0,
            'assentamento_m': 206.0,
            'pavimentacao_asfalto_m2': 85.0,
            'pavimentacao_passeio_m2': 45.0,
        },
        'bdi': {
            'percentual': 25.0,
        },
        'hidraulica': {
            'coef_manning': 0.013,
            'v_min_ms': 0.60,
            'tau_min_pa': 1.0,
            'decl_min': 0.005,
            'liq_max_frac': 0.80,
        },
        'validacao': {
            'prof_min_m': 0.60,
            'prof_max_m': 6.0,
            'decl_max': 0.10,
            'dn_min_mm': 100,
        },
        'saidas': {
            'pasta_saida': 'saida',
            'pasta_logs': 'logs',
            'gerar_shp': True,
            'gerar_html': True,
            'cor_tema': '#1B3A6B',
            'cor_alerta': '#D94F00',
            'cor_ok': '#00695C',
        },
        'entradas': {
            'arquivo_rede': '',
            'arquivo_coordenadas': '',
            'encoding_csv': 'utf-8',
            'epsg': 31983,
        },
    }


# ══════════════════════════════════════════════════════════════════════════════
# LEITURA DE DADOS (Multi-formato)
# ══════════════════════════════════════════════════════════════════════════════

MAPA_COLUNAS = {
    'Montante':     ['montante', 'pv_montante', 'pv montante'],
    'Jusante':      ['jusante', 'pv_jusante', 'pv jusante'],
    'Extensao':     ['extensão', 'extensao', 'comprimento', 'ext.', 'length', 'ext'],
    'Diametro':     ['diâmetro', 'diametro', 'dn', 'diam.', 'diameter'],
    'Material':     ['material', 'mat', 'tipo_tubo'],
    'Declividade':  ['declividade', 'decliv.', 'slope', 'i (m/m)'],
    'Cota_Ter_M':   ['cota ter. montante', 'cota terr. montante', 'cota terreno montante', 'ct_mont'],
    'Cota_Ter_J':   ['cota ter. jusante', 'cota terr. jusante', 'cota terreno jusante', 'ct_jus'],
    'Cota_Col_M':   ['cota colet. montante', 'cota coletor montante', 'cota_fundo_montante', 'cf_mont'],
    'Cota_Col_J':   ['cota colet. jusante', 'cota coletor jusante', 'cota_fundo_jusante', 'cf_jus'],
    'Prof_Col_M':   ['prof.colet. montante', 'prof. montante', 'profundidade montante', 'profundidade', 'prof'],
    'Nome_Rua':     ['nome_rua', 'rua', 'logradouro', 'via'],
    'Coord_X':      ['coord_x', 'x', 'utm_e', 'este', 'longitude'],
    'Coord_Y':      ['coord_y', 'y', 'utm_n', 'norte', 'latitude'],
    'Vazao':        ['vazao_m3_s', 'vazao', 'vazão', 'q (l/s)'],
}


def normalizar(s: Any) -> str:
    if s is None or (isinstance(s, float) and math.isnan(s)):
        return ''
    return str(s).strip().lower().replace('  ', ' ')


def mapear_colunas(cabecalhos: List[str]) -> Dict[str, int]:
    """Mapeia colunas do cabeçalho para nomes canônicos."""
    norm = [normalizar(c) for c in cabecalhos]
    mapa = {}
    for canonico, variantes in MAPA_COLUNAS.items():
        for v in variantes:
            vn = normalizar(v)
            for i, cn in enumerate(norm):
                if vn in cn or cn in vn:
                    if canonico not in mapa:
                        mapa[canonico] = i
    return mapa


def ler_csv(caminho: str, config: dict) -> pd.DataFrame:
    """Lê arquivo CSV com detecção de encoding e delimitador."""
    log('INFO', 'Leitor', f'📂 Lendo CSV: {caminho}')
    
    encoding = config.get('entradas', {}).get('encoding_csv', 'utf-8')
    encodings = [encoding, 'utf-8', 'latin-1', 'cp1252', 'iso-8859-1']
    
    df = None
    for enc in encodings:
        try:
            # Detectar delimitador
            with open(caminho, 'r', encoding=enc) as f:
                primeira = f.readline()
            sep = ';' if ';' in primeira else ','
            
            df = pd.read_csv(caminho, sep=sep, encoding=enc, dtype=str, na_values=['', 'nan', 'NaN'])
            log('SUCCESS', 'Leitor', f'CSV lido com encoding={enc}, sep="{sep}", {len(df)} linhas')
            break
        except (UnicodeDecodeError, UnicodeError):
            continue
        except Exception as e:
            log('ERROR', 'Leitor', f'Erro CSV ({enc}): {e}')
    
    if df is None:
        raise ValueError(f'Não foi possível ler: {caminho}')
    
    return df


def ler_xlsx(caminho: str, config: dict) -> pd.DataFrame:
    """Lê XLS/XLSX com detecção de cabeçalho mesclado (Civil 3D)."""
    log('INFO', 'Leitor', f'📊 Lendo planilha: {caminho}')
    
    try:
        import openpyxl
    except ImportError:
        log('WARNING', 'Leitor', 'openpyxl não instalado — tentando engine padrão')
    
    # Ler sem cabeçalho para detectar
    df_raw = pd.read_excel(caminho, header=None, dtype=str)
    log('INFO', 'Leitor', f'{len(df_raw)} linhas × {len(df_raw.columns)} colunas')
    
    # Procurar linha com "montante"
    header_row = -1
    for i in range(min(20, len(df_raw))):
        vals = [normalizar(v) for v in df_raw.iloc[i].tolist()]
        if 'montante' in vals:
            header_row = i
            break
    
    if header_row == -1:
        log('WARNING', 'Leitor', 'Cabeçalho "montante" não encontrado — usando linha 0')
        header_row = 0
    
    # Construir cabeçalho composto (2 linhas mescladas do Civil 3D)
    if header_row > 0:
        h1 = [normalizar(v) for v in df_raw.iloc[header_row - 1].tolist()]
        h2 = [normalizar(v) for v in df_raw.iloc[header_row].tolist()]
        cabecalhos = []
        for a, b in zip(h1, h2):
            if not b or b in ('0', 'nan', 'none', a):
                cabecalhos.append(a)
            else:
                cabecalhos.append(f'{a} {b}'.strip())
    else:
        cabecalhos = [normalizar(v) for v in df_raw.iloc[header_row].tolist()]
    
    log('INFO', 'Leitor', f'Cabeçalho: {cabecalhos[:10]}')
    
    # Extrair dados
    df_data = df_raw.iloc[header_row + 1:].reset_index(drop=True)
    df_data.columns = cabecalhos + [f'col_{i}' for i in range(len(df_data.columns) - len(cabecalhos))]
    
    log('SUCCESS', 'Leitor', f'Planilha: {len(df_data)} linhas')
    return df_data


def ler_dxf(caminho: str, config: dict) -> pd.DataFrame:
    """Lê arquivo DXF usando ezdxf."""
    if not HAS_EZDXF:
        log('ERROR', 'Leitor', 'ezdxf não instalado: pip install ezdxf')
        raise ImportError('ezdxf necessário para ler DXF')
    
    log('INFO', 'Leitor', f'🗺️ Lendo DXF: {caminho}')
    
    doc = ezdxf.readfile(caminho)
    msp = doc.modelspace()
    
    # Extrair entidades
    pvs = {}  # name -> (x, y, z)
    textos = []
    linhas = []
    
    for entity in msp:
        layer = entity.dxf.layer.upper() if hasattr(entity.dxf, 'layer') else ''
        
        # Textos (nomes dos PVs)
        if entity.dxftype() in ('TEXT', 'MTEXT'):
            txt = entity.dxf.text if hasattr(entity.dxf, 'text') else str(entity.text) if hasattr(entity, 'text') else ''
            txt_upper = txt.upper()
            if any(k in txt_upper for k in ['PV', 'PE', 'PI', 'POÇO']):
                pos = entity.dxf.insert if hasattr(entity.dxf, 'insert') else (0, 0, 0)
                textos.append({'text': txt.strip(), 'x': pos[0], 'y': pos[1]})
        
        # Pontos (PVs)
        if entity.dxftype() in ('POINT', 'INSERT', 'CIRCLE'):
            is_pv = any(k in layer for k in ['PV', 'POCO', 'MANHOLE', 'NODE', 'ESGOTO'])
            if is_pv:
                pos = entity.dxf.insert if hasattr(entity.dxf, 'insert') else entity.dxf.location if hasattr(entity.dxf, 'location') else None
                if pos:
                    pvs[f'{pos[0]:.2f}_{pos[1]:.2f}'] = {'x': pos[0], 'y': pos[1], 'z': pos[2] if len(pos) > 2 else 0, 'name': ''}
        
        # Linhas (tubulações)
        if entity.dxftype() == 'LINE':
            is_tubo = any(k in layer for k in ['TUBO', 'REDE', 'PIPE', 'ESGOTO', 'SEWER', 'COLETOR'])
            if is_tubo:
                linhas.append({
                    'start': (entity.dxf.start[0], entity.dxf.start[1], entity.dxf.start[2] if len(entity.dxf.start) > 2 else 0),
                    'end': (entity.dxf.end[0], entity.dxf.end[1], entity.dxf.end[2] if len(entity.dxf.end) > 2 else 0),
                    'layer': layer,
                })
        
        if entity.dxftype() in ('LWPOLYLINE', 'POLYLINE'):
            is_tubo = any(k in layer for k in ['TUBO', 'REDE', 'PIPE', 'ESGOTO', 'SEWER', 'COLETOR'])
            if is_tubo:
                try:
                    pts = list(entity.vertices()) if hasattr(entity, 'vertices') else []
                    for i in range(len(pts) - 1):
                        p1, p2 = pts[i], pts[i + 1]
                        x1, y1 = p1[0], p1[1]
                        z1 = p1[2] if len(p1) > 2 else 0
                        x2, y2 = p2[0], p2[1]
                        z2 = p2[2] if len(p2) > 2 else 0
                        linhas.append({
                            'start': (x1, y1, z1),
                            'end': (x2, y2, z2),
                            'layer': layer,
                        })
                except:
                    pass
    
    # Associar textos a PVs
    for key, pv in pvs.items():
        min_dist = 5.0
        for txt in textos:
            d = math.sqrt((txt['x'] - pv['x'])**2 + (txt['y'] - pv['y'])**2)
            if d < min_dist:
                min_dist = d
                pv['name'] = txt['text']
    
    # Numerar PVs sem nome
    idx = 1
    for pv in pvs.values():
        if not pv['name']:
            pv['name'] = f'PV-{idx:02d}'
            idx += 1
    
    log('INFO', 'Leitor', f'DXF: {len(pvs)} PVs, {len(linhas)} segmentos de tubo')
    
    # Converter para DataFrame
    trechos = []
    for seg in linhas:
        ext = math.sqrt((seg['end'][0] - seg['start'][0])**2 + (seg['end'][1] - seg['start'][1])**2)
        if ext < 0.5:
            continue
        
        # Encontrar PV mais próximo
        def nearest_pv(px, py):
            best = ('', float('inf'))
            for pv in pvs.values():
                d = math.sqrt((pv['x'] - px)**2 + (pv['y'] - py)**2)
                if d < best[1]:
                    best = (pv['name'], d)
            return best[0] if best[1] < 10 else f'PT-{len(trechos)+1}'
        
        # Extrair DN do layer
        dn = 0.3  # default 300mm
        import re
        m = re.search(r'DN[\s_-]?(\d+)', seg['layer'], re.IGNORECASE)
        if m:
            dn = int(m.group(1)) / 1000.0
        
        trechos.append({
            'Montante': nearest_pv(seg['start'][0], seg['start'][1]),
            'Jusante': nearest_pv(seg['end'][0], seg['end'][1]),
            'Extensao': round(ext, 2),
            'Diametro': dn,
            'Material': 'PVC',
            'Cota_Ter_M': seg['start'][2],
            'Cota_Ter_J': seg['end'][2],
            'Cota_Col_M': seg['start'][2] - 1.5 if seg['start'][2] > 0 else 0,
            'Cota_Col_J': seg['end'][2] - 1.5 if seg['end'][2] > 0 else 0,
            'Coord_X': seg['start'][0],
            'Coord_Y': seg['start'][1],
        })
    
    df = pd.DataFrame(trechos)
    log('SUCCESS', 'Leitor', f'DXF → {len(df)} trechos')
    return df


def ler_landxml(caminho: str, config: dict) -> pd.DataFrame:
    """Lê arquivo LandXML (Civil 3D export)."""
    if not HAS_LXML:
        log('ERROR', 'Leitor', 'lxml não instalado: pip install lxml')
        raise ImportError('lxml necessário para ler LandXML')
    
    log('INFO', 'Leitor', f'📐 Lendo LandXML: {caminho}')
    
    tree = etree.parse(caminho)
    root = tree.getroot()
    
    # Remover namespace para facilitar
    ns = root.tag.split('}')[0] + '}' if '}' in root.tag else ''
    
    trechos = []
    
    # Buscar PipeNetworks ou Parcels
    for pipe_net in root.iter(f'{ns}PipeNetwork') if ns else root.iter('PipeNetwork'):
        for pipe in pipe_net.iter(f'{ns}Pipe') if ns else pipe_net.iter('Pipe'):
            name = pipe.get('name', '')
            start_node = pipe.get('refStart', '')
            end_node = pipe.get('refEnd', '')
            length = float(pipe.get('length', 0))
            
            # Buscar diâmetro
            dn = 0.3
            for circ in pipe.iter(f'{ns}CircPipe') if ns else pipe.iter('CircPipe'):
                dn = float(circ.get('diameter', 0.3))
            
            if length > 0:
                trechos.append({
                    'Montante': start_node or f'PV-{len(trechos)+1}',
                    'Jusante': end_node or f'PV-{len(trechos)+2}',
                    'Extensao': round(length, 2),
                    'Diametro': dn,
                    'Material': 'PVC',
                })
    
    # Buscar estruturas (PVs) para coordenadas
    estruturas = {}
    for struct in root.iter(f'{ns}Struct') if ns else root.iter('Struct'):
        name = struct.get('name', '')
        for center in struct.iter(f'{ns}Center') if ns else struct.iter('Center'):
            coords = center.text.strip().split() if center.text else []
            if len(coords) >= 2:
                estruturas[name] = {'y': float(coords[0]), 'x': float(coords[1]),
                                      'z': float(coords[2]) if len(coords) > 2 else 0}
    
    # Enriquecer trechos com coordenadas
    for t in trechos:
        if t['Montante'] in estruturas:
            s = estruturas[t['Montante']]
            t['Coord_X'] = s['x']
            t['Coord_Y'] = s['y']
            t['Cota_Ter_M'] = s['z']
    
    df = pd.DataFrame(trechos)
    log('SUCCESS', 'Leitor', f'LandXML → {len(df)} trechos')
    return df


def ler_ifc(caminho: str, config: dict) -> pd.DataFrame:
    """Lê arquivo IFC (BIM) usando ifcopenshell."""
    if not HAS_IFC:
        log('ERROR', 'Leitor', 'ifcopenshell não instalado: pip install ifcopenshell')
        raise ImportError('ifcopenshell necessário para ler IFC')
    
    log('INFO', 'Leitor', f'🏗️ Lendo IFC: {caminho}')
    
    model = ifcopenshell.open(caminho)
    
    # Buscar tubulações (IfcPipeSegment)
    pipes = model.by_type('IfcPipeSegment')
    log('INFO', 'Leitor', f'IFC: {len(pipes)} IfcPipeSegment encontrados')
    
    trechos = []
    for i, pipe in enumerate(pipes):
        name = pipe.Name or f'TUBO-{i+1}'
        
        # Extrair comprimento e diâmetro dos PropertySets
        length = 0
        diameter = 0.3
        
        for rel in pipe.IsDefinedBy:
            if hasattr(rel, 'RelatingPropertyDefinition'):
                pset = rel.RelatingPropertyDefinition
                if hasattr(pset, 'HasProperties'):
                    for prop in pset.HasProperties:
                        pname = (prop.Name or '').lower()
                        if 'length' in pname or 'comprimento' in pname:
                            length = float(prop.NominalValue.wrappedValue) if hasattr(prop, 'NominalValue') and prop.NominalValue else 0
                        if 'diameter' in pname or 'diametro' in pname:
                            diameter = float(prop.NominalValue.wrappedValue) if hasattr(prop, 'NominalValue') and prop.NominalValue else 0.3
        
        # Extrair posição
        x, y, z = 0, 0, 0
        if pipe.ObjectPlacement:
            try:
                placement = pipe.ObjectPlacement.RelativePlacement
                if hasattr(placement, 'Location'):
                    coords = placement.Location.Coordinates
                    x, y = coords[0], coords[1]
                    z = coords[2] if len(coords) > 2 else 0
            except:
                pass
        
        if length > 0:
            trechos.append({
                'Montante': f'PV-{i+1:02d}',
                'Jusante': f'PV-{i+2:02d}',
                'Extensao': round(length, 2),
                'Diametro': diameter,
                'Material': 'PVC',
                'Coord_X': x,
                'Coord_Y': y,
                'Cota_Ter_M': z,
            })
    
    df = pd.DataFrame(trechos)
    log('SUCCESS', 'Leitor', f'IFC → {len(df)} trechos')
    return df


def ler_shapefile(caminho: str, config: dict) -> pd.DataFrame:
    """Lê Shapefile de rede."""
    log('INFO', 'Leitor', f'🗺️ Lendo Shapefile: {caminho}')
    
    gdf = gpd.read_file(caminho)
    log('INFO', 'Leitor', f'SHP: {len(gdf)} features, CRS: {gdf.crs}')
    
    # Mapear colunas
    cols = list(gdf.columns)
    mapa = mapear_colunas(cols)
    
    trechos = []
    for idx, row in gdf.iterrows():
        t = {}
        for canonico, col_idx in mapa.items():
            if col_idx < len(cols):
                t[canonico] = row.iloc[col_idx]
        
        # Extrair coordenadas da geometria
        geom = row.geometry
        if geom is not None:
            if geom.geom_type == 'LineString':
                coords = list(geom.coords)
                t['Coord_X'] = coords[0][0]
                t['Coord_Y'] = coords[0][1]
                if 'Extensao' not in t or pd.isna(t.get('Extensao')):
                    t['Extensao'] = round(geom.length, 2)
            elif geom.geom_type == 'Point':
                t['Coord_X'] = geom.x
                t['Coord_Y'] = geom.y
        
        if t.get('Montante') or t.get('Extensao'):
            trechos.append(t)
    
    df = pd.DataFrame(trechos)
    log('SUCCESS', 'Leitor', f'SHP → {len(df)} trechos')
    return df


def ler_dados_entrada(config: dict) -> pd.DataFrame:
    """Roteador: detecta formato e chama o leitor apropriado."""
    arquivo = config.get('entradas', {}).get('arquivo_rede', '')
    
    if not arquivo:
        log('ERROR', 'Leitor', 'Nenhum arquivo de entrada configurado em entradas.arquivo_rede')
        raise FileNotFoundError('Configure entradas.arquivo_rede no YAML')
    
    if not os.path.exists(arquivo):
        log('ERROR', 'Leitor', f'Arquivo não encontrado: {arquivo}')
        raise FileNotFoundError(f'Arquivo não encontrado: {arquivo}')
    
    ext = Path(arquivo).suffix.lower()
    
    leitores = {
        '.csv': ler_csv,
        '.txt': ler_csv,
        '.xls': ler_xlsx,
        '.xlsx': ler_xlsx,
        '.dxf': ler_dxf,
        '.dwg': ler_dxf,  # ezdxf suporta DWG R2013+
        '.xml': ler_landxml,
        '.ifc': ler_ifc,
        '.shp': ler_shapefile,
    }
    
    leitor = leitores.get(ext)
    if leitor is None:
        log('ERROR', 'Leitor', f'Formato não suportado: {ext}')
        raise ValueError(f'Formato não suportado: {ext}')
    
    return leitor(arquivo, config)


# ══════════════════════════════════════════════════════════════════════════════
# VALIDAÇÃO
# ══════════════════════════════════════════════════════════════════════════════

def validar_dados(df: pd.DataFrame, config: dict) -> pd.DataFrame:
    """Valida dados e adiciona coluna de alertas."""
    log('INFO', 'Validação', f'Validando {len(df)} trechos...')
    
    v = config.get('validacao', {})
    prof_min = v.get('prof_min_m', 0.6)
    prof_max = v.get('prof_max_m', 6.0)
    decl_max = v.get('decl_max', 0.10)
    dn_min = v.get('dn_min_mm', 100) / 1000.0
    
    alertas = []
    status_list = []
    
    for idx, row in df.iterrows():
        msgs = []
        
        # Auto-calcular campos
        if 'Prof_Col_M' not in df.columns:
            df.loc[idx, 'Prof_Col_M'] = 0
        
        prof = pd.to_numeric(row.get('Prof_Col_M', 0), errors='coerce') or 0
        cota_ter_m = pd.to_numeric(row.get('Cota_Ter_M', 0), errors='coerce') or 0
        cota_col_m = pd.to_numeric(row.get('Cota_Col_M', 0), errors='coerce') or 0
        
        if prof == 0 and cota_ter_m > 0 and cota_col_m > 0:
            prof = cota_ter_m - cota_col_m
            df.loc[idx, 'Prof_Col_M'] = prof
        
        ext = pd.to_numeric(row.get('Extensao', 0), errors='coerce') or 0
        dn = pd.to_numeric(row.get('Diametro', 0), errors='coerce') or 0
        decl = pd.to_numeric(row.get('Declividade', 0), errors='coerce') or 0
        
        # Auto-calcular declividade
        cota_col_j = pd.to_numeric(row.get('Cota_Col_J', 0), errors='coerce') or 0
        if decl == 0 and ext > 0 and cota_col_m > 0 and cota_col_j > 0:
            decl = abs(cota_col_m - cota_col_j) / ext
            df.loc[idx, 'Declividade'] = decl
        
        # Validações
        mont = row.get('Montante', f'T{idx+1}')
        
        if prof > 0 and prof < prof_min:
            msgs.append(f'{mont}: Prof {prof:.2f}m < mín {prof_min}m')
        if prof > prof_max:
            msgs.append(f'{mont}: Prof {prof:.2f}m > máx {prof_max}m')
        if decl > decl_max:
            msgs.append(f'{mont}: Decl {decl:.4f} > máx {decl_max}')
        if dn > 0 and dn < dn_min:
            msgs.append(f'{mont}: DN {dn*1000:.0f}mm < mín {dn_min*1000:.0f}mm')
        if ext <= 0:
            msgs.append(f'{mont}: Extensão inválida: {ext}m')
        
        alertas.append('; '.join(msgs) if msgs else '')
        
        has_error = any('inválida' in m.lower() for m in msgs)
        status_list.append('erro' if has_error else ('alerta' if msgs else 'ok'))
    
    df['_alertas'] = alertas
    df['_status'] = status_list
    
    n_ok = status_list.count('ok')
    n_alerta = status_list.count('alerta')
    n_erro = status_list.count('erro')
    
    log('SUCCESS', 'Validação', f'✓ {n_ok} OK | ⚠ {n_alerta} alertas | ❌ {n_erro} erros')
    
    return df


# ══════════════════════════════════════════════════════════════════════════════
# CÁLCULOS DE ENGENHARIA
# ══════════════════════════════════════════════════════════════════════════════

def to_float(val, default=0.0) -> float:
    try:
        if isinstance(val, str):
            val = val.replace(',', '.')
        return float(val)
    except (ValueError, TypeError):
        return default


def calcular_quantitativos(df: pd.DataFrame, config: dict) -> pd.DataFrame:
    """Calcula volumes, custos, prazos para cada trecho."""
    log('INFO', 'Cálculo', f'Calculando quantitativos para {len(df)} trechos...')
    
    vala = config.get('vala', {})
    pav = config.get('pavimentacao', {})
    prod = config.get('produtividades', {})
    custos = config.get('custos_unitarios', {})
    bdi_perc = config.get('bdi', {}).get('percentual', 25.0)
    bdi_fator = 1 + bdi_perc / 100.0
    
    largura = vala.get('largura_minima', 0.8) + 2 * vala.get('folga_lateral', 0.15)
    talude = vala.get('talude', 0.0)
    esp_lastro = vala.get('lastro_areia', 0.10)
    esp_envoltorio = vala.get('envoltorio_areia', 0.30)
    fator_emp = vala.get('fator_empolamento', 1.30)
    
    # Arrays para resultados
    results = {
        'vol_escavacao': [], 'vol_lastro': [], 'vol_envoltorio': [],
        'vol_reaterro': [], 'vol_excedente': [],
        'area_asfalto': [], 'area_passeio': [], 'area_terra': [],
        'custo_escavacao': [], 'custo_lastro': [], 'custo_envoltorio': [],
        'custo_reaterro': [], 'custo_assentamento': [],
        'custo_pav_asfalto': [], 'custo_pav_passeio': [],
        'custo_total': [], 'custo_total_bdi': [],
        'dias_escavacao': [], 'dias_assentamento': [], 'dias_pavimentacao': [],
        'dias_total': [],
    }
    
    for idx, row in df.iterrows():
        ext = to_float(row.get('Extensao', 0))
        prof = to_float(row.get('Prof_Col_M', 0))
        dn = to_float(row.get('Diametro', 0.3))
        
        # Volumes
        larg_media = largura + 2 * talude * prof
        vol_esc = larg_media * prof * ext
        vol_lastro = largura * esp_lastro * ext
        vol_env = math.pi * ((dn/2 + esp_envoltorio)**2 - (dn/2)**2) * ext
        vol_reat = vol_esc - vol_lastro - vol_env
        vol_exc = (vol_esc * fator_emp) - vol_reat
        
        results['vol_escavacao'].append(round(vol_esc, 2))
        results['vol_lastro'].append(round(vol_lastro, 2))
        results['vol_envoltorio'].append(round(vol_env, 2))
        results['vol_reaterro'].append(round(max(vol_reat, 0), 2))
        results['vol_excedente'].append(round(max(vol_exc, 0), 2))
        
        # Áreas pavimentação
        area_total = ext * largura
        a_asf = area_total * pav.get('perc_asfalto', 0.55)
        a_pas = area_total * pav.get('perc_passeio', 0.30)
        a_ter = area_total * pav.get('perc_terra', 0.15)
        
        results['area_asfalto'].append(round(a_asf, 2))
        results['area_passeio'].append(round(a_pas, 2))
        results['area_terra'].append(round(a_ter, 2))
        
        # Custos
        c = custos
        c_esc = vol_esc * c.get('escavacao_m3', 50)
        c_las = vol_lastro * c.get('lastro_m3', 95)
        c_env = vol_env * c.get('envoltorio_m3', 95)
        c_reat = max(vol_reat, 0) * c.get('reaterro_m3', 35)
        c_assen = ext * c.get('assentamento_m', 206)
        c_pav_a = a_asf * c.get('pavimentacao_asfalto_m2', 85)
        c_pav_p = a_pas * c.get('pavimentacao_passeio_m2', 45)
        c_total = c_esc + c_las + c_env + c_reat + c_assen + c_pav_a + c_pav_p
        c_total_bdi = c_total * bdi_fator
        
        results['custo_escavacao'].append(round(c_esc, 2))
        results['custo_lastro'].append(round(c_las, 2))
        results['custo_envoltorio'].append(round(c_env, 2))
        results['custo_reaterro'].append(round(c_reat, 2))
        results['custo_assentamento'].append(round(c_assen, 2))
        results['custo_pav_asfalto'].append(round(c_pav_a, 2))
        results['custo_pav_passeio'].append(round(c_pav_p, 2))
        results['custo_total'].append(round(c_total, 2))
        results['custo_total_bdi'].append(round(c_total_bdi, 2))
        
        # Prazos
        d_esc = vol_esc / prod.get('escavacao_m3_dia', 80) if vol_esc > 0 else 0
        d_ass = ext / prod.get('assentamento_m_dia', 80) if ext > 0 else 0
        d_pav = area_total / prod.get('revestimento_m2_dia', 150) if area_total > 0 else 0
        d_total = d_esc + d_ass + d_pav
        
        results['dias_escavacao'].append(round(d_esc, 1))
        results['dias_assentamento'].append(round(d_ass, 1))
        results['dias_pavimentacao'].append(round(d_pav, 1))
        results['dias_total'].append(round(d_total, 1))
    
    # Adicionar colunas
    for key, vals in results.items():
        df[key] = vals
    
    # Resumo
    total_ext = sum(to_float(v) for v in df['Extensao'])
    total_custo_bdi = sum(results['custo_total_bdi'])
    total_dias = sum(results['dias_total'])
    
    log('SUCCESS', 'Cálculo', f'✅ Extensão: {total_ext:.0f}m | Custo BDI: R$ {total_custo_bdi:,.2f} | Prazo: {total_dias:.0f} dias')
    
    return df


# ══════════════════════════════════════════════════════════════════════════════
# GERAÇÃO DE SHAPEFILE
# ══════════════════════════════════════════════════════════════════════════════

def gerar_shapefile(df: pd.DataFrame, config: dict) -> Optional[str]:
    """Gera Shapefile com pontos (PVs) e linhas (trechos)."""
    if not config.get('saidas', {}).get('gerar_shp', True):
        log('INFO', 'SHP', 'Geração de SHP desativada na config')
        return None
    
    log('INFO', 'SHP', 'Gerando Shapefile...')
    
    pasta = Path(config.get('saidas', {}).get('pasta_saida', 'saida'))
    pasta.mkdir(exist_ok=True)
    epsg = config.get('entradas', {}).get('epsg', 31983)
    
    # Filtrar trechos com coordenadas
    df_geo = df.copy()
    df_geo['Coord_X'] = pd.to_numeric(df_geo.get('Coord_X', 0), errors='coerce').fillna(0)
    df_geo['Coord_Y'] = pd.to_numeric(df_geo.get('Coord_Y', 0), errors='coerce').fillna(0)
    df_geo = df_geo[(df_geo['Coord_X'] != 0) & (df_geo['Coord_Y'] != 0)]
    
    if len(df_geo) == 0:
        log('WARNING', 'SHP', 'Sem coordenadas — SHP não gerado')
        return None
    
    # Pontos (PVs)
    geometry_pts = [Point(row['Coord_X'], row['Coord_Y']) for _, row in df_geo.iterrows()]
    
    # Selecionar colunas úteis (máx 10 chars para DBF)
    cols_shp = {}
    col_map = {
        'Montante': 'MONTANTE', 'Jusante': 'JUSANTE', 'Extensao': 'EXTENSAO',
        'Diametro': 'DIAMETRO', 'Material': 'MATERIAL', 'Prof_Col_M': 'PROF_M',
        'Declividade': 'DECLIV', 'vol_escavacao': 'VOL_ESC', 'vol_reaterro': 'VOL_REAT',
        'custo_total_bdi': 'CUSTO_BDI', 'dias_total': 'DIAS', '_status': 'STATUS',
        'Nome_Rua': 'RUA',
    }
    
    for orig, shp_name in col_map.items():
        if orig in df_geo.columns:
            cols_shp[shp_name] = df_geo[orig].tolist()
    
    gdf_pts = gpd.GeoDataFrame(cols_shp, geometry=geometry_pts, crs=f'EPSG:{epsg}')
    
    caminho_shp = str(pasta / 'saida_rede_pontos.shp')
    gdf_pts.to_file(caminho_shp, driver='ESRI Shapefile', encoding='utf-8')
    log('SUCCESS', 'SHP', f'✓ Pontos: {caminho_shp} ({len(gdf_pts)} features)')
    
    # Linhas (trechos) — se houver pares de coordenadas
    # Criar mapa de coordenadas por PV
    pv_coords = {}
    for _, row in df_geo.iterrows():
        mont = str(row.get('Montante', ''))
        jus = str(row.get('Jusante', ''))
        x = row['Coord_X']
        y = row['Coord_Y']
        if mont and x != 0:
            pv_coords[mont] = (x, y)
    
    linhas = []
    linhas_data = []
    for _, row in df_geo.iterrows():
        mont = str(row.get('Montante', ''))
        jus = str(row.get('Jusante', ''))
        if mont in pv_coords and jus in pv_coords:
            line = LineString([pv_coords[mont], pv_coords[jus]])
            linhas.append(line)
            linhas_data.append({k: v[_] if isinstance(v, list) else v for k, v in cols_shp.items()} if cols_shp else {})
    
    if linhas:
        # Reconstruir dados para linhas
        line_cols = {}
        for orig, shp_name in col_map.items():
            if orig in df_geo.columns:
                vals = df_geo[orig].tolist()
                # Só incluir se tiver mesma quantidade
                valid_vals = []
                for i, (_, row) in enumerate(df_geo.iterrows()):
                    mont = str(row.get('Montante', ''))
                    jus = str(row.get('Jusante', ''))
                    if mont in pv_coords and jus in pv_coords:
                        valid_vals.append(vals[i] if i < len(vals) else '')
                if len(valid_vals) == len(linhas):
                    line_cols[shp_name] = valid_vals
        
        gdf_lines = gpd.GeoDataFrame(line_cols, geometry=linhas, crs=f'EPSG:{epsg}')
        caminho_linhas = str(pasta / 'saida_rede_linhas.shp')
        gdf_lines.to_file(caminho_linhas, driver='ESRI Shapefile', encoding='utf-8')
        log('SUCCESS', 'SHP', f'✓ Linhas: {caminho_linhas} ({len(gdf_lines)} features)')
    
    return caminho_shp


# ══════════════════════════════════════════════════════════════════════════════
# GERAÇÃO DO HTML DASHBOARD
# ══════════════════════════════════════════════════════════════════════════════

def gerar_grafico_volumes(df: pd.DataFrame) -> str:
    """Gráfico de barras empilhadas: volumes por trecho."""
    labels = [f"{row.get('Montante','')}-{row.get('Jusante','')}" for _, row in df.iterrows()]
    
    fig = go.Figure()
    fig.add_trace(go.Bar(name='Escavação', x=labels, y=df.get('vol_escavacao', []), marker_color='#4472C4'))
    fig.add_trace(go.Bar(name='Lastro', x=labels, y=df.get('vol_lastro', []), marker_color='#ED7D31'))
    fig.add_trace(go.Bar(name='Envoltório', x=labels, y=df.get('vol_envoltorio', []), marker_color='#A9D18E'))
    fig.add_trace(go.Bar(name='Reaterro', x=labels, y=df.get('vol_reaterro', []), marker_color='#FFC000'))
    
    fig.update_layout(
        title='Volumes por Trecho (m³)',
        barmode='stack',
        template='plotly_white',
        height=400,
        font=dict(family='JetBrains Mono, monospace', size=10),
    )
    return pyo.plot(fig, output_type='div', include_plotlyjs=True)


def gerar_grafico_custos(df: pd.DataFrame) -> str:
    """Gráfico de pizza: composição de custos."""
    categorias = ['custo_escavacao', 'custo_lastro', 'custo_envoltorio', 'custo_reaterro',
                   'custo_assentamento', 'custo_pav_asfalto', 'custo_pav_passeio']
    nomes = ['Escavação', 'Lastro', 'Envoltório', 'Reaterro', 'Assentamento', 'Pav. Asfalto', 'Pav. Passeio']
    valores = [df[c].sum() if c in df.columns else 0 for c in categorias]
    
    fig = go.Figure(data=[go.Pie(
        labels=nomes, values=valores,
        hole=0.4,
        marker=dict(colors=['#4472C4', '#ED7D31', '#A9D18E', '#FFC000', '#5B9BD5', '#70AD47', '#264478']),
    )])
    fig.update_layout(
        title='Composição de Custos',
        template='plotly_white',
        height=400,
        font=dict(family='JetBrains Mono, monospace', size=10),
    )
    return pyo.plot(fig, output_type='div', include_plotlyjs=False)


def gerar_grafico_prazos(df: pd.DataFrame) -> str:
    """Gráfico Gantt simplificado."""
    labels = [f"{row.get('Montante','')}-{row.get('Jusante','')}" for _, row in df.iterrows()]
    
    fig = go.Figure()
    fig.add_trace(go.Bar(name='Escavação', y=labels, x=df.get('dias_escavacao', []), orientation='h', marker_color='#4472C4'))
    fig.add_trace(go.Bar(name='Assentamento', y=labels, x=df.get('dias_assentamento', []), orientation='h', marker_color='#ED7D31'))
    fig.add_trace(go.Bar(name='Pavimentação', y=labels, x=df.get('dias_pavimentacao', []), orientation='h', marker_color='#A9D18E'))
    
    fig.update_layout(
        title='Cronograma por Trecho (dias)',
        barmode='stack',
        template='plotly_white',
        height=max(300, len(df) * 30),
        font=dict(family='JetBrains Mono, monospace', size=10),
    )
    return pyo.plot(fig, output_type='div', include_plotlyjs=False)


def gerar_mapa(df: pd.DataFrame, config: dict) -> str:
    """Gera mapa interativo com Folium."""
    df_map = df.copy()
    df_map['Coord_X'] = pd.to_numeric(df_map.get('Coord_X', 0), errors='coerce').fillna(0)
    df_map['Coord_Y'] = pd.to_numeric(df_map.get('Coord_Y', 0), errors='coerce').fillna(0)
    df_map = df_map[(df_map['Coord_X'] != 0) & (df_map['Coord_Y'] != 0)]
    
    if len(df_map) == 0:
        return '<div class="alert">⚠️ Sem coordenadas para exibir no mapa. Importe arquivo de coordenadas.</div>'
    
    # Detectar se é UTM ou lat/lon
    avg_x = df_map['Coord_X'].mean()
    is_utm = avg_x > 180  # UTM tem valores > 180
    
    if is_utm:
        # Converter UTM → lat/lon aproximado (zona 23S como padrão)
        try:
            from pyproj import Transformer
            epsg = config.get('entradas', {}).get('epsg', 31983)
            transformer = Transformer.from_crs(f'EPSG:{epsg}', 'EPSG:4326', always_xy=True)
            lats, lons = [], []
            for _, row in df_map.iterrows():
                lon, lat = transformer.transform(row['Coord_X'], row['Coord_Y'])
                lats.append(lat)
                lons.append(lon)
            df_map['_lat'] = lats
            df_map['_lon'] = lons
        except ImportError:
            log('WARNING', 'Mapa', 'pyproj não instalado — coordenadas UTM não convertidas')
            # Fallback: usar como se fossem lat/lon (não ideal)
            df_map['_lat'] = df_map['Coord_Y']
            df_map['_lon'] = df_map['Coord_X']
    else:
        df_map['_lat'] = df_map['Coord_Y']
        df_map['_lon'] = df_map['Coord_X']
    
    center_lat = df_map['_lat'].mean()
    center_lon = df_map['_lon'].mean()
    
    m = folium.Map(location=[center_lat, center_lon], zoom_start=15, tiles='OpenStreetMap')
    
    # Cores por status
    cor_status = {'ok': 'green', 'alerta': 'orange', 'erro': 'red'}
    
    cluster = MarkerCluster(name='PVs').add_to(m)
    
    for _, row in df_map.iterrows():
        status = row.get('_status', 'ok')
        cor = cor_status.get(status, 'blue')
        
        popup_html = f"""
        <b>{row.get('Montante', '')} → {row.get('Jusante', '')}</b><br>
        Extensão: {row.get('Extensao', 0)}m<br>
        DN: {to_float(row.get('Diametro', 0))*1000:.0f}mm<br>
        Prof: {to_float(row.get('Prof_Col_M', 0)):.2f}m<br>
        Custo BDI: R$ {to_float(row.get('custo_total_bdi', 0)):,.2f}<br>
        Status: {status}
        """
        
        folium.CircleMarker(
            location=[row['_lat'], row['_lon']],
            radius=8,
            color=cor,
            fill=True,
            fill_opacity=0.7,
            popup=folium.Popup(popup_html, max_width=300),
            tooltip=row.get('Montante', ''),
        ).add_to(cluster)
    
    # Linhas entre PVs
    pv_coords = {}
    for _, row in df_map.iterrows():
        mont = str(row.get('Montante', ''))
        pv_coords[mont] = (row['_lat'], row['_lon'])
    
    for _, row in df_map.iterrows():
        mont = str(row.get('Montante', ''))
        jus = str(row.get('Jusante', ''))
        if mont in pv_coords and jus in pv_coords:
            status = row.get('_status', 'ok')
            cor = cor_status.get(status, 'blue')
            folium.PolyLine(
                [pv_coords[mont], pv_coords[jus]],
                color=cor, weight=3, opacity=0.8,
                tooltip=f'{mont} → {jus} | {row.get("Extensao", 0)}m',
            ).add_to(m)
    
    folium.LayerControl().add_to(m)
    
    return m._repr_html_()


def gerar_html_dashboard(df: pd.DataFrame, config: dict) -> str:
    """Gera HTML auto-contido com tabelas, gráficos, mapa e logs."""
    log('INFO', 'HTML', 'Gerando dashboard HTML...')
    
    pasta = Path(config.get('saidas', {}).get('pasta_saida', 'saida'))
    pasta.mkdir(exist_ok=True)
    
    projeto = config.get('projeto', {})
    cor_tema = config.get('saidas', {}).get('cor_tema', '#1B3A6B')
    
    # Resumo
    total_ext = sum(to_float(v) for v in df.get('Extensao', []))
    total_custo = sum(to_float(v) for v in df.get('custo_total_bdi', []))
    total_dias = sum(to_float(v) for v in df.get('dias_total', []))
    total_esc = sum(to_float(v) for v in df.get('vol_escavacao', []))
    n_ok = len(df[df.get('_status', 'ok') == 'ok']) if '_status' in df.columns else len(df)
    n_alerta = len(df[df['_status'] == 'alerta']) if '_status' in df.columns else 0
    n_erro = len(df[df['_status'] == 'erro']) if '_status' in df.columns else 0
    
    # Gerar componentes
    log('INFO', 'HTML', 'Gerando gráficos Plotly...')
    grafico_vol = gerar_grafico_volumes(df)
    grafico_custos = gerar_grafico_custos(df)
    grafico_prazos = gerar_grafico_prazos(df)
    
    log('INFO', 'HTML', 'Gerando mapa Folium...')
    mapa_html = gerar_mapa(df, config)
    
    # Tabela HTML
    log('INFO', 'HTML', 'Gerando tabelas...')
    cols_display = [c for c in df.columns if not c.startswith('_')]
    tabela_html = df[cols_display].to_html(
        classes='data-table', index=False, border=0,
        float_format=lambda x: f'{x:,.2f}' if isinstance(x, (int, float)) else str(x),
    )
    
    # Logs HTML
    logs_html = '\n'.join([
        f'<div class="log-{e["level"].lower()}">'
        f'<span class="log-time">{e["timestamp"]}</span> '
        f'<span class="log-level">{e["level"]}</span> '
        f'<span class="log-module">[{e["module"]}]</span> '
        f'{e["message"]}</div>'
        for e in LOG_ENTRIES
    ])
    
    # Código fonte (este arquivo)
    try:
        with open(__file__, 'r', encoding='utf-8') as f:
            codigo_fonte = f.read()
    except:
        codigo_fonte = '# Código fonte não disponível'
    
    # HTML final
    html = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{projeto.get('nome', 'Sistema Engenharia SABESP')} — Dashboard</title>
    <style>
        * {{ margin: 0; padding: 0; box-sizing: border-box; }}
        body {{ font-family: 'JetBrains Mono', 'Consolas', monospace; background: #f8f9fa; color: #1a1a2e; }}
        
        .header {{
            background: linear-gradient(135deg, {cor_tema}, {cor_tema}dd);
            color: white; padding: 2rem; text-align: center;
        }}
        .header h1 {{ font-size: 1.5rem; text-transform: uppercase; letter-spacing: 0.15em; }}
        .header p {{ opacity: 0.8; font-size: 0.75rem; margin-top: 0.5rem; }}
        
        .container {{ max-width: 1400px; margin: 0 auto; padding: 1.5rem; }}
        
        .summary-grid {{
            display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 1rem; margin: 1.5rem 0;
        }}
        .summary-card {{
            background: white; border: 1px solid #e0e0e0; padding: 1.2rem;
            text-align: center;
        }}
        .summary-card .value {{ font-size: 1.5rem; font-weight: 700; color: {cor_tema}; }}
        .summary-card .label {{ font-size: 0.65rem; text-transform: uppercase; color: #666; margin-top: 0.3rem; letter-spacing: 0.1em; }}
        
        .section {{ margin: 2rem 0; }}
        .section h2 {{
            font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.15em;
            color: {cor_tema}; border-bottom: 2px solid {cor_tema}; padding-bottom: 0.5rem;
            margin-bottom: 1rem;
        }}
        
        .tabs {{ display: flex; gap: 0; border-bottom: 2px solid #e0e0e0; }}
        .tab {{
            padding: 0.6rem 1.2rem; cursor: pointer; font-size: 0.7rem;
            text-transform: uppercase; letter-spacing: 0.1em; border: none;
            background: transparent; color: #666; font-family: inherit;
        }}
        .tab.active {{ color: {cor_tema}; border-bottom: 2px solid {cor_tema}; margin-bottom: -2px; }}
        .tab-content {{ display: none; padding: 1rem 0; }}
        .tab-content.active {{ display: block; }}
        
        .data-table {{
            width: 100%; border-collapse: collapse; font-size: 0.7rem;
            background: white; border: 1px solid #e0e0e0;
        }}
        .data-table th {{
            background: {cor_tema}; color: white; padding: 0.6rem 0.8rem;
            text-align: left; font-size: 0.65rem; text-transform: uppercase;
            letter-spacing: 0.05em; position: sticky; top: 0;
        }}
        .data-table td {{ padding: 0.4rem 0.8rem; border-bottom: 1px solid #f0f0f0; }}
        .data-table tr:hover {{ background: #f5f8ff; }}
        
        .table-wrapper {{ max-height: 500px; overflow: auto; border: 1px solid #e0e0e0; }}
        
        .chart-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }}
        @media (max-width: 768px) {{ .chart-grid {{ grid-template-columns: 1fr; }} }}
        
        .map-container {{ height: 500px; border: 1px solid #e0e0e0; overflow: hidden; }}
        .map-container iframe {{ width: 100%; height: 100%; border: none; }}
        
        .logs-container {{
            background: #1a1a2e; color: #e0e0e0; padding: 1rem;
            max-height: 400px; overflow: auto; font-size: 0.65rem;
        }}
        .log-info {{ color: #64b5f6; }}
        .log-success {{ color: #81c784; }}
        .log-warning {{ color: #ffb74d; }}
        .log-error {{ color: #e57373; }}
        .log-debug {{ color: #90a4ae; }}
        .log-time {{ color: #78909c; }}
        .log-level {{ font-weight: bold; min-width: 60px; display: inline-block; }}
        .log-module {{ color: #b39ddb; }}
        
        details {{ margin: 0.5rem 0; }}
        summary {{
            cursor: pointer; font-size: 0.75rem; font-weight: 600;
            text-transform: uppercase; letter-spacing: 0.1em; color: {cor_tema};
        }}
        
        pre {{ background: #1a1a2e; color: #e0e0e0; padding: 1rem; overflow: auto; font-size: 0.6rem; max-height: 600px; }}
        
        .alert {{ background: #fff3e0; border-left: 4px solid #ff9800; padding: 1rem; font-size: 0.75rem; }}
        
        .footer {{
            text-align: center; padding: 2rem; color: #999;
            font-size: 0.6rem; border-top: 1px solid #e0e0e0; margin-top: 3rem;
        }}
    </style>
</head>
<body>
    <div class="header">
        <h1>🔧 {projeto.get('nome', 'Sistema Engenharia SABESP')}</h1>
        <p>{projeto.get('contrato', '')} | {projeto.get('cidade', '')}/{projeto.get('estado', '')} | {projeto.get('engenheiro', '')} | {datetime.now().strftime('%d/%m/%Y %H:%M')}</p>
    </div>

    <div class="container">
        <!-- Resumo -->
        <div class="summary-grid">
            <div class="summary-card">
                <div class="value">{len(df)}</div>
                <div class="label">Trechos</div>
            </div>
            <div class="summary-card">
                <div class="value">{total_ext:,.0f}m</div>
                <div class="label">Extensão Total</div>
            </div>
            <div class="summary-card">
                <div class="value">{total_esc:,.0f}m³</div>
                <div class="label">Volume Escavação</div>
            </div>
            <div class="summary-card">
                <div class="value">R$ {total_custo:,.2f}</div>
                <div class="label">Custo Total (BDI)</div>
            </div>
            <div class="summary-card">
                <div class="value">{total_dias:,.0f}</div>
                <div class="label">Dias Totais</div>
            </div>
            <div class="summary-card">
                <div class="value" style="color: green">{n_ok}</div>
                <div class="label">OK</div>
            </div>
            <div class="summary-card">
                <div class="value" style="color: orange">{n_alerta}</div>
                <div class="label">Alertas</div>
            </div>
            <div class="summary-card">
                <div class="value" style="color: red">{n_erro}</div>
                <div class="label">Erros</div>
            </div>
        </div>

        <!-- Tabela de Dados -->
        <div class="section">
            <h2>📋 Dados e Quantitativos</h2>
            <div class="table-wrapper">
                {tabela_html}
            </div>
        </div>

        <!-- Gráficos -->
        <div class="section">
            <h2>📊 Gráficos Interativos</h2>
            <div class="chart-grid">
                <div>{grafico_vol}</div>
                <div>{grafico_custos}</div>
            </div>
            <div style="margin-top: 1.5rem;">
                {grafico_prazos}
            </div>
        </div>

        <!-- Mapa -->
        <div class="section">
            <h2>🗺️ Mapa Interativo</h2>
            <div class="map-container">
                {mapa_html}
            </div>
        </div>

        <!-- Logs -->
        <div class="section">
            <h2>📝 Logs de Processamento</h2>
            <div class="logs-container">
                {logs_html}
            </div>
        </div>

        <!-- Código Fonte (backup) -->
        <div class="section">
            <details>
                <summary>🐍 Código Fonte (Backup / Auditoria)</summary>
                <pre><code>{codigo_fonte.replace('<', '&lt;').replace('>', '&gt;')}</code></pre>
            </details>
        </div>
    </div>

    <div class="footer">
        Sistema de Engenharia SABESP v{projeto.get('versao', '6.0')} | Gerado em {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}
        <br>Python + Pandas + Plotly + Folium + GeoPandas | Inspirado no HydroNetwork
    </div>

    <script>
        // Tabs
        document.querySelectorAll('.tab').forEach(tab => {{
            tab.addEventListener('click', () => {{
                const group = tab.closest('.tabs-container');
                group.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
                group.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById(tab.dataset.target).classList.add('active');
            }});
        }});
    </script>
</body>
</html>"""
    
    caminho_html = str(pasta / 'saida_dashboard.html')
    with open(caminho_html, 'w', encoding='utf-8') as f:
        f.write(html)
    
    log('SUCCESS', 'HTML', f'✓ Dashboard: {caminho_html}')
    return caminho_html


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════

def main():
    """Pipeline principal."""
    print("=" * 70)
    print("  SISTEMA DE ENGENHARIA SABESP — Python + HTML Dashboard v6.0")
    print("=" * 70)
    
    # 1. Configuração
    config_path = sys.argv[1] if len(sys.argv) > 1 else 'config_projeto.yaml'
    config = carregar_config(config_path)
    logger = setup_logging(config)
    
    log('INFO', 'Main', '🚀 Iniciando pipeline de processamento...')
    
    try:
        # 2. Leitura
        df = ler_dados_entrada(config)
        log('INFO', 'Main', f'Dados carregados: {len(df)} registros, {len(df.columns)} colunas')
        
        # 3. Validação
        df = validar_dados(df, config)
        
        # 4. Cálculos
        df = calcular_quantitativos(df, config)
        
        # 5. Shapefile
        shp_path = gerar_shapefile(df, config)
        
        # 6. HTML Dashboard
        html_path = gerar_html_dashboard(df, config)
        
        # Resumo final
        print("\n" + "=" * 70)
        log('SUCCESS', 'Main', '🎉 PROCESSAMENTO CONCLUÍDO!')
        log('SUCCESS', 'Main', f'   📊 Dashboard: {html_path}')
        if shp_path:
            log('SUCCESS', 'Main', f'   🗺️  Shapefile: {shp_path}')
        log('SUCCESS', 'Main', f'   📝 Logs: logs/processamento.log')
        print("=" * 70)
        
    except Exception as e:
        log('ERROR', 'Main', f'❌ Falha no pipeline: {e}')
        log('ERROR', 'Main', traceback.format_exc())
        sys.exit(1)


if __name__ == '__main__':
    main()
