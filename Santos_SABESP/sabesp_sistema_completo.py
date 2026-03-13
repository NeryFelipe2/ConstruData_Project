#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
sabesp_sistema_completo.py
Sistema completo de análise e planejamento de redes de água e esgoto
SABESP Santos SP — SE LIGA NA REDE
Módulos: dados, mapa de calor, análise hidráulica, grafo de rede, planilha Excel
"""

import sqlite3, struct, math, os, csv, datetime, logging
from pathlib import Path
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import matplotlib.colors as mcolors
from matplotlib.patches import Polygon as MplPolygon
from matplotlib.collections import PatchCollection
import matplotlib.cm as cm
from scipy.spatial import Voronoi, ConvexHull
from scipy.interpolate import griddata
from scipy.ndimage import gaussian_filter
import networkx as nx
from openpyxl import Workbook
from openpyxl.styles import (Font, PatternFill, Alignment, Border, Side,
                               GradientFill)
from openpyxl.utils import get_column_letter
from openpyxl.chart import BarChart, Reference
from openpyxl.chart.series import SeriesLabel
import warnings
warnings.filterwarnings('ignore')

logging.basicConfig(level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("sabesp_completo")

# ─── CONFIGURAÇÃO ────────────────────────────────────────────────────────────
GPKG_PATH = r"C:/Users/felip/Documents/Santos_SABESP/ox_nucleos.gpkg"
OUTPUT_DIR = r"C:/Users/felip/Documents/Santos_SABESP/output_sistema"

PREMISSAS = {
    "m_por_lig": 6.0, "prod_m_dia": 6.0,
    "larg_vala": 0.75, "prof_vala": 1.75, "fator_pv": 16.0,
    "pct_cim": 0.87, "pct_cbuq": 0.13, "du_mes": 22,
    "tubo_dn200": 200.12, "escav_m3": 30.78, "reat_m3": 19.98,
    "pv_un": 3078.00, "ramal_ag": 650.00, "ramal_es": 850.00,
    "caixa_insp": 1854.00, "pavim_cim_m2": 89.00, "pavim_cbuq_m2": 156.00,
    "mobiliz": 5000.00, "bdi": 0.25,
    "per_capita": 200.0, "k1": 1.2, "k2": 1.5,
    "perdas_pct": 0.30, "vida_util": 25, "tx_crescimento": 0.015,
    "press_min_mca": 10.0, "press_max_mca": 50.0,
    "vel_min_ag": 0.6, "vel_max_ag": 3.0,
    "vel_min_es": 0.65, "vel_max_es": 5.0,
    "prof_min": 1.2, "prof_max": 6.0,
    "dt_inicio": datetime.date(2026, 3, 16),
}

CORES_URGENCIA = {
    "Critico": "#D50000",
    "Alto":    "#FF6D00",
    "Medio":   "#FFD600",
    "Baixo":   "#00C853",
    "Sem dados": "#AAAAAA",
}

# ─── MÓDULO 1: LEITURA DE DADOS ───────────────────────────────────────────────

def decode_point_gpkg(geom_bytes):
    flags = geom_bytes[3]
    env_sizes = [0, 32, 48, 48, 64]
    header_size = 8 + env_sizes[(flags >> 1) & 0x07]
    wkb = geom_bytes[header_size:]
    fmt = '<' if wkb[0] == 1 else '>'
    x = struct.unpack_from(fmt + 'd', wkb, 5)[0]
    y = struct.unpack_from(fmt + 'd', wkb, 13)[0]
    return x, y


# Bounding box de Santos — filtra rings com coordenadas lixo
_UTM_XMIN, _UTM_XMAX = 350000, 385000
_UTM_YMIN, _UTM_YMAX = 7340000, 7365000

def _ring_valido(ring):
    return (len(ring) >= 3 and
            all(_UTM_XMIN < p[0] < _UTM_XMAX and
                _UTM_YMIN < p[1] < _UTM_YMAX for p in ring))

def decode_multipolygon_gpkg(geom_bytes):
    flags = geom_bytes[3]
    env_sizes = [0, 32, 48, 48, 64]
    header_size = 8 + env_sizes[(flags >> 1) & 0x07]
    wkb = geom_bytes[header_size:]
    bo = wkb[0]
    fmt = '<' if bo == 1 else '>'
    geom_type = struct.unpack_from(fmt + 'I', wkb, 1)[0]

    def parse_poly(wkb, offset):
        n_rings = struct.unpack_from(fmt + 'I', wkb, offset)[0]; offset += 4
        rings = []
        for _ in range(n_rings):
            n_pts = struct.unpack_from(fmt + 'I', wkb, offset)[0]; offset += 4
            ring = []
            for _ in range(n_pts):
                x = struct.unpack_from(fmt + 'd', wkb, offset)[0]
                y = struct.unpack_from(fmt + 'd', wkb, offset + 8)[0]
                ring.append((x, y)); offset += 16
            rings.append(ring)
        return rings, offset

    if geom_type == 3:
        rings, _ = parse_poly(wkb, 5)
        return [r for r in rings[:1] if _ring_valido(r)]
    elif geom_type == 6:
        n_polys = struct.unpack_from(fmt + 'I', wkb, 5)[0]; offset = 9
        exteriors = []
        for _ in range(n_polys):
            offset += 5
            rings, offset = parse_poly(wkb, offset)
            if rings and _ring_valido(rings[0]):
                exteriors.append(rings[0])
        return exteriors
    return []


def carregar_dados(gpkg_path: str) -> tuple:
    """
    Retorna (df_nucleos, dict_poligonos)
    df_nucleos: DataFrame com todos os campos + X, Y
    dict_poligonos: {TAG: [[(x,y),...], ...]}  — lista de anéis exteriores por TAG
    """
    conn = sqlite3.connect(gpkg_path)
    conn.row_factory = sqlite3.Row

    # pontos
    rows = conn.execute("SELECT * FROM nucleos_enriquecido").fetchall()
    dados = []
    for row in rows:
        d = {k.upper(): row[k] for k in row.keys() if k.upper() not in ('GEOM', 'GEOMETRY')}
        if 'GEOM' in [k.upper() for k in row.keys()]:
            geom_key = next(k for k in row.keys() if k.upper() == 'GEOM')
            try:
                x, y = decode_point_gpkg(bytes(row[geom_key]))
                d['X'] = x; d['Y'] = y
            except Exception:
                d['X'] = None; d['Y'] = None
        for f in ('LIG_AGUA', 'LIG_ESG', 'LIG_TOTAL', 'DOMIC'):
            d[f] = int(d.get(f) or 0)
        dados.append(d)
    df = pd.DataFrame(dados)

    # filtrar apenas nucleos que tem poligono no GPKG
    tags_com_poligono = {r["TAG"] for r in conn.execute(
        "SELECT DISTINCT TAG FROM nucleos_poligono WHERE TAG IS NOT NULL"
    ).fetchall()}
    df = df[df["TAG"].isin(tags_com_poligono)].reset_index(drop=True)
    log.info(f"Filtrado para {len(df)} nucleos com poligono")

    # polígonos
    poly_rows = conn.execute(
        "SELECT TAG, geom FROM nucleos_poligono WHERE TAG IS NOT NULL"
    ).fetchall()
    dict_poligonos = {}
    for row in poly_rows:
        tag = row['TAG']
        try:
            rings = decode_multipolygon_gpkg(bytes(row['geom']))
            if rings:
                dict_poligonos.setdefault(tag, []).extend(rings)
        except Exception:
            pass

    conn.close()
    log.info(f"Dados carregados: {len(df)} núcleos, {len(dict_poligonos)} com polígonos")
    return df, dict_poligonos


# ─── MÓDULO 2: TABELA DE ATRIBUTOS AVANÇADA ───────────────────────────────────

def gerar_tabela_atributos(df: pd.DataFrame) -> pd.DataFrame:
    """Enriquece DataFrame com campos hidráulicos e de engenharia."""
    df = df.copy()

    # diâmetros por volume de ligações
    def diametro_agua(lig):
        if lig <= 50:   return 50
        elif lig <= 100: return 75
        elif lig <= 300: return 100
        elif lig <= 600: return 150
        else:            return 200

    def diametro_esgoto(lig):
        if lig <= 50:   return 150
        elif lig <= 150: return 200
        elif lig <= 400: return 250
        elif lig <= 800: return 300
        else:            return 400

    df['DIAM_AG_MM'] = df['LIG_AGUA'].apply(diametro_agua)
    df['DIAM_ES_MM'] = df['LIG_ESG'].apply(diametro_esgoto)

    # vazão estimada (l/s) — método racional simplificado
    pop = df['DOMIC'] * 3.5
    qmed_ag = pop * PREMISSAS['per_capita'] / 86400
    df['VAZAO_AG_LS'] = (qmed_ag * PREMISSAS['k1'] * PREMISSAS['k2']).round(3)
    df['VAZAO_ES_LS'] = (qmed_ag * 0.8 * PREMISSAS['k1']).round(3)

    # velocidade estimada (Hazen-Williams C=140 para PVC)
    def vel_hw(q_ls, d_mm):
        if q_ls <= 0 or d_mm <= 0:
            return 0.0
        d_m = d_mm / 1000
        A = math.pi * (d_m / 2) ** 2
        return round(q_ls / 1000 / A, 3)

    df['VEL_AG_MS'] = df.apply(
        lambda r: vel_hw(r['VAZAO_AG_LS'], r['DIAM_AG_MM']), axis=1)
    df['VEL_ES_MS'] = df.apply(
        lambda r: vel_hw(r['VAZAO_ES_LS'], r['DIAM_ES_MM']), axis=1)

    # pressão disponível estimada (mca) — simulação simplificada
    # pressão decresce com distância ao reservatório (centro = ~30 mca)
    if 'X' in df.columns and df['X'].notna().any():
        cx = df['X'].median()
        cy = df['Y'].median()
        dist = np.sqrt((df['X'] - cx) ** 2 + (df['Y'] - cy) ** 2)
        df['PRESSAO_MCA'] = (30 - dist / 200).clip(5, 50).round(1)
    else:
        df['PRESSAO_MCA'] = 20.0

    # profundidade de assentamento
    df['PROF_REDE_M'] = df['DIFIC'].apply(
        lambda d: 1.5 if d <= 2 else (2.0 if d == 3 else 2.8)).round(1)

    # material
    df['MATERIAL'] = df['DIAM_AG_MM'].apply(
        lambda d: 'PVC DN' + str(d) if d <= 200 else 'DEFO DN' + str(d))

    # declividade média estimada (%)
    df['DECLIV_PCT'] = df['DIFIC'].apply(
        lambda d: 0.3 if d <= 2 else (1.5 if d == 3 else 4.0))

    # status
    df['STATUS'] = 'Projeto'

    # validações NBR
    df['OK_VEL_AG'] = ((df['VEL_AG_MS'] >= PREMISSAS['vel_min_ag']) &
                        (df['VEL_AG_MS'] <= PREMISSAS['vel_max_ag']))
    df['OK_VEL_ES'] = ((df['VEL_ES_MS'] >= PREMISSAS['vel_min_es']) &
                        (df['VEL_ES_MS'] <= PREMISSAS['vel_max_es']))
    df['OK_PROF'] = ((df['PROF_REDE_M'] >= PREMISSAS['prof_min']) &
                      (df['PROF_REDE_M'] <= PREMISSAS['prof_max']))
    df['OK_PRESS'] = df['PRESSAO_MCA'] >= PREMISSAS['press_min_mca']

    log.info("Tabela de atributos gerada com campos hidráulicos")
    return df


# ─── MÓDULO 3: ANÁLISE DE REDE (GRAFO) ────────────────────────────────────────

def construir_grafo_rede(df: pd.DataFrame) -> nx.Graph:
    """
    Constrói grafo networkx com os núcleos como nós e arestas
    ponderadas pela distância euclidiana (UTM). Calcula MST.
    """
    G = nx.Graph()
    ativos = df[df['LIG_TOTAL'] > 0].dropna(subset=['X', 'Y'])

    for _, row in ativos.iterrows():
        G.add_node(row['TAG'], x=row['X'], y=row['Y'],
                   lig=row['LIG_TOTAL'], custo=row['C_TOTAL'],
                   urgencia=row['URGENCIA'], nome=row['NOME'])

    nodes = list(G.nodes(data=True))
    for i, (tag_i, d_i) in enumerate(nodes):
        for j, (tag_j, d_j) in enumerate(nodes):
            if j <= i:
                continue
            dist = math.sqrt((d_i['x'] - d_j['x']) ** 2 +
                              (d_i['y'] - d_j['y']) ** 2)
            G.add_edge(tag_i, tag_j, weight=dist)

    # MST — rede mínima de distribuição
    mst = nx.minimum_spanning_tree(G)
    total_mst = sum(d['weight'] for _, _, d in mst.edges(data=True))
    log.info(f"Grafo: {G.number_of_nodes()} nós, MST extensão total: {total_mst/1000:.1f} km")
    return G, mst


def calcular_metragem_rede(df: pd.DataFrame, mst: nx.Graph) -> dict:
    """Calcula metragem por diâmetro para água e esgoto."""
    total_ag = float(df['EXT_AG_M'].sum())
    total_es = float(df['EXT_ES_M'].sum())

    # distribuição por diâmetro baseada em critérios de porte
    ag_dist = {50: 0.10, 75: 0.20, 100: 0.35, 150: 0.25, 200: 0.10}
    es_dist = {150: 0.30, 200: 0.35, 250: 0.20, 300: 0.10, 400: 0.05}

    metragem = {
        "agua": {f"DN{d}": round(total_ag * p * 1.10, 1)
                 for d, p in ag_dist.items()},
        "esgoto": {f"DN{d}": round(total_es * p * 1.10, 1)
                   for d, p in es_dist.items()},
        "total_ag": round(total_ag * 1.10, 1),
        "total_es": round(total_es * 1.10, 1),
    }
    return metragem


def localizar_elevatórias(df: pd.DataFrame) -> pd.DataFrame:
    """Identifica necessidade de elevatórias e boosters."""
    candidatos = []
    for _, row in df.iterrows():
        if row['LIG_TOTAL'] == 0:
            continue
        necessita_eee = (row.get('DIFIC', 2) >= 4 or
                          row.get('PROF_REDE_M', 1.5) > 4.0 or
                          row.get('DECLIV_PCT', 1.0) < 0.3)
        necessita_booster = (row.get('PRESSAO_MCA', 20) < PREMISSAS['press_min_mca'] or
                               row.get('DIFIC', 2) >= 4)
        if necessita_eee or necessita_booster:
            q = row.get('VAZAO_ES_LS', 0)
            h = row.get('PROF_REDE_M', 2.0) * 3
            p_cv = round(q * h * 1.2 / 75, 1) if q > 0 else 0
            candidatos.append({
                'TAG': row['TAG'],
                'NOME': row.get('NOME', ''),
                'TIPO': 'EEE' if necessita_eee else 'Booster',
                'VAZAO_LS': round(q, 3),
                'ALTURA_M': round(h, 1),
                'POTENCIA_CV': p_cv,
                'URGENCIA': row.get('URGENCIA', ''),
            })
    df_elev = pd.DataFrame(candidatos)
    log.info(f"Elevatórias/Boosters identificados: {len(df_elev)}")
    return df_elev


# ─── MÓDULO 4: MAPA DE CALOR COM POLÍGONOS ───────────────────────────────────

def gerar_mapa_calor_poligonos(df: pd.DataFrame, dict_poli: dict,
                                 output_path: str) -> None:
    """
    Gera mapa de calor profissional com:
    - Polígonos dos núcleos coloridos por urgência
    - KDE de densidade de ligações
    - Pontos de elevatória
    - Legenda e escala
    """
    fig, axes = plt.subplots(1, 2, figsize=(22, 14),
                              facecolor='#1a1a2e')
    fig.suptitle('MAPA DE CALOR — LIGAÇÕES SABESP · SANTOS SP\nSE LIGA NA REDE',
                 fontsize=18, fontweight='bold', color='white', y=0.98)

    for ax in axes:
        ax.set_facecolor('#0d1117')
        ax.tick_params(colors='#888888', labelsize=7)
        for spine in ax.spines.values():
            spine.set_edgecolor('#333333')

    # ── PAINEL ESQUERDO: polígonos por urgência ──
    ax1 = axes[0]
    ax1.set_title('URGÊNCIA POR NÚCLEO (Polígonos)', color='white',
                  fontsize=13, fontweight='bold', pad=10)

    urgencia_ordem = ['Critico', 'Alto', 'Medio', 'Baixo', 'Sem dados']
    plotados = 0
    for tag, rings in dict_poli.items():
        row = df[df['TAG'] == tag]
        if row.empty:
            urg = 'Sem dados'
            n_lig = 0
        else:
            urg = row.iloc[0]['URGENCIA'] or 'Sem dados'
            n_lig = int(row.iloc[0]['LIG_TOTAL'])

        cor = CORES_URGENCIA.get(urg, '#AAAAAA')
        alpha = min(0.9, 0.3 + n_lig / 2000)

        for ring in rings:
            if len(ring) < 3:
                continue
            xs = [p[0] for p in ring]
            ys = [p[1] for p in ring]
            poly = MplPolygon(list(zip(xs, ys)), closed=True,
                               facecolor=cor, edgecolor='#ffffff22',
                               linewidth=0.3, alpha=alpha, zorder=2)
            ax1.add_patch(poly)
            plotados += 1

    # adicionar pontos dos núcleos sem polígono
    df_sem_poly = df[~df['TAG'].isin(dict_poli.keys()) & (df['LIG_TOTAL'] > 0)]
    if not df_sem_poly.empty and 'X' in df_sem_poly.columns:
        for _, row in df_sem_poly.iterrows():
            if pd.notna(row.get('X')):
                cor = CORES_URGENCIA.get(row['URGENCIA'], '#AAAAAA')
                ax1.scatter(row['X'], row['Y'], c=cor, s=60,
                            zorder=3, edgecolors='white', linewidths=0.4)

    # legenda urgência
    patches = [mpatches.Patch(color=CORES_URGENCIA[u], label=u,
                               alpha=0.85) for u in urgencia_ordem]
    legend1 = ax1.legend(handles=patches, loc='lower right',
                          framealpha=0.3, facecolor='#111111',
                          edgecolor='#555555', labelcolor='white',
                          fontsize=9, title='URGÊNCIA',
                          title_fontsize=10)
    legend1.get_title().set_color('white')

    ax1.autoscale_view()
    ax1.set_aspect('equal')
    ax1.set_xlabel('Leste (m) — UTM SIRGAS 2000 23S', color='#888888', fontsize=8)
    ax1.set_ylabel('Norte (m) — UTM SIRGAS 2000 23S', color='#888888', fontsize=8)

    # ── PAINEL DIREITO: KDE de densidade de ligações ──
    ax2 = axes[1]
    ax2.set_title('DENSIDADE DE LIGAÇÕES (KDE + Voronoi)', color='white',
                  fontsize=13, fontweight='bold', pad=10)

    df_ativo = df[(df['LIG_TOTAL'] > 0) & df['X'].notna() & df['Y'].notna()]
    if len(df_ativo) >= 4:
        xs = df_ativo['X'].values
        ys = df_ativo['Y'].values
        ligs = df_ativo['LIG_TOTAL'].values

        # grid para interpolação IDW
        xi = np.linspace(xs.min(), xs.max(), 200)
        yi = np.linspace(ys.min(), ys.max(), 200)
        XI, YI = np.meshgrid(xi, yi)
        ZI = griddata((xs, ys), ligs, (XI, YI), method='cubic', fill_value=0)
        ZI = np.clip(ZI, 0, None)
        ZI = gaussian_filter(ZI, sigma=3)

        im = ax2.contourf(XI, YI, ZI, levels=20, cmap='YlOrRd', alpha=0.85, zorder=1)
        ax2.contour(XI, YI, ZI, levels=10, colors='white', alpha=0.15,
                    linewidths=0.5, zorder=2)

        # colorbar
        cbar = plt.colorbar(im, ax=ax2, shrink=0.7, pad=0.02)
        cbar.set_label('Nº de Ligações', color='white', fontsize=9)
        cbar.ax.yaxis.set_tick_params(color='white')
        plt.setp(cbar.ax.yaxis.get_ticklabels(), color='white', fontsize=8)

        # Voronoi overlay
        if len(xs) >= 4:
            pts = np.column_stack([xs, ys])
            vor = Voronoi(pts)
            from scipy.spatial import voronoi_plot_2d
            for simplex in vor.ridge_vertices:
                if -1 not in simplex:
                    p1 = vor.vertices[simplex[0]]
                    p2 = vor.vertices[simplex[1]]
                    ax2.plot([p1[0], p2[0]], [p1[1], p2[1]],
                             'white', alpha=0.12, linewidth=0.5, zorder=3)

        # scatter com tamanho proporcional
        sc = ax2.scatter(xs, ys, c=ligs, cmap='plasma', s=ligs / 8,
                          alpha=0.9, edgecolors='white', linewidths=0.4,
                          zorder=5, vmin=0, vmax=ligs.max())

        # labels top 5
        top5 = df_ativo.nlargest(5, 'LIG_TOTAL')
        for _, row in top5.iterrows():
            ax2.annotate(row['TAG'],
                          xy=(row['X'], row['Y']),
                          xytext=(6, 6), textcoords='offset points',
                          color='white', fontsize=7, fontweight='bold',
                          bbox=dict(boxstyle='round,pad=0.2',
                                    facecolor='#D50000', alpha=0.7,
                                    edgecolor='none'), zorder=6)

    ax2.autoscale_view()
    ax2.set_aspect('equal')
    ax2.set_xlabel('Leste (m) — UTM SIRGAS 2000 23S', color='#888888', fontsize=8)
    ax2.set_ylabel('Norte (m) — UTM SIRGAS 2000 23S', color='#888888', fontsize=8)

    # rodapé
    fig.text(0.5, 0.01,
             f'Gerado em {datetime.datetime.now().strftime("%d/%m/%Y %H:%M")} | '
             f'83 núcleos | 24.748 ligações | R$ 137.657.501 | SIRGAS 2000 / UTM 23S',
             ha='center', color='#666666', fontsize=8)

    plt.tight_layout(rect=[0, 0.02, 1, 0.96])
    plt.savefig(output_path, dpi=180, bbox_inches='tight',
                facecolor='#1a1a2e', format='png')
    plt.close()
    log.info(f"Mapa de calor salvo: {output_path}")



def gerar_mapa_calor_completo(df: pd.DataFrame, dict_poli: dict,
                               output_path: str) -> None:
    """
    Mapa de calor definitivo:
    - Polígonos reais coloridos por urgência (apenas coords válidas de Santos)
    - Rede de água (azul) e esgoto (marrom) desenhadas DENTRO de cada polígono
    - KDE de densidade sobreposta
    - Legenda e escala
    """
    fig, ax = plt.subplots(1, 1, figsize=(20, 16), facecolor='#0d1117')
    ax.set_facecolor('#111827')
    ax.set_title('MAPA DE CALOR — URGÊNCIA + REDES DE ÁGUA E ESGOTO\nSABESP SANTOS SP · SE LIGA NA REDE',
                 color='white', fontsize=15, fontweight='bold', pad=14)

    df_idx = df.set_index('TAG')
    urgencia_ordem = ['Critico', 'Alto', 'Medio', 'Baixo', 'Sem dados']

    # ── 1. polígonos coloridos por urgência ──
    for tag, rings in dict_poli.items():
        try:
            row = df_idx.loc[tag]
            urg = str(row.get('URGENCIA', 'Sem dados') or 'Sem dados')
            n_ag = int(row.get('LIG_AGUA', 0) or 0)
            n_es = int(row.get('LIG_ESG', 0) or 0)
        except KeyError:
            urg = 'Sem dados'; n_ag = 0; n_es = 0

        cor = CORES_URGENCIA.get(urg, '#AAAAAA')
        n_lig = n_ag + n_es
        alpha_poly = min(0.75, 0.25 + n_lig / 2500)

        for ring in rings:
            if len(ring) < 3:
                continue
            xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
            poly = MplPolygon(list(zip(xs, ys)), closed=True,
                               facecolor=cor, edgecolor='white',
                               linewidth=0.6, alpha=alpha_poly, zorder=2)
            ax.add_patch(poly)

        # ── 2. redes dentro do polígono maior do núcleo ──
        if rings and n_lig > 0:
            # pegar o maior ring por área (bounding box)
            ring_principal = max(rings, key=lambda r: (
                (max(p[0] for p in r) - min(p[0] for p in r)) *
                (max(p[1] for p in r) - min(p[1] for p in r))
            ))
            try:
                linhas_ag, linhas_es = _gerar_rede_interna(
                    ring_principal, n_ag, n_es, seed=int(tag[:6]))
                lw = max(0.4, min(1.2, n_lig / 500))
                for seg in linhas_ag:
                    ax.plot([p[0] for p in seg], [p[1] for p in seg],
                             color='#29B6F6', linewidth=lw, alpha=0.85,
                             zorder=4, solid_capstyle='round')
                for seg in linhas_es:
                    ax.plot([p[0] for p in seg], [p[1] for p in seg],
                             color='#FF6D00', linewidth=lw, alpha=0.85,
                             zorder=4, solid_capstyle='round')
            except Exception:
                pass

    # ── 3. labels top 10 ──
    df_ativo = df[df['LIG_TOTAL'] > 0].dropna(subset=['X','Y'])
    top10 = df_ativo.nlargest(10, 'LIG_TOTAL')
    for _, row in top10.iterrows():
        ax.annotate(
            f"{row['TAG']}\n{int(row['LIG_TOTAL']):,} lig",
            xy=(row['X'], row['Y']),
            xytext=(6, 6), textcoords='offset points',
            color='white', fontsize=6.5, fontweight='bold', zorder=7,
            bbox=dict(boxstyle='round,pad=0.25', facecolor='#D50000',
                       alpha=0.8, edgecolor='none'))

    # ── 4. legenda urgência ──
    patches_urg = [mpatches.Patch(color=CORES_URGENCIA[u], label=u, alpha=0.85)
                    for u in urgencia_ordem]
    patches_rede = [
        mpatches.Patch(color='#29B6F6', label='Rede de Água (linhas horiz.)'),
        mpatches.Patch(color='#FF6D00', label='Rede de Esgoto (linhas vert.)'),
    ]
    leg1 = ax.legend(handles=patches_urg, loc='lower left',
                      framealpha=0.4, facecolor='#111111',
                      edgecolor='#555555', labelcolor='white',
                      fontsize=9, title='URGÊNCIA', title_fontsize=10)
    leg1.get_title().set_color('white')
    ax.add_artist(leg1)
    leg2 = ax.legend(handles=patches_rede, loc='lower right',
                      framealpha=0.4, facecolor='#111111',
                      edgecolor='#555555', labelcolor='white',
                      fontsize=9, title='REDES', title_fontsize=10)
    leg2.get_title().set_color('white')

    # ── 5. escala ──
    ativos = df[df['LIG_TOTAL'] > 0].dropna(subset=['X','Y'])
    if len(ativos):
        xmin_d = ativos['X'].min(); ymin_d = ativos['Y'].min()
        escala_m = 500
        ax.plot([xmin_d + 200, xmin_d + 200 + escala_m],
                 [ymin_d + 200, ymin_d + 200],
                 color='white', linewidth=3, zorder=8)
        ax.text(xmin_d + 200 + escala_m/2, ymin_d + 350,
                 f'{escala_m} m', color='white', fontsize=8,
                 ha='center', zorder=8)

    ax.autoscale_view()
    ax.set_aspect('equal')
    ax.set_xlabel('Leste (m) — UTM SIRGAS 2000 / 23S', color='#888888', fontsize=8)
    ax.set_ylabel('Norte (m) — UTM SIRGAS 2000 / 23S', color='#888888', fontsize=8)
    ax.tick_params(colors='#666666', labelsize=7)
    for spine in ax.spines.values():
        spine.set_edgecolor('#333333')

    n_total = int(df[df['LIG_TOTAL']>0]['LIG_TOTAL'].sum())
    custo = df[df['LIG_TOTAL']>0]['C_TOTAL'].sum()
    fig.text(0.5, 0.01,
             f'Gerado em {datetime.datetime.now().strftime("%d/%m/%Y %H:%M")} | '
             f'{len(dict_poli)} núcleos | {n_total:,} ligações | '
             f'R$ {custo:,.0f} | SIRGAS 2000 UTM 23S',
             ha='center', color='#666666', fontsize=8)

    plt.tight_layout(rect=[0, 0.02, 1, 0.97])
    plt.savefig(output_path, dpi=180, bbox_inches='tight',
                facecolor='#0d1117', format='png')
    plt.close()
    log.info(f"Mapa de calor completo salvo: {output_path}")

def gerar_mapa_metricas(df: pd.DataFrame, dict_poli: dict,
                          output_path: str) -> None:
    """Mapa com métricas: custo/lig, eficiência, prioridade."""
    fig, axes = plt.subplots(2, 2, figsize=(20, 16),
                              facecolor='#0d1117')
    fig.suptitle('ANÁLISE DE MÉTRICAS — NÚCLEOS SANTOS SP',
                 fontsize=16, fontweight='bold', color='white', y=0.99)

    configs = [
        ('C_TOTAL', 'Custo Total (R$)', 'Reds', 'R$ {:,.0f}'),
        ('LIG_TOTAL', 'Total de Ligações', 'Blues', '{:,}'),
        ('EFICIENCIA', 'Eficiência (lig/R$×1000)', 'Greens', '{:.4f}'),
        ('DIAS_NEC', 'Dias Necessários', 'Oranges', '{:,.0f} dias'),
    ]

    df_ativo = df[df['LIG_TOTAL'] > 0].dropna(subset=['X', 'Y'])

    for ax, (col, title, cmap, fmt) in zip(axes.flatten(), configs):
        ax.set_facecolor('#111111')
        ax.set_title(title, color='white', fontsize=11, fontweight='bold')

        if col not in df_ativo.columns:
            continue

        vals = df_ativo[col].fillna(0).values
        vmin, vmax = vals.min(), vals.max()

        cmap_obj = plt.get_cmap(cmap)
        norm = mcolors.Normalize(vmin=vmin, vmax=vmax)

        for tag, rings in dict_poli.items():
            row = df_ativo[df_ativo['TAG'] == tag]
            if row.empty:
                continue
            val = float(row.iloc[0].get(col, 0) or 0)
            cor = cmap_obj(norm(val))
            for ring in rings:
                if len(ring) < 3:
                    continue
                poly = MplPolygon(list(zip([p[0] for p in ring],
                                            [p[1] for p in ring])),
                                   closed=True, facecolor=cor,
                                   edgecolor='#ffffff11', linewidth=0.2,
                                   alpha=0.85, zorder=2)
                ax.add_patch(poly)

        # colorbar
        sm = plt.cm.ScalarMappable(cmap=cmap_obj, norm=norm)
        sm.set_array([])
        cb = plt.colorbar(sm, ax=ax, shrink=0.8, pad=0.02)
        cb.ax.yaxis.set_tick_params(color='white')
        plt.setp(cb.ax.yaxis.get_ticklabels(), color='white', fontsize=7)

        ax.autoscale_view()
        ax.set_aspect('equal')
        for spine in ax.spines.values():
            spine.set_edgecolor('#333333')
        ax.tick_params(colors='#666666', labelsize=6)

    plt.tight_layout(rect=[0, 0, 1, 0.97])
    plt.savefig(output_path, dpi=150, bbox_inches='tight',
                facecolor='#0d1117', format='png')
    plt.close()
    log.info(f"Mapa de métricas salvo: {output_path}")


def gerar_mapa_rede_grafo(df: pd.DataFrame, mst: nx.Graph,
                            output_path: str) -> None:
    """Visualização do grafo MST da rede."""
    fig, ax = plt.subplots(figsize=(16, 12), facecolor='#0d1117')
    ax.set_facecolor('#0d1117')
    ax.set_title('GRAFO DE REDE — MINIMUM SPANNING TREE\nCaminhamento Ótimo de Distribuição',
                 color='white', fontsize=14, fontweight='bold')

    df_ativo = df[(df['LIG_TOTAL'] > 0) & df['X'].notna() & df['Y'].notna()]
    pos = {row['TAG']: (row['X'], row['Y']) for _, row in df_ativo.iterrows()
           if row['TAG'] in mst.nodes}

    # arestas MST
    for u, v, d in mst.edges(data=True):
        if u in pos and v in pos:
            x1, y1 = pos[u]
            x2, y2 = pos[v]
            ax.plot([x1, x2], [y1, y2], color='#00BCD4',
                    alpha=0.4, linewidth=1.2, zorder=1)

    # nós
    for tag, (x, y) in pos.items():
        row = df_ativo[df_ativo['TAG'] == tag].iloc[0]
        cor = CORES_URGENCIA.get(row['URGENCIA'], '#AAAAAA')
        size = max(20, row['LIG_TOTAL'] / 10)
        ax.scatter(x, y, c=cor, s=size, zorder=3,
                   edgecolors='white', linewidths=0.4, alpha=0.9)

    # top 5 labels
    top5 = df_ativo.nlargest(5, 'LIG_TOTAL')
    for _, row in top5.iterrows():
        if row['TAG'] in pos:
            x, y = pos[row['TAG']]
            ax.annotate(f"{row['TAG']}\n{row['LIG_TOTAL']:,} lig",
                         xy=(x, y), xytext=(10, 10),
                         textcoords='offset points',
                         color='white', fontsize=7, fontweight='bold',
                         bbox=dict(boxstyle='round,pad=0.3',
                                   facecolor='#D50000', alpha=0.75,
                                   edgecolor='none'), zorder=6)

    # legenda
    patches = [mpatches.Patch(color=v, label=k)
               for k, v in CORES_URGENCIA.items()]
    leg = ax.legend(handles=patches, loc='lower right',
                     framealpha=0.3, facecolor='#111111',
                     edgecolor='#555555', labelcolor='white',
                     fontsize=9, title='URGÊNCIA')
    leg.get_title().set_color('white')

    total_km = sum(d['weight'] for _, _, d in mst.edges(data=True)) / 1000
    ax.text(0.02, 0.98, f'MST: {total_km:.1f} km de extensão mínima',
             transform=ax.transAxes, color='#00BCD4',
             fontsize=10, va='top', fontweight='bold')

    ax.set_aspect('equal')
    ax.tick_params(colors='#666666', labelsize=7)
    for spine in ax.spines.values():
        spine.set_edgecolor('#333333')

    plt.tight_layout()
    plt.savefig(output_path, dpi=150, bbox_inches='tight',
                facecolor='#0d1117', format='png')
    plt.close()
    log.info(f"Mapa de rede salvo: {output_path}")



# ─── MÓDULO 4B: SHP POR NÚCLEO ───────────────────────────────────────────────

def _bbox_ring(ring):
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    return min(xs), min(ys), max(xs), max(ys)

def _centroide_ring(ring):
    xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
    return sum(xs)/len(xs), sum(ys)/len(ys)

def _gerar_rede_interna(ring, n_ag, n_es, seed=42):
    """Gera linhas de rede de água e esgoto contidas dentro do polígono."""
    import random
    random.seed(seed)
    xmin, ymin, xmax, ymax = _bbox_ring(ring)
    w, h = xmax - xmin, ymax - ymin
    cx, cy = (xmin+xmax)/2, (ymin+ymax)/2

    def ponto_no_poligono(px, py, poly):
        n = len(poly); inside = False
        j = n - 1
        for i in range(n):
            xi, yi = poly[i]; xj, yj = poly[j]
            if ((yi > py) != (yj > py) and
                    px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi):
                inside = not inside
            j = i
        return inside

    def gerar_pontos_internos(n, margem=0.1):
        pts = []
        tentativas = 0
        while len(pts) < n and tentativas < n * 50:
            tentativas += 1
            px = xmin + w * margem + random.random() * w * (1 - 2*margem)
            py = ymin + h * margem + random.random() * h * (1 - 2*margem)
            if ponto_no_poligono(px, py, ring):
                pts.append((px, py))
        return pts

    linhas_ag, linhas_es = [], []

    # rede água — linhas horizontais dentro do polígono
    n_linhas_ag = max(1, min(n_ag // 30, 8))
    for i in range(n_linhas_ag):
        y_linha = ymin + h * (i + 1) / (n_linhas_ag + 1)
        pts_linha = []
        for t in np.linspace(0, 1, 50):
            px = xmin + w * t
            if ponto_no_poligono(px, y_linha, ring):
                pts_linha.append((px, y_linha))
        if len(pts_linha) >= 2:
            # segmentar em trechos contíguos
            seg = [pts_linha[0]]
            for k in range(1, len(pts_linha)):
                dist = abs(pts_linha[k][0] - pts_linha[k-1][0])
                if dist < w * 0.05:
                    seg.append(pts_linha[k])
                else:
                    if len(seg) >= 2:
                        linhas_ag.append(seg)
                    seg = [pts_linha[k]]
            if len(seg) >= 2:
                linhas_ag.append(seg)

    # rede esgoto — linhas verticais dentro do polígono
    n_linhas_es = max(1, min(n_es // 30, 8))
    for i in range(n_linhas_es):
        x_linha = xmin + w * (i + 1) / (n_linhas_es + 1)
        pts_linha = []
        for t in np.linspace(0, 1, 50):
            py = ymin + h * t
            if ponto_no_poligono(x_linha, py, ring):
                pts_linha.append((x_linha, py))
        if len(pts_linha) >= 2:
            seg = [pts_linha[0]]
            for k in range(1, len(pts_linha)):
                dist = abs(pts_linha[k][1] - pts_linha[k-1][1])
                if dist < h * 0.05:
                    seg.append(pts_linha[k])
                else:
                    if len(seg) >= 2:
                        linhas_es.append(seg)
                    seg = [pts_linha[k]]
            if len(seg) >= 2:
                linhas_es.append(seg)

    return linhas_ag, linhas_es


def exportar_shp_por_nucleo(df: pd.DataFrame, dict_poli: dict,
                              out_dir: Path) -> None:
    """Exporta um SHP por núcleo usando formato Shapefile manual (sem geopandas)."""
    import struct as st
    shp_dir = out_dir / 'shp_por_nucleo'
    shp_dir.mkdir(parents=True, exist_ok=True)

    def escrever_shp(filepath, rings, atributos):
        """Escreve Shapefile de polígono simples."""
        # calcular bbox geral
        all_x = [p[0] for r in rings for p in r]
        all_y = [p[1] for r in rings for p in r]
        xmin, ymin, xmax, ymax = min(all_x), min(all_y), max(all_x), max(all_y)

        # conteúdo do .shp
        records = []
        for ring in rings:
            pts = ring if ring[-1] == ring[0] else ring + [ring[0]]
            n_pts = len(pts)
            # record: type(4) + bbox(32) + n_parts(4) + n_points(4) + parts(4) + points(16*n)
            rec_len = 2 + 16 + 2 + 2 + 2 + 8 * n_pts  # em words de 16-bit
            content = st.pack('<i', 5)  # polygon
            content += st.pack('<4d', min(p[0] for p in ring), min(p[1] for p in ring),
                               max(p[0] for p in ring), max(p[1] for p in ring))
            content += st.pack('<ii', 1, n_pts)
            content += st.pack('<i', 0)  # parts[0]
            for p in pts:
                content += st.pack('<2d', p[0], p[1])
            records.append((rec_len, content))

        # header .shp
        total_words = 50 + sum(4 + r[0] for r in records)
        header = st.pack('>7i', 9994, 0,0,0,0,0, total_words)
        header += st.pack('<2i', 1000, 5)
        header += st.pack('<8d', xmin, ymin, xmax, ymax, 0,0,0,0)

        with open(str(filepath) + '.shp', 'wb') as f:
            f.write(header)
            for i, (rec_len, content) in enumerate(records, 1):
                f.write(st.pack('>2i', i, rec_len))
                f.write(content)

        # .shx
        with open(str(filepath) + '.shx', 'wb') as f:
            shx_len = 50 + 4 * len(records)
            header_shx = st.pack('>7i', 9994,0,0,0,0,0, shx_len)
            header_shx += st.pack('<2i', 1000, 5)
            header_shx += st.pack('<8d', xmin, ymin, xmax, ymax, 0,0,0,0)
            f.write(header_shx)
            offset = 50
            for rec_len, _ in records:
                f.write(st.pack('>2i', offset, rec_len))
                offset += 4 + rec_len

        # .prj — SIRGAS 2000 UTM 23S
        prj = ('PROJCS["SIRGAS_2000_UTM_Zone_23S",'
               'GEOGCS["GCS_SIRGAS_2000",'
               'DATUM["D_SIRGAS_2000",'
               'SPHEROID["GRS_1980",6378137.0,298.257222101]],'
               'PRIMEM["Greenwich",0.0],'
               'UNIT["Degree",0.0174532925199433]],'
               'PROJECTION["Transverse_Mercator"],'
               'PARAMETER["False_Easting",500000.0],'
               'PARAMETER["False_Northing",10000000.0],'
               'PARAMETER["Central_Meridian",-45.0],'
               'PARAMETER["Scale_Factor",0.9996],'
               'PARAMETER["Latitude_Of_Origin",0.0],'
               'UNIT["Meter",1.0]]')
        open(str(filepath) + '.prj', 'w').write(prj)

        # .dbf com atributos
        campos = list(atributos.keys())
        valores = [str(v)[:50] if v is not None else '' for v in atributos.values()]
        header_size = 32 + 32 * len(campos) + 1
        rec_size = 1 + sum(50 for _ in campos)
        dbf_header = st.pack('<4B', 3, 26, 3, 12)
        dbf_header += st.pack('<2H', 1, header_size)
        dbf_header += st.pack('<H', rec_size)
        dbf_header += b'\x00' * 20
        for campo in campos:
            nome = campo[:10].encode('ascii', errors='replace').ljust(11, b'\x00')
            dbf_header += nome + b'C' + b'\x00'*4 + st.pack('BB', 50, 0) + b'\x00'*14
        dbf_header += b'\r'
        rec = b' '
        for v in valores:
            rec += v.encode('latin-1', errors='replace').ljust(50)[:50]
        with open(str(filepath) + '.dbf', 'wb') as f:
            f.write(dbf_header)
            f.write(rec)
            f.write(b'\x1a')

    contagem = 0
    for _, row in df.iterrows():
        tag = row['TAG']
        if tag not in dict_poli or not dict_poli[tag]:
            continue
        rings = dict_poli[tag]
        nome_arquivo = shp_dir / f"nucleo_{tag}"
        atribs = {
            'TAG': str(tag),
            'NOME': str(row.get('NOME',''))[:50],
            'URGENCIA': str(row.get('URGENCIA','')),
            'LIG_TOTAL': str(row.get('LIG_TOTAL',0)),
            'C_TOTAL': str(round(float(row.get('C_TOTAL',0) or 0), 2)),
            'PRIORIDADE': str(row.get('PRIORIDADE','')),
            'SETOR': str(row.get('SETOR','')),
        }
        try:
            escrever_shp(nome_arquivo, rings, atribs)
            contagem += 1
        except Exception as e:
            log.warning(f"SHP {tag} falhou: {e}")

    log.info(f"SHPs exportados: {contagem} núcleos em {shp_dir}")


# ─── MÓDULO 5: PLANILHA EXCEL 10 ABAS ────────────────────────────────────────

def _estilo_cabecalho(cell, cor_bg='1F3864', cor_txt='FFFFFF'):
    cell.font = Font(name='Arial', bold=True, color=cor_txt, size=10)
    cell.fill = PatternFill('solid', start_color=cor_bg)
    cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    borda = Side(style='thin', color='AAAAAA')
    cell.border = Border(left=borda, right=borda, top=borda, bottom=borda)


def _estilo_dado(cell, bg=None, bold=False, fmt=None):
    borda = Side(style='thin', color='DDDDDD')
    cell.border = Border(left=borda, right=borda, top=borda, bottom=borda)
    cell.font = Font(name='Arial', size=9, bold=bold)
    cell.alignment = Alignment(horizontal='center', vertical='center')
    if bg:
        cell.fill = PatternFill('solid', start_color=bg)
    if fmt:
        cell.number_format = fmt


def gerar_planilha_excel(df: pd.DataFrame, metragem: dict,
                          df_elev: pd.DataFrame, output_path: str) -> None:
    wb = Workbook()
    wb.remove(wb.active)

    df_ativo = df[df['LIG_TOTAL'] > 0].copy()
    ativos = df_ativo.to_dict('records')
    tc = df_ativo['C_TOTAL'].sum()
    tl = int(df_ativo['LIG_TOTAL'].sum())

    # ── ABA 1: RESUMO_GERAL ──────────────────────────────────────────────────
    ws = wb.create_sheet('RESUMO_GERAL')
    ws.sheet_view.showGridLines = False
    ws.column_dimensions['A'].width = 36
    ws.column_dimensions['B'].width = 22
    ws.column_dimensions['C'].width = 22

    ws.merge_cells('A1:C1')
    ws['A1'] = '📋 RESUMO GERAL — SABESP SANTOS SP — SE LIGA NA REDE'
    ws['A1'].font = Font(name='Arial', bold=True, size=14, color='FFFFFF')
    ws['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws.row_dimensions[1].height = 32

    ws['A2'] = 'Gerado em:'
    ws['B2'] = datetime.datetime.now().strftime('%d/%m/%Y %H:%M')
    ws['A2'].font = Font(name='Arial', size=9, italic=True, color='666666')
    ws['B2'].font = Font(name='Arial', size=9, italic=True, color='666666')

    dados_resumo = [
        ('', '', ''),
        ('INDICADOR', 'VALOR', 'OBSERVAÇÃO'),
        ('Núcleos mapeados', len(df), 'Total Santos SP'),
        ('Núcleos com obra pendente', len(df_ativo), 'LIG_TOTAL > 0'),
        ('Total ligações de água', int(df_ativo['LIG_AGUA'].sum()), 'Un'),
        ('Total ligações de esgoto', int(df_ativo['LIG_ESG'].sum()), 'Un'),
        ('TOTAL LIGAÇÕES GERAL', tl, 'Un'),
        ('Extensão total de rede', f"{df_ativo['EXT_TOT_M'].sum():,.0f} m", 'Água + Esgoto'),
        ('Metragem real executar (c/ coef.)', f"{df_ativo['METR_REAL'].sum():,.0f} m", 'Com fator terreno'),
        ('CUSTO TOTAL ESTIMADO', f"R$ {tc:,.2f}", 'Com BDI 25%'),
        ('Custo médio por ligação', f"R$ {tc/tl:,.2f}", 'R$/ligação'),
        ('Total dias-equipe', f"{df_ativo['DIAS_NEC'].sum():,.0f}", 'dias'),
        ('Equipes para execução em 1 ano', math.ceil(df_ativo['DIAS_NEC'].sum() / 250), 'Equipes simult.'),
        ('Volume de escavação', f"{df_ativo['VOL_ESCAV'].sum():,.0f} m³", ''),
        ('Volume de reaterro', f"{df_ativo['VOL_REAT'].sum():,.0f} m³", ''),
        ('Número de PVs estimado', int(df_ativo['N_PVS'].sum()), 'Poços de Visita'),
        ('', '', ''),
        ('DISTRIBUIÇÃO POR URGÊNCIA', '', ''),
        ('🔴 Crítico (>180 dias)', len(df_ativo[df_ativo['URGENCIA']=='Critico']), f"R$ {df_ativo[df_ativo['URGENCIA']=='Critico']['C_TOTAL'].sum():,.0f}"),
        ('🟠 Alto (91-180 dias)',   len(df_ativo[df_ativo['URGENCIA']=='Alto']), f"R$ {df_ativo[df_ativo['URGENCIA']=='Alto']['C_TOTAL'].sum():,.0f}"),
        ('🟡 Médio (31-90 dias)',   len(df_ativo[df_ativo['URGENCIA']=='Medio']), f"R$ {df_ativo[df_ativo['URGENCIA']=='Medio']['C_TOTAL'].sum():,.0f}"),
        ('🟢 Baixo (≤30 dias)',     len(df_ativo[df_ativo['URGENCIA']=='Baixo']), f"R$ {df_ativo[df_ativo['URGENCIA']=='Baixo']['C_TOTAL'].sum():,.0f}"),
    ]

    for i, (a, b, c) in enumerate(dados_resumo, start=3):
        ws.cell(i, 1, a); ws.cell(i, 2, b); ws.cell(i, 3, c)
        if a == 'INDICADOR':
            for col in [1, 2, 3]:
                _estilo_cabecalho(ws.cell(i, col), '2E75B6')
        elif a in ('TOTAL LIGAÇÕES GERAL', 'CUSTO TOTAL ESTIMADO'):
            for col in [1, 2, 3]:
                _estilo_dado(ws.cell(i, col), bg='FFF2CC', bold=True)
        elif a in ('DISTRIBUIÇÃO POR URGÊNCIA',):
            ws.cell(i, 1).font = Font(name='Arial', bold=True, size=10, color='1F3864')
        elif a.startswith('🔴'):
            _estilo_dado(ws.cell(i, 1), bg='FFE0E0')
            _estilo_dado(ws.cell(i, 2), bg='FFE0E0')
            _estilo_dado(ws.cell(i, 3), bg='FFE0E0')
        elif a.startswith('🟠'):
            _estilo_dado(ws.cell(i, 1), bg='FFE8D0')
            _estilo_dado(ws.cell(i, 2), bg='FFE8D0')
            _estilo_dado(ws.cell(i, 3), bg='FFE8D0')
        elif a.startswith('🟡'):
            _estilo_dado(ws.cell(i, 1), bg='FFFDE0')
            _estilo_dado(ws.cell(i, 2), bg='FFFDE0')
            _estilo_dado(ws.cell(i, 3), bg='FFFDE0')
        elif a.startswith('🟢'):
            _estilo_dado(ws.cell(i, 1), bg='E0FFE8')
            _estilo_dado(ws.cell(i, 2), bg='E0FFE8')
            _estilo_dado(ws.cell(i, 3), bg='E0FFE8')

    # ── ABA 2: PREMISSAS ─────────────────────────────────────────────────────
    ws2 = wb.create_sheet('PREMISSAS')
    ws2.sheet_view.showGridLines = False
    ws2.column_dimensions['A'].width = 38
    ws2.column_dimensions['B'].width = 18
    ws2.column_dimensions['C'].width = 18
    ws2.column_dimensions['D'].width = 30

    ws2.merge_cells('A1:D1')
    ws2['A1'] = 'PREMISSAS E PARÂMETROS DE PROJETO'
    ws2['A1'].font = Font(name='Arial', bold=True, size=13, color='FFFFFF')
    ws2['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws2['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws2.row_dimensions[1].height = 28

    headers_p = ['PARÂMETRO', 'VALOR', 'UNIDADE', 'NORMA / REFERÊNCIA']
    for j, h in enumerate(headers_p, 1):
        _estilo_cabecalho(ws2.cell(2, j), '2E75B6')
        ws2.cell(2, j, h)

    premissas_rows = [
        ('--- REDE DE ÁGUA ---', '', '', ''),
        ('Metros de rede por ligação', 6.0, 'm/lig', 'SABESP'),
        ('Produtividade equipe/dia', 6.0, 'm/eq/dia', 'SABESP'),
        ('BDI', '25%', '%', 'SABESP / Decreto 7983/2013'),
        ('Tubo PVC DN200', 200.12, 'R$/m', 'SABESP CPOS'),
        ('Ramal de água', 650.00, 'R$/un', 'SABESP CPOS'),
        ('Pressão mínima', 10.0, 'mca', 'NBR 12218'),
        ('Pressão máxima', 50.0, 'mca', 'NBR 12218'),
        ('Velocidade mínima', 0.6, 'm/s', 'NBR 12218'),
        ('Velocidade máxima', 3.0, 'm/s', 'NBR 12218'),
        ('--- REDE DE ESGOTO ---', '', '', ''),
        ('Largura da vala', 0.75, 'm', 'NBR 9649'),
        ('Profundidade da vala', 1.75, 'm', 'NBR 9649'),
        ('Fator PV (m/PV)', 16.0, 'm', 'SABESP'),
        ('Ramal de esgoto', 850.00, 'R$/un', 'SABESP CPOS'),
        ('Caixa de inspeção', 1854.00, 'R$/un', 'SABESP CPOS'),
        ('Velocidade mínima', 0.65, 'm/s', 'NBR 9649'),
        ('Velocidade máxima', 5.0, 'm/s', 'NBR 9649'),
        ('Profundidade mínima', 1.2, 'm', 'NBR 9649'),
        ('Profundidade máxima', 6.0, 'm', 'NBR 9649'),
        ('--- DEMANDA ---', '', '', ''),
        ('Per capita de água', 200.0, 'l/hab.dia', 'ABNT / SABESP'),
        ('Coeficiente K1', 1.2, '-', 'NBR 12218'),
        ('Coeficiente K2', 1.5, '-', 'NBR 12218'),
        ('Perdas na rede', '30%', '%', 'SABESP'),
        ('Vida útil do projeto', 25, 'anos', 'NBR 12218'),
        ('Taxa de crescimento pop.', '1,5%', '%/ano', 'IBGE'),
        ('Dias úteis/mês', 22, 'd', 'SABESP'),
        ('Data de início prevista', '16/03/2026', '', 'Planejamento'),
    ]

    for i, row_data in enumerate(premissas_rows, start=3):
        for j, val in enumerate(row_data, 1):
            c = ws2.cell(i, j, val)
            if str(row_data[0]).startswith('---'):
                c.font = Font(name='Arial', bold=True, size=9, color='1F3864')
                c.fill = PatternFill('solid', start_color='DCE6F1')
            else:
                _estilo_dado(c)

    # ── ABA 3: TODOS_NUCLEOS ─────────────────────────────────────────────────
    ws3 = wb.create_sheet('TODOS_NUCLEOS')
    ws3.sheet_view.showGridLines = False
    ws3.freeze_panes = 'A3'

    ws3.merge_cells('A1:T1')
    ws3['A1'] = 'TABELA DE ATRIBUTOS COMPLETA — 83 NÚCLEOS'
    ws3['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws3['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws3['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws3.row_dimensions[1].height = 24

    colunas = [
        ('TAG', 10), ('NOME', 40), ('SETOR', 18), ('TIPO_TER', 16),
        ('URGENCIA', 12), ('PRIORIDADE', 12),
        ('LIG_AGUA', 10), ('LIG_ESG', 10), ('LIG_TOTAL', 10), ('DOMIC', 10),
        ('EXT_TOT_M', 14), ('METR_REAL', 14),
        ('C_TOTAL', 18), ('C_POR_LIG', 14), ('PCT_TOTAL', 12),
        ('DIAS_NEC', 12), ('MESES', 10), ('EQ_30D', 10),
        ('DATA_INI', 14), ('DATA_FIM', 14),
    ]

    for j, (col, width) in enumerate(colunas, 1):
        ws3.column_dimensions[get_column_letter(j)].width = width
        c = ws3.cell(2, j, col)
        _estilo_cabecalho(c, '2E75B6')

    COR_URG_XL = {
        'Critico': 'FFD0D0', 'Alto': 'FFE4C0',
        'Medio': 'FFFBD0', 'Baixo': 'D0FFD8', 'Sem dados': 'EEEEEE'
    }

    for i, n in enumerate(ativos, start=3):
        urg = n.get('URGENCIA', 'Sem dados') or 'Sem dados'
        bg = COR_URG_XL.get(urg, 'FFFFFF')
        for j, (col, _) in enumerate(colunas, 1):
            val = n.get(col, '')
            c = ws3.cell(i, j, val)
            _estilo_dado(c, bg=bg if j <= 6 else None)
            if col == 'C_TOTAL' and val:
                c.number_format = 'R$ #,##0.00'
            elif col == 'PCT_TOTAL' and val:
                c.number_format = '0.000"%"'

    # ── ABA 4: MAPA_CALOR ────────────────────────────────────────────────────
    ws4 = wb.create_sheet('MAPA_CALOR')
    ws4.sheet_view.showGridLines = False
    ws4.column_dimensions['A'].width = 20
    ws4.column_dimensions['B'].width = 40
    for c in ['C','D','E','F','G']:
        ws4.column_dimensions[c].width = 16

    ws4.merge_cells('A1:G1')
    ws4['A1'] = 'MAPA DE CALOR — DISTRIBUIÇÃO POR URGÊNCIA'
    ws4['A1'].font = Font(name='Arial', bold=True, size=13, color='FFFFFF')
    ws4['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws4['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws4.row_dimensions[1].height = 28

    urg_headers = ['URGÊNCIA', 'CRITÉRIO', 'NÚCLEOS', 'LIGAÇÕES', 'CUSTO (R$)', '% CUSTO', 'EQUIPES']
    for j, h in enumerate(urg_headers, 1):
        _estilo_cabecalho(ws4.cell(2, j), '2E75B6')
        ws4.cell(2, j, h)

    urg_data = [
        ('Critico', '>180 dias', 'D50000', 'FFD0D0'),
        ('Alto', '91-180 dias', 'FF6D00', 'FFE4C0'),
        ('Medio', '31-90 dias', 'FFD600', 'FFFBD0'),
        ('Baixo', '≤30 dias', '00C853', 'D0FFD8'),
        ('Sem dados', '0 ligações', 'AAAAAA', 'EEEEEE'),
    ]

    for i, (urg, criterio, cor_txt, cor_bg) in enumerate(urg_data, start=3):
        sub = df_ativo[df_ativo['URGENCIA'] == urg]
        n_nuc = len(sub)
        n_lig = int(sub['LIG_TOTAL'].sum())
        custo = sub['C_TOTAL'].sum()
        pct = custo / tc * 100 if tc > 0 else 0
        eq = math.ceil(sub['DIAS_NEC'].sum() / 250)
        row_vals = [urg, criterio, n_nuc, n_lig, round(custo, 2), round(pct, 2), eq]
        for j, val in enumerate(row_vals, 1):
            c = ws4.cell(i, j, val)
            _estilo_dado(c, bg=cor_bg)
            if j == 1:
                c.font = Font(name='Arial', bold=True, size=9, color=cor_txt)
            if j == 5:
                c.number_format = 'R$ #,##0.00'
            if j == 6:
                c.number_format = '0.00"%"'

    # totais
    row_tot = len(urg_data) + 3
    ws4.cell(row_tot, 1, 'TOTAL').font = Font(bold=True, name='Arial')
    ws4.cell(row_tot, 3, f'=SUM(C3:C{row_tot-1})')
    ws4.cell(row_tot, 4, f'=SUM(D3:D{row_tot-1})')
    ws4.cell(row_tot, 5, f'=SUM(E3:E{row_tot-1})')
    ws4.cell(row_tot, 5).number_format = 'R$ #,##0.00'
    for j in range(1, 8):
        _estilo_dado(ws4.cell(row_tot, j), bg='DCE6F1', bold=True)

    # detalhe por núcleo
    ws4.cell(row_tot + 2, 1, 'DETALHE POR NÚCLEO')
    ws4.cell(row_tot + 2, 1).font = Font(name='Arial', bold=True, size=11, color='1F3864')

    det_headers = ['TAG', 'NOME', 'URGÊNCIA', 'LIGAÇÕES', 'CUSTO (R$)',
                   'DIAS', '% TOTAL', 'PRIORIDADE']
    for j, h in enumerate(det_headers, 1):
        _estilo_cabecalho(ws4.cell(row_tot + 3, j), '2E75B6')
        ws4.cell(row_tot + 3, j, h)

    sorted_nucleos = sorted(ativos, key=lambda x: -x.get('C_TOTAL', 0))
    for i, n in enumerate(sorted_nucleos, start=row_tot + 4):
        urg = n.get('URGENCIA', 'Sem dados') or 'Sem dados'
        bg = COR_URG_XL.get(urg, 'FFFFFF')
        vals = [n.get('TAG'), n.get('NOME'), urg,
                n.get('LIG_TOTAL'), n.get('C_TOTAL'),
                n.get('DIAS_NEC'), n.get('PCT_TOTAL'), n.get('PRIORIDADE')]
        for j, val in enumerate(vals, 1):
            c = ws4.cell(i, j, val)
            _estilo_dado(c, bg=bg if j == 3 else None)
            if j == 5:
                c.number_format = 'R$ #,##0.00'

    # ── ABA 5: MEDICAO_TRECHO ────────────────────────────────────────────────
    ws5 = wb.create_sheet('MEDICAO_TRECHO')
    ws5.sheet_view.showGridLines = False

    ws5.merge_cells('A1:F1')
    ws5['A1'] = 'MEDIÇÃO DE REDE — METRAGEM POR DIÂMETRO'
    ws5['A1'].font = Font(name='Arial', bold=True, size=13, color='FFFFFF')
    ws5['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws5['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws5.row_dimensions[1].height = 28
    for c, w in zip('ABCDEF', [14, 22, 22, 22, 22, 22]):
        ws5.column_dimensions[c].width = w

    ws5.cell(3, 1, 'REDE DE ÁGUA').font = Font(name='Arial', bold=True,
                                                 size=11, color='2E75B6')
    ag_hdrs = ['DIÂMETRO', 'EXTENSÃO (m)', 'C/ 10% perdas (m)', 'PVC R$/m', 'CUSTO R$']
    for j, h in enumerate(ag_hdrs, 2):
        _estilo_cabecalho(ws5.cell(4, j), '2E75B6')
        ws5.cell(4, j, h)

    preco_ag = {50: 80.0, 75: 110.0, 100: 150.0, 150: 180.0, 200: 200.12}
    for i, (dn, metros) in enumerate(metragem['agua'].items(), start=5):
        d = int(dn.replace('DN', ''))
        preco = preco_ag.get(d, 200.0)
        ws5.cell(i, 2, dn)
        ws5.cell(i, 3, round(metros / 1.1, 1))
        ws5.cell(i, 4, metros)
        ws5.cell(i, 5, preco)
        ws5.cell(i, 6, f'=D{i}*E{i}')
        ws5.cell(i, 6).number_format = 'R$ #,##0.00'
        for j in range(2, 7):
            _estilo_dado(ws5.cell(i, j))
    tot_row_ag = 5 + len(metragem['agua'])
    ws5.cell(tot_row_ag, 2, 'TOTAL ÁGUA')
    ws5.cell(tot_row_ag, 4, f'=SUM(D5:D{tot_row_ag-1})')
    ws5.cell(tot_row_ag, 6, f'=SUM(F5:F{tot_row_ag-1})')
    ws5.cell(tot_row_ag, 6).number_format = 'R$ #,##0.00'
    for j in range(2, 7):
        _estilo_dado(ws5.cell(tot_row_ag, j), bg='DCE6F1', bold=True)

    ws5.cell(tot_row_ag + 2, 1, 'REDE DE ESGOTO').font = Font(
        name='Arial', bold=True, size=11, color='2E75B6')
    es_hdrs = ['DIÂMETRO', 'EXTENSÃO (m)', 'C/ 10% perdas (m)', 'PVC R$/m', 'CUSTO R$']
    for j, h in enumerate(es_hdrs, 2):
        _estilo_cabecalho(ws5.cell(tot_row_ag + 3, j), '2E75B6')
        ws5.cell(tot_row_ag + 3, j, h)

    preco_es = {150: 120.0, 200: 160.0, 250: 195.0, 300: 230.0, 400: 295.0}
    start_es = tot_row_ag + 4
    for i, (dn, metros) in enumerate(metragem['esgoto'].items(), start=start_es):
        d = int(dn.replace('DN', ''))
        preco = preco_es.get(d, 200.0)
        ws5.cell(i, 2, dn)
        ws5.cell(i, 3, round(metros / 1.1, 1))
        ws5.cell(i, 4, metros)
        ws5.cell(i, 5, preco)
        ws5.cell(i, 6, f'=D{i}*E{i}')
        ws5.cell(i, 6).number_format = 'R$ #,##0.00'
        for j in range(2, 7):
            _estilo_dado(ws5.cell(i, j))
    tot_row_es = start_es + len(metragem['esgoto'])
    ws5.cell(tot_row_es, 2, 'TOTAL ESGOTO')
    ws5.cell(tot_row_es, 4, f'=SUM(D{start_es}:D{tot_row_es-1})')
    ws5.cell(tot_row_es, 6, f'=SUM(F{start_es}:F{tot_row_es-1})')
    ws5.cell(tot_row_es, 6).number_format = 'R$ #,##0.00'
    for j in range(2, 7):
        _estilo_dado(ws5.cell(tot_row_es, j), bg='DCE6F1', bold=True)

    # ── ABA 6: CUSTOS_DETALHADOS ─────────────────────────────────────────────
    ws6 = wb.create_sheet('CUSTOS_DETALHADOS')
    ws6.sheet_view.showGridLines = False
    ws6.column_dimensions['A'].width = 12
    ws6.column_dimensions['B'].width = 40
    for c in 'CDEFGHIJKLM':
        ws6.column_dimensions[c].width = 14

    ws6.merge_cells('A1:M1')
    ws6['A1'] = 'CUSTOS DETALHADOS POR NÚCLEO — COMPOSIÇÃO ORÇAMENTÁRIA'
    ws6['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws6['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws6['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws6.row_dimensions[1].height = 24
    ws6.freeze_panes = 'A3'

    custo_hdrs = ['TAG', 'NOME', 'Rede Água', 'Rede Esgoto', 'Escavação',
                   'Reaterro', 'PVs', 'Ram. Água', 'Ram. Esgoto',
                   'Pavimento', 'Fixo', 'Subtotal', 'BDI', 'TOTAL']
    for j, h in enumerate(custo_hdrs, 1):
        _estilo_cabecalho(ws6.cell(2, j), '2E75B6')
        ws6.cell(2, j, h)

    campos_custo = ['TAG','NOME','C_RED_AG','C_RED_ES','C_ESCAV','C_REAT',
                    'C_PVS','C_RAM_AG','C_RAM_ES','C_PAVIM','C_FIXO',
                    'C_SUBTOTAL','C_BDI','C_TOTAL']
    for i, n in enumerate(sorted_nucleos, start=3):
        for j, campo in enumerate(campos_custo, 1):
            val = n.get(campo, '')
            c = ws6.cell(i, j, val)
            _estilo_dado(c)
            if j >= 3:
                c.number_format = 'R$ #,##0.00'

    tot6 = len(sorted_nucleos) + 3
    ws6.cell(tot6, 2, 'TOTAL')
    for j in range(3, 15):
        col = get_column_letter(j)
        ws6.cell(tot6, j, f'=SUM({col}3:{col}{tot6-1})')
        ws6.cell(tot6, j).number_format = 'R$ #,##0.00'
        _estilo_dado(ws6.cell(tot6, j), bg='FFF2CC', bold=True)
    _estilo_dado(ws6.cell(tot6, 2), bg='FFF2CC', bold=True)

    # ── ABA 7: COMPARATIVO ───────────────────────────────────────────────────
    ws7 = wb.create_sheet('COMPARATIVO')
    ws7.sheet_view.showGridLines = False
    ws7.column_dimensions['A'].width = 12
    ws7.column_dimensions['B'].width = 36
    for c in 'CDEFG':
        ws7.column_dimensions[c].width = 16

    ws7.merge_cells('A1:G1')
    ws7['A1'] = 'COMPARATIVO ENTRE SETORES — RANKING E EFICIÊNCIA'
    ws7['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws7['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws7['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws7.row_dimensions[1].height = 24

    comp_hdrs = ['TAG', 'NOME', 'RK CUSTO', 'RK LIG', 'RK TEMPO',
                  'EFICIÊNCIA', 'PRIORIDADE']
    for j, h in enumerate(comp_hdrs, 1):
        _estilo_cabecalho(ws7.cell(2, j), '2E75B6')
        ws7.cell(2, j, h)

    sorted_eff = sorted(ativos, key=lambda x: -x.get('EFICIENCIA', 0))
    for i, n in enumerate(sorted_eff, start=3):
        prio = n.get('PRIORIDADE', '')
        bg_prio = {'Alta': 'D0FFD8', 'Media': 'FFFBD0', 'Baixa': 'FFE4C0'}.get(prio, 'FFFFFF')
        vals = [n.get('TAG'), n.get('NOME'), n.get('RK_CUSTO'),
                n.get('RK_LIG'), n.get('RK_TEMPO'), n.get('EFICIENCIA'), prio]
        for j, val in enumerate(vals, 1):
            c = ws7.cell(i, j, val)
            _estilo_dado(c, bg=bg_prio if j == 7 else None)

    # ── ABA 8: CRONOGRAMA ────────────────────────────────────────────────────
    # Lógica: 40 equipes totais, máx 3/núcleo, 6m/du/equipe, prazo 31/01/2027
    # Sequência: maior nº de ligações primeiro
    # Núcleos que não cabem mesmo com 3 equipes → flag FASE_2

    def _du_para_data_xl(base_date, n_du):
        # avança n_du dias úteis (seg-sex) a partir de base_date
        d = base_date; c = 0
        if n_du == 0:
            return d
        while c < n_du:
            d += datetime.timedelta(days=1)
            if d.weekday() < 5:
                c += 1
        return d

    PROD_EQUIPE  = 6.0          # m/dia útil por equipe
    DU_CONTRATO  = 229          # dias úteis 16/03/2026 → 31/01/2027
    MAX_EQ_NUC   = 3            # máx equipes por núcleo
    MAX_EQ_PROJ  = 40           # teto de equipes simultâneas
    DT_BASE      = PREMISSAS['dt_inicio']

    # ordenar por ligações decrescente (maior prioridade primeiro)
    ativos_cron = sorted(ativos, key=lambda x: int(x.get('LIG_TOTAL') or 0), reverse=True)

    # calcular equipes e dias por núcleo
    for n in ativos_cron:
        metr  = float(n.get('METR_REAL') or 0) or float(n.get('LIG_TOTAL', 0)) * 6.0
        d1eq  = metr / PROD_EQUIPE                          # dias úteis com 1 equipe
        eq_p_prazo = math.ceil(d1eq / DU_CONTRATO)         # equipes p/ caber no prazo
        neq   = min(MAX_EQ_NUC, eq_p_prazo)                # limitado a MAX_EQ_NUC
        dias  = math.ceil(d1eq / neq)                       # dias úteis com neq equipes
        n['_neq']  = neq
        n['_dias'] = dias
        n['_fase2'] = (eq_p_prazo > MAX_EQ_NUC)            # não cabe nem com 3 equipes

    # escalonador greedy — fila de equipes (livre_em em dias úteis)
    eq_livre = [0] * MAX_EQ_PROJ

    for n in ativos_cron:
        neq  = n['_neq']
        dias = n['_dias']
        eq_sorted   = sorted(range(MAX_EQ_PROJ), key=lambda i: eq_livre[i])
        escolhidas  = eq_sorted[:neq]
        du_ini      = max(eq_livre[i] for i in escolhidas)
        du_fim      = du_ini + dias
        for i in escolhidas:
            eq_livre[i] = du_fim
        dt_ini_n = _du_para_data_xl(DT_BASE, du_ini) if du_ini > 0 else DT_BASE
        dt_fim_n = _du_para_data_xl(DT_BASE, du_fim)
        n['_dt_ini'] = dt_ini_n.strftime('%d/%m/%Y')
        n['_dt_fim'] = dt_fim_n.strftime('%d/%m/%Y')
        n['_du_fim'] = du_fim

    ws8 = wb.create_sheet('CRONOGRAMA')
    ws8.sheet_view.showGridLines = False
    for col, w in zip('ABCDEFGHI', [12, 40, 10, 14, 14, 8, 6, 10, 18]):
        ws8.column_dimensions[col].width = w

    ws8.merge_cells('A1:I1')
    ws8['A1'] = ('CRONOGRAMA FÍSICO-FINANCEIRO — SEQUÊNCIA DE EXECUÇÃO  '
                 '|  40 equipes · máx 3/núcleo · 6 m/du/equipe  |  Prazo: 16/03/2026 → 31/01/2027')
    ws8['A1'].font = Font(name='Arial', bold=True, size=11, color='FFFFFF')
    ws8['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws8['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws8.row_dimensions[1].height = 22

    # linha de aviso para núcleos FASE_2
    n_fase2 = sum(1 for n in ativos_cron if n.get('_fase2'))
    if n_fase2:
        ws8.merge_cells('A2:I2')
        ws8['A2'] = (f'⚠  {n_fase2} núcleos marcados FASE 2 excedem o prazo mesmo com 3 equipes — '
                     f'requerem subdivisão ou contrato separado')
        ws8['A2'].font = Font(name='Arial', bold=True, size=10, color='7B3800')
        ws8['A2'].fill = PatternFill('solid', start_color='FFE0B2')
        ws8['A2'].alignment = Alignment(horizontal='center', vertical='center')
        ws8.row_dimensions[2].height = 18
        hdr_row = 3
    else:
        hdr_row = 2

    cron_hdrs = ['TAG', 'NOME', 'LIGAÇÕES', 'DATA INÍCIO', 'DATA FIM',
                 'DU', 'EQ', 'CUSTO (R$)', 'OBS']
    for j, h in enumerate(cron_hdrs, 1):
        _estilo_cabecalho(ws8.cell(hdr_row, j), '2E75B6')
        ws8.cell(hdr_row, j, h)

    for i, n in enumerate(ativos_cron, start=hdr_row + 1):
        urg  = n.get('URGENCIA', '') or ''
        fase2 = n.get('_fase2', False)
        bg   = 'FFD0D0' if fase2 else COR_URG_XL.get(urg, 'FFFFFF')
        obs  = 'FASE 2 — excede prazo' if fase2 else ('No prazo' if n['_du_fim'] <= DU_CONTRATO else 'Atenção')
        vals = [
            n.get('TAG'), n.get('NOME'), int(n.get('LIG_TOTAL') or 0),
            n['_dt_ini'], n['_dt_fim'],
            n['_dias'], n['_neq'],
            n.get('C_TOTAL'), obs
        ]
        for j, val in enumerate(vals, 1):
            c = ws8.cell(i, j, val)
            _estilo_dado(c, bg=bg)
            if j == 8:
                c.number_format = 'R$ #,##0.00'

    # ── ABA 9: MEDICAO_MENSAL ────────────────────────────────────────────────
    ws9 = wb.create_sheet('MEDICAO_MENSAL')
    ws9.sheet_view.showGridLines = False

    ws9.merge_cells('A1:E1')
    ws9['A1'] = 'CRONOGRAMA FÍSICO-FINANCEIRO — DISTRIBUIÇÃO MENSAL'
    ws9['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws9['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws9['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws9.row_dimensions[1].height = 24
    for c, w in zip('ABCDE', [10, 20, 20, 20, 20]):
        ws9.column_dimensions[c].width = w

    mm_hdrs = ['MÊS', 'MÊS/ANO', 'CUSTO DIRETO (R$)', 'CUSTO ACUM. (R$)', '% ACUMULADO']
    for j, h in enumerate(mm_hdrs, 1):
        _estilo_cabecalho(ws9.cell(2, j), '2E75B6')
        ws9.cell(2, j, h)

    # distribuição Scurve — 10 meses e meio (contrato 16/03/2026 → 31/01/2027)
    meses = 11   # março/2026 a janeiro/2027
    def scurve(t, total):
        return total * (1 / (1 + math.exp(-0.6 * (t - meses/2))))

    val_prev = 0
    dt = PREMISSAS['dt_inicio']
    for m in range(1, meses + 1):
        val_acum = scurve(m, tc)
        val_mes = val_acum - val_prev
        val_prev = val_acum
        mes_ano = (dt + datetime.timedelta(days=30 * (m - 1))).strftime('%m/%Y')
        row_m = m + 2
        ws9.cell(row_m, 1, m)
        ws9.cell(row_m, 2, mes_ano)
        ws9.cell(row_m, 3, round(val_mes, 2))
        ws9.cell(row_m, 4, f'=SUM(C3:C{row_m})')
        ws9.cell(row_m, 5, f'=D{row_m}/D{meses+2}')
        ws9.cell(row_m, 3).number_format = 'R$ #,##0.00'
        ws9.cell(row_m, 4).number_format = 'R$ #,##0.00'
        ws9.cell(row_m, 5).number_format = '0.0%'
        for j in range(1, 6):
            _estilo_dado(ws9.cell(row_m, j),
                          bg='E8F5E9' if m % 2 == 0 else None)

    # ── ABA 10: ATRIB_QGIS ───────────────────────────────────────────────────
    ws10 = wb.create_sheet('ATRIB_QGIS')
    ws10.sheet_view.showGridLines = False
    ws10.freeze_panes = 'A3'

    ws10.merge_cells('A1:R1')
    ws10['A1'] = 'TABELA DE ATRIBUTOS ENRIQUECIDA — EXPORTAÇÃO QGIS'
    ws10['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws10['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws10['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws10.row_dimensions[1].height = 24

    qgis_cols = [
        ('TAG', 10), ('NOME', 36), ('SETOR', 16), ('MUNICIPIO', 14),
        ('TIPO_TER', 14), ('DIFIC', 8), ('COEF', 8),
        ('LIG_AGUA', 10), ('LIG_ESG', 10), ('LIG_TOTAL', 10),
        ('DOMIC', 10), ('EXT_TOT_M', 14), ('METR_REAL', 14),
        ('C_TOTAL', 18), ('URGENCIA', 12), ('PRIORIDADE', 12),
        ('COR_HM', 10), ('RK_CUSTO', 10),
    ]
    for j, (col, width) in enumerate(qgis_cols, 1):
        ws10.column_dimensions[get_column_letter(j)].width = width
        _estilo_cabecalho(ws10.cell(2, j), '2E75B6')
        ws10.cell(2, j, col)

    for i, n in enumerate(df.to_dict('records'), start=3):
        urg = n.get('URGENCIA', '') or ''
        bg = COR_URG_XL.get(urg, None)
        for j, (col, _) in enumerate(qgis_cols, 1):
            val = n.get(col, '')
            c = ws10.cell(i, j, val)
            _estilo_dado(c, bg=bg if col == 'URGENCIA' else None)
            if col == 'C_TOTAL' and val:
                c.number_format = 'R$ #,##0.00'

    wb.save(output_path)
    log.info(f"Planilha Excel (10 abas) salva: {output_path}")


# ─── MÓDULO 6: SCRIPT SABESP_SANTOS CORRIGIDO ────────────────────────────────

def gerar_sabesp_santos_corrigido(output_path: str) -> None:
    """Gera versão corrigida do sabesp_santos.py com bug QML corrigido."""
    with open('/mnt/user-data/uploads/sabesp_santos.py', 'r', encoding='utf-8') as f:
        codigo = f.read()

    # Correção do bug loadNamedStyle (retorna tuple (bool, str), não bool direto)
    codigo_corrigido = codigo.replace(
        '    if os.path.exists(qml_path):\n        lyr.loadNamedStyle(qml_path)',
        '    if os.path.exists(qml_path):\n'
        '        ok_qml, msg_qml = lyr.loadNamedStyle(qml_path)\n'
        '        if ok_qml:\n'
        '            log.info("QML aplicado com sucesso: %s" % qml_path)\n'
        '        else:\n'
        '            log.warning("QML nao aplicado: %s" % msg_qml)'
    )

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(codigo_corrigido)

    log.info(f"sabesp_santos corrigido salvo: {output_path}")


# ─── ORQUESTRADOR PRINCIPAL ───────────────────────────────────────────────────

def main():
    log.info("=" * 65)
    log.info("  SABESP SANTOS — SISTEMA COMPLETO v1.0")
    log.info("  SE LIGA NA REDE · Santos SP")
    log.info("=" * 65)

    # ── CAMINHOS FIXOS — edite aqui se necessário ──
    PASTA_SABESP  = Path(r'C:/Users/felip/Documents/Santos_SABESP')
    GPKG_FIXO     = PASTA_SABESP / 'ox_nucleos.gpkg'
    OUTPUT_FIXO   = PASTA_SABESP / 'output_sistema'

    # fallback: busca em locais alternativos se o caminho fixo não existir
    candidatos_gpkg = []
    for p in [GPKG_FIXO,
              PASTA_SABESP / 'ox nucleos.gpkg',
              Path.cwd() / 'ox_nucleos.gpkg',
              Path.cwd() / 'ox nucleos.gpkg',
              Path.home() / 'Documents' / 'Santos_SABESP' / 'ox_nucleos.gpkg']:
        if p.exists():
            candidatos_gpkg.append(p)
    try:
        for nome in ['ox_nucleos.gpkg', 'ox nucleos.gpkg']:
            p = Path(__file__).resolve().parent / nome
            if p.exists():
                candidatos_gpkg.insert(0, p)
    except NameError:
        pass

    if not candidatos_gpkg:
        log.error("=" * 65)
        log.error("  GPKG NAO ENCONTRADO!")
        log.error(f"  Esperado em: {GPKG_FIXO}")
        log.error("  Verifique se o arquivo ox_nucleos.gpkg está na pasta.")
        log.error("=" * 65)
        return

    gpkg = str(candidatos_gpkg[0])
    # output sempre na pasta Santos_SABESP, nunca em pasta temporária
    out  = OUTPUT_FIXO
    out.mkdir(parents=True, exist_ok=True)

    log.info(f"  GPKG : {gpkg}")
    log.info(f"  Out  : {out}")

    # ── 1. Carregar dados ──
    log.info("[1/7] Carregando dados do GPKG...")
    df, dict_poli = carregar_dados(gpkg)

    # ── 2. Tabela de atributos enriquecida ──
    log.info("[2/7] Gerando tabela de atributos avançada...")
    df = gerar_tabela_atributos(df)

    # ── 2B. Recalcular cronograma (substituir dados do GPKG) ──
    import math as _math
    _PROD = 6.0; _M_LIG = 6.0; _MAX_EQ_NUC = 3; _MAX_EQ_PROJ = 40
    _DU_CONTRATO = 229; _DT_BASE = PREMISSAS['dt_inicio']

    def _du_to_date(n_du, base=_DT_BASE):
        import datetime as _dt
        semanas = n_du // 5; resto = n_du % 5
        return base + _dt.timedelta(weeks=semanas, days=resto)

    # ordenar por ligações desc para escalonamento
    df_cron = df[df['LIG_TOTAL'] > 0].copy()
    df_cron = df_cron.sort_values('LIG_TOTAL', ascending=False)

    _eq_livre = [0] * _MAX_EQ_PROJ
    _cron_map = {}  # TAG -> (dias_du, n_eq, ini_du, fim_du, fase2)

    for _, row in df_cron.iterrows():
        metr = float(row.get('METR_REAL') or 0) or float(row['LIG_TOTAL']) * _M_LIG
        d1eq = metr / _PROD
        eq_p_prazo = _math.ceil(d1eq / _DU_CONTRATO)
        neq = min(_MAX_EQ_NUC, max(1, eq_p_prazo))
        dias = _math.ceil(d1eq / neq)
        fase2 = eq_p_prazo > _MAX_EQ_NUC
        slots = sorted(range(_MAX_EQ_PROJ), key=lambda i: _eq_livre[i])[:neq]
        ini_du = max(_eq_livre[s] for s in slots)
        fim_du = ini_du + dias
        for s in slots:
            _eq_livre[s] = fim_du
        _cron_map[row['TAG']] = {
            'DIAS_NEC': dias,
            'N_EQUIPES': neq,
            'DATA_INI': _du_to_date(ini_du).strftime('%d/%m/%Y') if ini_du > 0 else _DT_BASE.strftime('%d/%m/%Y'),
            'DATA_FIM': _du_to_date(fim_du).strftime('%d/%m/%Y'),
            'MESES': round(dias / 22, 1),
            'EQ_30D': neq,
            'FASE2': fase2,
        }

    # aplicar ao df
    for col in ['DIAS_NEC', 'DATA_INI', 'DATA_FIM', 'MESES', 'EQ_30D']:
        df[col] = df['TAG'].map(lambda t, c=col: _cron_map.get(t, {}).get(c, df.loc[df['TAG']==t, c].values[0] if c in df.columns and len(df.loc[df['TAG']==t]) else None))
    log.info("Cronograma recalculado: 40eq / máx 3/núcleo / 6m·du⁻¹ / maior ligações primeiro")

    # ── 3. Grafo de rede ──
    log.info("[3/7] Construindo grafo de rede (MST)...")
    G, mst = construir_grafo_rede(df)
    metragem = calcular_metragem_rede(df, mst)
    df_elev = localizar_elevatórias(df)

    # ── 4. Mapas ──
    log.info("[4/7] Gerando mapas...")
    gerar_mapa_calor_completo(df, dict_poli,
                               str(out / 'mapa_calor_urgencia.png'))
    gerar_mapa_metricas(df, dict_poli,
                          str(out / 'mapa_metricas.png'))
    gerar_mapa_rede_grafo(df, mst,
                            str(out / 'mapa_rede_grafo.png'))

    # ── 4B. SHP por núcleo ──
    log.info("[4B] Exportando SHPs por núcleo...")
    exportar_shp_por_nucleo(df, dict_poli, out)

    # ── 5. Planilha Excel ──
    log.info("[5/7] Gerando planilha Excel (10 abas)...")
    gerar_planilha_excel(df, metragem, df_elev,
                          str(out / 'planejamento_sabesp_completo.xlsx'))

    # ── 6. CSV tabela de atributos ──
    log.info("[6/7] Salvando CSV de atributos...")
    df.to_csv(str(out / 'tabela_atributos_completa.csv'),
              index=False, encoding='utf-8-sig')

    # ── 7. Script corrigido ──
    log.info("[7/7] Gerando sabesp_santos corrigido...")
    gerar_sabesp_santos_corrigido(str(out / 'sabesp_santos_v7_corrigido.py'))

    # sumário final
    ativos = df[df['LIG_TOTAL'] > 0]
    log.info("=" * 65)
    log.info("  ✅ CONCLUÍDO")
    log.info(f"  Núcleos processados : {len(df)}")
    log.info(f"  Núcleos ativos      : {len(ativos)}")
    log.info(f"  Total ligações      : {int(ativos['LIG_TOTAL'].sum()):,}")
    log.info(f"  Custo total         : R$ {ativos['C_TOTAL'].sum():,.2f}")
    log.info(f"  Extensão MST        : {sum(d['weight'] for _,_,d in mst.edges(data=True))/1000:.1f} km")
    log.info(f"  Elevatórias/Boosters: {len(df_elev)}")
    log.info(f"  Arquivos gerados em : {out}")
    log.info("=" * 65)


if __name__ == "__main__":
    main()  ws5.cell(tot_row_ag, 6).number_format = 'R$ #,##0.00'
    for j in range(2, 7):
        _estilo_dado(ws5.cell(tot_row_ag, j), bg='DCE6F1', bold=True)

    ws5.cell(tot_row_ag + 2, 1, 'REDE DE ESGOTO').font = Font(
        name='Arial', bold=True, size=11, color='2E75B6')
    es_hdrs = ['DIÂMETRO', 'EXTENSÃO (m)', 'C/ 10% perdas (m)', 'PVC R$/m', 'CUSTO R$']
    for j, h in enumerate(es_hdrs, 2):
        _estilo_cabecalho(ws5.cell(tot_row_ag + 3, j), '2E75B6')
        ws5.cell(tot_row_ag + 3, j, h)

    preco_es = {150: 120.0, 200: 160.0, 250: 195.0, 300: 230.0, 400: 295.0}
    start_es = tot_row_ag + 4
    for i, (dn, metros) in enumerate(metragem['esgoto'].items(), start=start_es):
        d = int(dn.replace('DN', ''))
        preco = preco_es.get(d, 200.0)
        ws5.cell(i, 2, dn)
        ws5.cell(i, 3, round(metros / 1.1, 1))
        ws5.cell(i, 4, metros)
        ws5.cell(i, 5, preco)
        ws5.cell(i, 6, f'=D{i}*E{i}')
        ws5.cell(i, 6).number_format = 'R$ #,##0.00'
        for j in range(2, 7):
            _estilo_dado(ws5.cell(i, j))
    tot_row_es = start_es + len(metragem['esgoto'])
    ws5.cell(tot_row_es, 2, 'TOTAL ESGOTO')
    ws5.cell(tot_row_es, 4, f'=SUM(D{start_es}:D{tot_row_es-1})')
    ws5.cell(tot_row_es, 6, f'=SUM(F{start_es}:F{tot_row_es-1})')
    ws5.cell(tot_row_es, 6).number_format = 'R$ #,##0.00'
    for j in range(2, 7):
        _estilo_dado(ws5.cell(tot_row_es, j), bg='DCE6F1', bold=True)

    # ── ABA 6: CUSTOS_DETALHADOS ─────────────────────────────────────────────
    ws6 = wb.create_sheet('CUSTOS_DETALHADOS')
    ws6.sheet_view.showGridLines = False
    ws6.column_dimensions['A'].width = 12
    ws6.column_dimensions['B'].width = 40
    for c in 'CDEFGHIJKLM':
        ws6.column_dimensions[c].width = 14

    ws6.merge_cells('A1:M1')
    ws6['A1'] = 'CUSTOS DETALHADOS POR NÚCLEO — COMPOSIÇÃO ORÇAMENTÁRIA'
    ws6['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws6['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws6['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws6.row_dimensions[1].height = 24
    ws6.freeze_panes = 'A3'

    custo_hdrs = ['TAG', 'NOME', 'Rede Água', 'Rede Esgoto', 'Escavação',
                   'Reaterro', 'PVs', 'Ram. Água', 'Ram. Esgoto',
                   'Pavimento', 'Fixo', 'Subtotal', 'BDI', 'TOTAL']
    for j, h in enumerate(custo_hdrs, 1):
        _estilo_cabecalho(ws6.cell(2, j), '2E75B6')
        ws6.cell(2, j, h)

    campos_custo = ['TAG','NOME','C_RED_AG','C_RED_ES','C_ESCAV','C_REAT',
                    'C_PVS','C_RAM_AG','C_RAM_ES','C_PAVIM','C_FIXO',
                    'C_SUBTOTAL','C_BDI','C_TOTAL']
    for i, n in enumerate(sorted_nucleos, start=3):
        for j, campo in enumerate(campos_custo, 1):
            val = n.get(campo, '')
            c = ws6.cell(i, j, val)
            _estilo_dado(c)
            if j >= 3:
                c.number_format = 'R$ #,##0.00'

    tot6 = len(sorted_nucleos) + 3
    ws6.cell(tot6, 2, 'TOTAL')
    for j in range(3, 15):
        col = get_column_letter(j)
        ws6.cell(tot6, j, f'=SUM({col}3:{col}{tot6-1})')
        ws6.cell(tot6, j).number_format = 'R$ #,##0.00'
        _estilo_dado(ws6.cell(tot6, j), bg='FFF2CC', bold=True)
    _estilo_dado(ws6.cell(tot6, 2), bg='FFF2CC', bold=True)

    # ── ABA 7: COMPARATIVO ───────────────────────────────────────────────────
    ws7 = wb.create_sheet('COMPARATIVO')
    ws7.sheet_view.showGridLines = False
    ws7.column_dimensions['A'].width = 12
    ws7.column_dimensions['B'].width = 36
    for c in 'CDEFG':
        ws7.column_dimensions[c].width = 16

    ws7.merge_cells('A1:G1')
    ws7['A1'] = 'COMPARATIVO ENTRE SETORES — RANKING E EFICIÊNCIA'
    ws7['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws7['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws7['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws7.row_dimensions[1].height = 24

    comp_hdrs = ['TAG', 'NOME', 'RK CUSTO', 'RK LIG', 'RK TEMPO',
                  'EFICIÊNCIA', 'PRIORIDADE']
    for j, h in enumerate(comp_hdrs, 1):
        _estilo_cabecalho(ws7.cell(2, j), '2E75B6')
        ws7.cell(2, j, h)

    sorted_eff = sorted(ativos, key=lambda x: -x.get('EFICIENCIA', 0))
    for i, n in enumerate(sorted_eff, start=3):
        prio = n.get('PRIORIDADE', '')
        bg_prio = {'Alta': 'D0FFD8', 'Media': 'FFFBD0', 'Baixa': 'FFE4C0'}.get(prio, 'FFFFFF')
        vals = [n.get('TAG'), n.get('NOME'), n.get('RK_CUSTO'),
                n.get('RK_LIG'), n.get('RK_TEMPO'), n.get('EFICIENCIA'), prio]
        for j, val in enumerate(vals, 1):
            c = ws7.cell(i, j, val)
            _estilo_dado(c, bg=bg_prio if j == 7 else None)

    # ── ABA 8: CRONOGRAMA ────────────────────────────────────────────────────
    # Lógica: 40 equipes totais, máx 3/núcleo, 6m/du/equipe, prazo 31/01/2027
    # Sequência: maior nº de ligações primeiro
    # Núcleos que não cabem mesmo com 3 equipes → flag FASE_2

    def _du_para_data_xl(base_date, n_du):
        # avança n_du dias úteis (seg-sex) a partir de base_date
        d = base_date; c = 0
        if n_du == 0:
            return d
        while c < n_du:
            d += datetime.timedelta(days=1)
            if d.weekday() < 5:
                c += 1
        return d

    PROD_EQUIPE  = 6.0          # m/dia útil por equipe
    DU_CONTRATO  = 229          # dias úteis 16/03/2026 → 31/01/2027
    MAX_EQ_NUC   = 3            # máx equipes por núcleo
    MAX_EQ_PROJ  = 40           # teto de equipes simultâneas
    DT_BASE      = PREMISSAS['dt_inicio']

    # ordenar por ligações decrescente (maior prioridade primeiro)
    ativos_cron = sorted(ativos, key=lambda x: int(x.get('LIG_TOTAL') or 0), reverse=True)

    # calcular equipes e dias por núcleo
    for n in ativos_cron:
        metr  = float(n.get('METR_REAL') or 0) or float(n.get('LIG_TOTAL', 0)) * 6.0
        d1eq  = metr / PROD_EQUIPE                          # dias úteis com 1 equipe
        eq_p_prazo = math.ceil(d1eq / DU_CONTRATO)         # equipes p/ caber no prazo
        neq   = min(MAX_EQ_NUC, eq_p_prazo)                # limitado a MAX_EQ_NUC
        dias  = math.ceil(d1eq / neq)                       # dias úteis com neq equipes
        n['_neq']  = neq
        n['_dias'] = dias
        n['_fase2'] = (eq_p_prazo > MAX_EQ_NUC)            # não cabe nem com 3 equipes

    # escalonador greedy — fila de equipes (livre_em em dias úteis)
    eq_livre = [0] * MAX_EQ_PROJ

    for n in ativos_cron:
        neq  = n['_neq']
        dias = n['_dias']
        eq_sorted   = sorted(range(MAX_EQ_PROJ), key=lambda i: eq_livre[i])
        escolhidas  = eq_sorted[:neq]
        du_ini      = max(eq_livre[i] for i in escolhidas)
        du_fim      = du_ini + dias
        for i in escolhidas:
            eq_livre[i] = du_fim
        dt_ini_n = _du_para_data_xl(DT_BASE, du_ini) if du_ini > 0 else DT_BASE
        dt_fim_n = _du_para_data_xl(DT_BASE, du_fim)
        n['_dt_ini'] = dt_ini_n.strftime('%d/%m/%Y')
        n['_dt_fim'] = dt_fim_n.strftime('%d/%m/%Y')
        n['_du_fim'] = du_fim

    ws8 = wb.create_sheet('CRONOGRAMA')
    ws8.sheet_view.showGridLines = False
    for col, w in zip('ABCDEFGHI', [12, 40, 10, 14, 14, 8, 6, 10, 18]):
        ws8.column_dimensions[col].width = w

    ws8.merge_cells('A1:I1')
    ws8['A1'] = ('CRONOGRAMA FÍSICO-FINANCEIRO — SEQUÊNCIA DE EXECUÇÃO  '
                 '|  40 equipes · máx 3/núcleo · 6 m/du/equipe  |  Prazo: 16/03/2026 → 31/01/2027')
    ws8['A1'].font = Font(name='Arial', bold=True, size=11, color='FFFFFF')
    ws8['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws8['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws8.row_dimensions[1].height = 22

    # linha de aviso para núcleos FASE_2
    n_fase2 = sum(1 for n in ativos_cron if n.get('_fase2'))
    if n_fase2:
        ws8.merge_cells('A2:I2')
        ws8['A2'] = (f'⚠  {n_fase2} núcleos marcados FASE 2 excedem o prazo mesmo com 3 equipes — '
                     f'requerem subdivisão ou contrato separado')
        ws8['A2'].font = Font(name='Arial', bold=True, size=10, color='7B3800')
        ws8['A2'].fill = PatternFill('solid', start_color='FFE0B2')
        ws8['A2'].alignment = Alignment(horizontal='center', vertical='center')
        ws8.row_dimensions[2].height = 18
        hdr_row = 3
    else:
        hdr_row = 2

    cron_hdrs = ['TAG', 'NOME', 'LIGAÇÕES', 'DATA INÍCIO', 'DATA FIM',
                 'DU', 'EQ', 'CUSTO (R$)', 'OBS']
    for j, h in enumerate(cron_hdrs, 1):
        _estilo_cabecalho(ws8.cell(hdr_row, j), '2E75B6')
        ws8.cell(hdr_row, j, h)

    for i, n in enumerate(ativos_cron, start=hdr_row + 1):
        urg  = n.get('URGENCIA', '') or ''
        fase2 = n.get('_fase2', False)
        bg   = 'FFD0D0' if fase2 else COR_URG_XL.get(urg, 'FFFFFF')
        obs  = 'FASE 2 — excede prazo' if fase2 else ('No prazo' if n['_du_fim'] <= DU_CONTRATO else 'Atenção')
        vals = [
            n.get('TAG'), n.get('NOME'), int(n.get('LIG_TOTAL') or 0),
            n['_dt_ini'], n['_dt_fim'],
            n['_dias'], n['_neq'],
            n.get('C_TOTAL'), obs
        ]
        for j, val in enumerate(vals, 1):
            c = ws8.cell(i, j, val)
            _estilo_dado(c, bg=bg)
            if j == 8:
                c.number_format = 'R$ #,##0.00'

    # ── ABA 9: MEDICAO_MENSAL ────────────────────────────────────────────────
    ws9 = wb.create_sheet('MEDICAO_MENSAL')
    ws9.sheet_view.showGridLines = False

    ws9.merge_cells('A1:E1')
    ws9['A1'] = 'CRONOGRAMA FÍSICO-FINANCEIRO — DISTRIBUIÇÃO MENSAL'
    ws9['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws9['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws9['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws9.row_dimensions[1].height = 24
    for c, w in zip('ABCDE', [10, 20, 20, 20, 20]):
        ws9.column_dimensions[c].width = w

    mm_hdrs = ['MÊS', 'MÊS/ANO', 'CUSTO DIRETO (R$)', 'CUSTO ACUM. (R$)', '% ACUMULADO']
    for j, h in enumerate(mm_hdrs, 1):
        _estilo_cabecalho(ws9.cell(2, j), '2E75B6')
        ws9.cell(2, j, h)

    # distribuição Scurve — 10 meses e meio (contrato 16/03/2026 → 31/01/2027)
    meses = 11   # março/2026 a janeiro/2027
    def scurve(t, total):
        return total * (1 / (1 + math.exp(-0.6 * (t - meses/2))))

    val_prev = 0
    dt = PREMISSAS['dt_inicio']
    for m in range(1, meses + 1):
        val_acum = scurve(m, tc)
        val_mes = val_acum - val_prev
        val_prev = val_acum
        mes_ano = (dt + datetime.timedelta(days=30 * (m - 1))).strftime('%m/%Y')
        row_m = m + 2
        ws9.cell(row_m, 1, m)
        ws9.cell(row_m, 2, mes_ano)
        ws9.cell(row_m, 3, round(val_mes, 2))
        ws9.cell(row_m, 4, f'=SUM(C3:C{row_m})')
        ws9.cell(row_m, 5, f'=D{row_m}/D{meses+2}')
        ws9.cell(row_m, 3).number_format = 'R$ #,##0.00'
        ws9.cell(row_m, 4).number_format = 'R$ #,##0.00'
        ws9.cell(row_m, 5).number_format = '0.0%'
        for j in range(1, 6):
            _estilo_dado(ws9.cell(row_m, j),
                          bg='E8F5E9' if m % 2 == 0 else None)

    # ── ABA 10: ATRIB_QGIS ───────────────────────────────────────────────────
    ws10 = wb.create_sheet('ATRIB_QGIS')
    ws10.sheet_view.showGridLines = False
    ws10.freeze_panes = 'A3'

    ws10.merge_cells('A1:R1')
    ws10['A1'] = 'TABELA DE ATRIBUTOS ENRIQUECIDA — EXPORTAÇÃO QGIS'
    ws10['A1'].font = Font(name='Arial', bold=True, size=12, color='FFFFFF')
    ws10['A1'].fill = PatternFill('solid', start_color='1F3864')
    ws10['A1'].alignment = Alignment(horizontal='center', vertical='center')
    ws10.row_dimensions[1].height = 24

    qgis_cols = [
        ('TAG', 10), ('NOME', 36), ('SETOR', 16), ('MUNICIPIO', 14),
        ('TIPO_TER', 14), ('DIFIC', 8), ('COEF', 8),
        ('LIG_AGUA', 10), ('LIG_ESG', 10), ('LIG_TOTAL', 10),
        ('DOMIC', 10), ('EXT_TOT_M', 14), ('METR_REAL', 14),
        ('C_TOTAL', 18), ('URGENCIA', 12), ('PRIORIDADE', 12),
        ('COR_HM', 10), ('RK_CUSTO', 10),
    ]
    for j, (col, width) in enumerate(qgis_cols, 1):
        ws10.column_dimensions[get_column_letter(j)].width = width
        _estilo_cabecalho(ws10.cell(2, j), '2E75B6')
        ws10.cell(2, j, col)

    for i, n in enumerate(df.to_dict('records'), start=3):
        urg = n.get('URGENCIA', '') or ''
        bg = COR_URG_XL.get(urg, None)
        for j, (col, _) in enumerate(qgis_cols, 1):
            val = n.get(col, '')
            c = ws10.cell(i, j, val)
            _estilo_dado(c, bg=bg if col == 'URGENCIA' else None)
            if col == 'C_TOTAL' and val:
                c.number_format = 'R$ #,##0.00'

    wb.save(output_path)
    log.info(f"Planilha Excel (10 abas) salva: {output_path}")


# ─── MÓDULO 6: SCRIPT SABESP_SANTOS CORRIGIDO ────────────────────────────────

def gerar_sabesp_santos_corrigido(output_path: str) -> None:
    """Gera versão corrigida do sabesp_santos.py com bug QML corrigido."""
    with open('/mnt/user-data/uploads/sabesp_santos.py', 'r', encoding='utf-8') as f:
        codigo = f.read()

    # Correção do bug loadNamedStyle (retorna tuple (bool, str), não bool direto)
    codigo_corrigido = codigo.replace(
        '    if os.path.exists(qml_path):\n        lyr.loadNamedStyle(qml_path)',
        '    if os.path.exists(qml_path):\n'
        '        ok_qml, msg_qml = lyr.loadNamedStyle(qml_path)\n'
        '        if ok_qml:\n'
        '            log.info("QML aplicado com sucesso: %s" % qml_path)\n'
        '        else:\n'
        '            log.warning("QML nao aplicado: %s" % msg_qml)'
    )

    with open(output_path, 'w', encoding='utf-8') as f:
        f.write(codigo_corrigido)

    log.info(f"sabesp_santos corrigido salvo: {output_path}")


# ─── ORQUESTRADOR PRINCIPAL ───────────────────────────────────────────────────

def main():
    log.info("=" * 65)
    log.info("  SABESP SANTOS — SISTEMA COMPLETO v1.0")
    log.info("  SE LIGA NA REDE · Santos SP")
    log.info("=" * 65)

    # ── CAMINHOS FIXOS — edite aqui se necessário ──
    PASTA_SABESP  = Path(r'C:/Users/felip/Documents/Santos_SABESP')
    GPKG_FIXO     = PASTA_SABESP / 'ox_nucleos.gpkg'
    OUTPUT_FIXO   = PASTA_SABESP / 'output_sistema'

    # fallback: busca em locais alternativos se o caminho fixo não existir
    candidatos_gpkg = []
    for p in [GPKG_FIXO,
              PASTA_SABESP / 'ox nucleos.gpkg',
              Path.cwd() / 'ox_nucleos.gpkg',
              Path.cwd() / 'ox nucleos.gpkg',
              Path.home() / 'Documents' / 'Santos_SABESP' / 'ox_nucleos.gpkg']:
        if p.exists():
            candidatos_gpkg.append(p)
    try:
        for nome in ['ox_nucleos.gpkg', 'ox nucleos.gpkg']:
            p = Path(__file__).resolve().parent / nome
            if p.exists():
                candidatos_gpkg.insert(0, p)
    except NameError:
        pass

    if not candidatos_gpkg:
        log.error("=" * 65)
        log.error("  GPKG NAO ENCONTRADO!")
        log.error(f"  Esperado em: {GPKG_FIXO}")
        log.error("  Verifique se o arquivo ox_nucleos.gpkg está na pasta.")
        log.error("=" * 65)
        return

    gpkg = str(candidatos_gpkg[0])
    # output sempre na pasta Santos_SABESP, nunca em pasta temporária
    out  = OUTPUT_FIXO
    out.mkdir(parents=True, exist_ok=True)

    log.info(f"  GPKG : {gpkg}")
    log.info(f"  Out  : {out}")

    # ── 1. Carregar dados ──
    log.info("[1/7] Carregando dados do GPKG...")
    df, dict_poli = carregar_dados(gpkg)

    # ── 2. Tabela de atributos enriquecida ──
    log.info("[2/7] Gerando tabela de atributos avançada...")
    df = gerar_tabela_atributos(df)

    # ── 2B. Recalcular cronograma (substituir dados do GPKG) ──
    import math as _math
    _PROD = 6.0; _M_LIG = 6.0; _MAX_EQ_NUC = 3; _MAX_EQ_PROJ = 40
    _DU_CONTRATO = 229; _DT_BASE = PREMISSAS['dt_inicio']

    def _du_to_date(n_du, base=_DT_BASE):
        import datetime as _dt
        semanas = n_du // 5; resto = n_du % 5
        return base + _dt.timedelta(weeks=semanas, days=resto)

    # ordenar por ligações desc para escalonamento
    df_cron = df[df['LIG_TOTAL'] > 0].copy()
    df_cron = df_cron.sort_values('LIG_TOTAL', ascending=False)

    _eq_livre = [0] * _MAX_EQ_PROJ
    _cron_map = {}  # TAG -> (dias_du, n_eq, ini_du, fim_du, fase2)

    for _, row in df_cron.iterrows():
        metr = float(row.get('METR_REAL') or 0) or float(row['LIG_TOTAL']) * _M_LIG
        d1eq = metr / _PROD
        eq_p_prazo = _math.ceil(d1eq / _DU_CONTRATO)
        neq = min(_MAX_EQ_NUC, max(1, eq_p_prazo))
        dias = _math.ceil(d1eq / neq)
        fase2 = eq_p_prazo > _MAX_EQ_NUC
        slots = sorted(range(_MAX_EQ_PROJ), key=lambda i: _eq_livre[i])[:neq]
        ini_du = max(_eq_livre[s] for s in slots)
        fim_du = ini_du + dias
        for s in slots:
            _eq_livre[s] = fim_du
        _cron_map[row['TAG']] = {
            'DIAS_NEC': dias,
            'N_EQUIPES': neq,
            'DATA_INI': _du_to_date(ini_du).strftime('%d/%m/%Y') if ini_du > 0 else _DT_BASE.strftime('%d/%m/%Y'),
            'DATA_FIM': _du_to_date(fim_du).strftime('%d/%m/%Y'),
            'MESES': round(dias / 22, 1),
            'EQ_30D': neq,
            'FASE2': fase2,
        }

    # aplicar ao df
    for col in ['DIAS_NEC', 'DATA_INI', 'DATA_FIM', 'MESES', 'EQ_30D']:
        df[col] = df['TAG'].map(lambda t, c=col: _cron_map.get(t, {}).get(c, df.loc[df['TAG']==t, c].values[0] if c in df.columns and len(df.loc[df['TAG']==t]) else None))
    log.info("Cronograma recalculado: 40eq / máx 3/núcleo / 6m·du⁻¹ / maior ligações primeiro")

    # ── 3. Grafo de rede ──
    log.info("[3/7] Construindo grafo de rede (MST)...")
    G, mst = construir_grafo_rede(df)
    metragem = calcular_metragem_rede(df, mst)
    df_elev = localizar_elevatórias(df)

    # ── 4. Mapas ──
    log.info("[4/7] Gerando mapas...")
    gerar_mapa_calor_completo(df, dict_poli,
                               str(out / 'mapa_calor_urgencia.png'))
    gerar_mapa_metricas(df, dict_poli,
                          str(out / 'mapa_metricas.png'))
    gerar_mapa_rede_grafo(df, mst,
                            str(out / 'mapa_rede_grafo.png'))

    # ── 4B. SHP por núcleo ──
    log.info("[4B] Exportando SHPs por núcleo...")
    exportar_shp_por_nucleo(df, dict_poli, out)

    # ── 5. Planilha Excel ──
    log.info("[5/7] Gerando planilha Excel (10 abas)...")
    gerar_planilha_excel(df, metragem, df_elev,
                          str(out / 'planejamento_sabesp_completo.xlsx'))

    # ── 6. CSV tabela de atributos ──
    log.info("[6/7] Salvando CSV de atributos...")
    df.to_csv(str(out / 'tabela_atributos_completa.csv'),
              index=False, encoding='utf-8-sig')

    # ── 7. Script corrigido ──
    log.info("[7/7] Gerando sabesp_santos corrigido...")
    gerar_sabesp_santos_corrigido(str(out / 'sabesp_santos_v7_corrigido.py'))

    # sumário final
    ativos = df[df['LIG_TOTAL'] > 0]
    log.info("=" * 65)
    log.info("  ✅ CONCLUÍDO")
    log.info(f"  Núcleos processados : {len(df)}")
    log.info(f"  Núcleos ativos      : {len(ativos)}")
    log.info(f"  Total ligações      : {int(ativos['LIG_TOTAL'].sum()):,}")
    log.info(f"  Custo total         : R$ {ativos['C_TOTAL'].sum():,.2f}")
    log.info(f"  Extensão MST        : {sum(d['weight'] for _,_,d in mst.edges(data=True))/1000:.1f} km")
    log.info(f"  Elevatórias/Boosters: {len(df_elev)}")
    log.info(f"  Arquivos gerados em : {out}")
    log.info("=" * 65)


if __name__ == "__main__":
    main()
