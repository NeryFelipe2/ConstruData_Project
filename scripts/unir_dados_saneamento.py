# =============================================================================
# unir_dados_saneamento.py  –  versão FINAL (compatível XLS mesclado + CSV)
# SABESP – Processamento de Rede de Esgoto Sanitário
#
# Problema resolvido:
#   O XLS exportado pelo Civil 3D / ProSaneamento usa células MESCLADAS no
#   cabeçalho. O pandas lê todas as colunas como "Unnamed: N".
#   Este script varre as primeiras linhas até localizar "Montante" e usa
#   essa linha + a seguinte como cabeçalho real.
#
# Formatos suportados na entrada da rede:
#   .csv  → separador ; decimal ,  (2 linhas de cabeçalho)
#   .xls  → BIFF8 ou HTML-XLS do Civil 3D (cabeçalho mesclado)
#   .xlsx → ZIP padrão
# =============================================================================

import pandas as pd
import numpy as np
import logging, sys, re
from pathlib import Path

# ─── Caminhos ─────────────────────────────────────────────────────────────────
BASE_DIR    = Path("C:/PROJETOS/SABESP")
DIR_ENTRADA = BASE_DIR / "01_ENTRADA"
DIR_SCRIPTS = BASE_DIR / "02_SCRIPTS"
DIR_SAIDAS  = BASE_DIR / "03_SAIDAS"

ARQ_COORD = DIR_ENTRADA / "Coordenadas.csv"
# Aceita .csv ou .xls — mude aqui se necessário:
ARQ_REDE  = DIR_ENTRADA / "rede_saneamento_base.xls"
ARQ_SAIDA = DIR_SAIDAS  / "tabela_saneamento_final.csv"
ARQ_GMS   = DIR_SCRIPTS / "importar_pvs.gms"

# ─── Log ──────────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)]
)
log = logging.getLogger(__name__)

# ─── Colunas canônicas que queremos extrair da rede ───────────────────────────
# Cada entrada: (nome_canonico, [lista de variações possíveis no arquivo])
MAPA_COLUNAS = [
    ("Montante",    ["montante"]),
    ("Jusante",     ["jusante"]),
    ("Trecho_Num",  ["número", "numero", "trecho"]),
    ("Extensao",    ["extensão", "extensao", "comprimento", "ext."]),
    ("Diametro",    ["diâmetro", "diametro", "dn", "diam."]),
    ("Declividade", ["declividade", "decliv."]),
    ("Cota_Ter_M",  ["cota ter. montante", "cota terr. montante", "cota terreno montante"]),
    ("Cota_Ter_J",  ["cota ter. jusante",  "cota terr. jusante",  "cota terreno jusante"]),
    ("Cota_Col_M",  ["cota colet. montante", "cota coletor montante", "cota col. montante"]),
    ("Cota_Col_J",  ["cota colet. jusante",  "cota coletor jusante",  "cota col. jusante"]),
    ("Prof_Col_M",  ["prof.colet. montante", "prof. montante", "profundidade montante",
                     "prof montante", "prof colet montante"]),
    ("Prof_Col_J",  ["prof.colet. jusante",  "prof. jusante",  "profundidade jusante",
                     "prof jusante",  "prof colet jusante"]),
]


# =============================================================================
# UTILITÁRIOS
# =============================================================================
def normalizar(s: str) -> str:
    """Normaliza string para comparação: minúsculas, sem espaços duplos."""
    if not isinstance(s, str):
        return ""
    return re.sub(r"\s+", " ", s.strip().lower())


def construir_cabecalho_composto(linha1: list, linha2: list) -> list:
    """
    Combina duas linhas de cabeçalho do Civil 3D.
    Ex: ("Cota Ter.", "Montante") → "Cota Ter. Montante"
        ("Extensão",  "0")        → "Extensão"
        ("Montante",  "Montante") → "Montante"
    """
    resultado = []
    for a, b in zip(linha1, linha2):
        a_str = str(a).strip() if not pd.isna(a) else ""
        b_str = str(b).strip() if not pd.isna(b) else ""
        # Ignorar b se é número puro, repetição de a, ou vazio
        if (not b_str or b_str == "0" or b_str == a_str or
                b_str.lower() in ("nan", "none")):
            resultado.append(a_str)
        else:
            resultado.append(f"{a_str} {b_str}".strip())
    return resultado


def mapear_colunas(cabecalhos: list) -> dict:
    """
    Mapeia nome_canonico → índice da coluna usando MAPA_COLUNAS.
    Retorna dict {canonico: indice}.
    """
    norm = [normalizar(c) for c in cabecalhos]
    mapa = {}
    for canonico, variantes in MAPA_COLUNAS:
        for var in variantes:
            for i, col in enumerate(norm):
                if normalizar(var) in col or col in normalizar(var):
                    if canonico not in mapa:
                        mapa[canonico] = i
    return mapa


# =============================================================================
# LEITURA DE COORDENADAS
# =============================================================================
def ler_coordenadas(caminho: Path) -> pd.DataFrame:
    """
    Lê Coordenadas.csv — X;Y;NOME_PV sem cabeçalho.
    Linhas com X vazio são separadores de bacia.
    """
    for enc in ["latin-1", "cp1252", "utf-8"]:
        try:
            df = pd.read_csv(caminho, sep=";", encoding=enc,
                             header=None, names=["X", "Y", "NOME_PV"], dtype=str)
            break
        except Exception as e:
            log.warning(f"  enc '{enc}': {e}")
    else:
        raise RuntimeError(f"Não foi possível ler {caminho.name}")

    df["X"] = pd.to_numeric(df["X"].str.replace(",", "."), errors="coerce")
    df["Y"] = pd.to_numeric(df["Y"].str.replace(",", "."), errors="coerce")

    # Numerar bacias pelos separadores NaN
    bacia_id, ids = 0, []
    for _, row in df.iterrows():
        if pd.isna(row["X"]):
            bacia_id += 1
        ids.append(bacia_id)
    df["BACIA_ID"] = ids

    df["NOME_PADR"] = (df["NOME_PV"].fillna("").astype(str)
                       .str.upper().str.strip()
                       .str.replace(r"\s+", " ", regex=True))

    validas = df.dropna(subset=["X", "Y"]).copy()
    log.info(f"  {len(validas)} coords válidas | {bacia_id} bacias identificadas")
    return validas


# =============================================================================
# LEITURA DA REDE — CSV (2 linhas de cabeçalho)
# =============================================================================
def ler_rede_csv(caminho: Path) -> pd.DataFrame:
    for enc in ["latin-1", "cp1252", "utf-8"]:
        try:
            # Ler as 2 primeiras linhas como cabeçalho
            df_raw = pd.read_csv(caminho, sep=";", encoding=enc,
                                 header=None, dtype=str)
            # Localizar linha que contém "Montante"
            linha_header = None
            for i in range(min(10, len(df_raw))):
                if any("montante" in str(v).lower() for v in df_raw.iloc[i]):
                    linha_header = i
                    break

            if linha_header is None:
                raise ValueError("Linha com 'Montante' não encontrada nas primeiras 10 linhas")

            # Construir cabeçalho composto
            h1 = df_raw.iloc[linha_header].tolist()
            h2 = df_raw.iloc[linha_header + 1].tolist() if linha_header + 1 < len(df_raw) else h1
            cabecalhos = construir_cabecalho_composto(h1, h2)

            # Dados começam após as 2 linhas de cabeçalho
            dados = df_raw.iloc[linha_header + 2:].reset_index(drop=True)
            dados.columns = cabecalhos

            # Converter numéricos
            for col in dados.columns:
                dados[col] = pd.to_numeric(
                    dados[col].astype(str).str.replace(",", "."), errors="ignore"
                )

            log.info(f"  {len(dados)} trechos lidos (CSV, enc={enc})")
            log.info(f"  Cabeçalhos construídos: {cabecalhos}")
            return dados

        except Exception as e:
            log.warning(f"  CSV enc '{enc}': {e}")

    raise RuntimeError(f"Não foi possível ler {caminho.name} como CSV")


# =============================================================================
# LEITURA DA REDE — XLS (BIFF8, HTML-XLS ou XLSX)
# Resolve o problema de células MESCLADAS no cabeçalho do Civil 3D
# =============================================================================
def ler_rede_xls(caminho: Path) -> pd.DataFrame:
    # Detectar formato pelo magic bytes
    with open(caminho, "rb") as f:
        magic = f.read(8)

    if magic[:4] == b"PK\x03\x04":
        engine = "openpyxl"
        log.info("  Formato: XLSX")
    elif magic[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        engine = "xlrd"
        log.info("  Formato: XLS BIFF8")
    else:
        log.info("  Formato: HTML-XLS (Civil 3D) — usando read_html")
        return ler_rede_html_xls(caminho)

    # Ler SEM header para poder localizar o cabeçalho real
    try:
        df_raw = pd.read_excel(caminho, engine=engine, header=None, dtype=str)
    except ImportError as e:
        if "xlrd" in str(e):
            raise RuntimeError(
                "xlrd não instalado.\n"
                "  Execute: python -m pip install xlrd>=2.0.1\n"
                "  OU converta o XLS para CSV no Excel (Arquivo > Salvar como > CSV)"
            )
        raise

    log.info(f"  Lido raw: {len(df_raw)} linhas × {len(df_raw.columns)} colunas")
    return _extrair_dados_do_raw(df_raw, caminho.name)


def ler_rede_html_xls(caminho: Path) -> pd.DataFrame:
    """Lê XLS que é na verdade HTML (exportação Civil 3D)."""
    for enc in ["latin-1", "cp1252", "utf-8"]:
        try:
            tabelas = pd.read_html(caminho, encoding=enc, decimal=",", thousands=".")
            df_raw = max(tabelas, key=lambda t: len(t.columns))
            df_raw = df_raw.astype(str).replace("nan", "")
            log.info(f"  HTML-XLS lido (enc={enc}): {len(df_raw)} linhas × {len(df_raw.columns)} colunas")
            # Resetar índice e tratar como raw
            df_raw_reset = df_raw.reset_index(drop=True)
            df_raw_reset.columns = range(len(df_raw_reset.columns))
            return _extrair_dados_do_raw(df_raw_reset, caminho.name)
        except Exception as e:
            log.warning(f"  HTML enc '{enc}': {e}")
    raise RuntimeError(
        "Não foi possível ler o XLS.\n"
        "  → Solução mais simples: abra o arquivo no Excel\n"
        "    e salve como CSV (separado por ponto-e-vírgula)\n"
        "    depois aponte ARQ_REDE para o .csv"
    )


def _extrair_dados_do_raw(df_raw: pd.DataFrame, nome_arquivo: str) -> pd.DataFrame:
    """
    Recebe DataFrame bruto (sem header) e:
    1. Varre as primeiras linhas para encontrar onde está "Montante"
    2. Constrói cabeçalho composto (linha1 + linha2)
    3. Mapeia colunas canônicas
    4. Retorna DataFrame limpo com nomes padronizados
    """
    # Encontrar linha que contém "Montante" (case insensitive)
    linha_montante = None
    for i in range(min(15, len(df_raw))):
        row_vals = [str(v).strip().lower() for v in df_raw.iloc[i]]
        if "montante" in row_vals:
            linha_montante = i
            break
        # Também aceita "acessório" seguido de "montante" na próxima linha
        if any("acessório" in v or "acessorio" in v for v in row_vals):
            linha_montante = i + 1
            break

    if linha_montante is None:
        # Debug: mostrar primeiras linhas para diagnóstico
        log.error(f"  Não encontrei 'Montante' nas primeiras 15 linhas de {nome_arquivo}")
        log.error("  Primeiras 5 linhas do arquivo:")
        for i in range(min(5, len(df_raw))):
            log.error(f"    [{i}]: {list(df_raw.iloc[i][:10])}")
        raise RuntimeError(
            f"Estrutura do arquivo '{nome_arquivo}' não reconhecida.\n"
            "  Verifique se o arquivo correto está na pasta 01_ENTRADA."
        )

    log.info(f"  Cabeçalho encontrado na linha {linha_montante}")

    # Construir cabeçalho composto
    if linha_montante > 0:
        h1 = df_raw.iloc[linha_montante - 1].tolist()
        h2 = df_raw.iloc[linha_montante].tolist()
        cabecalhos = construir_cabecalho_composto(h1, h2)
    else:
        cabecalhos = [str(v).strip() for v in df_raw.iloc[linha_montante].tolist()]

    log.info(f"  Cabeçalhos: {cabecalhos[:14]}")

    # Dados começam na próxima linha após o cabeçalho
    dados = df_raw.iloc[linha_montante + 1:].copy()
    dados.columns = range(len(dados.columns))  # reindexar

    # Mapear colunas canônicas
    mapa_idx = mapear_colunas(cabecalhos)
    log.info(f"  Mapeamento de colunas: {mapa_idx}")

    colunas_ausentes = [c for c, _ in MAPA_COLUNAS if c not in mapa_idx]
    if colunas_ausentes:
        log.warning(f"  Colunas não mapeadas: {colunas_ausentes}")

    # Construir DataFrame com nomes canônicos
    df_final = pd.DataFrame()
    for canonico, idx in mapa_idx.items():
        if idx < len(dados.columns):
            df_final[canonico] = dados[idx].values

    df_final = df_final.reset_index(drop=True)

    # Converter numéricos
    for col in df_final.columns:
        if col not in ("Montante", "Jusante", "Trecho_Num"):
            df_final[col] = pd.to_numeric(
                df_final[col].astype(str).str.replace(",", "."), errors="coerce"
            )

    # Remover linhas onde Montante é NaN ou vazio
    df_final = df_final[
        df_final["Montante"].notna() &
        (df_final["Montante"].astype(str).str.strip() != "") &
        (df_final["Montante"].astype(str).str.strip().str.lower() != "nan")
    ].reset_index(drop=True)

    log.info(f"  {len(df_final)} trechos após limpeza")
    return df_final


# =============================================================================
# LEITURA DA REDE — DISPATCHER
# =============================================================================
def ler_rede(caminho: Path) -> pd.DataFrame:
    ext = caminho.suffix.lower()
    if ext == ".csv":
        return ler_rede_csv(caminho)
    else:
        return ler_rede_xls(caminho)


# =============================================================================
# MAIN
# =============================================================================
def main():
    log.info("=" * 60)
    log.info("  SABESP – Rede de Esgoto Sanitário")
    log.info("=" * 60)

    for d in [DIR_ENTRADA, DIR_SCRIPTS, DIR_SAIDAS]:
        d.mkdir(parents=True, exist_ok=True)

    for arq in [ARQ_COORD, ARQ_REDE]:
        if not arq.exists():
            log.error(f"Arquivo não encontrado: {arq}")
            log.error(f"  Esperado em: {arq}")
            sys.exit(1)
        log.info(f"  OK: {arq.name}  ({arq.stat().st_size/1024:.0f} KB)")

    # ── Coordenadas ──────────────────────────────────────────────
    log.info("\n[1/4] Lendo coordenadas...")
    coord = ler_coordenadas(ARQ_COORD)

    # ── Rede ─────────────────────────────────────────────────────
    log.info("\n[2/4] Lendo rede...")
    df = ler_rede(ARQ_REDE)

    # Padronizar nome PV
    df["NOME_PADR"] = (df["Montante"].fillna("").astype(str)
                       .str.upper().str.strip()
                       .str.replace(r"\s+", " ", regex=True))

    # ── Deduplicar coordenadas ────────────────────────────────────
    coord_dedup = coord.drop_duplicates(subset=["NOME_PADR", "X", "Y"])
    coord_unica = coord_dedup.drop_duplicates(subset=["NOME_PADR"], keep="first")
    n_dup = len(coord_dedup) - len(coord_unica)
    if n_dup > 0:
        log.warning(f"  {n_dup} PVs com coords em bacias distintas → usando 1ª ocorrência")

    # ── Merge ─────────────────────────────────────────────────────
    log.info("\n[3/4] Unindo dados...")
    merged = pd.merge(df,
                      coord_unica[["X", "Y", "NOME_PV", "NOME_PADR", "BACIA_ID"]],
                      on="NOME_PADR", how="left")

    # ── Cálculos ──────────────────────────────────────────────────
    merged["PROF_CALC_M"] = (merged["Cota_Ter_M"] - merged["Cota_Col_M"]).round(3)
    merged["PROF_CALC_J"] = (merged["Cota_Ter_J"] - merged["Cota_Col_J"]).round(3)
    merged["PROF_MEDIA"]  = ((merged["PROF_CALC_M"] + merged["PROF_CALC_J"]) / 2).round(3)
    merged["VOL_EXC_M3"]  = (merged["Extensao"] * 0.80 * merged["PROF_MEDIA"]).round(3)

    # ── Exportar ──────────────────────────────────────────────────
    log.info(f"\n[4/4] Exportando → {ARQ_SAIDA}")

    # Selecionar colunas disponíveis
    colunas_desejadas = [
        "Montante", "Jusante", "Trecho_Num",
        "X", "Y", "BACIA_ID",
        "Extensao", "Diametro", "Declividade",
        "Cota_Ter_M", "Cota_Col_M", "Prof_Col_M", "PROF_CALC_M",
        "Cota_Ter_J", "Cota_Col_J", "Prof_Col_J", "PROF_CALC_J",
        "PROF_MEDIA", "VOL_EXC_M3"
    ]
    colunas_presentes = [c for c in colunas_desejadas if c in merged.columns]
    saida = merged[colunas_presentes].rename(columns={
        "Trecho_Num" : "Trecho",
        "BACIA_ID"   : "ID_Bacia",
        "Extensao"   : "Extensão_m",
        "Diametro"   : "Diâmetro_mm",
        "Cota_Ter_M" : "Cota_Ter_Montante",
        "Cota_Col_M" : "Cota_Col_Montante",
        "Prof_Col_M" : "Prof_Col_Montante",
        "Cota_Ter_J" : "Cota_Ter_Jusante",
        "Cota_Col_J" : "Cota_Col_Jusante",
        "Prof_Col_J" : "Prof_Col_Jusante",
    })

    saida.to_csv(ARQ_SAIDA, sep=";", decimal=",",
                 encoding="cp1252", index=False, float_format="%.3f")

    # ── Relatório ─────────────────────────────────────────────────
    com = saida["X"].notna().sum() if "X" in saida.columns else 0
    sem = len(saida) - com
    ext_total = saida["Extensão_m"].sum() if "Extensão_m" in saida.columns else 0
    vol_total = saida["VOL_EXC_M3"].sum() if "VOL_EXC_M3" in saida.columns else 0

    log.info("\n" + "=" * 60)
    log.info("  RESULTADO")
    log.info("=" * 60)
    log.info(f"  Trechos exportados    : {len(saida)}")
    log.info(f"  Com coordenadas       : {com}")
    log.info(f"  Sem coordenadas       : {sem}")
    log.info(f"  Extensão total        : {ext_total:,.1f} m")
    log.info(f"  Vol. total escavação  : {vol_total:,.1f} m³")
    log.info(f"  Arquivo salvo         : {ARQ_SAIDA}")
    log.info("=" * 60)

    if sem > 0:
        pvs_sem = saida[saida["X"].isna()]["Montante"].dropna().unique()
        log.warning(f"\n  PVs sem coordenadas ({len(pvs_sem)}):")
        for p in sorted(pvs_sem, key=str):
            log.warning(f"    → {p}")

    # ── Global Mapper GMS ─────────────────────────────────────────
    ARQ_GMS.write_text(f"""// Global Mapper Script – PVs SABESP
// Projeção: UTM SIRGAS2000 Zona 23S (EPSG:31983)
SET_PROJ PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES
IMPORT FILENAME="{ARQ_SAIDA.as_posix()}" TYPE=ASCII DELIMITER=";"
       DECIMAL_SEP="," COORD_X_COL="X" COORD_Y_COL="Y"
       IMPORT_TYPE=POINT LABEL_COL="Montante" ENCODING="cp1252"
EXPORT_VECTOR FILENAME="{(DIR_SAIDAS/'pvs_saneamento.shp').as_posix()}"
              TYPE=SHAPEFILE SHAPE_TYPE=POINT ENCODING="UTF-8"
EXPORT_VECTOR FILENAME="{(DIR_SAIDAS/'pvs_saneamento.dxf').as_posix()}"
              TYPE=DXF ENCODING="UTF-8"
ZOOM_TO_LAYER
""", encoding="utf-8")
    log.info(f"  GMS gerado: {ARQ_GMS}")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as e:
        log.error(f"\nERRO: {e}", exc_info=True)
        sys.exit(1)
