# processar_sabesp.py — VERSAO FINAL — substitui todos os scripts anteriores
# Resolve: XLS com celulas mescladas (139 colunas Unnamed) do Civil 3D
import pandas as pd, numpy as np, re, logging, sys
from pathlib import Path

BASE    = Path("C:/PROJETOS/SABESP")
COORD   = BASE / "01_ENTRADA/Coordenadas.csv"
REDE    = BASE / "01_ENTRADA/rede_saneamento_base.xls"   # ou .csv
SAIDA   = BASE / "03_SAIDAS/tabela_saneamento_final.csv"
GMS     = BASE / "02_SCRIPTS/importar_pvs.gms"

logging.basicConfig(level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)])
log = logging.getLogger(__name__)

MAPA = [
    ("Montante",    ["montante"]),
    ("Jusante",     ["jusante"]),
    ("Trecho_Num",  ["número","numero","trecho"]),
    ("Extensao",    ["extensão","extensao","comprimento"]),
    ("Diametro",    ["diâmetro","diametro","dn"]),
    ("Declividade", ["declividade"]),
    ("Cota_Ter_M",  ["cota ter. montante","cota terr. montante","cota terreno montante"]),
    ("Cota_Ter_J",  ["cota ter. jusante","cota terr. jusante","cota terreno jusante"]),
    ("Cota_Col_M",  ["cota colet. montante","cota coletor montante"]),
    ("Cota_Col_J",  ["cota colet. jusante","cota coletor jusante"]),
    ("Prof_Col_M",  ["prof.colet. montante","prof. montante","prof montante","prof colet montante"]),
    ("Prof_Col_J",  ["prof.colet. jusante","prof. jusante","prof jusante","prof colet jusante"]),
]

def norm(s):
    return re.sub(r"\s+"," ", str(s).strip().lower()) if s and str(s)!="nan" else ""

def cabecalho_composto(h1, h2):
    out = []
    for a, b in zip(h1, h2):
        a = norm(a); b = norm(b)
        if not b or b=="0" or b==a: out.append(a)
        else: out.append(f"{a} {b}".strip())
    return out

def mapear(cols):
    nc = [norm(c) for c in cols]
    m = {}
    for can, vars in MAPA:
        for v in vars:
            vn = norm(v)
            for i, c in enumerate(nc):
                if vn in c or c in vn:
                    if can not in m: m[can] = i
    return m

def ler_coord(p):
    for enc in ["latin-1","cp1252","utf-8"]:
        try:
            df = pd.read_csv(p, sep=";", encoding=enc, header=None,
                             names=["X","Y","NOME_PV"], dtype=str)
            df["X"] = pd.to_numeric(df["X"].str.replace(",","."), errors="coerce")
            df["Y"] = pd.to_numeric(df["Y"].str.replace(",","."), errors="coerce")
            bid, ids = 0, []
            for _, r in df.iterrows():
                if pd.isna(r["X"]): bid += 1
                ids.append(bid)
            df["BACIA_ID"] = ids
            df["NP"] = df["NOME_PV"].fillna("").astype(str).str.upper().str.strip().str.replace(r"\s+"," ",regex=True)
            v = df.dropna(subset=["X","Y"]).copy()
            log.info(f"  {len(v)} coords | {bid} bacias")
            return v
        except Exception as e:
            log.warning(f"  coord enc {enc}: {e}")
    raise RuntimeError("Falha ao ler coordenadas")

def ler_rede(p):
    ext = Path(p).suffix.lower()

    # ── CSV ──────────────────────────────────────────────────────
    if ext == ".csv":
        for enc in ["latin-1","cp1252","utf-8"]:
            try:
                raw = pd.read_csv(p, sep=";", encoding=enc, header=None, dtype=str)
                return _parse_raw(raw, str(p))
            except Exception as e:
                log.warning(f"  csv enc {enc}: {e}")
        raise RuntimeError("Falha ao ler CSV da rede")

    # ── XLS/XLSX ──────────────────────────────────────────────────
    with open(p,"rb") as f: magic = f.read(8)

    if magic[:4] == b"PK\x03\x04":
        engine = "openpyxl"
    elif magic[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        engine = "xlrd"
    else:
        # HTML-XLS (Civil 3D) ─────────────────────────────────────
        log.info("  HTML-XLS detectado")
        for enc in ["latin-1","cp1252","utf-8"]:
            try:
                tabs = pd.read_html(p, encoding=enc, decimal=",", thousands=".")
                raw = max(tabs, key=lambda t: len(t.columns)).astype(str).replace("nan","")
                raw.columns = range(len(raw.columns))
                raw = raw.reset_index(drop=True)
                return _parse_raw(raw, str(p))
            except Exception as e:
                log.warning(f"  html enc {enc}: {e}")
        raise RuntimeError(
            "Não consegui ler o XLS.\n"
            "SOLUCAO: Abra no Excel → Arquivo → Salvar como → CSV (separado por ponto-e-virgula)\n"
            "Salve como rede_saneamento_base.csv e mude a linha REDE no script para .csv"
        )

    # XLS/XLSX binario ─────────────────────────────────────────────
    try:
        raw = pd.read_excel(p, engine=engine, header=None, dtype=str)
        log.info(f"  XLS lido raw: {raw.shape}")
        return _parse_raw(raw, str(p))
    except ImportError:
        raise RuntimeError(
            "xlrd nao instalado.\n"
            "Execute: python -m pip install xlrd>=2.0.1\n"
            "OU converta o XLS para CSV no Excel."
        )

def _parse_raw(raw, nome):
    """Localiza cabecalho real (linha com 'montante') e extrai dados."""
    # Procurar linha que contem exatamente "montante" como celula
    lm = None
    for i in range(min(20, len(raw))):
        vals = [norm(v) for v in raw.iloc[i]]
        if "montante" in vals:
            lm = i; break
        if any("acessório" in v or "acessorio" in v for v in vals):
            if i+1 < len(raw) and "montante" in [norm(v) for v in raw.iloc[i+1]]:
                lm = i+1; break

    if lm is None:
        log.error(f"  'Montante' nao encontrado nas primeiras 20 linhas de {nome}")
        log.error("  Primeiras 5 linhas para diagnostico:")
        for i in range(min(5,len(raw))):
            log.error(f"    [{i}]: {list(raw.iloc[i,:8])}")
        raise RuntimeError("Estrutura do arquivo nao reconhecida")

    log.info(f"  Cabecalho na linha {lm}")

    # Construir cabecalho composto
    h1 = list(raw.iloc[lm-1]) if lm > 0 else list(raw.iloc[lm])
    h2 = list(raw.iloc[lm])
    cols = cabecalho_composto(h1, h2)
    log.info(f"  Colunas: {cols[:14]}")

    # Mapear indices canonicos
    m = mapear(cols)
    ausentes = [c for c,_ in MAPA if c not in m]
    if ausentes: log.warning(f"  Nao mapeadas: {ausentes}")
    else: log.info("  Todas as colunas mapeadas OK")

    # Extrair dados
    dados = raw.iloc[lm+1:].reset_index(drop=True)
    dados.columns = range(len(dados.columns))

    df = pd.DataFrame()
    for can, idx in m.items():
        if idx < len(dados.columns):
            df[can] = dados[idx].values

    # Converter numericos
    for c in df.columns:
        if c not in ("Montante","Jusante","Trecho_Num"):
            df[c] = pd.to_numeric(df[c].astype(str).str.replace(",","."), errors="coerce")

    # Limpar linhas vazias
    df = df[
        df["Montante"].notna() &
        (df["Montante"].astype(str).str.strip() != "") &
        (~df["Montante"].astype(str).str.strip().str.lower().isin(["nan","none",""]))
    ].reset_index(drop=True)

    log.info(f"  {len(df)} trechos limpos")
    return df

# ── MAIN ───────────────────────────────────────────────────────────────────────
def main():
    log.info("="*60)
    log.info("  SABESP – Rede de Esgoto Sanitario")
    log.info("="*60)

    for d in [BASE/"01_ENTRADA", BASE/"02_SCRIPTS", BASE/"03_SAIDAS"]:
        d.mkdir(parents=True, exist_ok=True)

    for arq in [COORD, REDE]:
        if not Path(arq).exists():
            log.error(f"NAO ENCONTRADO: {arq}"); sys.exit(1)
        log.info(f"  OK: {Path(arq).name}  ({Path(arq).stat().st_size/1024:.0f} KB)")

    log.info("\n[1/4] Lendo coordenadas...")
    coord = ler_coord(COORD)

    log.info("\n[2/4] Lendo rede...")
    df = ler_rede(REDE)
    df["NP"] = df["Montante"].fillna("").astype(str).str.upper().str.strip().str.replace(r"\s+"," ",regex=True)

    # Deduplicar coords
    cu = coord.drop_duplicates(["NP","X","Y"]).drop_duplicates("NP", keep="first")
    nd = len(coord.drop_duplicates(["NP","X","Y"])) - len(cu)
    if nd > 0: log.warning(f"  {nd} PVs em multiplas bacias → usando 1a ocorrencia")

    log.info("\n[3/4] Merge...")
    mg = pd.merge(df, cu[["X","Y","NOME_PV","NP","BACIA_ID"]], on="NP", how="left")

    mg["PROF_CALC_M"] = (mg["Cota_Ter_M"] - mg["Cota_Col_M"]).round(3)
    mg["PROF_CALC_J"] = (mg["Cota_Ter_J"] - mg["Cota_Col_J"]).round(3)
    mg["PROF_MEDIA"]  = ((mg["PROF_CALC_M"] + mg["PROF_CALC_J"])/2).round(3)
    mg["VOL_EXC_M3"]  = (mg["Extensao"] * 0.80 * mg["PROF_MEDIA"]).round(3)

    log.info(f"\n[4/4] Exportando → {SAIDA}")
    cols = ["Montante","Jusante","Trecho_Num","X","Y","BACIA_ID",
            "Extensao","Diametro","Declividade",
            "Cota_Ter_M","Cota_Col_M","Prof_Col_M","PROF_CALC_M",
            "Cota_Ter_J","Cota_Col_J","Prof_Col_J","PROF_CALC_J",
            "PROF_MEDIA","VOL_EXC_M3"]
    renome = {"Trecho_Num":"Trecho","BACIA_ID":"ID_Bacia","Extensao":"Extensao_m",
              "Diametro":"Diametro_mm","Cota_Ter_M":"Cota_Ter_M","Cota_Col_M":"Cota_Col_M",
              "Prof_Col_M":"Prof_Col_M","Cota_Ter_J":"Cota_Ter_J",
              "Cota_Col_J":"Cota_Col_J","Prof_Col_J":"Prof_Col_J"}

    s = mg[[c for c in cols if c in mg.columns]].rename(columns=renome)
    s.to_csv(SAIDA, sep=";", decimal=",", encoding="cp1252", index=False, float_format="%.3f")

    com = s["X"].notna().sum() if "X" in s.columns else 0
    log.info("\n"+"="*60)
    log.info(f"  Trechos exportados   : {len(s)}")
    log.info(f"  Com coordenadas      : {com}")
    log.info(f"  Sem coordenadas      : {len(s)-com}")
    if "Extensao_m" in s.columns:
        log.info(f"  Extensao total       : {s['Extensao_m'].sum():,.1f} m")
    if "VOL_EXC_M3" in s.columns:
        log.info(f"  Vol. escavacao total : {s['VOL_EXC_M3'].sum():,.1f} m3")
    log.info(f"  Salvo em             : {SAIDA}")
    log.info("="*60)

    pvs_sem = s[s["X"].isna()]["Montante"].dropna().unique() if "X" in s.columns else []
    if len(pvs_sem):
        log.warning(f"\n  PVs sem coord ({len(pvs_sem)}):")
        for p in sorted(pvs_sem, key=str): log.warning(f"    → {p}")

    Path(GMS).write_text(
        f'SET_PROJ PROJ_NAME="UTM" DATUM="SIRGAS2000" ZONE=23 SOUTH=YES\n'
        f'IMPORT FILENAME="{Path(SAIDA).as_posix()}" TYPE=ASCII DELIMITER=";"\n'
        f'       DECIMAL_SEP="," COORD_X_COL="X" COORD_Y_COL="Y"\n'
        f'       IMPORT_TYPE=POINT LABEL_COL="Montante" ENCODING="cp1252"\n'
        f'EXPORT_VECTOR FILENAME="{(BASE/"03_SAIDAS/pvs_saneamento.shp").as_posix()}"\n'
        f'              TYPE=SHAPEFILE SHAPE_TYPE=POINT\n'
        f'EXPORT_VECTOR FILENAME="{(BASE/"03_SAIDAS/pvs_saneamento.dxf").as_posix()}"\n'
        f'              TYPE=DXF\nZOOM_TO_LAYER\n', encoding="utf-8")
    log.info(f"  GMS: {GMS}")

if __name__ == "__main__":
    try: main()
    except KeyboardInterrupt: pass
    except Exception as e:
        log.error(f"ERRO: {e}", exc_info=True); sys.exit(1)
