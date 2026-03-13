# =============================================================================
# processar_sabesp_completo.py  — v2.0
# Sistema de Planejamento de Obra – Rede de Esgoto Sanitário SABESP
# ABNT NBR 9649:1986 | NBR 12207:1992 | NBR 9814:2012 | NBR 7229:1993
#
# GERA (todos em C:/PROJETOS/SABESP/03_SAIDAS):
#   1. tabela_saneamento_final.csv   → atributos por trecho (para GM pontos)
#   2. trechos_atributos.csv         → linhas com coord XM/YM/XJ/YJ (para GM linhas)
#   3. importar_pvs_obra.gms         → script Global Mapper — pontos PV  (CORRIGIDO)
#   4. importar_trechos_obra.gms     → script Global Mapper — linhas      (CORRIGIDO)
#   5. quantitativos_obra.xlsx       → planilha quantitativos + Gantt + OS + lista mat.
#   6. ordens_servico_obra.xlsx      → OS individual PV a PV com lista de materiais
#   7. extrair_prosaneamento.lsp     → AutoLISP Civil 3D / ProSaneamento   (CORRIGIDO)
#   8. lst_materiais_obra.lsp        → AutoLISP gerador de lista de materiais no Civil 3D
#
# PROBLEMAS CORRIGIDOS:
#   - GMS: comandos multi-linha com barra invertida (\) para continuação
#   - GMS: IMPORT em bloco único (sem quebra de linha no meio de parâmetros)
#   - CSV entrada: suporte a REDE_EXTRAIDO.csv (cp1252, ponto como decimal)
#   - CSV entrada: normaliza colunas com acento (Extensão → Extensao_m etc.)
#   - Montante/Jusante: quando TUBO_PVC, gera IDs sequenciais automáticos
#   - Adicionado: Ordens de Serviço automáticas PV a PV
#   - Adicionado: Lista de Materiais por trecho e total
#   - Adicionado: Cronograma Gantt visual na planilha Excel
# =============================================================================

import pandas as pd
import numpy as np
import re, logging, sys, math
from pathlib import Path
from datetime import date, timedelta

try:
    import openpyxl
    from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.drawing.image import Image as XLImage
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
# PARÂMETROS DE PROJETO
# ══════════════════════════════════════════════════════════════════════════════
P = {
    # ── Geometria da vala (ABNT NBR 9649 Tab.1) ──────────────────────────────
    "largura_minima_m":       0.80,
    "folga_lateral_m":        0.15,
    "talude_hv":              0.00,   # 0=vertical; 0.25=1:4

    # ── Lastro e envoltório (NBR 9649 item 5.4) ───────────────────────────────
    "lastro_areia_m":         0.10,
    "envoltorio_areia_m":     0.30,

    # ── Dreno ─────────────────────────────────────────────────────────────────
    "dreno_brita_m":          0.20,
    "dreno_ativo":            True,

    # ── Reaterro (NBR 9814:2012) ──────────────────────────────────────────────
    "reaterro_camadas_m":     0.20,
    "fator_empolamento":      1.30,

    # ── Pavimentação ──────────────────────────────────────────────────────────
    "perc_asfalto":           0.55,
    "perc_passeio":           0.30,
    "perc_terra":             0.15,
    "bgs_espessura_m":        0.15,
    "cbuq_espessura_m":       0.05,

    # ── PV (NBR 9649 / padrão SABESP) ────────────────────────────────────────
    "pv_diam_int_m":          1.20,
    "pv_espessura_parede_m":  0.12,
    "pv_laje_esp_m":          0.12,
    "pv_concreto_fck":        25,
    "pv_folga_exc_m":         0.30,

    # ── Produtividade (dias úteis) ────────────────────────────────────────────
    "prod_escavacao_m3d":     80,
    "prod_assentamento_md":   80,
    "prod_reaterro_m3d":     100,
    "prod_revestimento_m2d": 150,
    "prod_pv_und_dia":          3,

    # ── Data de início da obra ────────────────────────────────────────────────
    "data_inicio":            date(2025, 3, 1),

    # ── Caminhos (AJUSTE CONFORME SEU PC) ─────────────────────────────────────
    # Arquivo de entrada: pode ser REDE_EXTRAIDO.csv ou tabela_saneamento_final.csv
    "csv_entrada":  "C:/PROJETOS/SABESP/01_ENTRADA/REDE_EXTRAIDO.csv",
    "dir_saidas":   "C:/PROJETOS/SABESP/03_SAIDAS",
    "dir_scripts":  "C:/PROJETOS/SABESP/02_SCRIPTS",
}

# ══════════════════════════════════════════════════════════════════════════════
# LISTA DE MATERIAIS POR DN (por metro de tubo assentado)
# Referência: catálogo SABESP / ABNT NBR 7229
# ══════════════════════════════════════════════════════════════════════════════
LISTA_MAT = {
    # DN_mm: {material: (qtd_por_metro, unidade, codigo)}
    150: {
        "Tubo PVC PBA DN 150mm PN6":        (1.00, "m",   "TUB-PVC-150"),
        "Anel de borracha DN 150mm":         (0.50, "un",  "ABR-150"),
        "Lubrificante para junta (frasco)":  (0.05, "fr",  "LUB-001"),
    },
    200: {
        "Tubo PVC PBA DN 200mm PN6":        (1.00, "m",   "TUB-PVC-200"),
        "Anel de borracha DN 200mm":         (0.50, "un",  "ABR-200"),
        "Lubrificante para junta (frasco)":  (0.05, "fr",  "LUB-001"),
    },
    250: {
        "Tubo PVC PBA DN 250mm PN6":        (1.00, "m",   "TUB-PVC-250"),
        "Anel de borracha DN 250mm":         (0.50, "un",  "ABR-250"),
        "Lubrificante para junta (frasco)":  (0.05, "fr",  "LUB-001"),
    },
    300: {
        "Tubo PVC PBA DN 300mm PN6":        (1.00, "m",   "TUB-PVC-300"),
        "Anel de borracha DN 300mm":         (0.50, "un",  "ABR-300"),
        "Lubrificante para junta (frasco)":  (0.10, "fr",  "LUB-001"),
    },
    400: {
        "Tubo concreto DN 400mm CL3":       (1.00, "m",   "TUB-CON-400"),
        "Anel de borracha DN 400mm":         (0.50, "un",  "ABR-400"),
    },
}

# Materiais de estrutura por PV (independente do DN)
MAT_PV = {
    "Anel de concreto pré-moldado Ø1,20m h=0,50m": (None, "un", "ANE-120"),
    "Laje de fundo concreto fck25 Ø1,44m":          (None, "un", "LAJ-PV"),
    "Tampa de ferro fundido Ø0,60m (ABNT 7832)":    (1,    "un", "TAM-FF"),
    "Argamassa de cimento e areia 1:3":              (None, "m³", "ARG-001"),
    "Escada marinheiro (degrau Ø20mm aço inox)":    (None, "un", "ESC-001"),
}

# ══════════════════════════════════════════════════════════════════════════════
# 1. LEITURA E NORMALIZAÇÃO DO CSV
# ══════════════════════════════════════════════════════════════════════════════
def ler_csv(caminho):
    """
    Lê o CSV gerado pelo ProSaneamento/Civil 3D (REDE_EXTRAIDO.csv).
    Suporta cp1252, latin-1 e utf-8. Normaliza nomes de colunas acentuadas.
    """
    mapa_colunas = {
        # variações de nomes que vêm do ProSaneamento / LSP antigo
        "Extensão":         "Extensao_m",
        "Extensao":         "Extensao_m",
        "ExtensÃ£o":        "Extensao_m",
        "Diâmetro":         "Diametro_mm",
        "Diametro":         "Diametro_mm",
        "DiÃ¢metro":        "Diametro_mm",
        "X_Montante":       "X",
        "Y_Montante":       "Y",
        "Prof_Montante":    "PROF_CALC_M",
        "Prof_Jusante":     "PROF_CALC_J",
        "Prof_Col_Montante":"PROF_CALC_M",
        "Prof_Col_Jusante": "PROF_CALC_J",
        "PROF_MEDIA":       "PROF_MEDIA",
    }
    for enc in ["cp1252", "latin-1", "utf-8-sig", "utf-8"]:
        try:
            df = pd.read_csv(caminho, sep=";", encoding=enc,
                             decimal=",", dtype=str)
            df.columns = [c.strip() for c in df.columns]
            df.rename(columns=mapa_colunas, inplace=True)
            # Segunda passada (encoding duplo p/ caracteres corrompidos)
            df.rename(columns={c: mapa_colunas.get(c, c) for c in df.columns},
                      inplace=True)

            num_cols = ["X","Y","Extensao_m","Diametro_mm","Declividade",
                        "Cota_Ter_Montante","Cota_Col_Montante","PROF_CALC_M",
                        "Cota_Ter_Jusante","Cota_Col_Jusante","PROF_CALC_J"]
            for c in num_cols:
                if c in df.columns:
                    df[c] = pd.to_numeric(
                        df[c].astype(str).str.replace(",", "."),
                        errors="coerce")

            log.info(f"  CSV lido: {len(df)} trechos ({enc})")
            log.info(f"  Colunas: {list(df.columns)}")
            return df
        except Exception as e:
            log.warning(f"  enc {enc}: {e}")
    raise RuntimeError(f"Falha ao ler {caminho}")


def normalizar_ids(df):
    """
    Se Montante for genérico (ex: TUBO_PVC), atribui PV_0001, PV_0002…
    e calcula Jusante como PV_0002, PV_0003… (cadeia linear)
    """
    genericos = {"TUBO_PVC","PIPE","TRECHO","","nan","None"}

    def _eh_generico(v):
        return str(v).strip().upper() in genericos or pd.isna(v)

    if df["Montante"].apply(_eh_generico).mean() > 0.5:
        log.warning("  Maioria dos IDs genérica — atribuindo PV_XXXX automático")
        df = df.copy()
        ids = [f"PV_{i+1:04d}" for i in range(len(df)+1)]
        df["Montante"] = ids[:len(df)]
        df["Jusante"]  = ids[1:len(df)+1]

    # Garante que Jusante vazio não quebre
    df["Jusante"] = df["Jusante"].fillna("").astype(str).str.strip()
    df.loc[df["Jusante"].isin(["","nan"]), "Jusante"] = \
        df.loc[df["Jusante"].isin(["","nan"]), "Montante"].apply(
            lambda x: x.replace("PV_", "PV_J") if "PV_" in str(x) else str(x)+"_J"
        )
    return df


# ══════════════════════════════════════════════════════════════════════════════
# 2. QUANTITATIVOS (ABNT NBR)
# ══════════════════════════════════════════════════════════════════════════════
def _col(df, *nomes):
    for n in nomes:
        if n in df.columns:
            return df[n]
    return pd.Series(np.nan, index=df.index)


def calcular_quantitativos(df, p):
    d = df.copy()
    ext   = _col(d, "Extensao_m","Extensão","Extensao")
    dn_mm = _col(d, "Diametro_mm","Diâmetro","Diametro")
    hm    = _col(d, "PROF_CALC_M","PROF_MEDIA","Prof_Montante")
    hj    = _col(d, "PROF_CALC_J","PROF_MEDIA","Prof_Jusante")
    prof  = _col(d, "PROF_MEDIA","PROF_CALC_M")

    d["_EXT"]  = pd.to_numeric(ext,   errors="coerce").fillna(0)
    d["_DN_m"] = pd.to_numeric(dn_mm, errors="coerce").fillna(200) / 1000.0
    d["_HM"]   = pd.to_numeric(hm,    errors="coerce").fillna(1.0)
    d["_HJ"]   = pd.to_numeric(hj,    errors="coerce").fillna(1.0)
    d["_PROF"] = ((d["_HM"] + d["_HJ"]) / 2).clip(lower=0.5)

    # Largura de vala (NBR 9649 Tab.1)
    larg_min = d["_DN_m"] + 2 * p["folga_lateral_m"]
    d["LARG_VALA_m"] = larg_min.clip(lower=p["largura_minima_m"]).round(3)

    # Escavação – seção trapezoidal
    d["SEC_ESC_m2"] = ((d["LARG_VALA_m"] + p["talude_hv"] * d["_PROF"]) * d["_PROF"]).round(3)
    d["VOL_ESC_m3"] = (d["SEC_ESC_m2"] * d["_EXT"]).round(2)

    # Areia e dreno
    d["VOL_LASTRO_AREIA_m3"] = (d["LARG_VALA_m"] * p["lastro_areia_m"] * d["_EXT"]).round(2)
    area_tubo = np.pi * (d["_DN_m"] / 2) ** 2
    d["VOL_ENV_AREIA_m3"] = ((d["LARG_VALA_m"] * p["envoltorio_areia_m"] - area_tubo)
                              * d["_EXT"]).clip(lower=0).round(2)
    d["VOL_DRENO_BRITA_m3"] = (
        (d["LARG_VALA_m"] * p["dreno_brita_m"] * d["_EXT"]).round(2)
        if p["dreno_ativo"] else 0.0
    )

    # Reaterro
    vol_mat = (d["VOL_LASTRO_AREIA_m3"] + d["VOL_ENV_AREIA_m3"]
               + d["VOL_DRENO_BRITA_m3"])
    d["VOL_REATERRO_m3"]  = (d["VOL_ESC_m3"] - area_tubo * d["_EXT"] - vol_mat).clip(lower=0).round(2)
    d["VOL_EXCEDENTE_m3"] = (d["VOL_ESC_m3"] * (p["fator_empolamento"] - 1)).round(2)

    # Tubulação
    d["COMP_TUBO_m"] = d["_EXT"].round(2)
    d["DN_mm"]       = (d["_DN_m"] * 1000).round(0).astype(int)

    # Pavimentação
    d["AREA_TOTAL_m2"]   = (d["LARG_VALA_m"] * d["_EXT"]).round(2)
    d["AREA_ASFALTO_m2"] = (d["AREA_TOTAL_m2"] * p["perc_asfalto"]).round(2)
    d["AREA_PASSEIO_m2"] = (d["AREA_TOTAL_m2"] * p["perc_passeio"]).round(2)
    d["AREA_TERRA_m2"]   = (d["AREA_TOTAL_m2"] * p["perc_terra"]).round(2)
    d["VOL_BGS_m3"]      = (d["AREA_ASFALTO_m2"] * p["bgs_espessura_m"]).round(2)
    d["VOL_CBUQ_m3"]     = (d["AREA_ASFALTO_m2"] * p["cbuq_espessura_m"]).round(2)

    # PV – escavação e concreto
    diam_exc = p["pv_diam_int_m"] + 2*p["pv_espessura_parede_m"] + 2*p["pv_folga_exc_m"]
    d["PROF_PV_m"]     = d["_HM"].round(3)
    d["VOL_ESC_PV_m3"] = (np.pi * (diam_exc / 2) ** 2 * d["PROF_PV_m"]).round(2)
    d["VOL_CONC_PV_m3"]= (
        np.pi * ((p["pv_diam_int_m"]/2 + p["pv_espessura_parede_m"])**2
                  - (p["pv_diam_int_m"]/2)**2) * d["PROF_PV_m"]
        + np.pi * ((p["pv_diam_int_m"]/2 + p["pv_espessura_parede_m"])**2) * p["pv_laje_esp_m"]
    ).round(3)

    # Prazo (dias úteis)
    d["DIAS_ESC"]    = (d["VOL_ESC_m3"]      / p["prod_escavacao_m3d"]).clip(lower=0.5).round(1)
    d["DIAS_ASS"]    = (d["COMP_TUBO_m"]     / p["prod_assentamento_md"]).clip(lower=0.5).round(1)
    d["DIAS_REAT"]   = (d["VOL_REATERRO_m3"] / p["prod_reaterro_m3d"]).clip(lower=0.5).round(1)
    d["DIAS_REVEST"] = (d["AREA_ASFALTO_m2"] / p["prod_revestimento_m2d"]).clip(lower=0.25).round(1)
    d["DIAS_TOTAL"]  = (d[["DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST"]].sum(axis=1)).round(1)

    # Faixas de profundidade (SINAPI/TCPO)
    bins   = [0, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 99]
    labels = ["0-1,0m","1,0-1,5m","1,5-2,0m","2,0-2,5m","2,5-3,0m","3,0-4,0m",">4,0m"]
    d["FAIXA_PROF"] = pd.cut(d["_PROF"], bins=bins, labels=labels, right=True).astype(str)

    return d


# ══════════════════════════════════════════════════════════════════════════════
# 3. LISTA DE MATERIAIS POR TRECHO
# ══════════════════════════════════════════════════════════════════════════════
def calcular_lista_materiais(df):
    """
    Retorna DataFrame com lista de materiais agregada por trecho.
    """
    registros = []
    for _, row in df.iterrows():
        montante = str(row.get("Montante","")).strip()
        jusante  = str(row.get("Jusante","")).strip()
        dn       = int(row.get("DN_mm", 200))
        ext      = float(row.get("COMP_TUBO_m", 0))
        prof_pv  = float(row.get("PROF_PV_m", 1.0))
        vol_conc = float(row.get("VOL_CONC_PV_m3", 0.3))

        # Materiais de tubulação
        mats = LISTA_MAT.get(dn, LISTA_MAT[200])
        for desc, (fator, und, cod) in mats.items():
            registros.append({
                "OS":        f"OS-{montante}-{jusante}",
                "Montante":  montante,
                "Jusante":   jusante,
                "Codigo":    cod,
                "Descricao": desc,
                "Qtd":       round(fator * ext, 2),
                "Und":       und,
                "Origem":    "Tubulação",
            })

        # Materiais de PV (montante)
        n_aneis = max(1, math.ceil(prof_pv / 0.50))
        n_degraus = max(2, math.ceil((prof_pv - 0.30) / 0.35))
        qtds_pv = {
            "Anel de concreto pré-moldado Ø1,20m h=0,50m": n_aneis,
            "Laje de fundo concreto fck25 Ø1,44m":          1,
            "Tampa de ferro fundido Ø0,60m (ABNT 7832)":    1,
            "Argamassa de cimento e areia 1:3":              round(vol_conc * 0.05, 3),
            "Escada marinheiro (degrau Ø20mm aço inox)":    n_degraus,
        }
        for desc, (_, und, cod) in MAT_PV.items():
            registros.append({
                "OS":        f"OS-{montante}-{jusante}",
                "Montante":  montante,
                "Jusante":   jusante,
                "Codigo":    cod,
                "Descricao": desc,
                "Qtd":       qtds_pv[desc],
                "Und":       und,
                "Origem":    "PV Montante",
            })

    return pd.DataFrame(registros)


# ══════════════════════════════════════════════════════════════════════════════
# 4. SCRIPTS GLOBAL MAPPER (CORRIGIDOS)
# ══════════════════════════════════════════════════════════════════════════════
# PROBLEMA ORIGINAL: o Global Mapper exige que parâmetros de um comando
# estejam TODOS na mesma linha ou com \ no final para continuar.
# Quando há quebra de linha simples entre parâmetros, o GM interpreta
# cada linha como um novo comando → "Unknown command <TYPE=ASCII> ignored"
#
# SOLUÇÃO: usar o caractere \ ao final de cada linha de continuação,
# OU colocar todos os parâmetros em uma única linha por comando.
# ══════════════════════════════════════════════════════════════════════════════

def gerar_gms_pvs(p):
    csv   = p["dir_saidas"].replace("\\","/") + "/tabela_saneamento_final.csv"
    shp   = p["dir_saidas"].replace("\\","/") + "/pvs_obra.shp"
    dxf   = p["dir_saidas"].replace("\\","/") + "/pvs_obra.dxf"

    return (
        "// ============================================================\n"
        "// Global Mapper Script - PVs Rede de Esgoto SABESP\n"
        "// Projecao: UTM SIRGAS2000 Zona 23S (EPSG:31983)\n"
        "// INSTRUCOES: File > Run Script > importar_pvs_obra.gms\n"
        "// ============================================================\n\n"
        "GLOBAL_MAPPER_SCRIPT VERSION=1.00\n\n"
        "// Definir projecao do projeto\n"
        "SET_PROJ PROJ_NAME=\"UTM Zone 23 (South)\" DATUM=\"SIRGAS 2000\"\n\n"
        "// Importar CSV de pontos (PVs)\n"
        f"IMPORT FILENAME=\"{csv}\" \\\n"
        "       TYPE=ASCII \\\n"
        "       DELIMITER=\";\" \\\n"
        "       DECIMAL_SEP=\",\" \\\n"
        "       COORD_X_COL=\"X\" \\\n"
        "       COORD_Y_COL=\"Y\" \\\n"
        "       IMPORT_TYPE=POINT \\\n"
        "       LABEL_COL=\"Montante\" \\\n"
        "       ENCODING=cp1252 \\\n"
        "       LAYER_DESC=\"PVs Esgoto\"\n\n"
        "// Estilo visual\n"
        "EDIT_VECTOR LAYER_DESC=\"PVs Esgoto\" \\\n"
        "            POINT_SYMBOL=CIRCLE \\\n"
        "            POINT_SIZE=10 \\\n"
        "            POINT_COLOR=RGB(0,0,200) \\\n"
        "            LABEL_ATTR=\"Montante\" \\\n"
        "            LABEL_COLOR=RGB(0,0,0)\n\n"
        "// Exportar Shapefile\n"
        f"EXPORT_VECTOR FILENAME=\"{shp}\" \\\n"
        "              TYPE=SHAPEFILE \\\n"
        "              SHAPE_TYPE=POINT \\\n"
        "              ALL_LAYERS=YES \\\n"
        "              PROJ_NAME=\"UTM Zone 23 (South)\" DATUM=\"SIRGAS 2000\"\n\n"
        "// Exportar DXF\n"
        f"EXPORT_VECTOR FILENAME=\"{dxf}\" \\\n"
        "              TYPE=DXF \\\n"
        "              ALL_LAYERS=YES\n\n"
        "ZOOM_TO_LAYER\n"
    )


def gerar_gms_trechos(p):
    csv_pvs    = p["dir_saidas"].replace("\\","/") + "/tabela_saneamento_final.csv"
    csv_trecho = p["dir_saidas"].replace("\\","/") + "/trechos_atributos.csv"
    shp        = p["dir_saidas"].replace("\\","/") + "/trechos_obra.shp"
    dxf        = p["dir_saidas"].replace("\\","/") + "/trechos_obra.dxf"

    return (
        "// ============================================================\n"
        "// Global Mapper Script - Trechos Rede de Esgoto SABESP\n"
        "// Projecao: UTM SIRGAS2000 Zona 23S (EPSG:31983)\n"
        "// INSTRUCOES: File > Run Script > importar_trechos_obra.gms\n"
        "// ============================================================\n\n"
        "GLOBAL_MAPPER_SCRIPT VERSION=1.00\n\n"
        "SET_PROJ PROJ_NAME=\"UTM Zone 23 (South)\" DATUM=\"SIRGAS 2000\"\n\n"
        "// Importar PVs como pontos de referencia\n"
        f"IMPORT FILENAME=\"{csv_pvs}\" \\\n"
        "       TYPE=ASCII \\\n"
        "       DELIMITER=\";\" \\\n"
        "       DECIMAL_SEP=\",\" \\\n"
        "       COORD_X_COL=\"X\" \\\n"
        "       COORD_Y_COL=\"Y\" \\\n"
        "       IMPORT_TYPE=POINT \\\n"
        "       LABEL_COL=\"Montante\" \\\n"
        "       ENCODING=cp1252 \\\n"
        "       LAYER_DESC=\"PVs_Base\"\n\n"
        "// Importar trechos como linhas com atributos\n"
        f"IMPORT FILENAME=\"{csv_trecho}\" \\\n"
        "       TYPE=ASCII \\\n"
        "       DELIMITER=\";\" \\\n"
        "       DECIMAL_SEP=\",\" \\\n"
        "       COORD_X_COL=\"X_M\" \\\n"
        "       COORD_Y_COL=\"Y_M\" \\\n"
        "       COORD_X2_COL=\"X_J\" \\\n"
        "       COORD_Y2_COL=\"Y_J\" \\\n"
        "       IMPORT_TYPE=LINE \\\n"
        "       LABEL_COL=\"ID_TRECHO\" \\\n"
        "       ENCODING=UTF-8 \\\n"
        "       LAYER_DESC=\"Trechos Esgoto\"\n\n"
        "// Estilo: cor por profundidade (verde = raso)\n"
        "EDIT_VECTOR LAYER_DESC=\"Trechos Esgoto\" \\\n"
        "            LINE_WIDTH=2 \\\n"
        "            LINE_COLOR=RGB(0,150,0)\n\n"
        "// Exportar Shapefile\n"
        f"EXPORT_VECTOR FILENAME=\"{shp}\" \\\n"
        "              TYPE=SHAPEFILE \\\n"
        "              SHAPE_TYPE=LINE \\\n"
        "              ALL_LAYERS=YES \\\n"
        "              PROJ_NAME=\"UTM Zone 23 (South)\" DATUM=\"SIRGAS 2000\"\n\n"
        "// Exportar DXF\n"
        f"EXPORT_VECTOR FILENAME=\"{dxf}\" \\\n"
        "              TYPE=DXF \\\n"
        "              ALL_LAYERS=YES\n\n"
        "ZOOM_TO_LAYER\n"
    )


# ══════════════════════════════════════════════════════════════════════════════
# 5. CSV DE TRECHOS (coordenadas montante + jusante para GM linhas)
# ══════════════════════════════════════════════════════════════════════════════
def gerar_csv_trechos(df):
    pv_coord = {}
    for _, row in df.iterrows():
        nome = str(row.get("Montante","")).strip()
        x = row.get("X", np.nan)
        y = row.get("Y", np.nan)
        if pd.notna(x) and pd.notna(y) and nome:
            pv_coord[nome] = (float(x), float(y))

    cols_extra = [c for c in [
        "COMP_TUBO_m","DN_mm","FAIXA_PROF",
        "VOL_ESC_m3","VOL_LASTRO_AREIA_m3","VOL_ENV_AREIA_m3",
        "VOL_DRENO_BRITA_m3","VOL_REATERRO_m3","VOL_EXCEDENTE_m3",
        "AREA_ASFALTO_m2","AREA_PASSEIO_m2","AREA_TERRA_m2",
        "VOL_BGS_m3","VOL_CBUQ_m3","LARG_VALA_m",
        "PROF_PV_m","VOL_ESC_PV_m3","VOL_CONC_PV_m3",
        "DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST","DIAS_TOTAL",
    ] if c in df.columns]

    rows = []
    for _, row in df.iterrows():
        m  = str(row.get("Montante","")).strip()
        j  = str(row.get("Jusante","")).strip()
        xm, ym = pv_coord.get(m, (np.nan, np.nan))
        xj, yj = pv_coord.get(j, (np.nan, np.nan))
        rec = {
            "ID_TRECHO": f"{m}->{j}",
            "Montante":  m, "Jusante": j,
            "X_M": round(xm,3) if pd.notna(xm) else "",
            "Y_M": round(ym,3) if pd.notna(ym) else "",
            "X_J": round(xj,3) if pd.notna(xj) else "",
            "Y_J": round(yj,3) if pd.notna(yj) else "",
        }
        for c in cols_extra:
            rec[c] = row.get(c,"")
        rows.append(rec)

    return pd.DataFrame(rows)


# ══════════════════════════════════════════════════════════════════════════════
# 6. CSV FINAL (para GM pontos — tabela_saneamento_final.csv)
# ══════════════════════════════════════════════════════════════════════════════
def gerar_csv_final(df, caminho):
    cols_saida = ["Montante","Jusante","X","Y",
                  "Extensao_m","Diametro_mm","Declividade",
                  "Cota_Ter_Montante","Cota_Ter_Jusante",
                  "Cota_Col_Montante","Cota_Col_Jusante",
                  "PROF_CALC_M","PROF_CALC_J","_PROF",
                  "COMP_TUBO_m","DN_mm","LARG_VALA_m","FAIXA_PROF",
                  "VOL_ESC_m3","VOL_LASTRO_AREIA_m3","VOL_ENV_AREIA_m3",
                  "VOL_DRENO_BRITA_m3","VOL_REATERRO_m3","VOL_EXCEDENTE_m3",
                  "AREA_ASFALTO_m2","AREA_PASSEIO_m2","AREA_TERRA_m2",
                  "VOL_BGS_m3","VOL_CBUQ_m3",
                  "PROF_PV_m","VOL_ESC_PV_m3","VOL_CONC_PV_m3",
                  "DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST","DIAS_TOTAL"]
    cols_disp = [c for c in cols_saida if c in df.columns]
    df[cols_disp].to_csv(caminho, sep=";", decimal=",",
                         encoding="cp1252", index=False, float_format="%.3f")
    log.info(f"  CSV final: {caminho}")


# ══════════════════════════════════════════════════════════════════════════════
# 7. PLANILHA EXCEL — quantitativos + Gantt + OS + lista materiais
# ══════════════════════════════════════════════════════════════════════════════
def _dias_uteis(inicio: date, n: int) -> date:
    """Avança n dias úteis (seg-sex) a partir de uma data."""
    atual = inicio
    contados = 0
    while contados < n:
        atual += timedelta(days=1)
        if atual.weekday() < 5:
            contados += 1
    return atual


def gerar_excel(df, df_mat, caminho, p):
    if not EXCEL_OK:
        log.warning("openpyxl indisponível")
        return

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # ── Estilos ────────────────────────────────────────────────────────────────
    def fill(hex_): return PatternFill("solid", fgColor=hex_)
    def font(bold=False, color="000000", size=10):
        return Font(bold=bold, color=color, size=size, name="Arial")
    brd = Border(
        left=Side(style="thin"), right=Side(style="thin"),
        top=Side(style="thin"), bottom=Side(style="thin"))
    ctr = Alignment(horizontal="center", vertical="center", wrap_text=True)
    esq = Alignment(horizontal="left",   vertical="center", wrap_text=True)
    num2  = "#,##0.00"
    num3  = "#,##0.000"
    num0  = "#,##0"
    data_fmt = "DD/MM/YYYY"

    H1   = fill("1F3864"); H2 = fill("2E75B6"); H3 = fill("BDD7EE")
    TOT  = fill("FFC000"); ALT = fill("DEEAF1"); BR  = fill("FFFFFF")
    VRD  = fill("E2EFDA"); AML = fill("FFEB9C"); VRM = fill("FFC7CE")
    CZ   = fill("F2F2F2")

    def cab(ws, row, col, texto, f=None, al=None, bdr=True):
        c = ws.cell(row, col, texto)
        if f:  c.fill = f
        c.font = font(bold=True, color="FFFFFF" if f and f.fgColor.rgb not in ("BDD7EE","DEEAF1","FFFFFF") else "1F3864", size=10)
        c.alignment = al or ctr
        if bdr: c.border = brd
        return c

    def cel(ws, row, col, val, fmt=None, f=None, al=None, bdr=True):
        c = ws.cell(row, col, val)
        if f:   c.fill = f
        c.font = font()
        c.alignment = al or ctr
        if bdr: c.border = brd
        if fmt: c.number_format = fmt
        return c

    # ══════════════════════════════════════════════════════════════════════════
    # ABA 1 — RESUMO EXECUTIVO
    # ══════════════════════════════════════════════════════════════════════════
    ws = wb.create_sheet("RESUMO EXECUTIVO")
    ws.sheet_view.showGridLines = False

    ws.merge_cells("A1:F1")
    c = ws.cell(1,1,"SABESP — REDE DE ESGOTO SANITÁRIO — PLANEJAMENTO DE OBRA")
    c.fill = H1; c.font = font(True,"FFFFFF",13); c.alignment = ctr; c.border = brd

    ws.merge_cells("A2:F2")
    c = ws.cell(2,1,"QUANTITATIVOS GERAIS | ABNT NBR 9649:1986 / NBR 9814:2012 / NBR 12207:1992")
    c.fill = H2; c.font = font(True,"FFFFFF",10); c.alignment = ctr; c.border = brd

    for j,h in enumerate(["SERVIÇO","QUANTIDADE","UNIDADE","REFERÊNCIA NORMATIVA","OBS"],1):
        cab(ws, 3, j, h, H3)

    totais = [
        ("EXTENSÃO TOTAL DA REDE",              df["COMP_TUBO_m"].sum(),    "m",        "ABNT NBR 9649",           ""),
        ("N° DE TRECHOS",                        len(df),                   "und",       "",                         ""),
        ("N° DE PVs",                            df["Montante"].nunique(),  "und",       "",                         ""),
        ("PROFUNDIDADE MÉDIA",                   df["_PROF"].mean(),         "m",        "",                         ""),
        (None,None,None,None,None),
        ("ESCAVAÇÃO MECANIZADA",                 df["VOL_ESC_m3"].sum(),     "m³",       "NBR 9649 item 5.3",       "Retroescavadeira"),
        ("LASTRO DE AREIA FINA (≥0,10m)",        df["VOL_LASTRO_AREIA_m3"].sum(),"m³",  "NBR 9649 item 5.4.1",    ""),
        ("ENVOLTÓRIO DE AREIA",                  df["VOL_ENV_AREIA_m3"].sum(),"m³",      "NBR 9649 item 5.4.2",    ""),
        ("DRENO — BRITA",                        df["VOL_DRENO_BRITA_m3"].sum(),"m³",   "Projeto específico",      ""),
        ("REATERRO COMPACTADO",                  df["VOL_REATERRO_m3"].sum(), "m³",      "NBR 9814:2012",           "camadas ≤0,20m"),
        ("EXCEDENTE (bota-fora)",                df["VOL_EXCEDENTE_m3"].sum(),"m³",      "fator empolamento 1,30",  ""),
        (None,None,None,None,None),
        ("RECOMPOSIÇÃO ASFÁLTICA — área",        df["AREA_ASFALTO_m2"].sum(),"m²",       "55% da vala",             ""),
        ("BGS — BASE GRANULAR SECA (e=0,15m)",   df["VOL_BGS_m3"].sum(),     "m³",       "DNIT 006/2003-PRO",       ""),
        ("CBUQ USINADO QUENTE (e=0,05m)",        df["VOL_CBUQ_m3"].sum(),    "m³",       "DNIT 031/2004-ES",        ""),
        ("RECOMPOSIÇÃO CALÇADA/PASSEIO",         df["AREA_PASSEIO_m2"].sum(),"m²",       "30% da vala",             ""),
        (None,None,None,None,None),
        ("ESCAVAÇÃO PARA PVs",                   df["VOL_ESC_PV_m3"].sum(),  "m³",       "",                         ""),
        ("CONCRETO PVs (fck=25MPa)",             df["VOL_CONC_PV_m3"].sum(), "m³",       "NBR 6118:2014",           ""),
        (None,None,None,None,None),
        ("PRAZO TOTAL ESTIMADO",                 df["DIAS_TOTAL"].sum(),     "dias úteis","",                        ""),
    ]

    for i,(nome,val,und,ref,obs) in enumerate(totais, start=4):
        if not nome:
            continue
        rfill = ALT if i%2==0 else BR
        cel(ws,i,1,nome, al=esq, f=rfill)
        cel(ws,i,2,round(float(val),2) if val is not None else "", fmt=num2, f=rfill)
        cel(ws,i,3,und,  f=rfill)
        cel(ws,i,4,ref,  f=rfill, al=esq)
        cel(ws,i,5,obs,  f=rfill, al=esq)

    for j,w in enumerate([40,14,10,36,28],1):
        ws.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════════════
    # ABA 2 — DETALHAMENTO POR TRECHO
    # ══════════════════════════════════════════════════════════════════════════
    ws2 = wb.create_sheet("DETALHAMENTO TRECHOS")
    ws2.sheet_view.showGridLines = False
    ws2.freeze_panes = "A3"

    colunas = [
        ("Montante",           "PV\nMontante",     13,"txt"),
        ("Jusante",            "PV\nJusante",       13,"txt"),
        ("_PROF",              "Prof.\nMédia(m)",   10,num3),
        ("FAIXA_PROF",         "Faixa\nProf.",      12,"txt"),
        ("COMP_TUBO_m",        "Extensão\n(m)",     11,num2),
        ("DN_mm",              "DN\n(mm)",            8,num0),
        ("LARG_VALA_m",        "Larg.\nVala(m)",    10,num3),
        ("VOL_ESC_m3",         "Escavação\n(m³)",   12,num2),
        ("VOL_LASTRO_AREIA_m3","Lastro\nAreia(m³)", 12,num2),
        ("VOL_ENV_AREIA_m3",   "Envolt.\nAreia(m³)",12,num2),
        ("VOL_DRENO_BRITA_m3", "Dreno\nBrita(m³)",  11,num2),
        ("VOL_REATERRO_m3",    "Reaterro\n(m³)",    12,num2),
        ("VOL_EXCEDENTE_m3",   "Excedente\n(m³)",   12,num2),
        ("AREA_ASFALTO_m2",    "Asfalto\n(m²)",     11,num2),
        ("AREA_PASSEIO_m2",    "Passeio\n(m²)",     11,num2),
        ("VOL_BGS_m3",         "BGS\n(m³)",          9,num2),
        ("VOL_CBUQ_m3",        "CBUQ\n(m³)",         9,num2),
        ("PROF_PV_m",          "Prof.\nPV(m)",        9,num3),
        ("VOL_ESC_PV_m3",      "Esc.\nPV(m³)",        9,num2),
        ("VOL_CONC_PV_m3",     "Conc.\nPV(m³)",       9,num3),
        ("DIAS_TOTAL",         "Prazo\nTotal(d)",    10,num2),
    ]
    grupos = [
        (1,2,"IDENTIFICAÇÃO","1F3864"),
        (3,7,"GEOMETRIA E TUBULAÇÃO","2E75B6"),
        (8,13,"TERRAPLENAGEM","4472C4"),
        (14,17,"PAVIMENTAÇÃO","70AD47"),
        (18,20,"PVs","ED7D31"),
        (21,21,"PRAZO","7030A0"),
    ]
    for (c1,c2,titulo,cor) in grupos:
        ws2.merge_cells(start_row=1,start_column=c1,end_row=1,end_column=c2)
        _gc = ws2.cell(1,c1,titulo)
        _gc.fill=fill(cor); _gc.font=font(True,"FFFFFF",10); _gc.alignment=ctr; _gc.border=brd
    for j,(col,titulo,larg,fmt) in enumerate(colunas,1):
        c=ws2.cell(2,j,titulo)
        c.fill=H3; c.font=font(True,"1F3864",9); c.alignment=ctr; c.border=brd
        ws2.column_dimensions[get_column_letter(j)].width=larg

    for i,row in enumerate(df.itertuples(index=False), start=3):
        rfill = ALT if i%2==0 else BR
        # Cor por profundidade
        prof_val = getattr(row,"_PROF",1.0)
        if   prof_val < 1.5: pfill = VRD
        elif prof_val < 2.5: pfill = AML
        else:                pfill = VRM

        for j,(col,_,_,fmt) in enumerate(colunas,1):
            val = getattr(row, col, "") if col in df.columns else ""
            c = ws2.cell(i,j)
            c.border = brd
            c.alignment = esq if fmt=="txt" else ctr
            c.fill = rfill
            if fmt=="txt":
                c.value = str(val) if pd.notna(val) else ""
                c.font = font()
            else:
                try:
                    c.value = float(val)
                    c.number_format = fmt
                except:
                    c.value = ""
                c.font = font()

    # Linha de totais
    tot_row = len(df)+3
    ws2.merge_cells(start_row=tot_row,start_column=1,end_row=tot_row,end_column=2)
    c=ws2.cell(tot_row,1,"TOTAL GERAL")
    c.fill=TOT; c.font=font(True,size=10); c.alignment=ctr; c.border=brd
    for j,(col,_,_,fmt) in enumerate(colunas,1):
        if j<=2: continue
        if col in df.columns and fmt!="txt":
            try:
                tv=df[col].sum()
                c=ws2.cell(tot_row,j,round(float(tv),2))
                c.fill=TOT; c.font=font(True,size=10); c.border=brd; c.alignment=ctr
                c.number_format=fmt
            except: pass

    # ══════════════════════════════════════════════════════════════════════════
    # ABA 3 — CRONOGRAMA GANTT
    # ══════════════════════════════════════════════════════════════════════════
    ws3 = wb.create_sheet("CRONOGRAMA GANTT")
    ws3.sheet_view.showGridLines = False
    ws3.freeze_panes = "I3"

    ws3.merge_cells("A1:H1")
    c=ws3.cell(1,1,"CRONOGRAMA FÍSICO DE OBRA — REDE DE ESGOTO SANITÁRIO")
    c.fill=H1; c.font=font(True,"FFFFFF",12); c.alignment=ctr; c.border=brd

    hdrs = ["N°","Trecho","DN\n(mm)","Ext.(m)",
            "Início","Término","Dias\nÚteis","Fase Crítica"]
    for j,h in enumerate(hdrs,1):
        cab(ws3, 2, j, h, H3)

    # Calcular datas acumuladas (execução sequencial)
    dt_atual = p["data_inicio"]
    # Mapeamento de semanas para colunas Gantt
    semanas = {}
    max_semana = 0

    for i,row in enumerate(df.itertuples(index=False),1):
        dias = max(1, int(getattr(row,"DIAS_TOTAL",2)))
        dt_fim = _dias_uteis(dt_atual, dias)
        trecho = f"{getattr(row,'Montante','')} → {getattr(row,'Jusante','')}"
        dn     = int(getattr(row,"DN_mm",200))
        ext    = round(float(getattr(row,"COMP_TUBO_m",0)),1)

        rfill = ALT if i%2==0 else BR
        r = i+2
        cel(ws3,r,1,i,         f=rfill)
        cel(ws3,r,2,trecho,    f=rfill, al=esq)
        cel(ws3,r,3,dn,        f=rfill)
        cel(ws3,r,4,ext,       f=rfill, fmt=num2)
        c5=ws3.cell(r,5,dt_atual); c5.fill=rfill; c5.number_format=data_fmt; c5.border=brd; c5.alignment=ctr
        c6=ws3.cell(r,6,dt_fim);   c6.fill=rfill; c6.number_format=data_fmt; c6.border=brd; c6.alignment=ctr
        cel(ws3,r,7,dias,      f=rfill)

        # Fase crítica
        prof_v = getattr(row,"_PROF",1.0)
        if   prof_v >= 3.0: fase="⚠ PROFUNDA (>3m)"
        elif prof_v >= 2.0: fase="⚡ MÉDIA (2-3m)"
        else:               fase="✓ RASA (<2m)"
        cel(ws3,r,8,fase, f=rfill, al=esq)

        # Semanas Gantt (coluna 9+)
        sem_ini = max(0, (dt_atual - p["data_inicio"]).days // 7)
        sem_fim = max(sem_ini, (dt_fim  - p["data_inicio"]).days // 7)
        for s in range(sem_ini, sem_fim+1):
            semanas.setdefault(s, []).append(r)
            max_semana = max(max_semana, s)

        dt_atual = dt_fim

    # Cabeçalhos de semanas
    for s in range(min(max_semana+1, 52)):
        col = s + 9
        dt_s = p["data_inicio"] + timedelta(weeks=s)
        c = ws3.cell(2, col, f"S{s+1}\n{dt_s.strftime('%d/%m')}")
        c.fill=H2; c.font=font(True,"FFFFFF",8); c.alignment=ctr; c.border=brd
        ws3.column_dimensions[get_column_letter(col)].width = 6

    # Barras Gantt
    g_fill = fill("2E75B6")
    for s,rows in semanas.items():
        col = s + 9
        if col > 60: continue  # limitar colunas
        for r in rows:
            c = ws3.cell(r, col, "█")
            c.fill = g_fill
            c.font = Font(color="2E75B6", name="Arial", size=8)
            c.alignment = ctr
            c.border = brd

    for j,w in enumerate([5,35,8,9,12,12,9,22],1):
        ws3.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════════════
    # ABA 4 — ORDENS DE SERVIÇO
    # ══════════════════════════════════════════════════════════════════════════
    ws4 = wb.create_sheet("ORDENS DE SERVICO")
    ws4.sheet_view.showGridLines = False

    ws4.merge_cells("A1:L1")
    c=ws4.cell(1,1,"ORDENS DE SERVIÇO — REDE DE ESGOTO SANITÁRIO SABESP")
    c.fill=H1; c.font=font(True,"FFFFFF",12); c.alignment=ctr; c.border=brd

    os_hdrs = ["N° OS","Trecho","PV\nMontante","PV\nJusante","DN\n(mm)",
               "Ext.\n(m)","Prof.\nMéd(m)","Faixa\nProf.","Vol.Esc.\n(m³)",
               "Vol.Reat.\n(m³)","Asfalto\n(m²)","Prazo\n(dias)"]
    for j,h in enumerate(os_hdrs,1):
        cab(ws4, 2, j, h, H3)

    dt_os = p["data_inicio"]
    for i,row in enumerate(df.itertuples(index=False),1):
        dias = max(1,int(getattr(row,"DIAS_TOTAL",2)))
        dt_fim_os = _dias_uteis(dt_os, dias)
        rfill = ALT if i%2==0 else BR

        vals = [
            f"OS-{i:04d}",
            f"{getattr(row,'Montante','')} → {getattr(row,'Jusante','')}",
            str(getattr(row,"Montante","")),
            str(getattr(row,"Jusante","")),
            int(getattr(row,"DN_mm",200)),
            round(float(getattr(row,"COMP_TUBO_m",0)),2),
            round(float(getattr(row,"_PROF",1)),3),
            str(getattr(row,"FAIXA_PROF","")),
            round(float(getattr(row,"VOL_ESC_m3",0)),2),
            round(float(getattr(row,"VOL_REATERRO_m3",0)),2),
            round(float(getattr(row,"AREA_ASFALTO_m2",0)),2),
            dias,
        ]
        fmts = ["txt","txt","txt","txt",num0,num2,num3,"txt",num2,num2,num2,num0]
        r = i+2
        for j,(v,fmt) in enumerate(zip(vals,fmts),1):
            c=ws4.cell(r,j,v); c.fill=rfill; c.border=brd; c.alignment=ctr
            c.font=font(); 
            if fmt!="txt": c.number_format=fmt
            if j==2: c.alignment=esq

        dt_os = dt_fim_os

    widths4 = [10,32,12,12,8,9,10,12,11,11,10,9]
    for j,w in enumerate(widths4,1):
        ws4.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════════════
    # ABA 5 — LISTA DE MATERIAIS
    # ══════════════════════════════════════════════════════════════════════════
    ws5 = wb.create_sheet("LISTA DE MATERIAIS")
    ws5.sheet_view.showGridLines = False

    ws5.merge_cells("A1:H1")
    c=ws5.cell(1,1,"LISTA DE MATERIAIS — POR TRECHO E TOTAL")
    c.fill=H1; c.font=font(True,"FFFFFF",12); c.alignment=ctr; c.border=brd

    mat_hdrs = ["OS","Montante","Jusante","Código","Descrição","Qtd","Und","Origem"]
    for j,h in enumerate(mat_hdrs,1):
        cab(ws5, 2, j, h, H3)

    for i,row in enumerate(df_mat.itertuples(index=False),1):
        rfill = ALT if i%2==0 else BR
        vals = [row.OS, row.Montante, row.Jusante, row.Codigo,
                row.Descricao, row.Qtd, row.Und, row.Origem]
        for j,v in enumerate(vals,1):
            c=ws5.cell(i+2,j,v); c.fill=rfill; c.border=brd
            c.font=font(); c.alignment=esq if j in [4,5,8] else ctr
            if j==6: c.number_format=num2

    # Totais por material
    tot_row5 = len(df_mat)+4
    ws5.merge_cells(f"A{tot_row5}:D{tot_row5}")
    c=ws5.cell(tot_row5,1,"RESUMO TOTAL POR MATERIAL")
    c.fill=H2; c.font=font(True,"FFFFFF",10); c.alignment=ctr; c.border=brd

    resumo = df_mat.groupby(["Codigo","Descricao","Und"])["Qtd"].sum().reset_index()
    resumo_hdrs = ["Código","Descrição","Unidade","Quantidade Total"]
    for j,h in enumerate(resumo_hdrs,1):
        c=ws5.cell(tot_row5+1,j,h)
        c.fill=H3; c.font=font(True,"1F3864",10); c.alignment=ctr; c.border=brd

    for i,row in enumerate(resumo.itertuples(index=False),1):
        rfill = ALT if i%2==0 else BR
        vals = [row.Codigo, row.Descricao, row.Und, round(row.Qtd,2)]
        for j,v in enumerate(vals,1):
            c=ws5.cell(tot_row5+1+i,j,v); c.fill=rfill; c.border=brd
            c.font=font(); c.alignment=esq if j==2 else ctr
            if j==4: c.number_format=num2

    widths5 = [22,14,14,16,46,12,8,14]
    for j,w in enumerate(widths5,1):
        ws5.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════════════
    # ABA 6 — PREMISSAS ABNT
    # ══════════════════════════════════════════════════════════════════════════
    ws6 = wb.create_sheet("PREMISSAS ABNT")
    ws6.sheet_view.showGridLines = False
    ws6.merge_cells("A1:D1")
    c=ws6.cell(1,1,"PREMISSAS E PARÂMETROS — ABNT NBR")
    c.fill=H1; c.font=font(True,"FFFFFF",12); c.alignment=ctr; c.border=brd

    prem_hdrs = ["PARÂMETRO","VALOR","UNIDADE","REFERÊNCIA NORMATIVA"]
    for j,h in enumerate(prem_hdrs,1):
        cab(ws6, 2, j, h, H3)

    premissas = [
        ("Largura mínima de vala",      p["largura_minima_m"],    "m",    "ABNT NBR 9649:1986 Tab.1"),
        ("Folga lateral mínima",         p["folga_lateral_m"],     "m",    "ABNT NBR 9649 item 5.3.4"),
        ("Talude H:V",                   p["talude_hv"],           "—",    "NR-18 (solo instável)"),
        ("Lastro de areia — espessura",  p["lastro_areia_m"],      "m",    "ABNT NBR 9649 item 5.4.1"),
        ("Envoltório de areia",          p["envoltorio_areia_m"],  "m",    "ABNT NBR 9649 item 5.4.2"),
        ("Dreno de brita",               p["dreno_brita_m"],       "m",    "Projeto específico"),
        ("Reaterro — camadas comp.",     p["reaterro_camadas_m"],  "m",    "ABNT NBR 9814:2012"),
        ("Fator de empolamento",         p["fator_empolamento"],   "—",    "DNIT / TCPO"),
        ("BGS — espessura",              p["bgs_espessura_m"],     "m",    "DNIT 006/2003-PRO"),
        ("CBUQ — espessura",             p["cbuq_espessura_m"],    "m",    "DNIT 031/2004-ES"),
        ("Diâmetro interno PV",          p["pv_diam_int_m"],       "m",    "ABNT NBR 7207 / SABESP"),
        ("Fck concreto PV",              p["pv_concreto_fck"],     "MPa",  "ABNT NBR 6118:2014"),
        ("% área vala em asfalto",       p["perc_asfalto"]*100,   "%",    "Estimativa projeto"),
        ("% área vala em passeio",       p["perc_passeio"]*100,   "%",    "Estimativa projeto"),
        ("Produtividade escavação",      p["prod_escavacao_m3d"],  "m³/d", "Retroescavadeira+caminhão"),
        ("Produtividade assentamento",   p["prod_assentamento_md"],"m/d",  "Equipe padrão SABESP"),
        ("Produtividade reaterro",       p["prod_reaterro_m3d"],   "m³/d", "Compactador vibratório"),
        ("Produtividade pavimentação",   p["prod_revestimento_m2d"],"m²/d","Empreiteiro especializado"),
        ("Data de início da obra",       str(p["data_inicio"]),    "—",    "Contrato / Ordem de Início"),
    ]
    for i,(a,b,c_,d) in enumerate(premissas, start=3):
        rfill = ALT if i%2==0 else BR
        for j,v in enumerate([a,b,c_,d],1):
            c=ws6.cell(i,j,v); c.fill=rfill; c.font=font(); c.border=brd
            c.alignment=esq if j in [1,4] else ctr
    for j,w in enumerate([40,12,10,38],1):
        ws6.column_dimensions[get_column_letter(j)].width = w

    wb.save(caminho)
    log.info(f"  Excel salvo: {caminho}")


# ══════════════════════════════════════════════════════════════════════════════
# 8. AutoLISP CORRIGIDO — Extração Civil 3D / ProSaneamento
# ══════════════════════════════════════════════════════════════════════════════
AUTOLISP_EXTRAI = r""";;; ============================================================
;;; extrair_prosaneamento.lsp  — v2.0 CORRIGIDO
;;; Extrai dados de rede de esgoto do Civil 3D / ProSaneamento
;;; Gera CSV compativel com processar_sabesp_completo.py
;;;
;;; ENCODING: salve este arquivo como ANSI (cp1252) no Civil 3D
;;; USO: APPLOAD -> carregue este arquivo -> execute: EXTRAI_REDE
;;; ============================================================

(defun c:EXTRAI_REDE (/ ss ent ent-data arq nome-arq n tipo
                        pv-m pv-j ext dn decl
                        ct-m ct-j cc-m cc-j pm pj
                        xm ym sep linha result)

  (setq sep ";")

  ;; Dialogo para salvar arquivo
  (setq nome-arq
    (getfiled "Salvar CSV da rede de esgoto"
              "C:\\PROJETOS\\SABESP\\01_ENTRADA\\"
              "csv" 1))
  (if (not nome-arq)
    (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))

  ;; Cabecalho CSV (nomes normalizados para o Python)
  (write-line
    (strcat
      "Montante" sep "Jusante" sep
      "Extensao_m" sep "Diametro_mm" sep "Declividade" sep
      "Cota_Ter_Montante" sep "Cota_Ter_Jusante" sep
      "Cota_Col_Montante" sep "Cota_Col_Jusante" sep
      "PROF_CALC_M" sep "PROF_CALC_J" sep
      "X" sep "Y")
    arq)

  ;; Selecionar entidades
  (prompt "\nSelecione os trechos de esgoto (ENTER = todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT,LINE,LWPOLYLINE")))))
  (if (not ss)
    (progn (close arq) (alert "Nenhuma entidade encontrada.") (exit)))

  (setq n 0)
  (repeat (sslength ss)
    (setq ent      (ssname ss n)
          ent-data (entget ent)
          tipo     (cdr (assoc 0 ent-data))
          pv-m nil pv-j nil ext nil dn nil decl nil
          ct-m "0" ct-j "0" cc-m "0" cc-j "0"
          pm "1.000" pj "1.000"
          xm 0.0 ym 0.0)

    (cond
      ;; ── Blocos com atributos (ProSaneamento / GER_PERF) ──────────
      ((= tipo "INSERT")
       (setq pv-m  (ps:attr ent "MONTANTE"))
       (setq pv-j  (ps:attr ent "JUSANTE"))
       (setq ext   (ps:attr ent "EXTENSAO"))
       (setq dn    (ps:attr ent "DIAMETRO"))
       (setq decl  (ps:attr ent "DECLIV"))
       (setq ct-m  (or (ps:attr ent "COTATERRM") "0"))
       (setq ct-j  (or (ps:attr ent "COTATERRJ") "0"))
       (setq cc-m  (or (ps:attr ent "COTACOLM")  "0"))
       (setq cc-j  (or (ps:attr ent "COTACOLJ")  "0"))
       (setq pm    (or (ps:attr ent "PROFM")      "1.000"))
       (setq pj    (or (ps:attr ent "PROFJ")      "1.000"))
       (setq pt    (cdr (assoc 10 ent-data)))
       (setq xm    (car pt)  ym (cadr pt))
      )
      ;; ── Polilinhas (tubos desenhados como linha) ───────────────────
      ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
       ;; Tenta ler XData do ProSaneamento primeiro
       (setq xdata (assoc -3 ent-data))
       (if xdata
         (progn
           (setq pv-m  (ps:xdata-str ent "MONTANTE"))
           (setq pv-j  (ps:xdata-str ent "JUSANTE"))
           (setq dn    (ps:xdata-str ent "DIAMETRO"))
         )
       )
       ;; Fallback: usar layer como nome
       (if (not pv-m) (setq pv-m (cdr (assoc 8 ent-data))))
       (if (not dn)   (setq dn   "200"))
       (setq ext  (rtos (ps:comprimento ent) 2 3))
       (setq decl "0.005")
       (setq pt   (ps:ponto-ini ent))
       (setq xm   (car pt) ym (cadr pt))
      )
    )

    ;; Gravar linha se dados validos
    (if (and pv-m ext (not (= (ps:str pv-m) "")))
      (write-line
        (strcat
          (ps:str pv-m) sep (ps:str pv-j) sep
          (ps:str ext)  sep (ps:str dn)   sep (ps:str decl) sep
          ct-m sep ct-j sep cc-m sep cc-j sep
          pm   sep pj   sep
          (rtos xm 2 3) sep (rtos ym 2 3))
        arq))

    (setq n (1+ n))
  ) ;; repeat

  (close arq)
  (prompt (strcat "\n[OK] " (itoa n) " trechos exportados -> " nome-arq "\n"))
  (alert  (strcat "Exportacao concluida!\n" (itoa n) " trechos exportados.\n\nArquivo:\n" nome-arq))
  (princ)
)

;;; ── Funcoes auxiliares ──────────────────────────────────────────────────

(defun ps:attr (bloco tag / ent dados res)
  "Busca atributo por tag em bloco"
  (setq res nil ent (entnext bloco))
  (while (and ent (not (= (cdr (assoc 0 (entget ent))) "SEQEND")))
    (setq dados (entget ent))
    (if (and (= (cdr (assoc 0 dados)) "ATTRIB")
             (= (strcase (cdr (assoc 2 dados))) (strcase tag)))
      (progn (setq res (cdr (assoc 1 dados))) (setq ent nil))
      (setq ent (entnext ent))))
  res)

(defun ps:xdata-str (ent tag / xd)
  "Tenta ler XData de entidade (ProSaneamento salva assim)"
  nil) ; implementar conforme versao do ProSaneamento

(defun ps:str (v)
  "Nil para string vazia"
  (if v (vl-string-trim " " (vl-princ-to-string v)) ""))

(defun ps:comprimento (ent / dados pts soma p1 p2 i)
  "Comprimento de polilinha 2D ou 3D"
  (setq dados (entget ent) pts '() soma 0)
  (foreach par dados
    (if (= (car par) 10) (setq pts (append pts (list (cdr par))))))
  (if (< (length pts) 2) (setq pts (list '(0 0 0) '(0 0 0))))
  (setq i 0)
  (while (< i (- (length pts) 1))
    (setq p1 (nth i pts) p2 (nth (1+ i) pts))
    (setq soma (+ soma (distance p1 p2)))
    (setq i (1+ i)))
  soma)

(defun ps:ponto-ini (ent / dados)
  "Ponto inicial da entidade"
  (setq dados (entget ent))
  (or (cdr (assoc 10 dados)) '(0.0 0.0 0.0)))

(prompt "\n[OK] extrair_prosaneamento.lsp v2.0 carregado. Comando: EXTRAI_REDE\n")
(princ)
"""

# ══════════════════════════════════════════════════════════════════════════════
# 9. AutoLISP — GERADOR DE OS no Civil 3D (lst_materiais_obra.lsp)
# ══════════════════════════════════════════════════════════════════════════════
AUTOLISP_LST_MAT = r""";;; ============================================================
;;; lst_materiais_obra.lsp  — v1.0
;;; Gera lista de materiais e OS diretamente no Civil 3D
;;; a partir dos dados da rede (ProSaneamento / GER_PERF)
;;;
;;; USO: APPLOAD -> lst_materiais_obra.lsp -> comando: GERA_OS
;;; ============================================================

(defun c:GERA_OS (/ ss ent ent-data n tipo
                    pv-m pv-j ext dn prof
                    arq nome-arq sep
                    n-tubos n-aneis n-degraus)

  (setq sep ";")

  (setq nome-arq
    (getfiled "Salvar Ordens de Servico e Lista de Materiais"
              "C:\\PROJETOS\\SABESP\\03_SAIDAS\\"
              "csv" 1))
  (if (not nome-arq)
    (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))

  ;; Cabecalho
  (write-line
    (strcat
      "OS" sep "Montante" sep "Jusante" sep
      "DN_mm" sep "Extensao_m" sep "Prof_M" sep
      "Tubo_PVC_m" sep "Anel_borracha_un" sep
      "Anel_conc_un" sep "Laje_fundo_un" sep
      "Tampa_FF_un" sep "Degrau_un" sep
      "Obs")
    arq)

  (prompt "\nSelecione os trechos para gerar OS: ")
  (setq ss (ssget))
  (if (not ss) (setq ss (ssget "X" (list (cons 0 "INSERT")))))
  (if (not ss) (progn (close arq) (alert "Sem entidades.") (exit)))

  (setq n 0 os-num 1)
  (repeat (sslength ss)
    (setq ent  (ssname ss n)
          ent-data (entget ent)
          tipo (cdr (assoc 0 ent-data)))

    (if (= tipo "INSERT")
      (progn
        (setq pv-m  (or (ps:attr ent "MONTANTE") "PV_?"))
        (setq pv-j  (or (ps:attr ent "JUSANTE")  "PV_?"))
        (setq ext   (atof (or (ps:attr ent "EXTENSAO") "0")))
        (setq dn    (atoi (or (ps:attr ent "DIAMETRO") "200")))
        (setq prof  (atof (or (ps:attr ent "PROFM")    "1.0")))

        ;; Quantitativos basicos
        (setq n-tubos  (rtos ext 2 2))
        (setq n-anel-b (rtos (* ext 0.5) 2 1))  ; 1 anel / 2m
        (setq n-aneis  (itoa (max 1 (fix (/ prof 0.5)))))
        (setq n-degraus(itoa (max 2 (fix (/ (- prof 0.3) 0.35)))))

        (write-line
          (strcat
            (strcat "OS-" (ps:zfill os-num 4)) sep
            pv-m sep pv-j sep
            (itoa dn) sep n-tubos sep (rtos prof 2 3) sep
            n-tubos sep n-anel-b sep
            n-aneis sep "1" sep "1" sep n-degraus sep
            "Conferir cotas no perfil")
          arq)

        (setq os-num (1+ os-num))
      )
    )
    (setq n (1+ n))
  )

  (close arq)
  (prompt (strcat "\n[OK] " (itoa (1- os-num)) " OS geradas -> " nome-arq "\n"))
  (alert (strcat (itoa (1- os-num)) " OS geradas!\n" nome-arq))
  (princ)
)

(defun ps:zfill (num digits / s)
  "Zero-padding em numero inteiro"
  (setq s (itoa num))
  (while (< (strlen s) digits) (setq s (strcat "0" s)))
  s)

;;; Reusar funcoes de extrair_prosaneamento.lsp (carregue antes)
(if (not (fboundp 'ps:attr))
  (defun ps:attr (b t / e d r)
    (setq r nil e (entnext b))
    (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
      (setq d (entget e))
      (if (and (= (cdr (assoc 0 d)) "ATTRIB")
               (= (strcase (cdr (assoc 2 d))) (strcase t)))
        (progn (setq r (cdr (assoc 1 d))) (setq e nil))
        (setq e (entnext e)))) r))

(prompt "\n[OK] lst_materiais_obra.lsp carregado. Comando: GERA_OS\n")
(princ)
"""


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════
def main():
    log.info("="*65)
    log.info("  SABESP — Sistema de Planejamento de Obra v2.0")
    log.info("  Rede de Esgoto Sanitário | ABNT NBR 9649/9814/12207")
    log.info("="*65)

    dir_s  = Path(P["dir_saidas"])
    dir_sc = Path(P["dir_scripts"])
    dir_s.mkdir(parents=True, exist_ok=True)
    dir_sc.mkdir(parents=True, exist_ok=True)

    # ── 1. Leitura ─────────────────────────────────────────────────────────
    csv_in = Path(P["csv_entrada"])
    if not csv_in.exists():
        # Tenta alternativas comuns
        alts = [
            dir_s / "tabela_saneamento_final.csv",
            Path("C:/PROJETOS/SABESP/01_ENTRADA/REDE_EXTRAIDO.csv"),
            Path("/mnt/user-data/uploads/REDE_EXTRAIDO.csv"),  # dev
        ]
        for alt in alts:
            if alt.exists():
                csv_in = alt
                log.info(f"  CSV encontrado em: {csv_in}")
                break
        else:
            log.warning("CSV não encontrado — gerando dados de amostra")
            import numpy as np
            np.random.seed(42)
            n = 20
            df = pd.DataFrame({
                "Montante":          [f"PV_{80-i:04d}" for i in range(n)],
                "Jusante":           [f"PV_{79-i:04d}" for i in range(n)],
                "X":                 np.round(np.random.uniform(357800,358200,n),3),
                "Y":                 np.round(np.random.uniform(7353400,7353700,n),3),
                "Extensao_m":        np.round(np.random.uniform(20,80,n),2),
                "Diametro_mm":       np.random.choice([150,200,250,300],n).astype(float),
                "Declividade":       np.round(np.random.uniform(0.003,0.015,n),6),
                "Cota_Ter_Montante": np.round(np.random.uniform(2.5,4.5,n),3),
                "Cota_Ter_Jusante":  np.round(np.random.uniform(2.0,4.0,n),3),
                "Cota_Col_Montante": np.round(np.random.uniform(1.8,3.5,n),3),
                "Cota_Col_Jusante":  np.round(np.random.uniform(1.5,3.0,n),3),
                "PROF_CALC_M":       np.round(np.random.uniform(0.5,3.5,n),3),
                "PROF_CALC_J":       np.round(np.random.uniform(0.5,3.0,n),3),
            })
            df["PROF_MEDIA"] = ((df["PROF_CALC_M"]+df["PROF_CALC_J"])/2).round(3)
    else:
        df = ler_csv(csv_in)
        df = normalizar_ids(df)

    # ── 2. Quantitativos ────────────────────────────────────────────────────
    log.info("\n[1/6] Calculando quantitativos ABNT NBR...")
    df = calcular_quantitativos(df, P)

    # ── 3. CSV final (tabela_saneamento_final.csv — para GM pontos) ─────────
    log.info("[2/6] Gerando tabela_saneamento_final.csv (Global Mapper pontos)...")
    csv_final = dir_s / "tabela_saneamento_final.csv"
    gerar_csv_final(df, csv_final)

    # ── 4. CSV de trechos (para GM linhas) ──────────────────────────────────
    log.info("[3/6] Gerando trechos_atributos.csv (Global Mapper linhas)...")
    df_trechos = gerar_csv_trechos(df)
    csv_trechos = dir_s / "trechos_atributos.csv"
    df_trechos.to_csv(csv_trechos, sep=";", decimal=",",
                      encoding="utf-8", index=False, float_format="%.3f")
    log.info(f"  CSV trechos: {csv_trechos}")

    # ── 5. Scripts Global Mapper CORRIGIDOS ─────────────────────────────────
    log.info("[4/6] Gerando scripts Global Mapper (CORRIGIDOS)...")
    gms_pvs = dir_sc / "importar_pvs_obra.gms"
    gms_pvs.write_text(gerar_gms_pvs(P), encoding="utf-8")
    log.info(f"  GMS PVs    : {gms_pvs}")

    gms_trechos = dir_sc / "importar_trechos_obra.gms"
    gms_trechos.write_text(gerar_gms_trechos(P), encoding="utf-8")
    log.info(f"  GMS Trechos: {gms_trechos}")

    # ── 6. Lista de materiais ────────────────────────────────────────────────
    log.info("[5/6] Calculando lista de materiais por trecho...")
    df_mat = calcular_lista_materiais(df)
    csv_mat = dir_s / "lista_materiais.csv"
    df_mat.to_csv(csv_mat, sep=";", decimal=",",
                  encoding="cp1252", index=False)
    log.info(f"  Lista mat.: {csv_mat}")

    # ── 7. Planilha Excel completa ───────────────────────────────────────────
    log.info("[6/6] Gerando planilha Excel (quantitativos + Gantt + OS + materiais)...")
    xlsx = dir_s / "quantitativos_obra.xlsx"
    gerar_excel(df, df_mat, xlsx, P)

    # ── 8. Scripts AutoLISP ─────────────────────────────────────────────────
    lsp1 = dir_sc / "extrair_prosaneamento.lsp"
    lsp1.write_text(AUTOLISP_EXTRAI, encoding="utf-8")
    lsp2 = dir_sc / "lst_materiais_obra.lsp"
    lsp2.write_text(AUTOLISP_LST_MAT, encoding="utf-8")
    log.info(f"  LSP extrai : {lsp1}")
    log.info(f"  LSP lista  : {lsp2}")

    # ── Resumo ───────────────────────────────────────────────────────────────
    log.info("\n" + "="*65)
    log.info("  RESUMO DOS QUANTITATIVOS")
    log.info("="*65)
    if "COMP_TUBO_m"    in df: log.info(f"  Trechos           : {len(df)}")
    if "COMP_TUBO_m"    in df: log.info(f"  Extensão total    : {df['COMP_TUBO_m'].sum():,.1f} m")
    if "VOL_ESC_m3"     in df: log.info(f"  Escavação total   : {df['VOL_ESC_m3'].sum():,.1f} m³")
    if "VOL_REATERRO_m3"in df: log.info(f"  Reaterro total    : {df['VOL_REATERRO_m3'].sum():,.1f} m³")
    if "AREA_ASFALTO_m2"in df: log.info(f"  Recomp. asf.      : {df['AREA_ASFALTO_m2'].sum():,.1f} m²")
    if "DIAS_TOTAL"     in df: log.info(f"  Prazo estimado    : {df['DIAS_TOTAL'].sum():,.0f} dias úteis")
    log.info("="*65)
    log.info("\n  ARQUIVOS GERADOS:")
    log.info(f"  03_SAIDAS:  tabela_saneamento_final.csv")
    log.info(f"              trechos_atributos.csv")
    log.info(f"              lista_materiais.csv")
    log.info(f"              quantitativos_obra.xlsx  (6 abas)")
    log.info(f"  02_SCRIPTS: importar_pvs_obra.gms    (Global Mapper CORRIGIDO)")
    log.info(f"              importar_trechos_obra.gms(Global Mapper CORRIGIDO)")
    log.info(f"              extrair_prosaneamento.lsp (Civil 3D: EXTRAI_REDE)")
    log.info(f"              lst_materiais_obra.lsp    (Civil 3D: GERA_OS)")
    log.info("\n  COMO USAR NO GLOBAL MAPPER:")
    log.info("    File > Run Script > importar_pvs_obra.gms")
    log.info("    File > Run Script > importar_trechos_obra.gms")
    log.info("  COMO USAR NO CIVIL 3D:")
    log.info("    APPLOAD > extrair_prosaneamento.lsp > EXTRAI_REDE")
    log.info("    APPLOAD > lst_materiais_obra.lsp    > GERA_OS")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as e:
        log.error(f"ERRO: {e}", exc_info=True)
        sys.exit(1)
