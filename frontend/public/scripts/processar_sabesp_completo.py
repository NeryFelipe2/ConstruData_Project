# =============================================================================
# processar_sabesp_completo.py
# Sistema de Planejamento de Obra – Rede de Esgoto Sanitário SABESP
# Engenharia de Saneamento | Normas: ABNT NBR 9649, 12207, 9814, 7229
#
# GERA:
#   1. tabela_saneamento_final.csv  → CSV com todos os atributos por trecho
#   2. importar_pvs_obra.gms        → Script Global Mapper (pontos PV)
#   3. importar_trechos_obra.gms    → Script Global Mapper (linhas de trecho)
#   4. quantitativos_obra.xlsx      → Planilha Excel completa de quantitativos
#   5. extrair_civil3d.lsp          → Script AutoLISP para Civil 3D / ProSaneamento
# =============================================================================

import pandas as pd
import numpy as np
import re, logging, sys, textwrap
from pathlib import Path

try:
    import openpyxl
    from openpyxl.styles import (PatternFill, Font, Alignment, Border, Side)
    from openpyxl.utils import get_column_letter
    EXCEL_OK = True
except ImportError:
    EXCEL_OK = False
    print("[AVISO] openpyxl nao instalado. Execute: pip install openpyxl")

# ─── Logging ──────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)])
log = logging.getLogger(__name__)

# ══════════════════════════════════════════════════════════════════════════════
# PARÂMETROS DE PROJETO — AJUSTE CONFORME NECESSIDADE
# Referências: ABNT NBR 9649:1986, NBR 12207:1992, NBR 9814:2012
# ══════════════════════════════════════════════════════════════════════════════
P = {
    # ── Geometria da vala ────────────────────────────────────────────────────
    # ABNT NBR 9649 Tab.1: largura mínima = DN + 2*folga (mín 0,60m)
    "largura_minima_m":      0.80,   # largura mínima de vala (m)
    "folga_lateral_m":       0.15,   # folga lateral mínima por lado
    "talude_hv":             0.00,   # talude H:V (0=vertical; 0.25=1:4)
    # Obs: taludes obrigatórios em solo arenoso/instável (NR-18)

    # ── Lastro e envoltório (ABNT NBR 9649 item 5.4) ─────────────────────────
    "lastro_areia_m":        0.10,   # espessura lastro areia fina (≥0,10m)
    "envoltorio_areia_m":    0.30,   # areia acima da geratriz superior (≥DN/3)

    # ── Dreno de fundo (quando necessário) ────────────────────────────────────
    "dreno_brita_m":         0.20,   # brita ao redor do tubo dreno
    "dreno_ativo":           True,   # incluir dreno nos quantitativos

    # ── Reaterro (ABNT NBR 9814:2012) ────────────────────────────────────────
    "reaterro_camadas_m":    0.20,   # espessura máxima por camada compactada
    "fator_empolamento":     1.30,   # fator de empolamento do solo escavado

    # ── Pavimentação / recomposição ───────────────────────────────────────────
    # Percentuais típicos de área por tipo de revestimento
    "perc_asfalto":          0.55,   # vias asfaltadas
    "perc_passeio":          0.30,   # calçadas / passeios
    "perc_terra":            0.15,   # área verde / terra batida
    "bgs_espessura_m":       0.15,   # Base Granular Seca (BGS)
    "cbuq_espessura_m":      0.05,   # CBUQ usinado quente

    # ── PV – Poço de Visita (ABNT NBR 9649 / projeto SABESP) ─────────────────
    "pv_diam_int_m":         1.20,   # diâmetro interno (m)
    "pv_espessura_parede_m": 0.12,   # espessura parede de concreto
    "pv_laje_esp_m":         0.12,   # laje de fundo
    "pv_concreto_fck":       25,     # MPa (fck do concreto)
    # Volume de escavação do PV: cilindro + folga
    "pv_folga_exc_m":        0.30,   # folga extra para formas

    # ── Produtividade (dias úteis) ────────────────────────────────────────────
    "prod_escavacao_m3d":    80,     # retroescavadeira + caminhão
    "prod_assentamento_md":  80,     # assentamento tubulação c/ berço
    "prod_reaterro_m3d":    100,     # compactador vibratório
    "prod_revestimento_m2d": 150,    # recomposição de pavimento
    "prod_pv_und_dia":         3,    # PVs montados por dia

    # ── Caminhos ─────────────────────────────────────────────────────────────
    "csv_entrada": "C:/PROJETOS/SABESP/03_SAIDAS/tabela_saneamento_final.csv",
    "dir_saidas":  "C:/PROJETOS/SABESP/03_SAIDAS",
    "dir_scripts": "C:/PROJETOS/SABESP/02_SCRIPTS",
}

# ══════════════════════════════════════════════════════════════════════════════
# 1. LEITURA DO CSV DE ENTRADA
# ══════════════════════════════════════════════════════════════════════════════
def ler_csv(caminho):
    for enc in ["cp1252","latin-1","utf-8"]:
        try:
            df = pd.read_csv(caminho, sep=";", encoding=enc, decimal=",", dtype=str)
            num_cols = ["X","Y","Extensao_m","Diametro_mm","Declividade",
                        "Cota_Ter_Montante","Cota_Col_Montante","Prof_Col_Montante",
                        "Cota_Ter_Jusante","Cota_Col_Jusante","Prof_Col_Jusante",
                        "PROF_CALC_M","PROF_CALC_J","PROF_MEDIA","VOL_EXC_M3",
                        # nomes alternativos
                        "Extensao","Diametro","Cota_Ter_M","Cota_Col_M","Prof_Col_M",
                        "Cota_Ter_J","Cota_Col_J","Prof_Col_J"]
            for c in num_cols:
                if c in df.columns:
                    df[c] = pd.to_numeric(df[c].astype(str).str.replace(",","."), errors="coerce")
            log.info(f"  CSV lido: {len(df)} trechos ({enc})")
            return df
        except Exception as e:
            log.warning(f"  enc {enc}: {e}")
    raise RuntimeError(f"Falha ao ler {caminho}")


# ══════════════════════════════════════════════════════════════════════════════
# 2. CÁLCULO DE QUANTITATIVOS (ABNT NBR)
# ══════════════════════════════════════════════════════════════════════════════
def _col(df, *nomes):
    """Retorna série da primeira coluna encontrada."""
    for n in nomes:
        if n in df.columns: return df[n]
    return pd.Series(np.nan, index=df.index)

def calcular_quantitativos(df, p):
    d = df.copy()

    # Normalizar nomes de colunas
    ext  = _col(d, "Extensao_m", "Extensao", "Extensão_m")
    dn_mm= _col(d, "Diametro_mm","Diametro","Diâmetro_mm")
    hm   = _col(d, "PROF_CALC_M","PROF_MEDIA")
    hj   = _col(d, "PROF_CALC_J","PROF_MEDIA")
    prof = _col(d, "PROF_MEDIA")

    d["_EXT"]  = pd.to_numeric(ext,   errors="coerce").fillna(0)
    d["_DN_m"] = pd.to_numeric(dn_mm, errors="coerce").fillna(200) / 1000.0
    d["_PROF"] = pd.to_numeric(prof,  errors="coerce").fillna(1.0)
    d["_HM"]   = pd.to_numeric(hm,    errors="coerce").fillna(d["_PROF"])
    d["_HJ"]   = pd.to_numeric(hj,    errors="coerce").fillna(d["_PROF"])

    # ── Largura real da vala ─────────────────────────────────────────────────
    # NBR 9649 Tab.1: B ≥ DN + 2*folga  e  B ≥ largura_minima
    larg_min = d["_DN_m"] + 2*p["folga_lateral_m"]
    d["LARG_VALA_m"] = larg_min.clip(lower=p["largura_minima_m"]).round(3)

    # ── ESCAVAÇÃO ────────────────────────────────────────────────────────────
    # Seção trapezoidal: A = (B + n*H)*H
    d["SEC_ESC_m2"]  = ((d["LARG_VALA_m"] + p["talude_hv"]*d["_PROF"]) * d["_PROF"]).round(3)
    d["VOL_ESC_m3"]  = (d["SEC_ESC_m2"] * d["_EXT"]).round(2)

    # ── LASTRO DE AREIA (NBR 9649 item 5.4.1) ────────────────────────────────
    d["VOL_LASTRO_AREIA_m3"] = (d["LARG_VALA_m"] * p["lastro_areia_m"] * d["_EXT"]).round(2)

    # ── ENVOLTÓRIO DE AREIA (acima da geratriz superior) ─────────────────────
    area_tubo = (np.pi * (d["_DN_m"]/2)**2)
    d["VOL_ENV_AREIA_m3"] = ((d["LARG_VALA_m"] * p["envoltorio_areia_m"] - area_tubo)
                              * d["_EXT"]).clip(lower=0).round(2)

    # ── DRENO COM BRITA E AREIA ───────────────────────────────────────────────
    if p["dreno_ativo"]:
        d["VOL_DRENO_BRITA_m3"] = (d["LARG_VALA_m"] * p["dreno_brita_m"] * d["_EXT"]).round(2)
    else:
        d["VOL_DRENO_BRITA_m3"] = 0.0

    # ── REATERRO COMPACTADO (NBR 9814) ───────────────────────────────────────
    vol_tubo    = area_tubo * d["_EXT"]
    vol_material= d["VOL_LASTRO_AREIA_m3"] + d["VOL_ENV_AREIA_m3"] + d["VOL_DRENO_BRITA_m3"]
    d["VOL_REATERRO_m3"] = (d["VOL_ESC_m3"] - vol_tubo - vol_material).clip(lower=0).round(2)
    d["VOL_EXCEDENTE_m3"]= (d["VOL_ESC_m3"] * (p["fator_empolamento"]-1)).round(2)

    # ── TUBULAÇÃO ─────────────────────────────────────────────────────────────
    d["COMP_TUBO_m"]  = d["_EXT"].round(2)
    d["DN_mm"]        = (d["_DN_m"]*1000).astype(int)

    # ── PAVIMENTAÇÃO / RECOMPOSIÇÃO ───────────────────────────────────────────
    d["AREA_TOTAL_PAVTO_m2"] = (d["LARG_VALA_m"] * d["_EXT"]).round(2)
    d["AREA_ASFALTO_m2"]     = (d["AREA_TOTAL_PAVTO_m2"] * p["perc_asfalto"]).round(2)
    d["AREA_PASSEIO_m2"]     = (d["AREA_TOTAL_PAVTO_m2"] * p["perc_passeio"]).round(2)
    d["AREA_TERRA_m2"]       = (d["AREA_TOTAL_PAVTO_m2"] * p["perc_terra"]).round(2)
    d["VOL_BGS_m3"]          = (d["AREA_ASFALTO_m2"] * p["bgs_espessura_m"]).round(2)
    d["VOL_CBUQ_m3"]         = (d["AREA_ASFALTO_m2"] * p["cbuq_espessura_m"]).round(2)

    # ── PV – ESCAVAÇÃO ────────────────────────────────────────────────────────
    diam_exc_pv = p["pv_diam_int_m"] + 2*p["pv_espessura_parede_m"] + 2*p["pv_folga_exc_m"]
    d["PROF_PV_m"]    = d["_HM"].round(3)
    d["VOL_ESC_PV_m3"]= (np.pi*(diam_exc_pv/2)**2 * d["PROF_PV_m"]).round(2)
    d["VOL_CONC_PV_m3"]= (
        # parede cilíndrica
        np.pi*((p["pv_diam_int_m"]/2 + p["pv_espessura_parede_m"])**2 -
                (p["pv_diam_int_m"]/2)**2) * d["PROF_PV_m"] +
        # laje de fundo
        np.pi*((p["pv_diam_int_m"]/2 + p["pv_espessura_parede_m"])**2) * p["pv_laje_esp_m"]
    ).round(3)

    # ── PRAZO POR TRECHO (dias úteis) ─────────────────────────────────────────
    d["DIAS_ESC"]    = (d["VOL_ESC_m3"]      / p["prod_escavacao_m3d"]).clip(lower=0.5).round(1)
    d["DIAS_ASS"]    = (d["COMP_TUBO_m"]     / p["prod_assentamento_md"]).clip(lower=0.5).round(1)
    d["DIAS_REAT"]   = (d["VOL_REATERRO_m3"] / p["prod_reaterro_m3d"]).clip(lower=0.5).round(1)
    d["DIAS_REVEST"] = (d["AREA_ASFALTO_m2"] / p["prod_revestimento_m2d"]).clip(lower=0.25).round(1)
    d["DIAS_TOTAL"]  = (d[["DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST"]].sum(axis=1)).round(1)

    # ── FAIXA DE PROFUNDIDADE (para custo unitário diferenciado) ─────────────
    # SINAPI / TCPO classificam por faixas
    bins   = [0, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 99]
    labels = ["0-1,0m","1,0-1,5m","1,5-2,0m","2,0-2,5m","2,5-3,0m","3,0-4,0m",">4,0m"]
    d["FAIXA_PROF"] = pd.cut(d["_PROF"], bins=bins, labels=labels, right=True).astype(str)

    return d


# ══════════════════════════════════════════════════════════════════════════════
# 3. SCRIPT GLOBAL MAPPER — PONTOS (PVs)
# ══════════════════════════════════════════════════════════════════════════════
def gerar_gms_pvs(p):
    csv = p["csv_entrada"].replace("\\","/")
    shp = (p["dir_saidas"]+"/pvs_obra.shp").replace("\\","/")
    dxf = (p["dir_saidas"]+"/pvs_obra.dxf").replace("\\","/")
    return f"""// ============================================================
// Global Mapper Script — PVs Rede de Esgoto SABESP
// Projeção: UTM SIRGAS2000 Zona 23S (EPSG:31983)
// ============================================================

SET_PROJ PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES

// Importar CSV com coordenadas e atributos completos
IMPORT FILENAME="{csv}"
       TYPE=ASCII
       DELIMITER=";"
       DECIMAL_SEP=","
       COORD_X_COL="X"
       COORD_Y_COL="Y"
       IMPORT_TYPE=POINT
       LABEL_COL="Montante"
       ENCODING="cp1252"
       LAYER_DESC="PVs Esgoto"

// Estilo visual dos pontos
EDIT_VECTOR LAYER_DESC="PVs Esgoto"
            POINT_SYMBOL=CIRCLE
            POINT_SIZE=10
            POINT_COLOR=RGB(0,0,200)
            LABEL_ATTR="Montante"
            LABEL_COLOR=RGB(0,0,0)
            LABEL_SIZE=8

// Exportar Shapefile
EXPORT_VECTOR FILENAME="{shp}"
              TYPE=SHAPEFILE
              SHAPE_TYPE=POINT
              ENCODING="UTF-8"
              PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES

// Exportar DXF
EXPORT_VECTOR FILENAME="{dxf}"
              TYPE=DXF
              ENCODING="UTF-8"

ZOOM_TO_LAYER
"""

# ══════════════════════════════════════════════════════════════════════════════
# 4. SCRIPT GLOBAL MAPPER — TRECHOS (LINHAS com atributos)
# ══════════════════════════════════════════════════════════════════════════════
def gerar_gms_trechos(df, p):
    """
    Gera script GMS que cria linhas de trecho entre PV Montante e PV Jusante,
    com TODOS os atributos calculados como campos do shapefile.
    """
    csv_trecho = (p["dir_saidas"]+"/trechos_atributos.csv").replace("\\","/")
    shp_trecho = (p["dir_saidas"]+"/trechos_obra.shp").replace("\\","/")
    dxf_trecho = (p["dir_saidas"]+"/trechos_obra.dxf").replace("\\","/")
    csv_orig   = p["csv_entrada"].replace("\\","/")

    gms = f"""// ============================================================
// Global Mapper Script — Trechos Rede de Esgoto SABESP
// Projeção: UTM SIRGAS2000 Zona 23S (EPSG:31983)
// Atributos calculados por ABNT NBR 9649/9814/12207
// ============================================================

SET_PROJ PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES

// ── Importar PVs como pontos base ──────────────────────────
IMPORT FILENAME="{csv_orig}"
       TYPE=ASCII DELIMITER=";" DECIMAL_SEP=","
       COORD_X_COL="X" COORD_Y_COL="Y"
       IMPORT_TYPE=POINT LABEL_COL="Montante"
       ENCODING="cp1252" LAYER_DESC="PVs_Base"

// ── Importar CSV de trechos com atributos ──────────────────
// (gerado pelo script Python com todos os quantitativos)
IMPORT FILENAME="{csv_trecho}"
       TYPE=ASCII DELIMITER=";" DECIMAL_SEP=","
       COORD_X_COL="X_M" COORD_Y_COL="Y_M"
       COORD_X2_COL="X_J" COORD_Y2_COL="Y_J"
       IMPORT_TYPE=LINE
       LABEL_COL="ID_TRECHO"
       ENCODING="cp1252"
       LAYER_DESC="Trechos Esgoto"

// ── Estilos por faixa de profundidade ──────────────────────
// Verde:  0-1,5m | Amarelo: 1,5-2,5m | Vermelho: >2,5m
EDIT_VECTOR LAYER_DESC="Trechos Esgoto"
            LINE_WIDTH=2
            LINE_COLOR=RGB(0,150,0)

// ── Exportar Shapefile de trechos ──────────────────────────
EXPORT_VECTOR FILENAME="{shp_trecho}"
              TYPE=SHAPEFILE
              SHAPE_TYPE=LINE
              ENCODING="UTF-8"
              ALL_LAYERS=YES
              PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES

// ── Exportar DXF de trechos ────────────────────────────────
EXPORT_VECTOR FILENAME="{dxf_trecho}"
              TYPE=DXF ENCODING="UTF-8"
              ALL_LAYERS=YES

ZOOM_TO_LAYER
"""
    return gms


# ══════════════════════════════════════════════════════════════════════════════
# 5. CSV DE TRECHOS (para o GMS de linhas)
# ══════════════════════════════════════════════════════════════════════════════
def gerar_csv_trechos(df):
    """Gera CSV com coordenadas de início e fim de cada trecho."""
    d = df.copy()
    # Criar dicionário PV → coordenadas
    pv_coord = {}
    for _, row in d.iterrows():
        nome = str(row.get("Montante","")).strip()
        x = row.get("X", np.nan)
        y = row.get("Y", np.nan)
        if pd.notna(x) and pd.notna(y) and nome:
            pv_coord[nome] = (x, y)

    # Construir linha para cada trecho
    rows = []
    for _, row in d.iterrows():
        m = str(row.get("Montante","")).strip()
        j = str(row.get("Jusante","")).strip()
        xm, ym = pv_coord.get(m, (np.nan, np.nan))
        xj, yj = pv_coord.get(j, (np.nan, np.nan))
        rows.append({
            "ID_TRECHO":   f"{m}→{j}",
            "Montante":    m, "Jusante": j,
            "X_M": xm, "Y_M": ym,
            "X_J": xj, "Y_J": yj,
            **{c: row[c] for c in [
                "COMP_TUBO_m","DN_mm","FAIXA_PROF",
                "VOL_ESC_m3","VOL_LASTRO_AREIA_m3","VOL_ENV_AREIA_m3",
                "VOL_DRENO_BRITA_m3","VOL_REATERRO_m3","VOL_EXCEDENTE_m3",
                "AREA_ASFALTO_m2","AREA_PASSEIO_m2","AREA_TERRA_m2",
                "VOL_BGS_m3","VOL_CBUQ_m3","LARG_VALA_m",
                "PROF_PV_m","VOL_ESC_PV_m3","VOL_CONC_PV_m3",
                "DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST","DIAS_TOTAL",
            ] if c in d.columns}
        })
    return pd.DataFrame(rows)


# ══════════════════════════════════════════════════════════════════════════════
# 6. PLANILHA EXCEL DE QUANTITATIVOS
# ══════════════════════════════════════════════════════════════════════════════
def gerar_excel(df, caminho):
    if not EXCEL_OK:
        log.warning("openpyxl nao disponivel — planilha Excel nao gerada")
        return

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # Estilos
    h_fill   = PatternFill("solid", fgColor="1F4E79")
    h2_fill  = PatternFill("solid", fgColor="2E75B6")
    h3_fill  = PatternFill("solid", fgColor="BDD7EE")
    tot_fill = PatternFill("solid", fgColor="FFC000")
    alt_fill = PatternFill("solid", fgColor="DEEAF1")
    h_font   = Font(bold=True, color="FFFFFF", size=11)
    h2_font  = Font(bold=True, color="FFFFFF", size=10)
    h3_font  = Font(bold=True, color="1F4E79", size=10)
    tot_font = Font(bold=True, size=11)
    brd = Border(
        left=Side(style="thin"), right=Side(style="thin"),
        top=Side(style="thin"),  bottom=Side(style="thin"))
    ctr = Alignment(horizontal="center", vertical="center", wrap_text=True)
    num3 = "#,##0.000"
    num2 = "#,##0.00"
    num0 = "#,##0"

    # ── ABA 1: RESUMO EXECUTIVO ────────────────────────────────────────────────
    ws = wb.create_sheet("RESUMO EXECUTIVO")
    ws.sheet_view.showGridLines = False

    def escrever_titulo(ws, linha, texto, cor_fill):
        ws.merge_cells(f"A{linha}:H{linha}")
        c = ws.cell(linha,1,texto)
        c.fill = cor_fill; c.font = h_font; c.alignment = ctr; c.border = brd

    def escrever_secao(ws, linha, texto):
        ws.merge_cells(f"A{linha}:H{linha}")
        c = ws.cell(linha,1,texto)
        c.fill = h2_fill; c.font = h2_font; c.alignment = ctr; c.border = brd

    escrever_titulo(ws, 1, "SABESP — PLANEJAMENTO DE OBRA — REDE DE ESGOTO SANITÁRIO", h_fill)
    escrever_titulo(ws, 2, "QUANTITATIVOS GERAIS | ABNT NBR 9649:1986 / NBR 9814:2012 / NBR 12207:1992", h2_fill)

    # Totais gerais
    totais = [
        ("EXTENSÃO TOTAL DA REDE",         df["COMP_TUBO_m"].sum(),   "m",   ""),
        ("N° DE TRECHOS",                   len(df),                   "und", ""),
        ("N° DE PVs",                       df["Montante"].nunique(),  "und", ""),
        ("PROFUNDIDADE MÉDIA",              df["_PROF"].mean(),        "m",   ""),
        ("",None,"",""),
        ("ESCAVAÇÃO MECANIZADA",            df["VOL_ESC_m3"].sum(),    "m³",  "ABNT NBR 9649 item 5.3"),
        ("LASTRO DE AREIA FINA",            df["VOL_LASTRO_AREIA_m3"].sum(),"m³","NBR 9649 item 5.4.1 ≥0,10m"),
        ("ENVOLTÓRIO DE AREIA",             df["VOL_ENV_AREIA_m3"].sum(),   "m³","NBR 9649 item 5.4.2"),
        ("DRENO — BRITA + AREIA",           df["VOL_DRENO_BRITA_m3"].sum(), "m³",""),
        ("REATERRO COMPACTADO",             df["VOL_REATERRO_m3"].sum(),    "m³","NBR 9814:2012 camadas ≤0,20m"),
        ("EXCEDENTE DE ESCAVAÇÃO (bota-fora)",df["VOL_EXCEDENTE_m3"].sum(), "m³","fator empolamento 1,30"),
        ("",None,"",""),
        ("RECOMPOSIÇÃO ASFÁLTICA (CBUQ)",   df["AREA_ASFALTO_m2"].sum(),  "m²","55% da área de vala"),
        ("BGS — BASE GRANULAR SECA",        df["VOL_BGS_m3"].sum(),       "m³","e=0,15m"),
        ("CBUQ USINADO QUENTE",             df["VOL_CBUQ_m3"].sum(),      "m³","e=0,05m"),
        ("RECOMPOSIÇÃO CALÇADA/PASSEIO",    df["AREA_PASSEIO_m2"].sum(),  "m²","30% da área de vala"),
        ("",None,"",""),
        ("ESCAVAÇÃO PVs",                   df["VOL_ESC_PV_m3"].sum(),    "m³",""),
        ("CONCRETO PVs (fck=25MPa)",        df["VOL_CONC_PV_m3"].sum(),   "m³",""),
        ("",None,"",""),
        ("PRAZO TOTAL ESTIMADO",            df["DIAS_TOTAL"].sum(),        "dias úteis",""),
    ]

    ws.cell(4,1,"SERVIÇO").font=h3_font; ws.cell(4,2,"QUANTIDADE").font=h3_font
    ws.cell(4,3,"UNIDADE").font=h3_font; ws.cell(4,4,"REFERÊNCIA NORMATIVA").font=h3_font
    for cc in [1,2,3,4]:
        ws.cell(4,cc).fill=h3_fill; ws.cell(4,cc).border=brd; ws.cell(4,cc).alignment=ctr

    for i,(nome,val,und,ref) in enumerate(totais, start=5):
        if not nome:
            continue
        c1=ws.cell(i,1,nome); c2=ws.cell(i,2); c3=ws.cell(i,3,und); c4=ws.cell(i,4,ref)
        if val is not None:
            c2.value = round(float(val),2)
            c2.number_format = num2
        fill = alt_fill if i%2==0 else PatternFill("solid", fgColor="FFFFFF")
        for cc in [c1,c2,c3,c4]:
            cc.fill=fill; cc.border=brd
        c1.alignment=Alignment(horizontal="left",vertical="center")
        c2.alignment=ctr; c3.alignment=ctr

    ws.column_dimensions["A"].width = 42
    ws.column_dimensions["B"].width = 16
    ws.column_dimensions["C"].width = 10
    ws.column_dimensions["D"].width = 35

    # ── ABA 2: DETALHAMENTO POR TRECHO ────────────────────────────────────────
    ws2 = wb.create_sheet("DETALHAMENTO TRECHOS")
    ws2.sheet_view.showGridLines = False
    ws2.freeze_panes = "A3"

    colunas = [
        ("Montante",          "PV\nMontante",    12, "txt"),
        ("Jusante",           "PV\nJusante",     12, "txt"),
        ("_PROF",             "Prof.\nMédia (m)",10, num3),
        ("FAIXA_PROF",        "Faixa\nProf.",    11, "txt"),
        ("COMP_TUBO_m",       "Extensão\n(m)",   10, num3),
        ("DN_mm",             "DN\n(mm)",         8, num0),
        ("LARG_VALA_m",       "Larg.\nVala (m)", 10, num3),
        ("VOL_ESC_m3",        "Escavação\n(m³)", 11, num2),
        ("VOL_LASTRO_AREIA_m3","Lastro\nAreia(m³)",11,num2),
        ("VOL_ENV_AREIA_m3",  "Envoltório\nAreia(m³)",12,num2),
        ("VOL_DRENO_BRITA_m3","Dreno\nBrita(m³)",11,num2),
        ("VOL_REATERRO_m3",   "Reaterro\nComp.(m³)",12,num2),
        ("VOL_EXCEDENTE_m3",  "Excedente\nBotafora(m³)",13,num2),
        ("AREA_ASFALTO_m2",   "Recomp.\nAsfalto(m²)",12,num2),
        ("AREA_PASSEIO_m2",   "Recomp.\nPasseio(m²)",12,num2),
        ("VOL_BGS_m3",        "BGS\n(m³)",        9, num2),
        ("VOL_CBUQ_m3",       "CBUQ\n(m³)",       9, num2),
        ("PROF_PV_m",         "Prof.\nPV (m)",     9, num3),
        ("VOL_ESC_PV_m3",     "Esc.\nPV(m³)",      9, num2),
        ("VOL_CONC_PV_m3",    "Conc.\nPV(m³)",     9, num3),
        ("DIAS_TOTAL",        "Prazo\nTotal(d)",   10, num2),
    ]

    # Cabeçalho grupo
    grupos = [
        (1,2,"IDENTIFICAÇÃO"),
        (3,7,"GEOMETRIA E TUBULAÇÃO"),
        (8,13,"TERRAPLENAGEM"),
        (14,17,"PAVIMENTAÇÃO"),
        (18,20,"PVs"),
        (21,21,"PRAZO"),
    ]
    grupo_cores = ["1F4E79","2E75B6","4472C4","70AD47","ED7D31","7030A0"]

    for (c1,c2,titulo),cor in zip(grupos,grupo_cores):
        ws2.merge_cells(start_row=1,start_column=c1,end_row=1,end_column=c2)
        cel = ws2.cell(1,c1,titulo)
        cel.fill=PatternFill("solid",fgColor=cor); cel.font=h_font
        cel.alignment=ctr; cel.border=brd

    for j,(col,titulo,larg,fmt) in enumerate(colunas,1):
        c=ws2.cell(2,j,titulo)
        c.fill=h3_fill; c.font=h3_font; c.alignment=ctr; c.border=brd
        ws2.column_dimensions[get_column_letter(j)].width=larg

    for i,row in df.iterrows():
        alt = (i%2==0)
        rfill = alt_fill if alt else PatternFill("solid",fgColor="FFFFFF")
        for j,(col,_,_,fmt) in enumerate(colunas,1):
            val = row.get(col,"") if col in df.columns else ""
            c=ws2.cell(i+3,j,val if fmt=="txt" else (float(val) if pd.notna(val) and val!="" else ""))
            c.fill=rfill; c.border=brd; c.alignment=ctr
            if fmt not in ("txt",) and val!="" and pd.notna(val):
                c.number_format=fmt

    # Linha de totais
    tot_row = len(df)+3+1
    ws2.cell(tot_row,1,"TOTAL").font=tot_font
    ws2.cell(tot_row,1).fill=tot_fill; ws2.cell(tot_row,1).border=brd
    ws2.merge_cells(start_row=tot_row,start_column=1,end_row=tot_row,end_column=2)
    soma_cols = [c for c in [4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20] if c<=len(colunas)]
    for j in soma_cols:
        col_nome = colunas[j-1][0]
        fmt_nome = colunas[j-1][3]
        try:
            total_val = df[col_nome].sum() if col_nome in df.columns else ""
            c=ws2.cell(tot_row,j,float(total_val) if total_val!="" else "")
            c.fill=tot_fill; c.font=tot_font; c.border=brd; c.alignment=ctr
            if fmt_nome not in ("txt",): c.number_format=fmt_nome
        except: pass

    # ── ABA 3: CRONOGRAMA ─────────────────────────────────────────────────────
    ws3 = wb.create_sheet("CRONOGRAMA")
    ws3.sheet_view.showGridLines = False

    ws3.merge_cells("A1:T1")
    c=ws3.cell(1,1,"CRONOGRAMA FÍSICO DE OBRA — REDE DE ESGOTO SANITÁRIO")
    c.fill=h_fill; c.font=h_font; c.alignment=ctr; c.border=brd

    # Cabeçalhos
    for j,h in enumerate(["Trecho","DN(mm)","Ext.(m)","Dias Esc.","Dias Ass.","Dias Reat.","Dias Revest.","TOTAL dias"],1):
        c=ws3.cell(2,j,h); c.fill=h3_fill; c.font=h3_font; c.alignment=ctr; c.border=brd

    acum = 0
    for i, row in df.iterrows():
        trecho = f"{row.get('Montante','')}→{row.get('Jusante','')}"
        vals = [trecho,
                int(row.get("DN_mm",0)) if "DN_mm" in df.columns else "",
                round(float(row.get("COMP_TUBO_m",0)),1),
                round(float(row.get("DIAS_ESC",0)),1),
                round(float(row.get("DIAS_ASS",0)),1),
                round(float(row.get("DIAS_REAT",0)),1),
                round(float(row.get("DIAS_REVEST",0)),1),
                round(float(row.get("DIAS_TOTAL",0)),1)]
        rfill = alt_fill if i%2==0 else PatternFill("solid",fgColor="FFFFFF")
        for j,v in enumerate(vals,1):
            c=ws3.cell(i+3,j,v); c.fill=rfill; c.border=brd; c.alignment=ctr

    for j,w in enumerate([28,8,10,10,10,10,12,10],1):
        ws3.column_dimensions[get_column_letter(j)].width=w

    # ── ABA 4: PREMISSAS ──────────────────────────────────────────────────────
    ws4 = wb.create_sheet("PREMISSAS ABNT")
    ws4.sheet_view.showGridLines = False
    ws4.merge_cells("A1:D1")
    c=ws4.cell(1,1,"PREMISSAS DE PROJETO — ABNT NBR"); c.fill=h_fill; c.font=h_font
    c.alignment=ctr; c.border=brd

    premissas = [
        ("PARÂMETRO",                    "VALOR",     "UNIDADE", "REFERÊNCIA NORMATIVA"),
        ("Largura mínima de vala",        P["largura_minima_m"],   "m",  "ABNT NBR 9649:1986 Tab.1"),
        ("Folga lateral mínima",          P["folga_lateral_m"],    "m",  "ABNT NBR 9649 item 5.3.4"),
        ("Talude H:V",                    P["talude_hv"],          "—",  "NR-18 (solo instável)"),
        ("Lastro de areia — espessura",   P["lastro_areia_m"],     "m",  "ABNT NBR 9649 item 5.4.1"),
        ("Envoltório de areia — espessura",P["envoltorio_areia_m"],"m",  "ABNT NBR 9649 item 5.4.2"),
        ("Dreno — brita — espessura",     P["dreno_brita_m"],      "m",  "Projeto específico"),
        ("Reaterro — camadas compactadas",P["reaterro_camadas_m"], "m",  "ABNT NBR 9814:2012"),
        ("Fator de empolamento",          P["fator_empolamento"],  "—",  "DNIT / TCPO"),
        ("Revestimento asfáltico — BGS",  P["bgs_espessura_m"],    "m",  "DNIT 006/2003-PRO"),
        ("Revestimento asfáltico — CBUQ", P["cbuq_espessura_m"],   "m",  "DNIT 031/2004-ES"),
        ("Diâmetro interno PV",           P["pv_diam_int_m"],      "m",  "ABNT NBR 7207 / SABESP"),
        ("Fck concreto PV",               P["pv_concreto_fck"],    "MPa","ABNT NBR 6118:2014"),
        ("% vala em asfalto",             P["perc_asfalto"]*100,   "%",  "Estimativa projeto"),
        ("% vala em passeio",             P["perc_passeio"]*100,   "%",  "Estimativa projeto"),
        ("Produtividade escavação",        P["prod_escavacao_m3d"], "m³/d","Retroescavadeira"),
        ("Produtividade assentamento",     P["prod_assentamento_md"],"m/d","Equipe padrão"),
        ("Produtividade reaterro",         P["prod_reaterro_m3d"], "m³/d","Compactador vibrat."),
        ("Produtividade pavimentação",     P["prod_revestimento_m2d"],"m²/d","Empreiteiro"),
    ]

    for i,(a,b,c_,d) in enumerate(premissas,2):
        rfill = h3_fill if i==2 else (alt_fill if i%2==0 else PatternFill("solid",fgColor="FFFFFF"))
        ffont = h3_font if i==2 else Font(size=10)
        for j,v in enumerate([a,b,c_,d],1):
            cel=ws4.cell(i,j,v); cel.fill=rfill; cel.font=ffont
            cel.border=brd; cel.alignment=ctr
    for j,w in enumerate([38,12,10,36],1):
        ws4.column_dimensions[get_column_letter(j)].width=w

    wb.save(caminho)
    log.info(f"  Excel salvo: {caminho}")


# ══════════════════════════════════════════════════════════════════════════════
# 7. SCRIPT AutoLISP para Civil 3D / ProSaneamento
# ══════════════════════════════════════════════════════════════════════════════
def gerar_autolisp():
    return r""";;; ============================================================
;;; extrair_prosaneamento.lsp
;;; Extrai dados de rede de esgoto do Civil 3D / ProSaneamento
;;; Gera CSV compatível com o script Python de planejamento
;;; 
;;; USO: No AutoCAD/Civil 3D, digite APPLOAD, carregue este .lsp
;;;      Depois execute o comando: EXTRAI_REDE
;;; ============================================================

(defun c:EXTRAI_REDE ( / ss entidade dados_lista ent-data
                         arq nome-arq n tipo
                         pv-montante pv-jusante extensao diametro
                         declividade cota-ter-m cota-ter-j
                         cota-col-m cota-col-j prof-m prof-j
                         x-m y-m separador linha-header)

  (setq separador ";")
  
  ;; Solicitar arquivo de saída
  (setq nome-arq (getfiled "Salvar CSV da rede"
                            "C:\\PROJETOS\\SABESP\\01_ENTRADA\\"
                            "csv" 1))
  (if (not nome-arq)
    (progn (alert "Operação cancelada.") (exit)))

  ;; Abrir arquivo
  (setq arq (open nome-arq "w"))

  ;; Escrever cabeçalho
  (write-line
    (strcat "Montante" separador "Jusante" separador
            "Extensão" separador "Diâmetro" separador "Declividade" separador
            "Cota_Ter_Montante" separador "Cota_Ter_Jusante" separador
            "Cota_Col_Montante" separador "Cota_Col_Jusante" separador
            "Prof_Montante" separador "Prof_Jusante" separador
            "X_Montante" separador "Y_Montante")
    arq)

  ;; Selecionar entidades da rede
  ;; ProSaneamento usa blocos com atributos ou objetos de pressão/gravidade
  (prompt "\nSelecione os trechos da rede de esgoto (ENTER para todos): ")
  (setq ss (ssget))
  
  (if (not ss)
    (setq ss (ssget "X" '((0 . "INSERT,LINE,LWPOLYLINE,PIPE"))))
  )

  (if (not ss)
    (progn
      (close arq)
      (alert "Nenhuma entidade encontrada.")
      (exit)
    )
  )

  (setq n 0)
  (setq dados_lista '())

  ;; Iterar sobre entidades selecionadas
  (repeat (sslength ss)
    (setq entidade (ssname ss n))
    (setq ent-data (entget entidade))
    (setq tipo (cdr (assoc 0 ent-data)))
    
    ;; ── Processar blocos com atributos (ProSaneamento) ──────────
    (cond
      ((= tipo "INSERT")
       (setq pv-montante  (ph:get-attr entidade "MONTANTE"))
       (setq pv-jusante   (ph:get-attr entidade "JUSANTE"))
       (setq extensao     (ph:get-attr entidade "EXTENSAO"))
       (setq diametro     (ph:get-attr entidade "DIAMETRO"))
       (setq declividade  (ph:get-attr entidade "DECLIV"))
       (setq cota-ter-m   (ph:get-attr entidade "COTATERRM"))
       (setq cota-ter-j   (ph:get-attr entidade "COTATERRJ"))
       (setq cota-col-m   (ph:get-attr entidade "COTACOLM"))
       (setq cota-col-j   (ph:get-attr entidade "COTACOLJ"))
       (setq prof-m       (ph:get-attr entidade "PROFM"))
       (setq prof-j       (ph:get-attr entidade "PROFJ"))
       ;; Ponto de inserção = coordenada do PV montante
       (setq pt-ins (cdr (assoc 10 ent-data)))
       (setq x-m (car  pt-ins))
       (setq y-m (cadr pt-ins))
      )
      ;; ── Polylines (representação de tubos) ──────────────────────
      ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
       ;; Usar XData ou layer para extrair dados
       (setq pv-montante (cdr (assoc 8  ent-data))) ; layer como nome
       (setq extensao    (rtos (ph:comprimento-polilinha entidade) 2 3))
       (setq diametro    "200")  ; padrão
       (setq declividade "0.005")
       (setq cota-ter-m  "0") (setq cota-ter-j  "0")
       (setq cota-col-m  "0") (setq cota-col-j  "0")
       (setq prof-m "1.0")    (setq prof-j "1.0")
       (setq pv-jusante "")
       (setq pt-ini (ph:ponto-inicio entidade))
       (setq x-m (car pt-ini)) (setq y-m (cadr pt-ini))
      )
      (T nil)
    )

    ;; Escrever linha no CSV se dados válidos
    (if (and pv-montante (not (= pv-montante "")) extensao)
      (progn
        (setq linha
          (strcat
            (ph:nil-str pv-montante)   separador
            (ph:nil-str pv-jusante)    separador
            (ph:nil-str extensao)      separador
            (ph:nil-str diametro)      separador
            (ph:nil-str declividade)   separador
            (ph:nil-str cota-ter-m)    separador
            (ph:nil-str cota-ter-j)    separador
            (ph:nil-str cota-col-m)    separador
            (ph:nil-str cota-col-j)    separador
            (ph:nil-str prof-m)        separador
            (ph:nil-str prof-j)        separador
            (rtos (if x-m x-m 0) 2 3) separador
            (rtos (if y-m y-m 0) 2 3)
          ))
        (write-line linha arq)
      )
    )
    (setq n (1+ n))
  )

  (close arq)
  (prompt (strcat "\n✓ Exportados " (itoa n) " trechos → " nome-arq))
  (alert (strcat "Exportação concluída!\n" (itoa n) " trechos exportados para:\n" nome-arq))
  (princ)
)

;;; ── Funções auxiliares ──────────────────────────────────────────────────────

(defun ph:get-attr (bloco tag / ent dados)
  "Retorna valor de atributo por tag"
  (setq ent (entnext bloco))
  (while (and ent (not (equal (cdr (assoc 0 (entget ent))) "SEQEND")))
    (setq dados (entget ent))
    (if (and (= (cdr (assoc 0 dados)) "ATTRIB")
             (= (strcase (cdr (assoc 2 dados))) (strcase tag)))
      (progn
        (setq result (cdr (assoc 1 dados)))
        (setq ent nil)
      )
      (setq ent (entnext ent))
    )
  )
  (if (boundp 'result) result nil)
)

(defun ph:nil-str (v)
  "Converte nil para string vazia"
  (if v (if (= v "") "" v) "")
)

(defun ph:comprimento-polilinha (ent / dados pts soma p1 p2 i)
  "Calcula comprimento de polilinha"
  (setq dados (entget ent)
        pts   '()
        soma  0)
  (foreach par dados
    (if (= (car par) 10) (setq pts (append pts (list (cdr par)))))
  )
  (setq i 0)
  (while (< i (- (length pts) 1))
    (setq p1 (nth i pts) p2 (nth (1+ i) pts))
    (setq soma (+ soma (distance p1 p2)))
    (setq i (1+ i))
  )
  soma
)

(defun ph:ponto-inicio (ent / dados)
  "Retorna ponto inicial da entidade"
  (setq dados (entget ent))
  (cdr (assoc 10 dados))
)

;;; Carregar confirmação
(prompt "\n✓ extrair_prosaneamento.lsp carregado. Execute: EXTRAI_REDE\n")
(princ)
"""

# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════
def main():
    log.info("="*65)
    log.info("  SABESP – Sistema de Planejamento de Obra")
    log.info("  Rede de Esgoto Sanitário | ABNT NBR 9649 / 9814 / 12207")
    log.info("="*65)

    dir_s = Path(P["dir_saidas"])
    dir_sc= Path(P["dir_scripts"])
    dir_s.mkdir(parents=True, exist_ok=True)
    dir_sc.mkdir(parents=True, exist_ok=True)

    # ── Leitura ────────────────────────────────────────────────
    csv_in = Path(P["csv_entrada"])
    if not csv_in.exists():
        log.warning(f"CSV não encontrado: {csv_in}")
        log.warning("Usando dados de amostra para demonstração")
        import numpy as np
        np.random.seed(42)
        n = 15
        df = pd.DataFrame({
            "Montante":   [f"P V {80-i}" for i in range(n)],
            "Jusante":    [f"P V {79-i}" for i in range(n)],
            "X":          np.round(np.random.uniform(357800,358200,n),3),
            "Y":          np.round(np.random.uniform(7353400,7353600,n),3),
            "Extensao_m": np.round(np.random.uniform(20,80,n),2),
            "Diametro_mm":np.random.choice([150,200,250,300],n).astype(float),
            "Declividade":np.round(np.random.uniform(0.003,0.015,n),6),
            "Cota_Ter_Montante": np.round(np.random.uniform(2.5,4.5,n),3),
            "Cota_Ter_Jusante":  np.round(np.random.uniform(2.0,4.0,n),3),
            "Cota_Col_Montante": np.round(np.random.uniform(1.8,3.5,n),3),
            "Cota_Col_Jusante":  np.round(np.random.uniform(1.5,3.0,n),3),
            "PROF_CALC_M": np.round(np.random.uniform(0.5,2.5,n),3),
            "PROF_CALC_J": np.round(np.random.uniform(0.5,2.5,n),3),
            "PROF_MEDIA":  np.round(np.random.uniform(0.5,2.5,n),3),
        })
    else:
        df = ler_csv(csv_in)

    # ── Quantitativos ──────────────────────────────────────────
    log.info("\n[1/5] Calculando quantitativos (ABNT NBR)...")
    df = calcular_quantitativos(df, P)

    # ── CSV de trechos (para Global Mapper linhas) ─────────────
    log.info("[2/5] Gerando CSV de trechos para Global Mapper...")
    df_trechos = gerar_csv_trechos(df)
    csv_trechos = dir_s / "trechos_atributos.csv"
    df_trechos.to_csv(csv_trechos, sep=";", decimal=",",
                      encoding="cp1252", index=False, float_format="%.3f")
    log.info(f"  Salvo: {csv_trechos}")

    # ── Scripts Global Mapper ──────────────────────────────────
    log.info("[3/5] Gerando scripts Global Mapper...")
    gms_pvs = dir_sc / "importar_pvs_obra.gms"
    gms_pvs.write_text(gerar_gms_pvs(P), encoding="utf-8")
    log.info(f"  GMS PVs    : {gms_pvs}")

    gms_trechos = dir_sc / "importar_trechos_obra.gms"
    gms_trechos.write_text(gerar_gms_trechos(df, P), encoding="utf-8")
    log.info(f"  GMS Trechos: {gms_trechos}")

    # ── Planilha Excel ─────────────────────────────────────────
    log.info("[4/5] Gerando planilha Excel de quantitativos...")
    xlsx = dir_s / "quantitativos_obra.xlsx"
    gerar_excel(df, xlsx)

    # ── Script AutoLISP ────────────────────────────────────────
    log.info("[5/5] Gerando script AutoLISP para Civil 3D...")
    lsp = dir_sc / "extrair_prosaneamento.lsp"
    lsp.write_text(gerar_autolisp(), encoding="utf-8")
    log.info(f"  LSP: {lsp}")

    # ── Resumo ─────────────────────────────────────────────────
    log.info("\n" + "="*65)
    log.info("  QUANTITATIVOS GERAIS")
    log.info("="*65)
    log.info(f"  Trechos processados    : {len(df)}")
    if "COMP_TUBO_m" in df: log.info(f"  Extensão total         : {df['COMP_TUBO_m'].sum():,.1f} m")
    if "VOL_ESC_m3"  in df: log.info(f"  Escavação total        : {df['VOL_ESC_m3'].sum():,.1f} m³")
    if "VOL_REATERRO_m3" in df: log.info(f"  Reaterro total         : {df['VOL_REATERRO_m3'].sum():,.1f} m³")
    if "AREA_ASFALTO_m2" in df: log.info(f"  Recomp. asfáltica      : {df['AREA_ASFALTO_m2'].sum():,.1f} m²")
    if "DIAS_TOTAL"  in df: log.info(f"  Prazo estimado total   : {df['DIAS_TOTAL'].sum():,.0f} dias úteis")
    log.info("="*65)
    log.info(f"\n  Arquivos gerados em: {dir_s} e {dir_sc}")
    log.info("  Para usar no Global Mapper:")
    log.info("    File → Run Script → importar_pvs_obra.gms")
    log.info("    File → Run Script → importar_trechos_obra.gms")
    log.info("  Para usar no Civil 3D:")
    log.info("    APPLOAD → extrair_prosaneamento.lsp → EXTRAI_REDE")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as e:
        log.error(f"ERRO: {e}", exc_info=True)
        sys.exit(1)
