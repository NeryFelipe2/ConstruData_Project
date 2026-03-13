# ==============================================================================
# processar_sabesp_v3.py
# Sistema de Planejamento de Obra – Rede de Esgoto Sanitário SABESP
# Versão 3.0 — Totalmente revisada e robusta
#
# NORMAS: ABNT NBR 9649:1986 | NBR 12207:1992 | NBR 9814:2012 | NBR 7229:1993
#
# ORIGEM DOS DADOS:
#   O arquivo de entrada (REDE_EXTRAIDO.csv) é gerado diretamente pelo
#   ProSaneamento via: Planilha > Exportar > Excel(.CSV)
#   Colunas esperadas (cp1252, separador ";", decimal "."):
#     Montante; Jusante; Extensão; Diâmetro; Declividade;
#     Cota_Ter_Montante; Cota_Ter_Jusante; Cota_Col_Montante; Cota_Col_Jusante;
#     Prof_Montante; Prof_Jusante; X_Montante; Y_Montante
#
# ARQUIVOS GERADOS (todos logados com caminho completo):
#   03_SAIDAS/
#     tabela_saneamento_final.csv   → pontos PV para Global Mapper
#     trechos_atributos.csv         → linhas de trecho para Global Mapper
#     lista_materiais.csv           → lista de materiais consolidada
#     quantitativos_obra.xlsx       → planilha completa (7 abas)
#   02_SCRIPTS/
#     importar_pvs_obra.gms         → script Global Mapper pontos  (CORRIGIDO)
#     importar_trechos_obra.gms     → script Global Mapper linhas  (CORRIGIDO)
#     extrair_prosaneamento.lsp     → AutoLISP extração Civil 3D
#     gerar_os_civil3d.lsp          → AutoLISP geração de OS Civil 3D
#
# SOBRE O ERRO DO GLOBAL MAPPER:
#   "Unknown parameter <DELIMITER> ignored for IMPORT command"
#   → O GM v25+ usa sintaxe diferente para CSV ASCII.
#   → A solução correta é usar TYPE=LIDAR ou montar o arquivo
#     com a extensão .csv e deixar o GM autodetectar, OU
#     usar o formato correto TYPE=TEXT com os parâmetros certos.
#   → Esta versão gera scripts com AMBAS as sintaxes (nova e legada)
#     e um guia de uso.
#
# ==============================================================================

import pandas as pd
import numpy as np
import math
import logging
import sys
import os
import re
from pathlib import Path
from datetime import date, timedelta, datetime

try:
    import openpyxl
    from openpyxl.styles import (PatternFill, Font, Alignment, Border, Side,
                                  GradientFill)
    from openpyxl.utils import get_column_letter, column_index_from_string
    from openpyxl.utils.dataframe import dataframe_to_rows
    from openpyxl.formatting.rule import ColorScaleRule, DataBarRule, CellIsRule
    from openpyxl.styles.numbers import FORMAT_DATE_DDMMYY
    EXCEL_OK = True
except ImportError:
    EXCEL_OK = False

# ==============================================================================
# CONFIGURAÇÃO DE LOG — log em arquivo E console
# ==============================================================================
def configurar_log(dir_saidas: Path) -> logging.Logger:
    log_path = dir_saidas / "sabesp_execucao.log"
    fmt = "%(asctime)s [%(levelname)s] %(message)s"
    datefmt = "%Y-%m-%d %H:%M:%S"
    handlers = [
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(log_path, encoding="utf-8", mode="w"),
    ]
    logging.basicConfig(level=logging.DEBUG, format=fmt,
                        datefmt=datefmt, handlers=handlers)
    log = logging.getLogger("SABESP")
    log.info(f"Log gravado em: {log_path.resolve()}")
    return log


LOG = logging.getLogger("SABESP")

# ==============================================================================
# PREMISSAS DE PROJETO — EDITE AQUI ANTES DE RODAR
# Todas as premissas ficam aqui e são documentadas na aba PREMISSAS do Excel.
# ==============================================================================
PREMISSAS = {
    # ── Geometria de vala (ABNT NBR 9649:1986 Tab.1) ─────────────────────────
    "largura_minima_m":        0.80,   # largura mínima absoluta (m)
    "folga_lateral_m":         0.15,   # folga por lado além do DN
    "talude_hv":               0.00,   # talude H:V (0=vertical; 0.25=1:4 p/solo arenoso)

    # ── Berço e envoltório (NBR 9649 item 5.4) ────────────────────────────────
    "lastro_areia_m":          0.10,   # espessura lastro areia fina (≥0,10m)
    "envoltorio_areia_m":      0.30,   # areia acima da geratriz superior

    # ── Dreno de fundo ────────────────────────────────────────────────────────
    "dreno_ativo":             True,
    "dreno_brita_m":           0.20,   # espessura camada brita

    # ── Reaterro compactado (NBR 9814:2012) ───────────────────────────────────
    "reaterro_camadas_m":      0.20,   # espessura máx por camada
    "fator_empolamento":       1.30,   # fator de empolamento do solo

    # ── Pavimentação / recomposição ───────────────────────────────────────────
    "perc_asfalto":            0.55,   # percentual de vala em via asfaltada
    "perc_passeio":            0.30,   # percentual em calçada
    "perc_terra":              0.15,   # percentual em terra/verde
    "bgs_espessura_m":         0.15,   # espessura BGS (base granular seca)
    "cbuq_espessura_m":        0.05,   # espessura CBUQ usinado a quente

    # ── Poço de Visita — padrão SABESP ────────────────────────────────────────
    "pv_diam_int_m":           1.20,   # diâmetro interno (m)
    "pv_espessura_parede_m":   0.12,   # espessura da parede
    "pv_laje_esp_m":           0.12,   # espessura da laje de fundo
    "pv_concreto_fck_mpa":     25,     # resistência do concreto
    "pv_folga_exc_m":          0.30,   # folga de escavação além da parede

    # ── Equipes e produtividades (dias úteis) ─────────────────────────────────
    # ATENÇÃO: Cada produtividade refere-se a UMA equipe.
    # Se houver 2 equipes paralelas, dobre o valor.
    "n_equipes_escavacao":     1,
    "prod_escavacao_m3d":      80,     # m³/dia por equipe (retroescavadeira)
    "n_equipes_assentamento":  1,
    "prod_assentamento_md":    80,     # m/dia por equipe
    "n_equipes_reaterro":      1,
    "prod_reaterro_m3d":      100,     # m³/dia
    "n_equipes_revestimento":  1,
    "prod_revestimento_m2d":  150,     # m²/dia
    "n_equipes_pv":            1,
    "prod_pv_und_dia":           3,    # PVs/dia por equipe

    # ── Cronograma ────────────────────────────────────────────────────────────
    "data_inicio_obra":        date(2025, 3, 1),   # data de início da obra
    "execucao_sequencial":     True,   # True=trechos sequenciais; False=paralelo

    # ── Caminhos ──────────────────────────────────────────────────────────────
    # csv_entrada: arquivo exportado direto do ProSaneamento
    "csv_entrada":   "C:/PROJETOS/SABESP/01_ENTRADA/REDE_EXTRAIDO.csv",
    "dir_saidas":    "C:/PROJETOS/SABESP/03_SAIDAS",
    "dir_scripts":   "C:/PROJETOS/SABESP/02_SCRIPTS",
    "nome_projeto":  "SABESP — Rede de Esgoto Sanitário — Santos/SP",
}

# ==============================================================================
# CATÁLOGO DE MATERIAIS DO PROSANEAMENTO
# Estrutura: DN_mm → { descrição: (qtd_por_metro, unidade, código_SABESP) }
# Baseado nos arquivos LST_MAT.DEF e lst_mat.xls do ProSaneamento
# ==============================================================================
CATALOGO_TUBOS = {
    100: [
        ("Tubo PVC PBA JE DN 100mm PN6 (NBR 7665)",          1.00, "m",   "TUB-PVC-100"),
        ("Anel de borracha DN 100mm (junta elástica)",        0.34, "un",  "ABR-100"),
        ("Lubrificante vegetal p/ junta (frasco 500g)",       0.03, "fr",  "LUB-001"),
    ],
    150: [
        ("Tubo PVC PBA JE DN 150mm PN6 (NBR 7665)",          1.00, "m",   "TUB-PVC-150"),
        ("Anel de borracha DN 150mm (junta elástica)",        0.34, "un",  "ABR-150"),
        ("Lubrificante vegetal p/ junta (frasco 500g)",       0.03, "fr",  "LUB-001"),
    ],
    200: [
        ("Tubo PVC PBA JE DN 200mm PN6 (NBR 7665)",          1.00, "m",   "TUB-PVC-200"),
        ("Anel de borracha DN 200mm (junta elástica)",        0.34, "un",  "ABR-200"),
        ("Lubrificante vegetal p/ junta (frasco 500g)",       0.04, "fr",  "LUB-001"),
    ],
    250: [
        ("Tubo PVC PBA JE DN 250mm PN6 (NBR 7665)",          1.00, "m",   "TUB-PVC-250"),
        ("Anel de borracha DN 250mm (junta elástica)",        0.34, "un",  "ABR-250"),
        ("Lubrificante vegetal p/ junta (frasco 500g)",       0.04, "fr",  "LUB-001"),
    ],
    300: [
        ("Tubo PVC corrugado JE DN 300mm (NBR 7665)",        1.00, "m",   "TUB-PVC-300"),
        ("Anel de borracha DN 300mm",                         0.34, "un",  "ABR-300"),
        ("Lubrificante vegetal p/ junta (frasco 500g)",       0.05, "fr",  "LUB-001"),
    ],
    400: [
        ("Tubo concreto armado JE DN 400mm CL3 (NBR 8890)",  1.00, "m",   "TUB-CON-400"),
        ("Anel de borracha DN 400mm",                         0.34, "un",  "ABR-400"),
        ("Graxa p/ junta (kg)",                               0.10, "kg",  "GRX-001"),
    ],
    500: [
        ("Tubo concreto armado JE DN 500mm CL3 (NBR 8890)",  1.00, "m",   "TUB-CON-500"),
        ("Anel de borracha DN 500mm",                         0.34, "un",  "ABR-500"),
        ("Graxa p/ junta (kg)",                               0.12, "kg",  "GRX-001"),
    ],
}

CATALOGO_PV = [
    # (descrição, qtd_fixa_ou_None_p_calcular, fator_calculo, unidade, código)
    ("Anel pré-moldado concreto Ø1,20m h=0,50m (NBR 9050)",  None, "aneis",    "un", "ANE-PV120"),
    ("Laje de fundo concreto Ø1,44m e=0,12m fck25MPa",        1,   None,       "un", "LAJ-PV"),
    ("Tampa ferro fundido Ø0,60m (ABNT 7832/NBR 9050)",        1,   None,       "un", "TAM-FF60"),
    ("Colarinho proteção ferragem (anel cimento/areia)",        1,   None,       "un", "COL-PV"),
    ("Argamassa cimento e areia traço 1:3",                   None, "argam_m3", "m³", "ARG-001"),
    ("Degrau escada marinheiro Ø20mm aço CA-50 galv.",        None, "degraus",  "un", "DEG-001"),
    ("Graxa impermeabilizante (kg)",                          None, "graxa_kg", "kg", "GRX-PV"),
]

CATALOGO_AREIA = [
    ("Areia fina lavada (berço/lastro)",     None, "areia_lastro_m3",   "m³", "ARE-FIN"),
    ("Areia média (envoltório/reaterro parcial)", None, "areia_env_m3", "m³", "ARE-MED"),
]

CATALOGO_BRITA = [
    ("Brita 1 (dreno de fundo)",             None, "brita_m3",          "m³", "BRI-001"),
]

# ==============================================================================
# 1. LEITURA DO CSV DO PROSANEAMENTO
# ==============================================================================
# Mapeamento de todos os nomes de colunas que o ProSaneamento pode gerar
# (varia conforme versão e idioma do sistema operacional)
MAPA_COLUNAS = {
    # Extensão / Comprimento
    "Extensão":          "Extensao_m",
    "ExtensÃ£o":         "Extensao_m",
    "Extensao":          "Extensao_m",
    "Comprimento":       "Extensao_m",
    "Ext":               "Extensao_m",
    "L":                 "Extensao_m",
    # Diâmetro
    "Diâmetro":          "Diametro_mm",
    "DiÃ¢metro":         "Diametro_mm",
    "Diametro":          "Diametro_mm",
    "DN":                "Diametro_mm",
    "Diam":              "Diametro_mm",
    # Coordenadas montante
    "X_Montante":        "X",
    "XMontante":         "X",
    "X Montante":        "X",
    "Coord_X":           "X",
    "Y_Montante":        "Y",
    "YMontante":         "Y",
    "Y Montante":        "Y",
    "Coord_Y":           "Y",
    # Profundidades
    "Prof_Montante":     "PROF_M",
    "Prof_Jusante":      "PROF_J",
    "Prof_Col_Montante": "PROF_M",
    "Prof_Col_Jusante":  "PROF_J",
    "ProfMontante":      "PROF_M",
    "ProfJusante":       "PROF_J",
    # Cotas
    "Cota_Ter_Montante": "COTA_TER_M",
    "CotaTerrMontante":  "COTA_TER_M",
    "Cota_Ter_Jusante":  "COTA_TER_J",
    "CotaTerrJusante":   "COTA_TER_J",
    "Cota_Col_Montante": "COTA_COL_M",
    "CotaColMontante":   "COTA_COL_M",
    "Cota_Col_Jusante":  "COTA_COL_J",
    "CotaColJusante":    "COTA_COL_J",
}

COLUNAS_NUMERICAS = [
    "X", "Y", "Extensao_m", "Diametro_mm", "Declividade",
    "COTA_TER_M", "COTA_TER_J", "COTA_COL_M", "COTA_COL_J",
    "PROF_M", "PROF_J",
]


def ler_csv_prosaneamento(caminho: Path, log) -> pd.DataFrame:
    """
    Lê o CSV exportado do ProSaneamento.
    Tenta múltiplos encodings e separadores.
    Normaliza nomes de colunas para padrão interno.
    """
    log.info(f"  Lendo CSV: {caminho.resolve()}")

    if not caminho.exists():
        raise FileNotFoundError(
            f"Arquivo não encontrado: {caminho}\n"
            f"  → No ProSaneamento: Planilha > Exportar > Excel (.CSV)\n"
            f"  → Salvar em: {caminho}"
        )

    # Tentar combinações de encoding e separador
    tentativas = [
        ("cp1252", ";",  ","),
        ("cp1252", ";",  "."),
        ("latin-1",";",  ","),
        ("latin-1",";",  "."),
        ("utf-8-sig",";",","),
        ("utf-8", ";",   "."),
        ("cp1252", ",",  "."),
    ]

    df = None
    enc_usado = ""
    for enc, sep, dec in tentativas:
        try:
            _df = pd.read_csv(caminho, sep=sep, encoding=enc,
                              decimal=dec, dtype=str, on_bad_lines="skip")
            if len(_df.columns) >= 5:
                df = _df
                enc_usado = enc
                log.info(f"  Encoding: {enc} | Separador: '{sep}' | "
                         f"Decimal: '{dec}' | Linhas: {len(df)}")
                break
        except Exception as e:
            log.debug(f"  Tentativa {enc}/{sep}/{dec}: {e}")

    if df is None:
        raise ValueError("Não foi possível ler o CSV. Verifique o arquivo.")

    # Limpar espaços nos nomes de colunas
    df.columns = [c.strip() for c in df.columns]

    # Normalizar nomes de colunas (múltiplas passadas para encodings duplos)
    for _ in range(3):
        df.rename(columns={c: MAPA_COLUNAS.get(c, c) for c in df.columns},
                  inplace=True)

    log.info(f"  Colunas identificadas: {list(df.columns)}")

    # Converter colunas numéricas
    for col in COLUNAS_NUMERICAS:
        if col in df.columns:
            df[col] = pd.to_numeric(
                df[col].astype(str).str.replace(",", ".").str.strip(),
                errors="coerce"
            )
        else:
            log.debug(f"  Coluna '{col}' não encontrada — será 0/NaN")

    # Garantir colunas mínimas
    for col, default in [("PROF_M", 1.0), ("PROF_J", 1.0),
                         ("Diametro_mm", 200.0), ("Declividade", 0.005),
                         ("COTA_TER_M", 0.0), ("COTA_TER_J", 0.0),
                         ("COTA_COL_M", 0.0), ("COTA_COL_J", 0.0)]:
        if col not in df.columns:
            df[col] = default
            log.warning(f"  Coluna '{col}' ausente — usando padrão {default}")
        else:
            df[col] = df[col].fillna(default)

    log.info(f"  Total de trechos lidos: {len(df)}")
    return df


def normalizar_ids_pv(df: pd.DataFrame, log) -> pd.DataFrame:
    """
    Se os campos Montante/Jusante forem genéricos (TUBO_PVC, etc.),
    tenta reconstruir a topologia por vizinhança geométrica.
    Caso não seja possível, atribui IDs sequenciais.
    """
    genericos = {"TUBO_PVC", "PIPE", "TRECHO", "COLETOR", "", "NAN", "NONE"}

    def _generico(v):
        return str(v).strip().upper() in genericos or pd.isna(v)

    pct_generico = df["Montante"].apply(_generico).mean()

    if pct_generico > 0.3:
        log.warning(
            f"  {pct_generico*100:.0f}% dos IDs são genéricos (ex: TUBO_PVC).\n"
            f"  → O ProSaneamento exporta o tipo do objeto, não o nome do PV.\n"
            f"  → Para obter nomes reais dos PVs, use o LISP 'extrair_prosaneamento.lsp'\n"
            f"    que lê os atributos MONTANTE e JUSANTE dos blocos diretamente.\n"
            f"  → Atribuindo IDs sequenciais PV_0001, PV_0002..."
        )
        df = df.copy()
        n = len(df)
        ids = [f"PV_{i+1:04d}" for i in range(n + 1)]
        df["Montante"] = ids[:n]
        df["Jusante"]  = ids[1:n + 1]
    else:
        df["Montante"] = df["Montante"].fillna("").astype(str).str.strip()
        df["Jusante"]  = df["Jusante"].fillna("").astype(str).str.strip()

    return df


# ==============================================================================
# 2. CÁLCULO DE QUANTITATIVOS (ABNT NBR)
# ==============================================================================
def _get(df, *nomes):
    """Retorna a primeira coluna encontrada na lista."""
    for n in nomes:
        if n in df.columns:
            return df[n]
    return pd.Series(np.nan, index=df.index)


def calcular_quantitativos(df: pd.DataFrame, P: dict, log) -> pd.DataFrame:
    """
    Calcula todos os quantitativos por trecho.
    Referências: ABNT NBR 9649:1986, NBR 9814:2012, NBR 12207:1992
    """
    log.info("  Calculando quantitativos ABNT...")
    d = df.copy()

    # Extrair grandezas base
    ext   = _get(d, "Extensao_m", "Extensão", "Extensao")
    dn_mm = _get(d, "Diametro_mm", "Diâmetro", "Diametro", "DN")
    hm    = _get(d, "PROF_M", "PROF_CALC_M", "PROF_MEDIA")
    hj    = _get(d, "PROF_J", "PROF_CALC_J", "PROF_MEDIA")
    cota_tm = _get(d, "COTA_TER_M", "Cota_Ter_Montante")
    cota_tj = _get(d, "COTA_TER_J", "Cota_Ter_Jusante")
    cota_cm = _get(d, "COTA_COL_M", "Cota_Col_Montante")
    cota_cj = _get(d, "COTA_COL_J", "Cota_Col_Jusante")
    decl    = _get(d, "Declividade")

    d["_EXT"]      = pd.to_numeric(ext,   errors="coerce").fillna(0)
    d["_DN_m"]     = pd.to_numeric(dn_mm, errors="coerce").fillna(200) / 1000.0
    d["_HM"]       = pd.to_numeric(hm,    errors="coerce").fillna(1.0).clip(lower=0.5)
    d["_HJ"]       = pd.to_numeric(hj,    errors="coerce").fillna(1.0).clip(lower=0.5)
    d["_PROF_MED"] = ((d["_HM"] + d["_HJ"]) / 2).round(3)
    d["_DECL"]     = pd.to_numeric(decl,  errors="coerce").fillna(P["folga_lateral_m"])
    d["COTA_TER_M"]= pd.to_numeric(cota_tm, errors="coerce").fillna(0)
    d["COTA_TER_J"]= pd.to_numeric(cota_tj, errors="coerce").fillna(0)
    d["COTA_COL_M"]= pd.to_numeric(cota_cm, errors="coerce").fillna(0)
    d["COTA_COL_J"]= pd.to_numeric(cota_cj, errors="coerce").fillna(0)

    # Largura de vala — NBR 9649 Tab.1: B ≥ DN + 2*folga ≥ largura_minima
    larg_calc = d["_DN_m"] + 2 * P["folga_lateral_m"]
    d["LARG_VALA_m"] = larg_calc.clip(lower=P["largura_minima_m"]).round(3)

    # Seção e volume de escavação — seção trapezoidal
    # A = (B + n·H)·H  onde n = talude H:V
    d["SEC_ESC_m2"] = (
        (d["LARG_VALA_m"] + P["talude_hv"] * d["_PROF_MED"]) * d["_PROF_MED"]
    ).round(4)
    d["VOL_ESC_m3"] = (d["SEC_ESC_m2"] * d["_EXT"]).round(2)

    # Lastro de areia (berço) — NBR 9649 item 5.4.1
    d["VOL_AREIA_LASTRO_m3"] = (
        d["LARG_VALA_m"] * P["lastro_areia_m"] * d["_EXT"]
    ).round(2)

    # Envoltório de areia — NBR 9649 item 5.4.2
    area_tubo = np.pi * (d["_DN_m"] / 2) ** 2
    d["VOL_AREIA_ENV_m3"] = (
        (d["LARG_VALA_m"] * P["envoltorio_areia_m"] - area_tubo) * d["_EXT"]
    ).clip(lower=0).round(2)

    # Dreno de fundo com brita
    if P["dreno_ativo"]:
        d["VOL_BRITA_m3"] = (
            d["LARG_VALA_m"] * P["dreno_brita_m"] * d["_EXT"]
        ).round(2)
    else:
        d["VOL_BRITA_m3"] = 0.0

    # Reaterro compactado — NBR 9814:2012
    vol_materiais = (d["VOL_AREIA_LASTRO_m3"] + d["VOL_AREIA_ENV_m3"]
                     + d["VOL_BRITA_m3"])
    d["VOL_REATERRO_m3"] = (
        d["VOL_ESC_m3"] - area_tubo * d["_EXT"] - vol_materiais
    ).clip(lower=0).round(2)

    # Volume excedente (bota-fora)
    d["VOL_EXCEDENTE_m3"] = (
        d["VOL_ESC_m3"] * (P["fator_empolamento"] - 1)
    ).round(2)

    # Tubulação
    d["COMP_TUBO_m"] = d["_EXT"].round(2)
    d["DN_mm"]       = (d["_DN_m"] * 1000).round(0).astype(int)

    # Pavimentação e recomposição
    d["AREA_VALA_m2"]    = (d["LARG_VALA_m"] * d["_EXT"]).round(2)
    d["AREA_ASFALTO_m2"] = (d["AREA_VALA_m2"] * P["perc_asfalto"]).round(2)
    d["AREA_PASSEIO_m2"] = (d["AREA_VALA_m2"] * P["perc_passeio"]).round(2)
    d["AREA_TERRA_m2"]   = (d["AREA_VALA_m2"] * P["perc_terra"]).round(2)
    d["VOL_BGS_m3"]      = (d["AREA_ASFALTO_m2"] * P["bgs_espessura_m"]).round(2)
    d["VOL_CBUQ_m3"]     = (d["AREA_ASFALTO_m2"] * P["cbuq_espessura_m"]).round(2)

    # Poço de Visita — escavação e concreto
    diam_ext_pv = (P["pv_diam_int_m"] + 2 * P["pv_espessura_parede_m"])
    diam_exc_pv = diam_ext_pv + 2 * P["pv_folga_exc_m"]
    d["PROF_PV_m"]      = d["_HM"].round(3)
    d["VOL_ESC_PV_m3"]  = (np.pi * (diam_exc_pv/2)**2 * d["PROF_PV_m"]).round(2)
    d["VOL_CONC_PV_m3"] = (
        np.pi * ((diam_ext_pv/2)**2 - (P["pv_diam_int_m"]/2)**2) * d["PROF_PV_m"]
        + np.pi * (diam_ext_pv/2)**2 * P["pv_laje_esp_m"]
    ).round(3)

    # Prazo por trecho (dias úteis) — considera número de equipes
    prod_esc  = P["prod_escavacao_m3d"]  * P["n_equipes_escavacao"]
    prod_ass  = P["prod_assentamento_md"]* P["n_equipes_assentamento"]
    prod_reat = P["prod_reaterro_m3d"]   * P["n_equipes_reaterro"]
    prod_rev  = P["prod_revestimento_m2d"]* P["n_equipes_revestimento"]

    d["DIAS_ESC"]    = (d["VOL_ESC_m3"]      / prod_esc ).clip(lower=0.25).round(2)
    d["DIAS_ASS"]    = (d["COMP_TUBO_m"]     / prod_ass ).clip(lower=0.25).round(2)
    d["DIAS_REAT"]   = (d["VOL_REATERRO_m3"] / prod_reat).clip(lower=0.25).round(2)
    d["DIAS_REVEST"] = (d["AREA_ASFALTO_m2"] / prod_rev ).clip(lower=0.10).round(2)
    # Total = escavação + assentamento + reaterro + revestimento (sequencial por trecho)
    d["DIAS_TOTAL"]  = (d[["DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST"]]
                        .sum(axis=1)).round(2)

    # Faixa de profundidade para custo diferenciado (SINAPI/TCPO)
    bins   = [0, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 99]
    labels = ["0-1,0m","1,0-1,5m","1,5-2,0m","2,0-2,5m",
               "2,5-3,0m","3,0-4,0m",">4,0m"]
    d["FAIXA_PROF"] = pd.cut(d["_PROF_MED"], bins=bins,
                              labels=labels, right=True).astype(str)

    log.info(f"  Trechos calculados: {len(d)}")
    log.info(f"  Extensão total: {d['COMP_TUBO_m'].sum():,.1f} m")
    log.info(f"  Escavação total: {d['VOL_ESC_m3'].sum():,.1f} m³")
    log.info(f"  Prazo total estimado: {d['DIAS_TOTAL'].sum():,.0f} dias úteis")

    return d


# ==============================================================================
# 3. LISTA DE MATERIAIS
# ==============================================================================
def calcular_lista_materiais(df: pd.DataFrame, P: dict, log) -> pd.DataFrame:
    """
    Gera lista de materiais por trecho e por OS.
    Baseado nos catálogos CATALOGO_TUBOS e CATALOGO_PV.
    """
    log.info("  Calculando lista de materiais...")
    registros = []

    for idx, row in df.iterrows():
        os_id    = f"OS-{idx+1:04d}"
        montante = str(row.get("Montante", "")).strip()
        jusante  = str(row.get("Jusante",  "")).strip()
        dn       = int(row.get("DN_mm", 200))
        ext      = float(row.get("COMP_TUBO_m", 0))
        prof_pv  = float(row.get("PROF_PV_m", 1.0))
        vol_conc = float(row.get("VOL_CONC_PV_m3", 0.3))

        base = {
            "OS": os_id, "Montante": montante, "Jusante": jusante,
        }

        # ── Tubos ─────────────────────────────────────────────────────────────
        mats_tubo = CATALOGO_TUBOS.get(dn, CATALOGO_TUBOS[200])
        for (desc, fator, und, cod) in mats_tubo:
            registros.append({**base,
                "Categoria": "Tubulação",
                "Codigo": cod, "Descricao": desc,
                "Qtd": round(fator * ext, 2), "Und": und,
            })

        # ── Areia ─────────────────────────────────────────────────────────────
        qtd_areia_lastro = float(row.get("VOL_AREIA_LASTRO_m3", 0))
        qtd_areia_env    = float(row.get("VOL_AREIA_ENV_m3", 0))
        registros.append({**base, "Categoria": "Materiais de Vala",
            "Codigo": "ARE-FIN", "Descricao": "Areia fina lavada (lastro/berço)",
            "Qtd": round(qtd_areia_lastro, 2), "Und": "m³"})
        registros.append({**base, "Categoria": "Materiais de Vala",
            "Codigo": "ARE-MED", "Descricao": "Areia média (envoltório)",
            "Qtd": round(qtd_areia_env, 2), "Und": "m³"})

        # ── Brita ─────────────────────────────────────────────────────────────
        if P["dreno_ativo"]:
            qtd_brita = float(row.get("VOL_BRITA_m3", 0))
            registros.append({**base, "Categoria": "Materiais de Vala",
                "Codigo": "BRI-001", "Descricao": "Brita 1 (dreno de fundo)",
                "Qtd": round(qtd_brita, 2), "Und": "m³"})

        # ── Poço de Visita ─────────────────────────────────────────────────────
        n_aneis   = max(1, math.ceil(prof_pv / 0.50))
        n_degraus = max(0, math.ceil((prof_pv - 0.30) / 0.35))
        qtd_argam = round(vol_conc * 0.04, 3)   # ~4% do concreto em argamassa
        qtd_graxa = round(prof_pv * 0.15, 2)    # 0,15 kg/m de prof.

        qtds_pv_map = {
            "aneis":     n_aneis,
            "degraus":   n_degraus,
            "argam_m3":  qtd_argam,
            "graxa_kg":  qtd_graxa,
        }
        for (desc, qtd_fx, fator_key, und, cod) in CATALOGO_PV:
            qtd = qtd_fx if qtd_fx is not None else qtds_pv_map.get(fator_key, 1)
            registros.append({**base, "Categoria": "Poço de Visita",
                "Codigo": cod, "Descricao": desc,
                "Qtd": round(float(qtd), 3), "Und": und})

    df_mat = pd.DataFrame(registros)
    log.info(f"  Itens de material gerados: {len(df_mat)}")
    return df_mat


def resumir_materiais(df_mat: pd.DataFrame) -> pd.DataFrame:
    """Agrupa materiais por código para o resumo geral."""
    resumo = (df_mat.groupby(["Codigo", "Descricao", "Categoria", "Und"])["Qtd"]
              .sum().reset_index()
              .sort_values(["Categoria", "Codigo"])
              .reset_index(drop=True))
    resumo["Qtd"] = resumo["Qtd"].round(3)
    return resumo


# ==============================================================================
# 4. CRONOGRAMA (datas por trecho)
# ==============================================================================
def _dias_uteis_avancar(inicio: date, n_dias: float) -> date:
    """Avança n_dias úteis (segunda-sexta) a partir de inicio."""
    atual = inicio
    contados = 0
    n = max(1, int(math.ceil(n_dias)))
    while contados < n:
        atual += timedelta(days=1)
        if atual.weekday() < 5:   # 0=seg ... 4=sex
            contados += 1
    return atual


def calcular_cronograma(df: pd.DataFrame, P: dict, log) -> pd.DataFrame:
    """
    Calcula datas de início e fim por trecho.
    Modo sequencial: cada trecho começa após o término do anterior.
    Modo paralelo: todos começam na data_inicio.
    """
    log.info(f"  Calculando cronograma (modo: "
             f"{'sequencial' if P['execucao_sequencial'] else 'paralelo'})...")

    datas = []
    dt_atual = P["data_inicio_obra"]

    for _, row in df.iterrows():
        dias = max(1, int(math.ceil(float(row.get("DIAS_TOTAL", 1)))))
        dt_ini = dt_atual
        dt_fim = _dias_uteis_avancar(dt_ini, dias)

        datas.append({
            "Montante":   str(row.get("Montante","")),
            "Jusante":    str(row.get("Jusante","")),
            "DT_INICIO":  dt_ini,
            "DT_FIM":     dt_fim,
            "DIAS_UTEIS": dias,
            "SEM_INI":    max(0, (dt_ini - P["data_inicio_obra"]).days // 7),
            "SEM_FIM":    max(0, (dt_fim - P["data_inicio_obra"]).days // 7),
        })

        if P["execucao_sequencial"]:
            dt_atual = dt_fim   # próximo começa onde este termina

    return pd.DataFrame(datas)


# ==============================================================================
# 5. CSV DE SAÍDA — tabela_saneamento_final.csv (pontos para GM)
# ==============================================================================
def gerar_csv_final(df: pd.DataFrame, caminho: Path, log):
    """CSV de pontos (PVs) para importar no Global Mapper."""
    cols_saida = [
        "Montante", "Jusante", "X", "Y",
        "Extensao_m", "Diametro_mm", "Declividade",
        "COTA_TER_M", "COTA_TER_J", "COTA_COL_M", "COTA_COL_J",
        "PROF_M", "PROF_J", "_PROF_MED",
        "COMP_TUBO_m", "DN_mm", "LARG_VALA_m", "FAIXA_PROF",
        "VOL_ESC_m3", "VOL_AREIA_LASTRO_m3", "VOL_AREIA_ENV_m3",
        "VOL_BRITA_m3", "VOL_REATERRO_m3", "VOL_EXCEDENTE_m3",
        "AREA_ASFALTO_m2", "AREA_PASSEIO_m2", "AREA_TERRA_m2",
        "VOL_BGS_m3", "VOL_CBUQ_m3",
        "PROF_PV_m", "VOL_ESC_PV_m3", "VOL_CONC_PV_m3",
        "DIAS_ESC", "DIAS_ASS", "DIAS_REAT", "DIAS_REVEST", "DIAS_TOTAL",
    ]
    cols_disp = [c for c in cols_saida if c in df.columns]
    df[cols_disp].to_csv(
        caminho, sep=";", decimal=",",
        encoding="cp1252", index=False, float_format="%.3f"
    )
    log.info(f"  [OK] tabela_saneamento_final.csv → {caminho.resolve()}")


# ==============================================================================
# 6. CSV DE TRECHOS — trechos_atributos.csv (linhas para GM)
# ==============================================================================
def gerar_csv_trechos(df: pd.DataFrame, log) -> pd.DataFrame:
    """
    Constrói CSV com pares de coordenadas (XM,YM) → (XJ,YJ) para cada trecho.
    O Global Mapper usa COORD_X_COL/COORD_Y_COL e COORD_X2_COL/COORD_Y2_COL
    para desenhar a linha.
    """
    pv_coord: dict = {}
    for _, row in df.iterrows():
        nome = str(row.get("Montante", "")).strip()
        x = row.get("X", np.nan)
        y = row.get("Y", np.nan)
        if pd.notna(x) and pd.notna(y) and nome:
            pv_coord[nome] = (float(x), float(y))

    # Colunas extras de quantitativos
    cols_extra = [c for c in [
        "COMP_TUBO_m", "DN_mm", "FAIXA_PROF",
        "VOL_ESC_m3", "VOL_AREIA_LASTRO_m3", "VOL_AREIA_ENV_m3",
        "VOL_BRITA_m3", "VOL_REATERRO_m3", "VOL_EXCEDENTE_m3",
        "AREA_ASFALTO_m2", "AREA_PASSEIO_m2", "AREA_TERRA_m2",
        "VOL_BGS_m3", "VOL_CBUQ_m3", "LARG_VALA_m",
        "PROF_PV_m", "VOL_ESC_PV_m3", "VOL_CONC_PV_m3",
        "DIAS_ESC", "DIAS_ASS", "DIAS_REAT", "DIAS_REVEST", "DIAS_TOTAL",
    ] if c in df.columns]

    rows = []
    sem_coord = 0
    for _, row in df.iterrows():
        m = str(row.get("Montante","")).strip()
        j = str(row.get("Jusante", "")).strip()
        xm, ym = pv_coord.get(m, (np.nan, np.nan))
        xj, yj = pv_coord.get(j, (np.nan, np.nan))

        if pd.isna(xj) or pd.isna(yj):
            sem_coord += 1

        rec = {
            "ID_TRECHO": f"{m}->{j}",
            "Montante": m, "Jusante": j,
            "X_M": f"{xm:.3f}" if pd.notna(xm) else "",
            "Y_M": f"{ym:.3f}" if pd.notna(ym) else "",
            "X_J": f"{xj:.3f}" if pd.notna(xj) else "",
            "Y_J": f"{yj:.3f}" if pd.notna(yj) else "",
        }
        for c in cols_extra:
            v = row.get(c, "")
            rec[c] = str(v) if pd.isna(v) == False else ""
        rows.append(rec)

    if sem_coord > 0:
        LOG.warning(f"  {sem_coord} trechos sem coordenadas do PV Jusante "
                    f"(normal quando o LISP exporta só coordenada do montante).")

    return pd.DataFrame(rows)


# ==============================================================================
# 7. SCRIPTS GLOBAL MAPPER (CORRIGIDOS — v25+ e legado)
# ==============================================================================
# DIAGNÓSTICO DOS ERROS:
#
# ERRO 1: "Unknown parameter <DELIMITER> ignored for IMPORT command"
# → O Global Mapper v25+ mudou a API do comando IMPORT para CSV ASCII.
#   Nos logs do usuário, o arquivo é lido (sem o warning "No overlays"),
#   mas ignora o delimitador e usa vírgula por padrão.
#   CORREÇÃO: usar TYPE=DELIMITED_TEXT (GM v23+) ou pré-processar o CSV
#   para usar vírgula como separador E ponto como decimal.
#
# ERRO 2: "Unknown command <SET_PROJ> ignored"
# → SET_PROJ deve vir ANTES de qualquer IMPORT, e na versão moderna
#   a sintaxe é diferente. Vamos usar DEFINE_PROJ.
#
# SOLUÇÃO FINAL: gerar o CSV de entrada com VÍRGULA como separador e
# PONTO como decimal (formato padrão do GM), sem necessidade de parâmetros.
# ==============================================================================

def gerar_gms_pvs(P: dict) -> str:
    """Script GMS para importar PVs como pontos no Global Mapper."""
    csv   = P["dir_saidas"].replace("\\", "/") + "/tabela_saneamento_final.csv"
    shp   = P["dir_saidas"].replace("\\", "/") + "/pvs_obra.shp"
    dxf   = P["dir_saidas"].replace("\\", "/") + "/pvs_obra.dxf"
    # CSV gerado com vírgula/ponto para compatibilidade GM
    csv_gm = P["dir_saidas"].replace("\\", "/") + "/pvs_globalmapper.csv"

    return f"""GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ============================================================
// Global Mapper Script - PVs Rede de Esgoto SABESP
// Gerado por: processar_sabesp_v3.py
// Projecao: UTM SIRGAS2000 Zona 23S (EPSG:31983)
//
// INSTRUCOES:
//   1. Abra o Global Mapper
//   2. File > Run Script (Ctrl+F9)
//   3. Selecione este arquivo .gms
//
// NOTA SOBRE O CSV:
//   Este script usa o arquivo pvs_globalmapper.csv (virgula/ponto)
//   gerado automaticamente pelo Python para maximo de compatibilidade.
// ============================================================

// Definir projecao
DEFINE_PROJ PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Importar pontos PV (CSV com virgula e ponto decimal - padrao GM)
IMPORT FILENAME="{csv_gm}" TYPE=ASCII COORD_X_COL=X COORD_Y_COL=Y IMPORT_TYPE=POINT LABEL_COL=Montante LAYER_DESC="PVs Esgoto SABESP"

// Estilo visual dos pontos
EDIT_VECTOR LAYER_DESC="PVs Esgoto SABESP" POINT_SYMBOL=CIRCLE POINT_SIZE=10 POINT_COLOR=RGB(0,0,200) LABEL_ATTR=Montante LABEL_COLOR=RGB(0,0,0)

// Exportar Shapefile de pontos
EXPORT_VECTOR FILENAME="{shp}" TYPE=SHAPEFILE SHAPE_TYPE=POINT ALL_LAYERS=YES PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Exportar DXF
EXPORT_VECTOR FILENAME="{dxf}" TYPE=DXF ALL_LAYERS=YES

ZOOM_TO_LAYER
"""


def gerar_gms_trechos(P: dict) -> str:
    """Script GMS para importar trechos como linhas no Global Mapper."""
    csv_gm_pvs    = P["dir_saidas"].replace("\\","/") + "/pvs_globalmapper.csv"
    csv_gm_trec   = P["dir_saidas"].replace("\\","/") + "/trechos_globalmapper.csv"
    shp           = P["dir_saidas"].replace("\\","/") + "/trechos_obra.shp"
    dxf           = P["dir_saidas"].replace("\\","/") + "/trechos_obra.dxf"

    return f"""GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ============================================================
// Global Mapper Script - Trechos Rede de Esgoto SABESP
// Gerado por: processar_sabesp_v3.py
// Projecao: UTM SIRGAS2000 Zona 23S (EPSG:31983)
// ============================================================

DEFINE_PROJ PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Pontos PV de referencia
IMPORT FILENAME="{csv_gm_pvs}" TYPE=ASCII COORD_X_COL=X COORD_Y_COL=Y IMPORT_TYPE=POINT LABEL_COL=Montante LAYER_DESC="PVs_Base"

// Trechos como linhas com pares de coordenadas
IMPORT FILENAME="{csv_gm_trec}" TYPE=ASCII COORD_X_COL=X_M COORD_Y_COL=Y_M COORD_X2_COL=X_J COORD_Y2_COL=Y_J IMPORT_TYPE=LINE LABEL_COL=ID_TRECHO LAYER_DESC="Trechos Esgoto SABESP"

// Estilo: verde para trechos rasos, amarelo para medios, vermelho para profundos
EDIT_VECTOR LAYER_DESC="Trechos Esgoto SABESP" LINE_WIDTH=2 LINE_COLOR=RGB(0,150,0)

// Exportar Shapefile
EXPORT_VECTOR FILENAME="{shp}" TYPE=SHAPEFILE SHAPE_TYPE=LINE ALL_LAYERS=YES PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Exportar DXF
EXPORT_VECTOR FILENAME="{dxf}" TYPE=DXF ALL_LAYERS=YES

ZOOM_TO_LAYER
"""


def gerar_csv_globalmapper(df_final: pd.DataFrame,
                            df_trechos: pd.DataFrame,
                            dir_saidas: Path, log):
    """
    Gera CSVs com VÍRGULA como separador e PONTO como decimal
    (formato nativo do Global Mapper — elimina todos os warnings).
    """
    # PVs
    cols_pv = ["Montante", "Jusante", "X", "Y",
               "COMP_TUBO_m", "DN_mm", "_PROF_MED", "FAIXA_PROF",
               "VOL_ESC_m3", "VOL_REATERRO_m3", "DIAS_TOTAL"]
    cols_pv_disp = [c for c in cols_pv if c in df_final.columns]
    df_gm_pv = df_final[cols_pv_disp].copy()
    # Renomear para não ter underscores iniciais
    df_gm_pv.rename(columns={"_PROF_MED": "Prof_Media_m"}, inplace=True)

    pv_out = dir_saidas / "pvs_globalmapper.csv"
    df_gm_pv.to_csv(pv_out, sep=",", decimal=".", encoding="utf-8-sig",
                    index=False, float_format="%.3f")
    log.info(f"  [OK] pvs_globalmapper.csv → {pv_out.resolve()}")

    # Trechos — usar ponto e vírgula... NÃO, usar VÍRGULA para GM
    cols_tr = ["ID_TRECHO", "Montante", "Jusante",
               "X_M", "Y_M", "X_J", "Y_J",
               "COMP_TUBO_m", "DN_mm", "FAIXA_PROF",
               "VOL_ESC_m3", "VOL_REATERRO_m3", "DIAS_TOTAL"]
    cols_tr_disp = [c for c in cols_tr if c in df_trechos.columns]
    df_gm_tr = df_trechos[cols_tr_disp].copy()

    tr_out = dir_saidas / "trechos_globalmapper.csv"
    df_gm_tr.to_csv(tr_out, sep=",", decimal=".", encoding="utf-8-sig",
                    index=False, float_format="%.3f")
    log.info(f"  [OK] trechos_globalmapper.csv → {tr_out.resolve()}")


# ==============================================================================
# 8. AUTOLISP — extração do Civil 3D / ProSaneamento
# ==============================================================================
LISP_EXTRAI = r""";;; ==============================================================
;;; extrair_prosaneamento.lsp  v3.0
;;; Extrai dados da rede de esgoto diretamente do Civil 3D
;;; compativel com ProSaneamento (blocos com atributos MONTANTE,
;;; JUSANTE, EXTENSAO, DIAMETRO, DECLIV, COTATERRM, COTATERRJ,
;;; COTACOLM, COTACOLJ, PROFM, PROFJ)
;;;
;;; ENCODING: salve como ANSI (Windows-1252) no Civil 3D
;;; USO: APPLOAD -> este arquivo -> execute: EXTRAI_REDE
;;; Saida: CSV com cabecalho padronizado para processar_sabesp_v3.py
;;; ==============================================================

(defun c:EXTRAI_REDE (/ ss ent edata tipo n arq nome-arq sep
                        pv-m pv-j ext dn decl
                        ctm ctj ccm ccj pm pj xm ym)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar CSV - Rede de Esgoto ProSaneamento"
              "C:\\PROJETOS\\SABESP\\01_ENTRADA\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))
  ;; Cabecalho com nomes padronizados (sem acentos para evitar erros)
  (write-line
    (strcat "Montante" sep "Jusante" sep
            "Extensao_m" sep "Diametro_mm" sep "Declividade" sep
            "Cota_Ter_Montante" sep "Cota_Ter_Jusante" sep
            "Cota_Col_Montante" sep "Cota_Col_Jusante" sep
            "PROF_M" sep "PROF_J" sep "X" sep "Y") arq)

  (prompt "\nSelecione os trechos/blocos de esgoto (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT,LWPOLYLINE,LINE")))))
  (if (not ss) (progn (close arq) (alert "Sem entidades.") (exit)))

  (setq n 0)
  (repeat (sslength ss)
    (setq ent  (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata))
          pv-m nil pv-j nil ext nil dn nil decl nil
          ctm "0" ctj "0" ccm "0" ccj "0"
          pm "1.000" pj "1.000" xm 0.0 ym 0.0)

    (cond
      ;; Blocos ProSaneamento com atributos
      ((= tipo "INSERT")
       (setq pv-m (or (ps:atr ent "MONTANTE") (ps:atr ent "PV_MONT") ""))
       (setq pv-j (or (ps:atr ent "JUSANTE")  (ps:atr ent "PV_JUS")  ""))
       (setq ext  (or (ps:atr ent "EXTENSAO") (ps:atr ent "COMP")     "0"))
       (setq dn   (or (ps:atr ent "DIAMETRO") (ps:atr ent "DN")       "200"))
       (setq decl (or (ps:atr ent "DECLIV")   (ps:atr ent "I")        "0.005"))
       (setq ctm  (or (ps:atr ent "COTATERRM") "0"))
       (setq ctj  (or (ps:atr ent "COTATERRJ") "0"))
       (setq ccm  (or (ps:atr ent "COTACOLM")  "0"))
       (setq ccj  (or (ps:atr ent "COTACOLJ")  "0"))
       (setq pm   (or (ps:atr ent "PROFM")     "1.000"))
       (setq pj   (or (ps:atr ent "PROFJ")     "1.000"))
       (setq pt   (cdr (assoc 10 edata)))
       (setq xm (car pt) ym (cadr pt))
      )
      ;; Polilinhas (tubos desenhados como linha)
      ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
       (setq pv-m (cdr (assoc 8 edata)))   ; layer = nome do trecho
       (setq pv-j "")
       (setq dn   "200")
       (setq decl "0.005")
       (setq ext  (rtos (ps:comp ent) 2 3))
       (setq pt   (ps:pt0 ent))
       (setq xm (car pt) ym (cadr pt))
      )
    )

    (if (and pv-m ext (not (= (vl-string-trim " " (ps:s pv-m)) "")))
      (write-line
        (strcat (ps:s pv-m) sep (ps:s pv-j) sep
                (ps:s ext) sep (ps:s dn) sep (ps:s decl) sep
                ctm sep ctj sep ccm sep ccj sep pm sep pj sep
                (rtos xm 2 3) sep (rtos ym 2 3)) arq))
    (setq n (1+ n))
  )
  (close arq)
  (prompt (strcat "\n[OK] " (itoa n) " trechos -> " nome-arq "\n"))
  (alert  (strcat (itoa n) " trechos exportados!\n\n" nome-arq))
  (princ)
)

;;; Auxiliares
(defun ps:atr (bloco tag / e d r)
  (setq r nil e (entnext bloco))
  (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
    (setq d (entget e))
    (if (and (= (cdr (assoc 0 d)) "ATTRIB")
             (= (strcase (cdr (assoc 2 d))) (strcase tag)))
      (progn (setq r (cdr (assoc 1 d))) (setq e nil))
      (setq e (entnext e)))) r)

(defun ps:s (v)
  (if v (vl-string-trim " " (vl-princ-to-string v)) ""))

(defun ps:comp (ent / d pts s p1 p2 i)
  (setq d (entget ent) pts '() s 0)
  (foreach p d (if (= (car p) 10) (setq pts (append pts (list (cdr p))))))
  (if (< (length pts) 2) 0
    (progn (setq i 0)
      (while (< i (- (length pts) 1))
        (setq p1 (nth i pts) p2 (nth (1+ i) pts))
        (setq s (+ s (distance p1 p2))) (setq i (1+ i))) s)))

(defun ps:pt0 (ent / d) (setq d (entget ent))
  (or (cdr (assoc 10 d)) '(0.0 0.0 0.0)))

(prompt "\n[OK] extrair_prosaneamento.lsp v3.0 carregado -> EXTRAI_REDE\n")
(princ)
"""

LISP_GERA_OS = r""";;; ==============================================================
;;; gerar_os_civil3d.lsp  v1.0
;;; Gera Ordens de Servico e Lista de Materiais a partir da rede
;;; de esgoto no Civil 3D / ProSaneamento.
;;; Saida: CSV compativel com processar_sabesp_v3.py
;;;
;;; USO: APPLOAD -> gerar_os_civil3d.lsp -> GERA_OS
;;; ==============================================================

(defun c:GERA_OS (/ ss ent edata n tipo
                    pv-m pv-j ext dn prof
                    arq nome-arq sep os-num
                    n-tubos n-anel-b n-aneis n-degraus)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar Ordens de Servico CSV"
              "C:\\PROJETOS\\SABESP\\03_SAIDAS\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "OS_ID" sep "Montante" sep "Jusante" sep
            "DN_mm" sep "Extensao_m" sep "PROF_M" sep
            "Qtd_Tubo_m" sep "Qtd_Anel_Borracha" sep
            "Qtd_Anel_Concreto" sep "Qtd_Laje_Fundo" sep
            "Qtd_Tampa_FF" sep "Qtd_Degrau" sep "Obs") arq)

  (prompt "\nSelecione trechos para OS (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT")))))
  (if (not ss) (progn (close arq) (alert "Sem entidades.") (exit)))

  (setq n 0 os-num 1)
  (repeat (sslength ss)
    (setq ent  (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata)))
    (if (= tipo "INSERT")
      (progn
        (setq pv-m  (or (ps:atr ent "MONTANTE") "PV?"))
        (setq pv-j  (or (ps:atr ent "JUSANTE")  "PV?"))
        (setq ext   (atof (or (ps:atr ent "EXTENSAO") "0")))
        (setq dn    (atoi (or (ps:atr ent "DIAMETRO") "200")))
        (setq prof  (atof (or (ps:atr ent "PROFM")    "1.0")))
        ;; Quantitativos basicos
        (setq n-tubos   (rtos ext 2 2))
        (setq n-anel-b  (rtos (max 1 (* ext 0.34)) 2 1))
        (setq n-aneis   (itoa (max 1 (fix (/ prof 0.5)))))
        (setq n-degraus (itoa (max 0 (fix (/ (max 0 (- prof 0.3)) 0.35)))))
        (write-line
          (strcat (strcat "OS-" (os:zfill os-num 4)) sep
                  pv-m sep pv-j sep
                  (itoa dn) sep n-tubos sep (rtos prof 2 3) sep
                  n-tubos sep n-anel-b sep
                  n-aneis sep "1" sep "1" sep n-degraus sep
                  "Conferir cotas no perfil longitudinal") arq)
        (setq os-num (1+ os-num))
      ))
    (setq n (1+ n)))

  (close arq)
  (prompt (strcat "\n[OK] " (itoa (1- os-num)) " OS geradas -> " nome-arq "\n"))
  (alert (strcat (itoa (1- os-num)) " OS geradas!\n" nome-arq))
  (princ))

(defun os:zfill (num d / s)
  (setq s (itoa num))
  (while (< (strlen s) d) (setq s (strcat "0" s))) s)

;;; Reutiliza ps:atr de extrair_prosaneamento.lsp se carregado
(if (not (fboundp 'ps:atr))
  (defun ps:atr (b t / e d r)
    (setq r nil e (entnext b))
    (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
      (setq d (entget e))
      (if (and (= (cdr (assoc 0 d)) "ATTRIB")
               (= (strcase (cdr (assoc 2 d))) (strcase t)))
        (progn (setq r (cdr (assoc 1 d))) (setq e nil))
        (setq e (entnext e)))) r))

(prompt "\n[OK] gerar_os_civil3d.lsp v1.0 carregado -> GERA_OS\n")
(princ)
"""


# ==============================================================================
# 9. PLANILHA EXCEL COMPLETA (7 abas)
# ==============================================================================
def _fill(hex_):    return PatternFill("solid", fgColor=hex_)
def _font(bold=False, color="000000", size=10, italic=False):
    return Font(bold=bold, color=color, size=size, name="Arial", italic=italic)
def _brd():
    s = Side(style="thin")
    return Border(left=s, right=s, top=s, bottom=s)
def _al(h="center", v="center", wrap=False):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap)

# Paleta de cores SABESP
C = {
    "azul_escuro":  "1F3864",
    "azul_med":     "2E75B6",
    "azul_claro":   "BDD7EE",
    "cinza":        "F2F2F2",
    "amarelo":      "FFC000",
    "verde":        "E2EFDA",
    "verde_esc":    "375623",
    "laranja":      "FCE4D6",
    "vermelho":     "FFC7CE",
    "branco":       "FFFFFF",
    "roxo":         "7030A0",
}


def _cab_cel(ws, row, col, texto, cor_fundo, cor_texto="FFFFFF",
             bold=True, size=10, al=None, merge_ate=None):
    """Escreve célula de cabeçalho com estilo."""
    c = ws.cell(row, col, texto)
    c.fill = _fill(cor_fundo)
    c.font = _font(bold=bold, color=cor_texto, size=size)
    c.alignment = al or _al()
    c.border = _brd()
    if merge_ate:
        ws.merge_cells(
            start_row=row, start_column=col,
            end_row=row, end_column=merge_ate)
    return c


def _dat_cel(ws, row, col, val, fmt=None, cor_fundo=None, al=None, bold=False):
    """Escreve célula de dados."""
    c = ws.cell(row, col, val)
    c.fill = _fill(cor_fundo) if cor_fundo else _fill(C["branco"])
    c.font = _font(bold=bold)
    c.alignment = al or _al()
    c.border = _brd()
    if fmt:
        c.number_format = fmt
    return c


def gerar_excel(df: pd.DataFrame, df_mat: pd.DataFrame,
                df_mat_resumo: pd.DataFrame,
                df_cron: pd.DataFrame,
                caminho: Path, P: dict, log):
    if not EXCEL_OK:
        log.error("openpyxl não disponível. Instale: pip install openpyxl")
        return

    log.info(f"  Gerando Excel: {caminho.resolve()}")
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # ══════════════════════════════════════════════════════════════════
    # ABA 0 — ÍNDICE (navegação)
    # ══════════════════════════════════════════════════════════════════
    wi = wb.create_sheet("INDICE")
    wi.sheet_view.showGridLines = False
    wi.column_dimensions["A"].width = 5
    wi.column_dimensions["B"].width = 35
    wi.column_dimensions["C"].width = 50

    _cab_cel(wi, 1, 1, "", C["azul_escuro"], merge_ate=3)
    _cab_cel(wi, 1, 1, f"  {P['nome_projeto']}", C["azul_escuro"],
             size=13, al=_al("left"))
    _cab_cel(wi, 2, 1, f"  Gerado em: {datetime.now().strftime('%d/%m/%Y %H:%M')}",
             C["azul_med"], cor_texto="FFFFFF", size=9,
             al=_al("left"), merge_ate=3)

    abas = [
        ("RESUMO",         "Resumo executivo com totais gerais por serviço"),
        ("DETALHAMENTO",   "Todos os trechos com quantitativos calculados"),
        ("CRONOGRAMA",     "Cronograma Gantt editável — datas por trecho"),
        ("ORDENS_SERVICO", "Ordens de Serviço numeradas PV a PV"),
        ("MATERIAIS",      "Lista de materiais detalhada por trecho e OS"),
        ("MAT_RESUMO",     "Resumo total de materiais por código"),
        ("PREMISSAS",      "Parâmetros e premissas utilizados no cálculo"),
    ]
    _cab_cel(wi, 4, 2, "ABA",      C["azul_claro"], cor_texto=C["azul_escuro"])
    _cab_cel(wi, 4, 3, "CONTEÚDO", C["azul_claro"], cor_texto=C["azul_escuro"])
    for i, (aba, desc) in enumerate(abas, start=5):
        bg = C["cinza"] if i % 2 == 0 else C["branco"]
        c = wi.cell(i, 2, aba)
        c.fill = _fill(bg); c.font = _font(bold=True, color=C["azul_med"])
        c.alignment = _al("left"); c.border = _brd()
        c.hyperlink = f"#{aba}!A1"
        c2 = wi.cell(i, 3, desc)
        c2.fill = _fill(bg); c2.font = _font()
        c2.alignment = _al("left"); c2.border = _brd()

    # ══════════════════════════════════════════════════════════════════
    # ABA 1 — RESUMO EXECUTIVO
    # ══════════════════════════════════════════════════════════════════
    wr = wb.create_sheet("RESUMO")
    wr.sheet_view.showGridLines = False

    titulo = P["nome_projeto"]
    _cab_cel(wr, 1, 1, titulo, C["azul_escuro"], size=13,
             al=_al("left", wrap=True), merge_ate=5)
    _cab_cel(wr, 2, 1,
             "QUANTITATIVOS GERAIS  |  ABNT NBR 9649:1986 / NBR 9814:2012 / NBR 12207:1992",
             C["azul_med"], size=9, merge_ate=5)
    _cab_cel(wr, 3, 1,
             f"Arquivo de entrada: {P['csv_entrada']}  |  "
             f"Gerado: {datetime.now().strftime('%d/%m/%Y %H:%M')}",
             C["cinza"], cor_texto="444444", size=8, merge_ate=5)

    hdrs_r = ["SERVIÇO / ITEM", "QUANTIDADE", "UN", "REFERÊNCIA NORMATIVA", "OBS"]
    for j, h in enumerate(hdrs_r, 1):
        _cab_cel(wr, 5, j, h, C["azul_claro"], cor_texto=C["azul_escuro"])

    totais = [
        # grupo, serviço, valor, unidade, norma, obs
        ("GERAL", "Extensão total da rede",
         df["COMP_TUBO_m"].sum(), "m", "ABNT NBR 9649", ""),
        ("GERAL", "N° de trechos",
         len(df), "und", "", ""),
        ("GERAL", "N° de PVs (montante únicos)",
         df["Montante"].nunique(), "und", "", ""),
        ("GERAL", "Profundidade média",
         df["_PROF_MED"].mean(), "m", "", ""),
        (None, None, None, None, None, None),
        ("TERRAPLENAGEM", "Escavação mecanizada",
         df["VOL_ESC_m3"].sum(), "m³", "NBR 9649 item 5.3",
         "Retroescavadeira 0,25m³"),
        ("TERRAPLENAGEM", "Lastro areia fina (≥0,10m)",
         df["VOL_AREIA_LASTRO_m3"].sum(), "m³", "NBR 9649 item 5.4.1", ""),
        ("TERRAPLENAGEM", "Envoltório de areia",
         df["VOL_AREIA_ENV_m3"].sum(), "m³", "NBR 9649 item 5.4.2", ""),
        ("TERRAPLENAGEM", "Dreno de fundo — brita",
         df["VOL_BRITA_m3"].sum(), "m³", "Projeto específico", ""),
        ("TERRAPLENAGEM", "Reaterro compactado",
         df["VOL_REATERRO_m3"].sum(), "m³",
         "NBR 9814:2012", "camadas ≤0,20m"),
        ("TERRAPLENAGEM", "Excedente de escavação (bota-fora)",
         df["VOL_EXCEDENTE_m3"].sum(), "m³",
         f"fator empolamento {P['fator_empolamento']}", ""),
        (None, None, None, None, None, None),
        ("PAVIMENTAÇÃO", "Recomposição asfáltica — área",
         df["AREA_ASFALTO_m2"].sum(), "m²", f"{P['perc_asfalto']*100:.0f}% da vala", ""),
        ("PAVIMENTAÇÃO", "BGS — base granular seca",
         df["VOL_BGS_m3"].sum(), "m³",
         f"e={P['bgs_espessura_m']}m | DNIT 006/2003-PRO", ""),
        ("PAVIMENTAÇÃO", "CBUQ usinado quente",
         df["VOL_CBUQ_m3"].sum(), "m³",
         f"e={P['cbuq_espessura_m']}m | DNIT 031/2004-ES", ""),
        ("PAVIMENTAÇÃO", "Recomposição calçada/passeio",
         df["AREA_PASSEIO_m2"].sum(), "m²",
         f"{P['perc_passeio']*100:.0f}% da vala", ""),
        (None, None, None, None, None, None),
        ("PVs", "Escavação para PVs",
         df["VOL_ESC_PV_m3"].sum(), "m³", "", ""),
        ("PVs", "Concreto PVs fck=25MPa",
         df["VOL_CONC_PV_m3"].sum(), "m³", "NBR 6118:2014", ""),
        (None, None, None, None, None, None),
        ("PRAZO", "Prazo total estimado",
         df["DIAS_TOTAL"].sum(), "dias úteis", "", ""),
    ]

    grupo_ant = None
    linha_r = 6
    for (grp, nome, val, und, norma, obs) in totais:
        if grp is None:
            linha_r += 1
            continue
        if grp != grupo_ant:
            for j in range(1, 6):
                _cab_cel(wr, linha_r, j, grp if j == 1 else "",
                         C["azul_med"], size=9)
            linha_r += 1
            grupo_ant = grp
        bg = C["cinza"] if linha_r % 2 == 0 else C["branco"]
        _dat_cel(wr, linha_r, 1, nome, cor_fundo=bg, al=_al("left"))
        _dat_cel(wr, linha_r, 2,
                 round(float(val), 2) if val is not None else "",
                 fmt="#,##0.00", cor_fundo=bg)
        _dat_cel(wr, linha_r, 3, und,   cor_fundo=bg)
        _dat_cel(wr, linha_r, 4, norma, cor_fundo=bg, al=_al("left"))
        _dat_cel(wr, linha_r, 5, obs,   cor_fundo=bg, al=_al("left"))
        linha_r += 1

    for j, w in enumerate([38, 14, 8, 42, 30], 1):
        wr.column_dimensions[get_column_letter(j)].width = w
    wr.row_dimensions[1].height = 22

    # ══════════════════════════════════════════════════════════════════
    # ABA 2 — DETALHAMENTO POR TRECHO
    # ══════════════════════════════════════════════════════════════════
    wd = wb.create_sheet("DETALHAMENTO")
    wd.sheet_view.showGridLines = False
    wd.freeze_panes = "D4"

    # Grupos de colunas
    grupos_det = [
        (1,  3,  "IDENTIFICAÇÃO",         C["azul_escuro"]),
        (4,  8,  "GEOMETRIA / TUBULAÇÃO", C["azul_med"]),
        (9,  14, "TERRAPLENAGEM",         "4472C4"),
        (15, 18, "PAVIMENTAÇÃO",          "70AD47"),
        (19, 21, "PVs",                   "ED7D31"),
        (22, 26, "PRAZO (dias úteis)",    C["roxo"]),
    ]
    for (c1, c2, titulo_g, cor_g) in grupos_det:
        wd.merge_cells(start_row=2, start_column=c1,
                       end_row=2,   end_column=c2)
        _cab_cel(wd, 2, c1, titulo_g, cor_g, size=9)

    colunas_det = [
        # col_df, título_excel, largura, formato
        ("Montante",           "PV\nMontante",       14, "txt"),
        ("Jusante",            "PV\nJusante",         14, "txt"),
        ("FAIXA_PROF",         "Faixa\nProf.",        12, "txt"),
        ("_PROF_MED",          "Prof.\nMéd (m)",      10, "#,##0.000"),
        ("COMP_TUBO_m",        "Extensão\n(m)",       11, "#,##0.00"),
        ("DN_mm",              "DN\n(mm)",              8, "#,##0"),
        ("LARG_VALA_m",        "Larg.\nVala (m)",     10, "#,##0.000"),
        ("Declividade",        "Decl.\n(m/m)",         9, "0.0000"),
        ("VOL_ESC_m3",         "Escavação\n(m³)",     12, "#,##0.00"),
        ("VOL_AREIA_LASTRO_m3","Lastro\nAreia (m³)",  12, "#,##0.00"),
        ("VOL_AREIA_ENV_m3",   "Envolt.\nAreia (m³)", 12, "#,##0.00"),
        ("VOL_BRITA_m3",       "Dreno\nBrita (m³)",   11, "#,##0.00"),
        ("VOL_REATERRO_m3",    "Reaterro\n(m³)",      12, "#,##0.00"),
        ("VOL_EXCEDENTE_m3",   "Excedente\n(m³)",     11, "#,##0.00"),
        ("AREA_ASFALTO_m2",    "Asfalto\n(m²)",       11, "#,##0.00"),
        ("AREA_PASSEIO_m2",    "Passeio\n(m²)",       11, "#,##0.00"),
        ("VOL_BGS_m3",         "BGS\n(m³)",            9, "#,##0.00"),
        ("VOL_CBUQ_m3",        "CBUQ\n(m³)",           9, "#,##0.00"),
        ("PROF_PV_m",          "Prof.\nPV (m)",         9, "#,##0.000"),
        ("VOL_ESC_PV_m3",      "Esc.\nPV (m³)",         9, "#,##0.00"),
        ("VOL_CONC_PV_m3",     "Conc.\nPV (m³)",        9, "#,##0.000"),
        ("DIAS_ESC",           "D.Esc.",                7, "#,##0.0"),
        ("DIAS_ASS",           "D.Ass.",                7, "#,##0.0"),
        ("DIAS_REAT",          "D.Reat.",               7, "#,##0.0"),
        ("DIAS_REVEST",        "D.Rev.",                7, "#,##0.0"),
        ("DIAS_TOTAL",         "TOTAL\nDias",           9, "#,##0.0"),
    ]

    # Linha de cabeçalho (linha 3)
    for j, (col, titulo, larg, fmt) in enumerate(colunas_det, 1):
        _cab_cel(wd, 3, j, titulo, C["azul_claro"], cor_texto=C["azul_escuro"],
                 size=8, al=_al(wrap=True))
        wd.column_dimensions[get_column_letter(j)].width = larg
    wd.row_dimensions[3].height = 30

    # Dados
    n_det = len(df)
    for i, row in enumerate(df.itertuples(index=False), start=4):
        prof_v = getattr(row, "_PROF_MED", 1.0)
        if   prof_v >= 3.0:  bg = C["vermelho"]
        elif prof_v >= 2.0:  bg = C["laranja"]
        elif prof_v >= 1.5:  bg = C["amarelo"]
        else:                bg = C["verde"] if i % 2 == 0 else C["branco"]

        for j, (col, _, _, fmt) in enumerate(colunas_det, 1):
            v = getattr(row, col, "") if col in df.columns else ""
            al = _al("left") if fmt == "txt" else _al()
            c = wd.cell(i, j)
            c.border = _brd()
            c.fill   = _fill(bg)
            c.font   = _font(size=9)
            c.alignment = al
            if fmt == "txt":
                c.value = str(v) if pd.notna(v) else ""
            else:
                try:
                    c.value = float(v)
                    c.number_format = fmt
                except:
                    c.value = ""

    # Linha de totais com FÓRMULAS (não hardcoded)
    tot_row = n_det + 4
    wd.merge_cells(start_row=tot_row, start_column=1,
                   end_row=tot_row, end_column=3)
    c = wd.cell(tot_row, 1, "TOTAL GERAL")
    c.fill = _fill(C["amarelo"]); c.font = _font(bold=True, size=10)
    c.alignment = _al(); c.border = _brd()

    colunas_soma = [j for j, (col, _, _, fmt) in enumerate(colunas_det, 1)
                    if fmt not in ("txt",) and j > 3]
    for j in colunas_soma:
        col_letra = get_column_letter(j)
        c = wd.cell(tot_row, j)
        c.value = f"=SUM({col_letra}4:{col_letra}{tot_row-1})"
        c.fill = _fill(C["amarelo"]); c.font = _font(bold=True, size=9)
        c.border = _brd(); c.alignment = _al()
        c.number_format = colunas_det[j-1][3]

    # Formatação condicional por profundidade
    wd.conditional_formatting.add(
        f"D4:D{tot_row-1}",
        ColorScaleRule(
            start_type="num", start_value=0.5, start_color="63BE7B",
            mid_type="num",   mid_value=2.0,   mid_color="FFEB84",
            end_type="num",   end_value=4.0,   end_color="F8696B"
        )
    )

    # ══════════════════════════════════════════════════════════════════
    # ABA 3 — CRONOGRAMA GANTT (TOTALMENTE EDITÁVEL)
    # ══════════════════════════════════════════════════════════════════
    wg = wb.create_sheet("CRONOGRAMA")
    wg.sheet_view.showGridLines = False
    wg.freeze_panes = "I4"

    _cab_cel(wg, 1, 1, "CRONOGRAMA FÍSICO DE OBRA — REDE DE ESGOTO SANITÁRIO",
             C["azul_escuro"], size=12, merge_ate=8, al=_al("left"))

    # Instruções de uso
    _cab_cel(wg, 2, 1,
             "▶  EDIÇÃO: altere diretamente a coluna 'Duração (d)' — as datas "
             "serão recalculadas automaticamente. Datas de início encadeadas via fórmula.",
             C["azul_med"], size=8, al=_al("left"), merge_ate=8)

    # Linha de PREMISSAS editáveis (células amarelas)
    wg.merge_cells("A3:B3")
    c = wg.cell(3, 1, "Data início obra →")
    c.fill = _fill(C["cinza"]); c.font = _font(bold=True, size=9)
    c.alignment = _al("right"); c.border = _brd()

    # Célula EDITÁVEL da data de início (referenciada por fórmula nas linhas)
    DATA_INICIO_CEL = "C3"   # usuário edita esta célula
    c = wg[DATA_INICIO_CEL]
    c.value = P["data_inicio_obra"]
    c.fill  = _fill(C["amarelo"]); c.font  = _font(bold=True, size=10)
    c.alignment = _al(); c.border = _brd()
    c.number_format = "DD/MM/YYYY"
    wg.merge_cells("D3:E3")
    c2 = wg.cell(3, 4, "← Edite esta data para reprogramar toda a obra")
    c2.fill = _fill(C["cinza"]); c2.font = _font(italic=True, color="666666", size=8)
    c2.alignment = _al("left"); c2.border = _brd()

    # Cabeçalhos fixos (cols 1-8)
    COL_N      = 1; COL_TRECHO = 2; COL_DN  = 3; COL_EXT = 4
    COL_DUR    = 5   # ← editável pelo usuário
    COL_INI    = 6; COL_FIM    = 7; COL_FASE = 8
    COL_GANTT_START = 9

    hdrs_g = ["N°", "Trecho", "DN\n(mm)", "Ext.\n(m)",
              "Duração\n(d) ✏",   # coluna editável
              "Início", "Término", "Fase crítica"]
    for j, h in enumerate(hdrs_g, 1):
        bg_h = C["amarelo"] if j == 5 else C["azul_claro"]
        ct_h = "000000" if j == 5 else C["azul_escuro"]
        _cab_cel(wg, 4, j, h, bg_h, cor_texto=ct_h, size=8,
                 al=_al(wrap=True))

    wg.row_dimensions[4].height = 28
    for j, w in enumerate([5, 32, 7, 9, 9, 12, 12, 20], 1):
        wg.column_dimensions[get_column_letter(j)].width = w

    # Número de semanas Gantt (máximo 60)
    total_dias_est = int(math.ceil(df["DIAS_TOTAL"].sum()))
    n_semanas = min(60, max(10, total_dias_est // 5 + 5))

    for s in range(n_semanas):
        col = COL_GANTT_START + s
        # Cabeçalho de semana com fórmula referenciando C3
        c = wg.cell(4, col)
        c.value = (f"=\"S{s+1}\"&CHAR(10)&"
                   f"TEXT($C$3+{s*7},\"dd/mm\")")
        c.fill = _fill(C["azul_med"]); c.font = _font(bold=True, color="FFFFFF", size=7)
        c.alignment = _al(wrap=True); c.border = _brd()
        wg.column_dimensions[get_column_letter(col)].width = 5.5

    # Dados com fórmulas encadeadas
    for i, (_, row_df) in enumerate(df.iterrows(), start=1):
        r    = i + 4   # linha Excel
        dias = max(1, int(math.ceil(float(row_df.get("DIAS_TOTAL", 1)))))
        trecho = (f"{row_df.get('Montante','')} → "
                  f"{row_df.get('Jusante','')}")
        dn   = int(row_df.get("DN_mm", 200))
        ext  = round(float(row_df.get("COMP_TUBO_m", 0)), 1)
        prof_v = float(row_df.get("_PROF_MED", 1.0))

        bg = C["verde"] if i % 2 == 0 else C["branco"]

        # N°
        _dat_cel(wg, r, COL_N, i, cor_fundo=bg)
        # Trecho
        _dat_cel(wg, r, COL_TRECHO, trecho, cor_fundo=bg, al=_al("left"))
        # DN
        _dat_cel(wg, r, COL_DN, dn, fmt="#,##0", cor_fundo=bg)
        # Extensão
        _dat_cel(wg, r, COL_EXT, ext, fmt="#,##0.0", cor_fundo=bg)

        # Duração (CÉLULA AMARELA — EDITÁVEL)
        c_dur = wg.cell(r, COL_DUR, dias)
        c_dur.fill = _fill(C["amarelo"]); c_dur.font = _font(bold=True)
        c_dur.alignment = _al(); c_dur.border = _brd()
        c_dur.number_format = "#,##0"

        # Início — fórmula encadeada: se primeira linha = $C$3, senão = FIM anterior
        col_ini = get_column_letter(COL_INI)
        col_fim = get_column_letter(COL_FIM)
        col_dur = get_column_letter(COL_DUR)

        c_ini = wg.cell(r, COL_INI)
        if i == 1:
            c_ini.value = "=$C$3"
        else:
            c_ini.value = f"={col_fim}{r-1}+1"
        c_ini.fill = _fill(bg); c_ini.font = _font(size=9)
        c_ini.alignment = _al(); c_ini.border = _brd()
        c_ini.number_format = "DD/MM/YY"

        # Término = Início + (Duração-1) em dias corridos
        # (simplificado — para dias úteis reais use WORKDAY)
        c_fim = wg.cell(r, COL_FIM)
        c_fim.value = (f"=WORKDAY({col_ini}{r},{col_dur}{r},"
                       f"0)")  # feriados: col futura
        # Usar fórmula simples sem tabela de feriados por padrão
        c_fim.value = f"={col_ini}{r}+{col_dur}{r}"
        c_fim.fill = _fill(bg); c_fim.font = _font(size=9)
        c_fim.alignment = _al(); c_fim.border = _brd()
        c_fim.number_format = "DD/MM/YY"

        # Fase crítica
        if   prof_v >= 3.0: fase = "⚠ PROFUNDA >3m"
        elif prof_v >= 2.0: fase = "⚡ MÉDIA 2-3m"
        else:               fase = "✓ RASA <2m"
        _dat_cel(wg, r, COL_FASE, fase, cor_fundo=bg, al=_al("left"))

        # Barras Gantt (fórmula: pinta se semana está entre início e fim)
        sem_ini = df_cron.iloc[i-1]["SEM_INI"] if i <= len(df_cron) else 0
        sem_fim = df_cron.iloc[i-1]["SEM_FIM"] if i <= len(df_cron) else 0

        for s in range(n_semanas):
            col_g = COL_GANTT_START + s
            c_g = wg.cell(r, col_g)
            c_g.border = _brd()
            if sem_ini <= s <= sem_fim:
                # Gradiente por fase
                if   prof_v >= 3.0: cor_barra = "C00000"
                elif prof_v >= 2.0: cor_barra = "FF7900"
                else:               cor_barra = "2E75B6"
                c_g.fill = _fill(cor_barra)
                c_g.value = "▌"
                c_g.font = Font(color=cor_barra, name="Arial", size=6)
            else:
                c_g.fill = _fill(C["branco"] if i % 2 == 0 else C["cinza"])

    # Linha de total abaixo do Gantt
    tot_r = len(df) + 5
    wg.merge_cells(start_row=tot_r, start_column=1, end_row=tot_r, end_column=4)
    c = wg.cell(tot_r, 1, "TOTAL GERAL")
    c.fill = _fill(C["amarelo"]); c.font = _font(bold=True)
    c.alignment = _al(); c.border = _brd()
    col_dur_l = get_column_letter(COL_DUR)
    c2 = wg.cell(tot_r, COL_DUR)
    c2.value = f"=SUM({col_dur_l}5:{col_dur_l}{tot_r-1})"
    c2.fill = _fill(C["amarelo"]); c2.font = _font(bold=True)
    c2.alignment = _al(); c2.border = _brd(); c2.number_format = "#,##0"

    # Legenda do Gantt (sem merge para evitar MergedCell read-only)
    leg_r = tot_r + 2
    c_leg = wg.cell(leg_r, 1, "LEGENDA:")
    c_leg.fill = _fill(C["cinza"]); c_leg.font = _font(bold=True, size=9)
    c_leg.alignment = _al("right"); c_leg.border = _brd()
    legendas = [
        ("2E75B6", "Raso < 2m"),
        ("FF7900", "Médio 2-3m"),
        ("C00000", "Profundo > 3m"),
        ("FFC000", "Célula editável"),
    ]
    for k, (cor_l, desc_l) in enumerate(legendas):
        c_l = wg.cell(leg_r, k + 2)
        c_l.fill = _fill(cor_l)
        c_l.value = desc_l
        c_l.font = _font(color="FFFFFF" if cor_l != "FFC000" else "000000", size=8)
        c_l.alignment = _al(); c_l.border = _brd()

    # ══════════════════════════════════════════════════════════════════
    # ABA 4 — ORDENS DE SERVIÇO
    # ══════════════════════════════════════════════════════════════════
    wo = wb.create_sheet("ORDENS_SERVICO")
    wo.sheet_view.showGridLines = False

    _cab_cel(wo, 1, 1, "ORDENS DE SERVIÇO — REDE DE ESGOTO SANITÁRIO SABESP",
             C["azul_escuro"], size=12, merge_ate=12)

    hdrs_os = [
        "N° OS", "Trecho", "PV Montante", "PV Jusante",
        "DN (mm)", "Ext. (m)", "Prof. Méd (m)", "Faixa Prof.",
        "Vol.Esc. (m³)", "Vol.Reat. (m³)", "Área Asf. (m²)",
        "Duração (d)"
    ]
    for j, h in enumerate(hdrs_os, 1):
        _cab_cel(wo, 2, j, h, C["azul_claro"], cor_texto=C["azul_escuro"],
                 size=9, al=_al(wrap=True))
    wo.row_dimensions[2].height = 28

    for i, row in enumerate(df.iterrows(), start=1):
        _, rw = row
        bg = C["cinza"] if i % 2 == 0 else C["branco"]
        dias  = max(1, int(math.ceil(float(rw.get("DIAS_TOTAL", 1)))))
        trecho = f"{rw.get('Montante','')} → {rw.get('Jusante','')}"
        vals_os = [
            f"OS-{i:04d}", trecho,
            str(rw.get("Montante","")), str(rw.get("Jusante","")),
            int(rw.get("DN_mm", 200)),
            round(float(rw.get("COMP_TUBO_m",0)), 2),
            round(float(rw.get("_PROF_MED",1)), 3),
            str(rw.get("FAIXA_PROF","")),
            round(float(rw.get("VOL_ESC_m3",0)), 2),
            round(float(rw.get("VOL_REATERRO_m3",0)), 2),
            round(float(rw.get("AREA_ASFALTO_m2",0)), 2),
            dias,
        ]
        fmts_os = ["txt","txt","txt","txt","#,##0","#,##0.00",
                   "#,##0.000","txt","#,##0.00","#,##0.00","#,##0.00","#,##0"]
        r_os = i + 2
        for j, (v, fmt) in enumerate(zip(vals_os, fmts_os), 1):
            al = _al("left") if fmt == "txt" else _al()
            c = wo.cell(r_os, j, v)
            c.fill = _fill(bg); c.font = _font(size=9)
            c.alignment = al; c.border = _brd()
            if fmt != "txt":
                c.number_format = fmt

    # Totais OS
    tot_os = len(df) + 3
    wo.merge_cells(start_row=tot_os, start_column=1,
                   end_row=tot_os, end_column=4)
    c = wo.cell(tot_os, 1, "TOTAL")
    c.fill = _fill(C["amarelo"]); c.font = _font(bold=True)
    c.alignment = _al(); c.border = _brd()
    for j_os, col_os in [(5,None),(6,"#,##0.00"),(7,None),(8,None),
                         (9,"#,##0.00"),(10,"#,##0.00"),(11,"#,##0.00"),(12,"#,##0")]:
        if col_os:
            cl = get_column_letter(j_os)
            c = wo.cell(tot_os, j_os)
            c.value = f"=SUM({cl}3:{cl}{tot_os-1})"
            c.fill = _fill(C["amarelo"]); c.font = _font(bold=True)
            c.border = _brd(); c.alignment = _al()
            c.number_format = col_os

    widths_os = [10, 32, 14, 14, 8, 10, 11, 12, 12, 12, 12, 10]
    for j, w in enumerate(widths_os, 1):
        wo.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════
    # ABA 5 — MATERIAIS POR TRECHO
    # ══════════════════════════════════════════════════════════════════
    wm = wb.create_sheet("MATERIAIS")
    wm.sheet_view.showGridLines = False
    wm.freeze_panes = "A3"

    _cab_cel(wm, 1, 1, "LISTA DE MATERIAIS — POR TRECHO E ORDEM DE SERVIÇO",
             C["azul_escuro"], size=12, merge_ate=8)

    hdrs_m = ["OS", "Montante", "Jusante", "Categoria",
              "Código", "Descrição", "Qtd", "Und"]
    for j, h in enumerate(hdrs_m, 1):
        _cab_cel(wm, 2, j, h, C["azul_claro"], cor_texto=C["azul_escuro"], size=9)

    cat_cores = {
        "Tubulação":          C["azul_claro"],
        "Materiais de Vala":  C["verde"],
        "Poço de Visita":     C["laranja"],
    }
    for i, row_m in enumerate(df_mat.itertuples(index=False), start=1):
        cat = str(getattr(row_m, "Categoria", ""))
        bg  = cat_cores.get(cat, C["branco"])
        r_m = i + 2
        for j, col_m in enumerate(["OS","Montante","Jusante","Categoria",
                                    "Codigo","Descricao","Qtd","Und"], 1):
            v = getattr(row_m, col_m, "")
            c = wm.cell(r_m, j, v)
            c.fill = _fill(bg); c.font = _font(size=9)
            c.alignment = _al("left") if j in [4,5,6] else _al()
            c.border = _brd()
            if j == 7:
                c.number_format = "#,##0.000"

    widths_m = [12, 14, 14, 16, 14, 46, 12, 8]
    for j, w in enumerate(widths_m, 1):
        wm.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════
    # ABA 6 — RESUMO DE MATERIAIS
    # ══════════════════════════════════════════════════════════════════
    wres = wb.create_sheet("MAT_RESUMO")
    wres.sheet_view.showGridLines = False

    _cab_cel(wres, 1, 1, "RESUMO TOTAL DE MATERIAIS — TODA A OBRA",
             C["azul_escuro"], size=12, merge_ate=5)

    hdrs_res = ["Categoria", "Código", "Descrição", "Unidade", "Quantidade Total"]
    for j, h in enumerate(hdrs_res, 1):
        _cab_cel(wres, 2, j, h, C["azul_claro"], cor_texto=C["azul_escuro"], size=9)

    cat_ant_res = None
    for i, row_r in enumerate(df_mat_resumo.itertuples(index=False), start=1):
        cat = str(getattr(row_r, "Categoria", ""))
        if cat != cat_ant_res:
            r_cat = i + 2
            wres.merge_cells(start_row=r_cat, start_column=1,
                             end_row=r_cat, end_column=5)
            c = wres.cell(r_cat, 1, f"  {cat}")
            c.fill = _fill(C["azul_med"]); c.font = _font(bold=True, color="FFFFFF")
            c.alignment = _al("left"); c.border = _brd()
            cat_ant_res = cat
            i += 1  # pular linha do grupo

        r_r = i + 2
        bg_r = C["cinza"] if i % 2 == 0 else C["branco"]
        vals_r = [getattr(row_r, "Categoria",""),
                  getattr(row_r, "Codigo",""),
                  getattr(row_r, "Descricao",""),
                  getattr(row_r, "Und",""),
                  getattr(row_r, "Qtd",0)]
        for j, v in enumerate(vals_r, 1):
            c = wres.cell(r_r, j, v)
            c.fill = _fill(bg_r); c.font = _font(size=9)
            c.alignment = _al("left") if j in [1,3] else _al()
            c.border = _brd()
            if j == 5:
                c.number_format = "#,##0.000"

    widths_r = [18, 16, 46, 10, 18]
    for j, w in enumerate(widths_r, 1):
        wres.column_dimensions[get_column_letter(j)].width = w

    # ══════════════════════════════════════════════════════════════════
    # ABA 7 — PREMISSAS (editável)
    # ══════════════════════════════════════════════════════════════════
    wp = wb.create_sheet("PREMISSAS")
    wp.sheet_view.showGridLines = False

    _cab_cel(wp, 1, 1, "PREMISSAS E PARÂMETROS DO PROJETO",
             C["azul_escuro"], size=12, merge_ate=4)
    _cab_cel(wp, 2, 1,
             "▶  Edite os valores desta aba e rode novamente o script Python "
             "para recalcular todos os quantitativos.",
             C["azul_med"], size=8, merge_ate=4, al=_al("left"))

    hdrs_p = ["GRUPO", "PARÂMETRO", "VALOR", "UN / REFERÊNCIA NORMATIVA"]
    for j, h in enumerate(hdrs_p, 1):
        _cab_cel(wp, 3, j, h, C["azul_claro"], cor_texto=C["azul_escuro"], size=9)

    premissas_doc = [
        # grupo, parâmetro, chave, unidade/norma
        ("VALA","Largura mínima de vala",     "largura_minima_m",     "m | ABNT NBR 9649:1986 Tab.1"),
        ("VALA","Folga lateral por lado",      "folga_lateral_m",      "m | ABNT NBR 9649 item 5.3.4"),
        ("VALA","Talude H:V",                  "talude_hv",            "— | 0=vertical; 0.25=1:4"),
        ("BERÇO","Lastro areia fina",          "lastro_areia_m",       "m | NBR 9649 item 5.4.1 (≥0,10m)"),
        ("BERÇO","Envoltório de areia",        "envoltorio_areia_m",   "m | NBR 9649 item 5.4.2"),
        ("DRENO","Dreno ativo (True/False)",   "dreno_ativo",          "— | especificação do projeto"),
        ("DRENO","Espessura dreno brita",      "dreno_brita_m",        "m | especificação do projeto"),
        ("REATERRO","Camadas compactadas",     "reaterro_camadas_m",   "m | ABNT NBR 9814:2012"),
        ("REATERRO","Fator empolamento",       "fator_empolamento",    "— | DNIT / TCPO"),
        ("PAVIMENTO","% vala em asfalto",      "perc_asfalto",         "% | estimativa projeto"),
        ("PAVIMENTO","% vala em passeio",      "perc_passeio",         "% | estimativa projeto"),
        ("PAVIMENTO","% vala em terra",        "perc_terra",           "% | estimativa projeto"),
        ("PAVIMENTO","Espessura BGS",          "bgs_espessura_m",      "m | DNIT 006/2003-PRO"),
        ("PAVIMENTO","Espessura CBUQ",         "cbuq_espessura_m",     "m | DNIT 031/2004-ES"),
        ("PV","Diâmetro interno PV",           "pv_diam_int_m",        "m | NBR 7207 / Padrão SABESP"),
        ("PV","Espessura parede PV",           "pv_espessura_parede_m","m | estrutural"),
        ("PV","Espessura laje fundo",          "pv_laje_esp_m",        "m | estrutural"),
        ("PV","Fck concreto",                  "pv_concreto_fck_mpa",  "MPa | ABNT NBR 6118:2014"),
        ("PRODUTIVIDADE","N° equipes escavação",  "n_equipes_escavacao",  "equipes"),
        ("PRODUTIVIDADE","Prod. escavação/equipe", "prod_escavacao_m3d", "m³/d | retroescavadeira"),
        ("PRODUTIVIDADE","N° equipes assentamento","n_equipes_assentamento","equipes"),
        ("PRODUTIVIDADE","Prod. assentamento/equipe","prod_assentamento_md","m/d | equipe padrão"),
        ("PRODUTIVIDADE","N° equipes reaterro",   "n_equipes_reaterro",  "equipes"),
        ("PRODUTIVIDADE","Prod. reaterro/equipe",  "prod_reaterro_m3d",  "m³/d | compactador vibr."),
        ("PRODUTIVIDADE","N° equipes revestimento","n_equipes_revestimento","equipes"),
        ("PRODUTIVIDADE","Prod. revestimento/equipe","prod_revestimento_m2d","m²/d | empreiteiro"),
        ("CRONOGRAMA","Data início da obra",    "data_inicio_obra",     "data"),
        ("CRONOGRAMA","Execução sequencial",    "execucao_sequencial",  "True/False"),
    ]

    grupo_ant_p = None
    linha_p = 4
    for (grp, param, chave, und_ref) in premissas_doc:
        if grp != grupo_ant_p:
            for j in range(1, 5):
                c = wp.cell(linha_p, j, grp if j == 1 else "")
                c.fill = _fill(C["azul_med"]); c.font = _font(bold=True, color="FFFFFF", size=9)
                c.alignment = _al("left"); c.border = _brd()
            linha_p += 1
            grupo_ant_p = grp

        bg_p = C["cinza"] if linha_p % 2 == 0 else C["branco"]
        _dat_cel(wp, linha_p, 1, grp,   cor_fundo=bg_p, al=_al("left"))
        _dat_cel(wp, linha_p, 2, param, cor_fundo=bg_p, al=_al("left"))

        # Célula do valor — AMARELA (editável)
        val_p = P.get(chave, "")
        if isinstance(val_p, float) and chave.startswith("perc_"):
            val_p = val_p * 100   # exibir como %
        c_val = wp.cell(linha_p, 3, str(val_p) if isinstance(val_p, date) else val_p)
        c_val.fill = _fill(C["amarelo"]); c_val.font = _font(bold=True)
        c_val.alignment = _al(); c_val.border = _brd()

        _dat_cel(wp, linha_p, 4, und_ref, cor_fundo=bg_p, al=_al("left"))
        linha_p += 1

    for j, w in enumerate([18, 38, 16, 46], 1):
        wp.column_dimensions[get_column_letter(j)].width = w

    # Salvar
    wb.save(caminho)
    log.info(f"  [OK] quantitativos_obra.xlsx ({len(wb.sheetnames)} abas) "
             f"→ {caminho.resolve()}")


# ==============================================================================
# MAIN
# ==============================================================================
def main():
    # Configurar diretórios
    P = PREMISSAS.copy()
    dir_s  = Path(P["dir_saidas"])
    dir_sc = Path(P["dir_scripts"])
    dir_s.mkdir(parents=True, exist_ok=True)
    dir_sc.mkdir(parents=True, exist_ok=True)

    # Inicializar log (arquivo + console)
    log = configurar_log(dir_s)

    log.info("=" * 70)
    log.info(f"  SABESP — Sistema de Planejamento de Obra v3.0")
    log.info(f"  {P['nome_projeto']}")
    log.info(f"  Início: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}")
    log.info("=" * 70)
    log.info(f"  Dir. saídas : {dir_s.resolve()}")
    log.info(f"  Dir. scripts: {dir_sc.resolve()}")

    # ── PASSO 1: Leitura do CSV do ProSaneamento ────────────────────────────
    log.info("\n[PASSO 1/7] Lendo CSV do ProSaneamento...")
    csv_in = Path(P["csv_entrada"])

    # Fallback: procura em locais alternativos
    if not csv_in.exists():
        alternativas = [
            dir_s.parent / "01_ENTRADA" / "REDE_EXTRAIDO.csv",
            dir_s / "tabela_saneamento_final.csv",
            Path("/mnt/user-data/uploads/REDE_EXTRAIDO.csv"),  # ambiente dev
        ]
        for alt in alternativas:
            if alt.exists():
                csv_in = alt
                log.info(f"  CSV não encontrado em {P['csv_entrada']}")
                log.info(f"  Usando alternativa: {alt.resolve()}")
                break

    df = ler_csv_prosaneamento(csv_in, log)
    df = normalizar_ids_pv(df, log)

    # ── PASSO 2: Quantitativos ───────────────────────────────────────────────
    log.info("\n[PASSO 2/7] Calculando quantitativos ABNT NBR...")
    df = calcular_quantitativos(df, P, log)

    # ── PASSO 3: Lista de materiais ──────────────────────────────────────────
    log.info("\n[PASSO 3/7] Calculando lista de materiais...")
    df_mat      = calcular_lista_materiais(df, P, log)
    df_mat_res  = resumir_materiais(df_mat)

    # ── PASSO 4: Cronograma ──────────────────────────────────────────────────
    log.info("\n[PASSO 4/7] Calculando cronograma...")
    df_cron = calcular_cronograma(df, P, log)

    # ── PASSO 5: CSVs de saída ───────────────────────────────────────────────
    log.info("\n[PASSO 5/7] Gerando arquivos CSV de saída...")

    # tabela_saneamento_final.csv (pontos GM — separador ; decimal ,)
    csv_final = dir_s / "tabela_saneamento_final.csv"
    gerar_csv_final(df, csv_final, log)

    # trechos_atributos.csv (linhas GM — separador ; decimal ,)
    df_trechos = gerar_csv_trechos(df, log)
    csv_trechos = dir_s / "trechos_atributos.csv"
    df_trechos.to_csv(csv_trechos, sep=";", decimal=",",
                      encoding="utf-8-sig", index=False, float_format="%.3f")
    log.info(f"  [OK] trechos_atributos.csv → {csv_trechos.resolve()}")

    # lista_materiais.csv
    csv_mat = dir_s / "lista_materiais.csv"
    df_mat.to_csv(csv_mat, sep=";", decimal=",",
                  encoding="cp1252", index=False, errors="replace")
    log.info(f"  [OK] lista_materiais.csv → {csv_mat.resolve()}")

    # CSVs específicos para Global Mapper (vírgula/ponto)
    log.info("  Gerando CSVs para Global Mapper (formato vírgula/ponto)...")
    gerar_csv_globalmapper(df, df_trechos, dir_s, log)

    # ── PASSO 6: Scripts Global Mapper ──────────────────────────────────────
    log.info("\n[PASSO 6/7] Gerando scripts Global Mapper...")
    gms_pvs = dir_sc / "importar_pvs_obra.gms"
    gms_pvs.write_text(gerar_gms_pvs(P), encoding="utf-8")
    log.info(f"  [OK] importar_pvs_obra.gms → {gms_pvs.resolve()}")

    gms_trechos = dir_sc / "importar_trechos_obra.gms"
    gms_trechos.write_text(gerar_gms_trechos(P), encoding="utf-8")
    log.info(f"  [OK] importar_trechos_obra.gms → {gms_trechos.resolve()}")

    # ── PASSO 6b: Scripts AutoLISP ──────────────────────────────────────────
    lsp1 = dir_sc / "extrair_prosaneamento.lsp"
    lsp1.write_text(LISP_EXTRAI, encoding="utf-8")
    log.info(f"  [OK] extrair_prosaneamento.lsp → {lsp1.resolve()}")

    lsp2 = dir_sc / "gerar_os_civil3d.lsp"
    lsp2.write_text(LISP_GERA_OS, encoding="utf-8")
    log.info(f"  [OK] gerar_os_civil3d.lsp → {lsp2.resolve()}")

    # ── PASSO 7: Planilha Excel ──────────────────────────────────────────────
    log.info("\n[PASSO 7/7] Gerando planilha Excel completa...")
    xlsx = dir_s / "quantitativos_obra.xlsx"
    gerar_excel(df, df_mat, df_mat_res, df_cron, xlsx, P, log)

    # ── RESUMO FINAL ─────────────────────────────────────────────────────────
    log.info("\n" + "=" * 70)
    log.info("  RESUMO DOS QUANTITATIVOS GERADOS")
    log.info("=" * 70)
    log.info(f"  Trechos processados   : {len(df):>10,}")
    log.info(f"  Extensão total        : {df['COMP_TUBO_m'].sum():>10,.1f} m")
    log.info(f"  Escavação total       : {df['VOL_ESC_m3'].sum():>10,.1f} m³")
    log.info(f"  Reaterro total        : {df['VOL_REATERRO_m3'].sum():>10,.1f} m³")
    log.info(f"  Recomp. asfáltica     : {df['AREA_ASFALTO_m2'].sum():>10,.1f} m²")
    log.info(f"  Prazo total estimado  : {df['DIAS_TOTAL'].sum():>10,.0f} dias úteis")
    log.info(f"  Itens de material     : {len(df_mat):>10,}")
    log.info("=" * 70)
    log.info("\n  ARQUIVOS GERADOS:")
    log.info(f"  {'PASTA':<12} {'ARQUIVO':<40} {'TAMANHO':>10}")
    log.info("  " + "-" * 65)
    todos = [
        csv_final, csv_trechos, csv_mat,
        dir_s/"pvs_globalmapper.csv", dir_s/"trechos_globalmapper.csv",
        xlsx,
        gms_pvs, gms_trechos, lsp1, lsp2,
        dir_s/"sabesp_execucao.log",
    ]
    for f in todos:
        if f.exists():
            pasta = "03_SAIDAS" if str(dir_s) in str(f) else "02_SCRIPTS"
            tam   = f.stat().st_size
            if tam > 1024*1024: tam_s = f"{tam/1024/1024:.1f} MB"
            elif tam > 1024:    tam_s = f"{tam/1024:.0f} KB"
            else:               tam_s = f"{tam} B"
            log.info(f"  {pasta:<12} {f.name:<40} {tam_s:>10}")
    log.info("")
    log.info("  COMO USAR:")
    log.info("  ─ Global Mapper: File > Run Script > importar_pvs_obra.gms")
    log.info("  ─ Global Mapper: File > Run Script > importar_trechos_obra.gms")
    log.info("  ─ Civil 3D: APPLOAD > extrair_prosaneamento.lsp > EXTRAI_REDE")
    log.info("  ─ Civil 3D: APPLOAD > gerar_os_civil3d.lsp > GERA_OS")
    log.info("")
    log.info("  NOTA SOBRE O GLOBAL MAPPER:")
    log.info("  Os CSVs *_globalmapper.csv usam vírgula e ponto (padrão GM).")
    log.info("  Se ainda der erro, abra o GM manualmente:")
    log.info("  File > Open Data File > pvs_globalmapper.csv")
    log.info("  (o GM detecta automaticamente o formato)")
    log.info("=" * 70)
    log.info(f"  Término: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}")
    log.info("=" * 70)


if __name__ == "__main__":
    try:
        main()
    except FileNotFoundError as e:
        logging.error(f"\n[ERRO — ARQUIVO NÃO ENCONTRADO]\n  {e}")
        sys.exit(1)
    except KeyboardInterrupt:
        logging.info("\nInterrompido pelo usuário.")
    except Exception as e:
        logging.error(f"\n[ERRO INESPERADO]\n  {e}", exc_info=True)
        logging.error(
            "\n  Verifique:\n"
            "  1. O arquivo CSV existe em csv_entrada (nas PREMISSAS acima)\n"
            "  2. Python tem permissão de escrita em dir_saidas e dir_scripts\n"
            "  3. openpyxl está instalado: pip install openpyxl\n"
            "  4. O log completo está em: 03_SAIDAS/sabesp_execucao.log"
        )
        sys.exit(1)
