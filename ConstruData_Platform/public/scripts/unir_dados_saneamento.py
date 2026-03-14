# =============================================================================
# unir_dados_saneamento.py
# Autor: Script gerado para SABESP
# Descrição: Une coordenadas de PVs com dados hidráulicos da rede de esgoto,
#             calcula profundidades e volumes de escavação, exporta CSV e scripts.
# =============================================================================

import pandas as pd
import os
import sys
import logging
from pathlib import Path

# ─────────────────────────────────────────────
# CONFIGURAÇÃO DE CAMINHOS
# ─────────────────────────────────────────────
BASE_DIR        = Path("C:/PROJETOS/SABESP")
DIR_ENTRADA     = BASE_DIR / "01_ENTRADA"
DIR_SCRIPTS     = BASE_DIR / "02_SCRIPTS"
DIR_SAIDAS      = BASE_DIR / "03_SAIDAS"

ARQ_COORDENADAS = DIR_ENTRADA / "Coordenadas.csv"
ARQ_REDE        = DIR_ENTRADA / "rede_saneamento_base.xls"
ARQ_SAIDA_CSV   = DIR_SAIDAS  / "tabela_saneamento_final.csv"
ARQ_SAIDA_GMS   = DIR_SCRIPTS / "importar_pvs.gms"

# ─────────────────────────────────────────────
# CONFIGURAÇÃO DE LOG
# ─────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
    handlers=[
        logging.StreamHandler(sys.stdout)
    ]
)
log = logging.getLogger(__name__)


# =============================================================================
# FUNÇÕES AUXILIARES
# =============================================================================

def criar_diretorios():
    """Garante que todas as pastas do projeto existam."""
    for pasta in [DIR_ENTRADA, DIR_SCRIPTS, DIR_SAIDAS]:
        pasta.mkdir(parents=True, exist_ok=True)
        log.info(f"  Pasta OK: {pasta}")


def padronizar_nome_pv(nome: str) -> str:
    """
    Padroniza o nome de um Poço de Visita:
    - Remove espaços extras nas bordas
    - Substitui vírgulas por espaços
    - Colapsa múltiplos espaços internos em um único
    - Converte para maiúsculas

    Exemplos:
        'P,V, 80'  → 'P V 80'
        ' p i 223 ' → 'P I 223'
        '"P V 10"'  → 'P V 10'
    """
    if pd.isna(nome):
        return ""
    nome = str(nome)
    nome = nome.replace('"', "").replace("'", "")   # remove aspas
    nome = nome.replace(",", " ")                    # vírgulas → espaço
    nome = " ".join(nome.split())                    # colapsa espaços extras
    return nome.upper().strip()


def ler_coordenadas(caminho: Path) -> pd.DataFrame:
    """
    Lê o arquivo Coordenadas.csv no formato:  X;Y;NOME_PV
    Tenta múltiplos encodings automaticamente.
    Retorna DataFrame com colunas: [X, Y, NOME_PV, NOME_PV_PADR]
    """
    encodings = ["latin-1", "cp1252", "utf-8", "iso-8859-1"]

    for enc in encodings:
        try:
            df = pd.read_csv(
                caminho,
                sep=";",
                encoding=enc,
                decimal=",",
                header=None,
                names=["X", "Y", "NOME_PV"],
                dtype={"X": str, "Y": str, "NOME_PV": str}
            )
            # Converte X e Y para float (o decimal pode ser ',' já tratado acima,
            # mas garantimos aqui para segurança)
            df["X"] = df["X"].str.replace(",", ".").astype(float)
            df["Y"] = df["Y"].str.replace(",", ".").astype(float)
            df["NOME_PV_PADR"] = df["NOME_PV"].apply(padronizar_nome_pv)
            log.info(f"  Coordenadas lidas com encoding '{enc}': {len(df)} registros")
            return df
        except Exception as e:
            log.warning(f"  Encoding '{enc}' falhou: {e}")

    raise RuntimeError(f"Não foi possível ler {caminho} com nenhum encoding testado.")


def detectar_formato_xls(caminho: Path) -> str:
    """
    Detecta o formato real do arquivo inspecionando os primeiros bytes/caracteres.
    Civil 3D e ProSaneamento frequentemente exportam um HTML ou XML com extensão .xls.
    Retorna: 'xlsx_zip', 'xls_biff', 'html', 'xml', 'csv', 'desconhecido'
    """
    try:
        with open(caminho, "rb") as f:
            header = f.read(8)
        # ZIP → xlsx / xlsm
        if header[:4] == b"PK\x03\x04":
            return "xlsx_zip"
        # BIFF8 → xls binário real
        if header[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
            return "xls_biff"
    except Exception:
        pass

    # Verificar texto (HTML/XML/CSV)
    for enc in ["utf-8", "latin-1", "cp1252"]:
        try:
            with open(caminho, "r", encoding=enc, errors="ignore") as f:
                amostra = f.read(500).strip().lower()
            if amostra.startswith("<!doctype") or "<html" in amostra[:200]:
                return "html"
            if amostra.startswith("<?xml") or "<workbook" in amostra[:200]:
                return "xml"
            if ";" in amostra[:200] or "," in amostra[:200]:
                return "csv"
            break
        except Exception:
            continue

    return "desconhecido"


def ler_xls_html(caminho: Path) -> pd.DataFrame:
    """
    Lê arquivo XLS que na verdade é HTML (exportação típica do Civil 3D / AutoCAD).
    Usa pandas.read_html e tenta múltiplos encodings.
    """
    encodings = ["latin-1", "cp1252", "utf-8", "iso-8859-1"]
    for enc in encodings:
        try:
            tabelas = pd.read_html(caminho, encoding=enc, decimal=",", thousands=".")
            if tabelas:
                # Pegar a tabela com mais colunas (geralmente a principal)
                df = max(tabelas, key=lambda t: len(t.columns))
                df = df.astype(str)
                log.info(f"  XLS-HTML lido com encoding '{enc}': {len(df)} linhas, {len(df.columns)} colunas")
                return df
        except Exception as e:
            log.warning(f"  read_html encoding '{enc}' falhou: {e}")
    raise RuntimeError("Falha ao ler arquivo XLS no formato HTML.")


def ler_xls_xml(caminho: Path) -> pd.DataFrame:
    """
    Lê arquivo XLS que na verdade é SpreadsheetML/XML (outro formato comum de exportação).
    """
    try:
        df = pd.read_excel(caminho, engine="openpyxl", dtype=str)
        return df
    except Exception:
        pass
    # Tentar como XML puro via lxml
    try:
        import xml.etree.ElementTree as ET
        tree = ET.parse(caminho)
        root = tree.getroot()
        # Namespaces comuns do SpreadsheetML
        ns = {"ss": "urn:schemas-microsoft-com:office:spreadsheet"}
        rows = []
        for ws in root.findall(".//ss:Worksheet", ns):
            for row in ws.findall(".//ss:Row", ns):
                cells = [c.findtext("ss:Data", default="", namespaces=ns) for c in row.findall("ss:Cell", ns)]
                rows.append(cells)
        if rows:
            df = pd.DataFrame(rows[1:], columns=rows[0])
            return df.astype(str)
    except Exception as e:
        log.warning(f"  Tentativa XML puro falhou: {e}")
    raise RuntimeError("Falha ao ler arquivo XLS no formato XML.")


def ler_rede(caminho: Path) -> pd.DataFrame:
    """
    Lê o arquivo XLS/XLSX exportado do Civil 3D / ProSaneamento.
    Detecta automaticamente o formato real (XLSX, XLS binário, HTML, XML, CSV)
    e usa a estratégia de leitura adequada.
    Retorna DataFrame bruto com todas as colunas originais.
    """
    formato = detectar_formato_xls(caminho)
    log.info(f"  Formato detectado: {formato.upper()}")

    # ── XLSX (ZIP real) ──────────────────────────────────────────
    if formato == "xlsx_zip":
        try:
            df = pd.read_excel(caminho, engine="openpyxl", dtype=str)
            log.info(f"  Rede lida (openpyxl): {len(df)} linhas, {len(df.columns)} colunas")
            log.info(f"  Colunas: {list(df.columns)}")
            return df
        except Exception as e:
            log.warning(f"  openpyxl falhou: {e}")

    # ── XLS binário BIFF8 ────────────────────────────────────────
    if formato == "xls_biff":
        try:
            import xlrd  # noqa: F401
            df = pd.read_excel(caminho, engine="xlrd", dtype=str)
            log.info(f"  Rede lida (xlrd): {len(df)} linhas, {len(df.columns)} colunas")
            log.info(f"  Colunas: {list(df.columns)}")
            return df
        except ImportError:
            log.warning("  xlrd não instalado. Instale com: pip install xlrd>=2.0.1")
        except Exception as e:
            log.warning(f"  xlrd falhou: {e}")

    # ── HTML (exportação Civil 3D / ProSaneamento) ────────────────
    if formato in ("html", "desconhecido"):
        log.info("  Tentando leitura como HTML (formato típico Civil 3D)...")
        try:
            return ler_xls_html(caminho)
        except Exception as e:
            log.warning(f"  Leitura HTML falhou: {e}")

    # ── XML SpreadsheetML ─────────────────────────────────────────
    if formato == "xml":
        log.info("  Tentando leitura como XML SpreadsheetML...")
        try:
            return ler_xls_xml(caminho)
        except Exception as e:
            log.warning(f"  Leitura XML falhou: {e}")

    # ── CSV (último recurso) ──────────────────────────────────────
    if formato == "csv":
        log.info("  Tentando leitura como CSV...")
        for sep in [";", ",", "\t"]:
            for enc in ["latin-1", "cp1252", "utf-8"]:
                try:
                    df = pd.read_csv(caminho, sep=sep, encoding=enc, dtype=str, decimal=",")
                    if len(df.columns) > 3:
                        log.info(f"  Lido como CSV (sep='{sep}', enc='{enc}'): {len(df)} linhas")
                        return df
                except Exception:
                    continue

    # ── Força bruta: tenta tudo ───────────────────────────────────
    log.warning("  Tentativa força bruta com todos os engines...")
    for eng in ["openpyxl", "xlrd"]:
        try:
            df = pd.read_excel(caminho, engine=eng, dtype=str)
            log.info(f"  Lido com engine '{eng}': {len(df)} linhas")
            log.info(f"  Colunas: {list(df.columns)}")
            return df
        except Exception as e:
            log.warning(f"  Engine '{eng}': {e}")

    raise RuntimeError(
        f"Não foi possível ler {caminho.name}.\n"
        "  Sugestões:\n"
        "  1. Abra o arquivo no Excel e salve como .xlsx\n"
        "  2. Salve como CSV separado por ponto-e-vírgula\n"
        "  3. Renomeie para .xlsx se for formato novo do Excel"
    )


def localizar_coluna(df: pd.DataFrame, candidatos: list) -> str | None:
    """
    Localiza o nome real de uma coluna testando uma lista de nomes candidatos
    (case-insensitive, ignorando espaços extras).
    Retorna o nome exato encontrado no DataFrame, ou None.
    """
    colunas_norm = {c.strip().lower(): c for c in df.columns}
    for cand in candidatos:
        chave = cand.strip().lower()
        if chave in colunas_norm:
            return colunas_norm[chave]
    return None


def mapear_colunas(df: pd.DataFrame) -> dict:
    """
    Mapeia nomes canônicos → nomes reais das colunas no DataFrame da rede.
    Usa listas de candidatos para tolerar variações de exportação.
    """
    mapa_candidatos = {
        "Montante":           ["montante", "pv montante", "pv_montante", "nome montante"],
        "Jusante":            ["jusante",  "pv jusante",  "pv_jusante",  "nome jusante"],
        "Extensão":           ["extensão", "extensao", "comprimento", "ext", "ext.", "length"],
        "Diâmetro":           ["diâmetro", "diametro", "diam", "diam.", "dn", "diâm"],
        "Cota_Ter_Montante":  ["cota ter. montante", "cota terr. montante", "cota terreno montante",
                               "cota_ter_montante", "cota ter montante"],
        "Cota_Ter_Jusante":   ["cota ter. jusante",  "cota terr. jusante",  "cota terreno jusante",
                               "cota_ter_jusante",  "cota ter jusante"],
        "Cota_Col_Montante":  ["cota colet. montante", "cota coletor montante", "cota_col_montante",
                               "cota colet montante", "cota col. montante"],
        "Cota_Col_Jusante":   ["cota colet. jusante",  "cota coletor jusante",  "cota_col_jusante",
                               "cota colet jusante",  "cota col. jusante"],
        "Prof_Montante":      ["prof.colet. montante", "prof. montante", "profundidade montante",
                               "prof montante", "prof_montante", "prof.colet.montante"],
        "Prof_Jusante":       ["prof.colet. jusante",  "prof. jusante",  "profundidade jusante",
                               "prof jusante",  "prof_jusante",  "prof.colet.jusante"],
    }

    mapa_real = {}
    ausentes = []
    for canonico, candidatos in mapa_candidatos.items():
        col_real = localizar_coluna(df, candidatos)
        if col_real:
            mapa_real[canonico] = col_real
        else:
            ausentes.append(canonico)

    if ausentes:
        log.warning(f"  Colunas NÃO encontradas no arquivo XLS: {ausentes}")
        log.warning("  Verifique os nomes reais no arquivo e ajuste os candidatos se necessário.")
    else:
        log.info("  Todas as colunas obrigatórias foram localizadas com sucesso.")

    return mapa_real


def converter_float(serie: pd.Series) -> pd.Series:
    """Converte série de strings para float, trocando ',' por '.' antes."""
    return (
        serie
        .astype(str)
        .str.replace(",", ".", regex=False)
        .str.strip()
        .replace("nan", pd.NA)
        .astype(float, errors="ignore")
    )


# =============================================================================
# FLUXO PRINCIPAL
# =============================================================================

def main():
    log.info("=" * 60)
    log.info("  SABESP – Processamento de Rede de Esgoto Sanitário")
    log.info("=" * 60)

    # ── 0. Criar pastas ──────────────────────────────────────────
    log.info("\n[1/6] Criando estrutura de pastas...")
    criar_diretorios()

    # ── 1. Verificar arquivos de entrada ────────────────────────
    log.info("\n[2/6] Verificando arquivos de entrada...")
    for arq in [ARQ_COORDENADAS, ARQ_REDE]:
        if not arq.exists():
            log.error(f"  ARQUIVO NÃO ENCONTRADO: {arq}")
            log.error("  Coloque os arquivos na pasta 01_ENTRADA e tente novamente.")
            sys.exit(1)
        log.info(f"  OK: {arq.name}")

    # ── 2. Ler coordenadas ──────────────────────────────────────
    log.info("\n[3/6] Lendo Coordenadas.csv...")
    df_coord = ler_coordenadas(ARQ_COORDENADAS)

    # ── 3. Ler rede ─────────────────────────────────────────────
    log.info("\n[4/6] Lendo rede_saneamento_base.xls...")
    df_rede_raw = ler_rede(ARQ_REDE)

    # Mapear colunas pelo nome real
    mapa = mapear_colunas(df_rede_raw)

    # Renomear colunas para nomes canônicos
    df_rede = df_rede_raw.rename(columns={v: k for k, v in mapa.items()})

    # Padronizar nomes de PV na coluna Montante
    if "Montante" in df_rede.columns:
        df_rede["Montante_PADR"] = df_rede["Montante"].apply(padronizar_nome_pv)
    else:
        log.error("  Coluna 'Montante' não encontrada. Encerrando.")
        sys.exit(1)

    # ── 4. Unir dados ────────────────────────────────────────────
    log.info("\n[5/6] Unindo dados por nome do PV (Montante)...")

    df_merged = pd.merge(
        df_rede,
        df_coord[["X", "Y", "NOME_PV", "NOME_PV_PADR"]],
        left_on="Montante_PADR",
        right_on="NOME_PV_PADR",
        how="left"
    )

    # Diagnóstico de cobertura
    total_trechos   = len(df_merged)
    com_coordenadas = df_merged["X"].notna().sum()
    sem_coordenadas = total_trechos - com_coordenadas

    log.info(f"  Total de trechos no XLS  : {total_trechos}")
    log.info(f"  Trechos COM coordenadas  : {com_coordenadas}")
    log.info(f"  Trechos SEM coordenadas  : {sem_coordenadas}")

    if sem_coordenadas > 0:
        pvs_sem = df_merged[df_merged["X"].isna()]["Montante"].unique()
        log.warning(f"  PVs sem coordenadas ({len(pvs_sem)} únicos):")
        for pv in pvs_sem:
            log.warning(f"    → '{pv}'")

    # ── 5. Calcular campos derivados ─────────────────────────────
    log.info("\n[6/6] Calculando profundidades e volumes de escavação...")

    # Converte colunas numéricas
    for col in ["Cota_Ter_Montante", "Cota_Ter_Jusante",
                "Cota_Col_Montante", "Cota_Col_Jusante",
                "Prof_Montante", "Prof_Jusante", "Extensão", "Diâmetro"]:
        if col in df_merged.columns:
            df_merged[col] = converter_float(df_merged[col])

    # Profundidades calculadas a partir das cotas
    if {"Cota_Ter_Montante", "Cota_Col_Montante"}.issubset(df_merged.columns):
        df_merged["PROF_CALC_M"] = (
            df_merged["Cota_Ter_Montante"] - df_merged["Cota_Col_Montante"]
        ).round(3)
    else:
        df_merged["PROF_CALC_M"] = pd.NA
        log.warning("  Colunas de cota montante ausentes – PROF_CALC_M definido como NaN.")

    if {"Cota_Ter_Jusante", "Cota_Col_Jusante"}.issubset(df_merged.columns):
        df_merged["PROF_CALC_J"] = (
            df_merged["Cota_Ter_Jusante"] - df_merged["Cota_Col_Jusante"]
        ).round(3)
    else:
        df_merged["PROF_CALC_J"] = pd.NA
        log.warning("  Colunas de cota jusante ausentes – PROF_CALC_J definido como NaN.")

    # Profundidade média e volume de escavação
    # VOL_EXC_M3 = Extensão × largura_vala(0,80m) × PROF_MEDIA
    df_merged["PROF_MEDIA"]   = ((df_merged["PROF_CALC_M"] + df_merged["PROF_CALC_J"]) / 2).round(3)
    df_merged["VOL_EXC_M3"]   = (df_merged["Extensão"] * 0.80 * df_merged["PROF_MEDIA"]).round(3)

    # Estatísticas finais
    vol_total = df_merged["VOL_EXC_M3"].sum()
    log.info(f"  Volume total de escavação : {vol_total:,.3f} m³")

    # ── 6. Exportar CSV ──────────────────────────────────────────
    log.info(f"\n  Exportando CSV → {ARQ_SAIDA_CSV}")

    # Selecionar e ordenar colunas do CSV final
    colunas_saida = []
    for col in [
        "Montante", "Jusante",
        "NOME_PV", "X", "Y",
        "Cota_Ter_Montante", "Cota_Col_Montante", "Prof_Montante", "PROF_CALC_M",
        "Cota_Ter_Jusante",  "Cota_Col_Jusante",  "Prof_Jusante",  "PROF_CALC_J",
        "Extensão", "Diâmetro",
        "PROF_MEDIA", "VOL_EXC_M3"
    ]:
        if col in df_merged.columns:
            colunas_saida.append(col)

    df_saida = df_merged[colunas_saida].copy()

    # Formatar coordenadas com 3 casas decimais
    for col in ["X", "Y"]:
        if col in df_saida.columns:
            df_saida[col] = df_saida[col].map(lambda v: f"{v:.3f}".replace(".", ",") if pd.notna(v) else "")

    df_saida.to_csv(
        ARQ_SAIDA_CSV,
        sep=";",
        decimal=",",
        encoding="cp1252",
        index=False,
        float_format="%.3f"
    )

    log.info("  CSV exportado com sucesso!")
    log.info(f"  → Abra no Excel com duplo-clique: {ARQ_SAIDA_CSV}")

    # ── 7. Gerar script Global Mapper ───────────────────────────
    gerar_script_global_mapper(ARQ_SAIDA_CSV, ARQ_SAIDA_GMS)

    log.info("\n" + "=" * 60)
    log.info("  CONCLUÍDO COM SUCESSO!")
    log.info("=" * 60)


# =============================================================================
# GERAÇÃO DO SCRIPT GLOBAL MAPPER
# =============================================================================

def gerar_script_global_mapper(csv_path: Path, gms_path: Path):
    """
    Gera um script .gms para o Global Mapper que:
    1. Importa o CSV consolidado como pontos (PVs)
    2. Exporta Shapefile e DXF com atributos
    """
    log.info(f"\n  Gerando script Global Mapper → {gms_path}")

    conteudo = f"""// =============================================================
// Script Global Mapper – Importação de PVs SABESP
// Gerado automaticamente por unir_dados_saneamento.py
// Projeção: UTM SIRGAS2000 zona 23S (EPSG:31983)
// =============================================================

// ── Definir projeção de trabalho ─────────────────────────────
SET_PROJ PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES

// ── Importar CSV com coordenadas e atributos ─────────────────
IMPORT FILENAME="{csv_path.as_posix()}"
       TYPE=ASCII
       DELIMITER=";"
       DECIMAL_SEP=","
       COORD_X_COL="X"
       COORD_Y_COL="Y"
       IMPORT_TYPE=POINT
       LABEL_COL="Montante"
       ENCODING="cp1252"

// ── Configurar estilo dos pontos ──────────────────────────────
EDIT_VECTOR LAYER_DESC="PVs Saneamento"
            POINT_SYMBOL=CIRCLE
            POINT_SIZE=8
            POINT_COLOR=RGB(0,0,255)
            LABEL_ATTR="Montante"

// ── Exportar como Shapefile ───────────────────────────────────
EXPORT_VECTOR FILENAME="{(csv_path.parent / 'pvs_saneamento.shp').as_posix()}"
              TYPE=SHAPEFILE
              SHAPE_TYPE=POINT
              ENCODING="UTF-8"

// ── Exportar como DXF ────────────────────────────────────────
EXPORT_VECTOR FILENAME="{(csv_path.parent / 'pvs_saneamento.dxf').as_posix()}"
              TYPE=DXF
              ENCODING="UTF-8"

// ── Zoom para a extensão dos dados ───────────────────────────
ZOOM_TO_LAYER

// FIM DO SCRIPT
"""

    gms_path.parent.mkdir(parents=True, exist_ok=True)
    gms_path.write_text(conteudo, encoding="utf-8")
    log.info("  Script Global Mapper gerado com sucesso!")


# =============================================================================
# ENTRY POINT
# =============================================================================

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        log.info("\nProcessamento interrompido pelo usuário.")
        sys.exit(0)
    except Exception as exc:
        log.error(f"\nERRO INESPERADO: {exc}", exc_info=True)
        sys.exit(1)
