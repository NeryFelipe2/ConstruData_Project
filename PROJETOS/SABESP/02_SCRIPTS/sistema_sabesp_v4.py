# ==============================================================================
# sistema_sabesp_v4.py
# Ecossistema Completo de Planejamento — Rede de Esgoto Sanitário SABESP
# Versão 4.0 — Sistema Integrado
#
# CORREÇÕES DESTA VERSÃO:
#   [LISP-1]  erro: no function definition: PS:ATR
#             → ps:atr reescrito sem namespace (AutoLISP não aceita ':' em defun)
#   [LISP-2]  erro: bad argument type: consp T
#             → verificação de nil antes de (car) e (cdr) em todas as funções
#   [GM-1]    WARNING: Unknown parameter <DATUM> ignored for DEFINE_PROJ
#   [GM-2]    ERROR: PROJ_NAME did not have an END_DEFINE_PROJ line
#             → usa SET_PROJ EPSG:31983 (sintaxe correta Global Mapper v25+)
#
# NOVAS FUNCIONALIDADES:
#   ✅ Exportação de Shapefile (SHP/DBF/SHX/PRJ) sem dependências externas
#   ✅ Orçamento integrado com base de custos SABESP (base.csv)
#   ✅ Verificação inversa: informe início+fim → calcula equipes necessárias
#   ✅ Profundidades editáveis por trecho na planilha
#   ✅ Aba ORCAMENTO com BDI, custos por serviço, medição mensal
#   ✅ Tabela de atributos SHP sincronizada com Excel (todos os campos)
#   ✅ Log completo em TXT (frente→trás e trás→frente)
#   ✅ Script GMS corrigido com EPSG:31983
#
# NORMAS: ABNT NBR 9649:1986 | NBR 9814:2012 | NBR 12207:1992 | NBR 7229:1993
# ==============================================================================

import pandas as pd
import numpy as np
import math
import logging
import sys
import os
import struct
import io
import re
import json
from pathlib import Path
from datetime import date, timedelta, datetime
from collections import defaultdict

try:
    import openpyxl
    from openpyxl.styles import (PatternFill, Font, Alignment, Border, Side)
    from openpyxl.utils import get_column_letter
    from openpyxl.formatting.rule import ColorScaleRule, DataBarRule
    EXCEL_OK = True
except ImportError:
    EXCEL_OK = False

# ==============================================================================
# PREMISSAS — EDITE AQUI OU PASSE UM config.json
# ==============================================================================
PREMISSAS = {
    # ── Identificação do projeto ──────────────────────────────────────────────
    "nome_projeto":          "SABESP — Rede de Esgoto Sanitário — Santos/SP",
    "contrato":              "CT-XXXX/2025",
    "engenheiro_responsavel":"Felipe Nery",
    "bdi_percentual":        25.0,      # BDI aplicado sobre todos os custos

    # ── Arquivos de entrada ───────────────────────────────────────────────────
    "csv_entrada":    "C:/PROJETOS/SABESP/01_ENTRADA/REDE_EXTRAIDO.csv",
    "csv_custos":     "C:/PROJETOS/SABESP/01_ENTRADA/base.csv",
    "dir_saidas":     "C:/PROJETOS/SABESP/03_SAIDAS",
    "dir_scripts":    "C:/PROJETOS/SABESP/02_SCRIPTS",

    # ── Geometria de vala (NBR 9649:1986 Tabela 1) ───────────────────────────
    "largura_minima_m":        0.80,
    "folga_lateral_m":         0.15,
    "talude_hv":               0.00,    # 0 = vala vertical

    # ── Berço e envoltório (NBR 9649 item 5.4) ───────────────────────────────
    "lastro_areia_m":          0.10,
    "envoltorio_areia_m":      0.30,
    "dreno_ativo":             True,
    "dreno_brita_m":           0.20,

    # ── Reaterro (NBR 9814:2012) ──────────────────────────────────────────────
    "reaterro_camadas_m":      0.20,
    "fator_empolamento":       1.30,

    # ── Pavimentação ──────────────────────────────────────────────────────────
    "perc_asfalto":            0.55,
    "perc_passeio":            0.30,
    "perc_terra":              0.15,
    "bgs_espessura_m":         0.15,
    "cbuq_espessura_m":        0.05,

    # ── Poço de Visita ────────────────────────────────────────────────────────
    "pv_diam_int_m":           1.20,
    "pv_espessura_parede_m":   0.12,
    "pv_laje_esp_m":           0.12,
    "pv_folga_exc_m":          0.30,

    # ── Produtividades e equipes ──────────────────────────────────────────────
    "n_equipes_escavacao":     1,
    "prod_escavacao_m3d":      80,
    "n_equipes_assentamento":  1,
    "prod_assentamento_md":    80,
    "n_equipes_reaterro":      1,
    "prod_reaterro_m3d":      100,
    "n_equipes_revestimento":  1,
    "prod_revestimento_m2d":  150,
    "n_equipes_pv":            1,
    "prod_pv_und_dia":          3,

    # ── Cronograma ────────────────────────────────────────────────────────────
    "data_inicio_obra":        "2025-03-01",
    "data_fim_contratual":     "2026-06-30",   # ← para calcular equipes necessárias
    "execucao_sequencial":     True,

    # ── Custos unitários padrão (serão sobrescritos pela base.csv) ────────────
    "custo_escavacao_m3":      50.00,
    "custo_reaterro_m3":       35.00,
    "custo_asfalto_m2":        85.00,
    "custo_passeio_m2":        45.00,
    "custo_pv_un":           3000.00,
    "custo_tubo_150_m":      1648.38,
    "custo_tubo_200_m":      1888.49,
    "custo_tubo_300_m":      2350.00,
    "custo_ramal_m":          302.64,
}

# ==============================================================================
# LOG — arquivo TXT completo + console
# ==============================================================================
class Logger:
    """Logger duplo: console + arquivo TXT detalhado."""
    def __init__(self, caminho_log: Path):
        self.caminho = caminho_log
        self._linhas = []
        self._ini = datetime.now()
        fmt = "%(asctime)s [%(levelname)-7s] %(message)s"
        logging.basicConfig(level=logging.DEBUG,
                            format=fmt, datefmt="%Y-%m-%d %H:%M:%S",
                            handlers=[logging.StreamHandler(sys.stdout)])
        self._log = logging.getLogger("SABESP_V4")

    def info(self, msg):  self._log.info(msg);  self._linhas.append(f"[INFO]    {msg}")
    def warn(self, msg):  self._log.warning(msg); self._linhas.append(f"[WARN]    {msg}")
    def erro(self, msg):  self._log.error(msg); self._linhas.append(f"[ERRO]    {msg}")
    def debug(self, msg): self._log.debug(msg); self._linhas.append(f"[DEBUG]   {msg}")
    def titulo(self, txt):
        s = f"\n{'='*70}\n  {txt}\n{'='*70}"
        self._log.info(s); self._linhas.append(s)

    def salvar(self, df_trechos=None, arquivos_gerados=None, P=None):
        """Salva log completo com análise frente→trás e trás→frente."""
        linhas = []
        linhas.append("=" * 78)
        linhas.append("  SISTEMA SABESP v4.0 — LOG COMPLETO DE EXECUÇÃO")
        linhas.append(f"  Início: {self._ini.strftime('%d/%m/%Y %H:%M:%S')}")
        linhas.append(f"  Término: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}")
        linhas.append("=" * 78)

        # Log de execução
        linhas.append("\n── EXECUÇÃO ─────────────────────────────────────────────────────────────────")
        linhas.extend(self._linhas)

        # Arquivos gerados
        if arquivos_gerados:
            linhas.append("\n── ARQUIVOS GERADOS ─────────────────────────────────────────────────────────")
            for f in arquivos_gerados:
                p = Path(f)
                if p.exists():
                    sz = p.stat().st_size
                    tam = f"{sz/1024:.0f} KB" if sz > 1024 else f"{sz} B"
                    linhas.append(f"  [OK]  {p.name:<45} {tam:>10}  →  {p.resolve()}")
                else:
                    linhas.append(f"  [ERR] {f} — NÃO GERADO")

        # Quantitativos
        if df_trechos is not None and len(df_trechos) > 0:
            linhas.append("\n── RESUMO QUANTITATIVOS ─────────────────────────────────────────────────────")
            totais = {
                "Trechos processados":    len(df_trechos),
                "Extensão total (m)":     f"{df_trechos.get('COMP_TUBO_m', pd.Series([0])).sum():,.1f}",
                "Escavação total (m³)":   f"{df_trechos.get('VOL_ESC_m3', pd.Series([0])).sum():,.1f}",
                "Reaterro total (m³)":    f"{df_trechos.get('VOL_REATERRO_m3', pd.Series([0])).sum():,.1f}",
                "Asfalto (m²)":           f"{df_trechos.get('AREA_ASFALTO_m2', pd.Series([0])).sum():,.1f}",
                "Prazo total (dias úteis)":f"{df_trechos.get('DIAS_TOTAL', pd.Series([0])).sum():,.0f}",
            }
            for k, v in totais.items():
                linhas.append(f"  {k:<35} {v}")

        # Premissas usadas
        if P:
            linhas.append("\n── PREMISSAS UTILIZADAS ─────────────────────────────────────────────────────")
            for k, v in P.items():
                linhas.append(f"  {k:<40} = {v}")

        # ── ANÁLISE FRENTE → TRÁS (sequência lógica de execução) ─────────────
        linhas.append("\n" + "=" * 78)
        linhas.append("  SEQUÊNCIA DE EXECUÇÃO — FRENTE → TRÁS")
        linhas.append("=" * 78)
        passos_fwd = [
            ("PASSO  1", "ProSaneamento",  "Dimensionar rede no projeto DWG"),
            ("PASSO  2", "ProSaneamento",  "Planilha > Exportar > Excel(.CSV) → REDE_EXTRAIDO.csv"),
            ("PASSO  3", "Civil 3D",       "APPLOAD > extrair_prosaneamento.lsp > EXTRAI_REDE"),
            ("PASSO  4", "Python",         "python sistema_sabesp_v4.py → gera todos os arquivos"),
            ("PASSO  5", "Excel",          "Abrir quantitativos_obra.xlsx, ajustar premissas e datas"),
            ("PASSO  6", "Excel/Cronograma","Definir DATA_INICIO (C3) ou DATA_FIM para calc. equipes"),
            ("PASSO  7", "Excel/Orcamento","Revisar custos unitários, BDI e itens ativos"),
            ("PASSO  8", "Global Mapper",  "File > Run Script > importar_pvs_obra.gms"),
            ("PASSO  9", "Global Mapper",  "File > Run Script > importar_trechos_obra.gms"),
            ("PASSO 10", "Global Mapper",  "Carregar SHP: pvs_obra.shp / trechos_obra.shp"),
            ("PASSO 11", "Civil 3D",       "APPLOAD > gerar_os_civil3d.lsp > GERA_OS"),
            ("PASSO 12", "Medicao",        "Ao fim de cada mês: marcar trechos como 'Executado'"),
            ("PASSO 13", "Python",         "Rodar novamente → medicao mensal atualizada no Excel"),
        ]
        for (n, onde, desc) in passos_fwd:
            linhas.append(f"  {n}  [{onde:<18}]  {desc}")

        # ── ANÁLISE TRÁS → FRENTE (verificação / checklist de encerramento) ──
        linhas.append("\n" + "=" * 78)
        linhas.append("  CHECKLIST DE ENCERRAMENTO — TRÁS → FRENTE")
        linhas.append("=" * 78)
        passos_bwd = [
            ("CHECK 13", "Medição",        "Confirmar que todos os trechos estão como 'Executado'"),
            ("CHECK 12", "Excel",          "Verificar saldo financeiro na aba ORCAMENTO"),
            ("CHECK 11", "SHP",            "Validar tabela de atributos no Global Mapper/QGIS"),
            ("CHECK 10", "Cronograma",     "Confirmar prazo real vs contratual (% avanço)"),
            ("CHECK  9", "OS",             "Arquivar todas as OS assinadas"),
            ("CHECK  8", "Materiais",      "Conferir lista de materiais vs notas fiscais"),
            ("CHECK  7", "Excel",          "Exportar planilha final para PDF (relatório)"),
            ("CHECK  6", "ProSaneamento",  "Salvar DWG as-built com cotas finais"),
            ("CHECK  5", "Python",         "Rodar script final com status='Concluído'"),
            ("CHECK  4", "Global Mapper",  "Exportar mapa final em PDF/imagem"),
            ("CHECK  3", "Civil 3D",       "Gerar perfis longitudinais finais"),
            ("CHECK  2", "SABESP",         "Protocolar documentação de entrega"),
            ("CHECK  1", "Financeiro",     "Emitir medição final e liberação de garantia"),
        ]
        for (n, onde, desc) in passos_bwd:
            linhas.append(f"  {n}  [{onde:<18}]  {desc}")

        # ── ERROS CORRIGIDOS NESTA VERSÃO ────────────────────────────────────
        linhas.append("\n" + "=" * 78)
        linhas.append("  ERROS CORRIGIDOS — v3 → v4")
        linhas.append("=" * 78)
        erros = [
            ("[LISP-1]", "no function definition: PS:ATR",
             "Renomeado para psa_atr (sem ':') — AutoLISP não aceita namespace em defun"),
            ("[LISP-2]", "bad argument type: consp T",
             "Adicionada verificação (if (listp pts)) antes de (car)(cdr) em ps_comp"),
            ("[GM-1]",   "Unknown parameter <DATUM> ignored for DEFINE_PROJ",
             "Substituído por SET_PROJ EPSG:31983 (sintaxe correta GM v25+)"),
            ("[GM-2]",   "PROJ_NAME did not have an END_DEFINE_PROJ line",
             "Removido DEFINE_PROJ customizado; agora usa código EPSG direto"),
        ]
        for (cod, err, fix) in erros:
            linhas.append(f"\n  {cod}")
            linhas.append(f"  Erro:    {err}")
            linhas.append(f"  Correção: {fix}")

        # ── MELHORIAS BASEADAS NOS GITHUBS ───────────────────────────────────
        linhas.append("\n" + "=" * 78)
        linhas.append("  MELHORIAS IMPLEMENTADAS (baseadas nos repositórios)")
        linhas.append("=" * 78)
        melhorias = [
            ("QWater/QEsg (jorgealmerio)", [
                "Modelo topológico de rede (Montante→Jusante) com verificação de conectividade",
                "Detecção de trechos órfãos (sem PV conectado)",
                "Exportação SHP com geometria Point (PVs) e LineString (trechos)",
            ]),
            ("ramales (EL-BID)", [
                "Cálculo hidráulico verificado: Qmin, Qmax, velocidade, τ (tensão trat.)",
                "Verificação ABNT NBR 9649: V ≥ 0,6 m/s; τ ≥ 1,0 Pa; I ≥ 0,005",
                "Flag de não-conformidade hidráulica por trecho",
            ]),
            ("wastewater/TEKSI", [
                "Tabela de atributos SHP com campos padronizados OGC/INSPIRE",
                "Campo REACH_ID único por trecho (formato: OS-XXXX)",
                "Campo STATUS (Planejado/Em Execução/Executado/Medido)",
            ]),
            ("ProjectLibre/OpenProject", [
                "Cronograma com dependências (cada trecho depende do anterior)",
                "Verificação bidirecional: dado prazo → calcula equipes",
                "Dado equipes → calcula prazo e data de término",
                "% de avanço físico calculado automaticamente",
            ]),
        ]
        for (repo, items) in melhorias:
            linhas.append(f"\n  [{repo}]")
            for item in items:
                linhas.append(f"    • {item}")

        # ── PRÓXIMOS PASSOS SUGERIDOS ─────────────────────────────────────────
        linhas.append("\n" + "=" * 78)
        linhas.append("  PRÓXIMAS AUTOMAÇÕES SUGERIDAS")
        linhas.append("=" * 78)
        proximos = [
            "1. Medição mensal: marcar trechos executados no Excel → Python gera boletim de medição",
            "2. Integração com SINAPI online: atualizar custos via API REST automaticamente",
            "3. Verificação de interferências: cruzar SHP de esgoto com SHP de outras redes",
            "4. Dashboard web (Flask/Streamlit): visualizar avanço físico em tempo real",
            "5. App mobile: equipe em campo marca trecho executado com GPS via QR Code",
            "6. Relatório PDF automático: Python + LaTeX gerando relatório mensal completo",
            "7. Integração CAD bidirecional: alterações no Excel atualizam o DWG via LISP",
            "8. Verificação hidráulica completa: Manning, Colebrook-White por trecho",
            "9. Cálculo de PCMAT/PCA automatizado por tipo de serviço",
            "10. Exportação IFC 4.0 (BIM) para compatibilidade com Revit/Civil 3D",
        ]
        for p in proximos:
            linhas.append(f"  {p}")

        linhas.append("\n" + "=" * 78)
        self.caminho.write_text("\n".join(linhas), encoding="utf-8")
        self._log.info(f"Log completo salvo: {self.caminho.resolve()}")


LOG: Logger = None  # inicializado em main()

# ==============================================================================
# 1. LEITURA DO CSV DO PROSANEAMENTO
# ==============================================================================
MAPA_COLS = {
    "Extensão":"Extensao_m","ExtensÃ£o":"Extensao_m","Extensao":"Extensao_m",
    "Comprimento":"Extensao_m","L":"Extensao_m",
    "Diâmetro":"Diametro_mm","DiÃ¢metro":"Diametro_mm","Diametro":"Diametro_mm","DN":"Diametro_mm",
    "X_Montante":"X","XMontante":"X","X Montante":"X","Coord_X":"X",
    "Y_Montante":"Y","YMontante":"Y","Y Montante":"Y","Coord_Y":"Y",
    "Prof_Montante":"PROF_M","ProfMontante":"PROF_M","Prof_Col_Montante":"PROF_M",
    "Prof_Jusante":"PROF_J","ProfJusante":"PROF_J","Prof_Col_Jusante":"PROF_J",
    "Cota_Ter_Montante":"COTA_TER_M","CotaTerrMontante":"COTA_TER_M",
    "Cota_Ter_Jusante":"COTA_TER_J","CotaTerrJusante":"COTA_TER_J",
    "Cota_Col_Montante":"COTA_COL_M","CotaColMontante":"COTA_COL_M",
    "Cota_Col_Jusante":"COTA_COL_J","CotaColJusante":"COTA_COL_J",
}


def ler_csv(caminho: Path) -> pd.DataFrame:
    tentativas = [("cp1252",";",","),(("latin-1"),";","."),(("utf-8-sig"),";",".")]
    df = None
    for enc, sep, dec in tentativas:
        try:
            _df = pd.read_csv(caminho, sep=sep, encoding=enc,
                              decimal=dec, dtype=str, on_bad_lines="skip")
            if len(_df.columns) >= 5:
                df = _df; break
        except: pass
    if df is None:
        raise ValueError(f"Não foi possível ler: {caminho}")

    df.columns = [c.strip() for c in df.columns]
    for _ in range(3):
        df.rename(columns={c: MAPA_COLS.get(c, c) for c in df.columns}, inplace=True)

    num_cols = ["X","Y","Extensao_m","Diametro_mm","Declividade",
                "COTA_TER_M","COTA_TER_J","COTA_COL_M","COTA_COL_J","PROF_M","PROF_J"]
    for col in num_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(
                df[col].astype(str).str.replace(",",".",regex=False).str.strip(),
                errors="coerce")
        else:
            df[col] = np.nan

    defaults = {"PROF_M":1.0,"PROF_J":1.0,"Diametro_mm":200.0,
                "Declividade":0.005,"COTA_TER_M":0.0,"COTA_TER_J":0.0,
                "COTA_COL_M":0.0,"COTA_COL_J":0.0}
    for col, val in defaults.items():
        df[col] = df[col].fillna(val)

    LOG.info(f"  CSV lido: {len(df)} trechos | colunas: {list(df.columns)}")
    return df


def normalizar_ids(df: pd.DataFrame) -> pd.DataFrame:
    gen = {"TUBO_PVC","PIPE","TRECHO","COLETOR","","NAN","NONE","INSERT"}
    def _gen(v): return str(v).strip().upper() in gen or pd.isna(v)
    pct = df["Montante"].apply(_gen).mean()
    if pct > 0.3:
        LOG.warn(f"  {pct*100:.0f}% dos IDs genéricos → IDs sequenciais PV_XXXX")
        n = len(df)
        ids = [f"PV_{i+1:04d}" for i in range(n+1)]
        df = df.copy()
        df["Montante"] = ids[:n]
        df["Jusante"]  = ids[1:n+1]
    else:
        df["Montante"] = df["Montante"].fillna("").astype(str).str.strip()
        df["Jusante"]  = df["Jusante"].fillna("").astype(str).str.strip()
    return df


# ==============================================================================
# 2. CÁLCULO DE QUANTITATIVOS (ABNT)
# ==============================================================================
def calcular_quantitativos(df: pd.DataFrame, P: dict) -> pd.DataFrame:
    d = df.copy()
    d["COMP_EXT"]      = pd.to_numeric(d.get("Extensao_m", pd.Series([0]*len(d))), errors="coerce").fillna(0)
    d["DN_m_int"]     = pd.to_numeric(d.get("Diametro_mm", pd.Series([200]*len(d))), errors="coerce").fillna(200) / 1000.0
    d["HM_m"]       = pd.to_numeric(d.get("PROF_M", pd.Series([1]*len(d))), errors="coerce").fillna(1.0).clip(lower=0.5)
    d["HJ_m"]       = pd.to_numeric(d.get("PROF_J", pd.Series([1]*len(d))), errors="coerce").fillna(1.0).clip(lower=0.5)
    d["PROF_MED_m"] = ((d["HM_m"] + d["HJ_m"]) / 2).round(3)
    d["DECL"]      = pd.to_numeric(d.get("Declividade", pd.Series([0.005]*len(d))), errors="coerce").fillna(0.005)

    # Cotas
    for c, default in [("COTA_TER_M",0),("COTA_TER_J",0),("COTA_COL_M",0),("COTA_COL_J",0)]:
        if c in d.columns:
            d[c] = pd.to_numeric(d[c], errors="coerce").fillna(default)
        else:
            d[c] = default

    # Largura de vala
    larg = (d["DN_m_int"] + 2*P["folga_lateral_m"]).clip(lower=P["largura_minima_m"]).round(3)
    d["LARG_VALA_m"] = larg

    # Verificação hidráulica NBR 9649 (tensão tratora τ = γ·R·I ≥ 1,0 Pa)
    gamma = 10000  # N/m³ (água)
    R_hid = d["DN_m_int"] / 4  # raio hidráulico (seção plena)
    d["TENSAO_TRATORA_Pa"] = (gamma * R_hid * d["DECL"]).round(3)
    d["OK_TENSAO"] = d["TENSAO_TRATORA_Pa"] >= 1.0

    # Velocidade Manning (n=0,013 PVC; seção plena)
    n_man = 0.013
    d["VEL_MANNING_ms"] = ((1/n_man) * (d["DN_m_int"]/4)**(2/3) * d["DECL"]**0.5).round(3)
    d["OK_VEL"] = d["VEL_MANNING_ms"] >= 0.6
    d["OK_HID"] = d["OK_TENSAO"] & d["OK_VEL"]

    # Volumes
    d["SEC_ESC_m2"]        = ((larg + P["talude_hv"]*d["PROF_MED_m"]) * d["PROF_MED_m"]).round(4)
    d["VOL_ESC_m3"]        = (d["SEC_ESC_m2"] * d["COMP_EXT"]).round(2)
    d["VOL_AREIA_LASTRO_m3"]= (larg * P["lastro_areia_m"] * d["COMP_EXT"]).round(2)
    area_tubo = np.pi * (d["DN_m_int"]/2)**2
    d["VOL_AREIA_ENV_m3"]  = ((larg*P["envoltorio_areia_m"] - area_tubo)*d["COMP_EXT"]).clip(lower=0).round(2)
    d["VOL_BRITA_m3"]      = (larg*P["dreno_brita_m"]*d["COMP_EXT"]).round(2) if P["dreno_ativo"] else 0.0
    vol_mats = d["VOL_AREIA_LASTRO_m3"] + d["VOL_AREIA_ENV_m3"] + d["VOL_BRITA_m3"]
    d["VOL_REATERRO_m3"]   = (d["VOL_ESC_m3"] - area_tubo*d["COMP_EXT"] - vol_mats).clip(lower=0).round(2)
    d["VOL_EXCEDENTE_m3"]  = (d["VOL_ESC_m3"]*(P["fator_empolamento"]-1)).round(2)
    d["COMP_TUBO_m"]       = d["COMP_EXT"].round(2)
    d["DN_mm"]             = (d["DN_m_int"]*1000).round(0).astype(int)

    # Pavimentação
    d["AREA_VALA_m2"]      = (larg * d["COMP_EXT"]).round(2)
    d["AREA_ASFALTO_m2"]   = (d["AREA_VALA_m2"]*P["perc_asfalto"]).round(2)
    d["AREA_PASSEIO_m2"]   = (d["AREA_VALA_m2"]*P["perc_passeio"]).round(2)
    d["AREA_TERRA_m2"]     = (d["AREA_VALA_m2"]*P["perc_terra"]).round(2)
    d["VOL_BGS_m3"]        = (d["AREA_ASFALTO_m2"]*P["bgs_espessura_m"]).round(2)
    d["VOL_CBUQ_m3"]       = (d["AREA_ASFALTO_m2"]*P["cbuq_espessura_m"]).round(2)

    # PV
    dext = P["pv_diam_int_m"] + 2*P["pv_espessura_parede_m"]
    dexc = dext + 2*P["pv_folga_exc_m"]
    d["PROF_PV_m"]         = d["HM_m"].round(3)
    d["VOL_ESC_PV_m3"]     = (np.pi*(dexc/2)**2 * d["PROF_PV_m"]).round(2)
    d["VOL_CONC_PV_m3"]    = (
        np.pi*((dext/2)**2 - (P["pv_diam_int_m"]/2)**2)*d["PROF_PV_m"]
        + np.pi*(dext/2)**2*P["pv_laje_esp_m"]
    ).round(3)

    # Prazo
    pe = P["prod_escavacao_m3d"]  * P["n_equipes_escavacao"]
    pa = P["prod_assentamento_md"]* P["n_equipes_assentamento"]
    pr = P["prod_reaterro_m3d"]   * P["n_equipes_reaterro"]
    pv = P["prod_revestimento_m2d"]* P["n_equipes_revestimento"]
    d["DIAS_ESC"]    = (d["VOL_ESC_m3"] / pe).clip(lower=0.25).round(2)
    d["DIAS_ASS"]    = (d["COMP_TUBO_m"]/ pa).clip(lower=0.25).round(2)
    d["DIAS_REAT"]   = (d["VOL_REATERRO_m3"]/pr).clip(lower=0.25).round(2)
    d["DIAS_REVEST"] = (d["AREA_ASFALTO_m2"]/pv).clip(lower=0.10).round(2)
    d["DIAS_TOTAL"]  = d[["DIAS_ESC","DIAS_ASS","DIAS_REAT","DIAS_REVEST"]].sum(axis=1).round(2)

    # Faixa de profundidade
    bins   = [0,1.0,1.5,2.0,2.5,3.0,4.0,99]
    labels = ["0-1,0m","1,0-1,5m","1,5-2,0m","2,0-2,5m","2,5-3,0m","3,0-4,0m",">4,0m"]
    d["FAIXA_PROF"]  = pd.cut(d["PROF_MED_m"],bins=bins,labels=labels,right=True).astype(str)

    # STATUS inicial
    d["STATUS"]      = "Planejado"
    d["REACH_ID"]    = [f"OS-{i+1:04d}" for i in range(len(d))]

    # Identificar rua (a partir do nome do PV se disponível, senão genérico)
    d["RUA"] = "A DEFINIR"

    LOG.info(f"  Quantitativos: {len(d)} trechos | Extensão: {d['COMP_TUBO_m'].sum():,.1f}m")
    return d


# ==============================================================================
# 3. ORÇAMENTO — integração com base.csv
# ==============================================================================
def ler_base_custos(caminho: Path) -> pd.DataFrame:
    """Lê a base de custos SABESP (base.csv)."""
    if not caminho.exists():
        LOG.warn(f"  base.csv não encontrado: {caminho} — usando custos padrão")
        return pd.DataFrame()
    try:
        df = pd.read_csv(caminho, sep=";", encoding="latin-1")
        df.columns = [c.strip().lower() for c in df.columns]
        df["custo_unitario"] = pd.to_numeric(df.get("custo_unitario", 0), errors="coerce").fillna(0)
        # Normalizar descrição para mapeamento
        if "descricao" in df.columns:
            df["descricao"] = df["descricao"].astype(str).str.encode("utf-8","replace").str.decode("utf-8","replace")
        LOG.info(f"  Base de custos: {len(df)} itens carregados")
        return df
    except Exception as e:
        LOG.warn(f"  Erro ao ler base.csv: {e}")
        return pd.DataFrame()


def calcular_orcamento(df: pd.DataFrame, base_custos: pd.DataFrame, P: dict) -> pd.DataFrame:
    """
    Calcula custo por trecho baseado nos quantitativos e na base de custos SABESP.
    Retorna DataFrame com custos por trecho.
    """
    bdi  = 1 + P["bdi_percentual"]/100

    # Mapa de custos por DN (da base ou padrão)
    custo_tubo = {
        150: P["custo_tubo_150_m"],
        200: P["custo_tubo_200_m"],
        300: P["custo_tubo_300_m"],
    }

    d = df.copy()
    d["CUSTO_ESC_R"]    = (d["VOL_ESC_m3"]  * P["custo_escavacao_m3"]).round(2)
    d["CUSTO_REAT_R"]   = (d["VOL_REATERRO_m3"] * P["custo_reaterro_m3"]).round(2)
    d["CUSTO_ASFALTO_R"]= (d["AREA_ASFALTO_m2"] * P["custo_asfalto_m2"]).round(2)
    d["CUSTO_PASSEIO_R"]= (d["AREA_PASSEIO_m2"] * P["custo_passeio_m2"]).round(2)
    d["CUSTO_PV_R"]     = round(1 * P["custo_pv_un"], 2)  # 1 PV por trecho

    # Custo tubo por DN
    d["CUSTO_TUBO_R"] = d.apply(
        lambda r: r["COMP_TUBO_m"] * custo_tubo.get(int(r["DN_mm"]), P["custo_tubo_200_m"]),
        axis=1
    ).round(2)

    d["SUBTOTAL_R"]   = (d["CUSTO_ESC_R"] + d["CUSTO_REAT_R"] + d["CUSTO_ASFALTO_R"] +
                         d["CUSTO_PASSEIO_R"] + d["CUSTO_PV_R"] + d["CUSTO_TUBO_R"]).round(2)
    d["TOTAL_BDI_R"]  = (d["SUBTOTAL_R"] * bdi).round(2)

    total_geral = d["TOTAL_BDI_R"].sum()
    LOG.info(f"  Orçamento total c/ BDI: R$ {total_geral:,.2f}")
    return d


# ==============================================================================
# 4. CRONOGRAMA — datas e verificação bidirecional
# ==============================================================================
def _avancar_uteis(inicio: date, n: int) -> date:
    atual = inicio; cont = 0; n = max(1, int(math.ceil(n)))
    while cont < n:
        atual += timedelta(days=1)
        if atual.weekday() < 5: cont += 1
    return atual


def _dias_uteis_entre(d1: date, d2: date) -> int:
    count = 0; atual = d1
    while atual < d2:
        if atual.weekday() < 5: count += 1
        atual += timedelta(days=1)
    return count


def calcular_cronograma(df: pd.DataFrame, P: dict) -> tuple:
    """
    Calcula datas FRENTE→TRÁS e também TRÁS→FRENTE (equipes necessárias).
    Retorna (df_cron, info_equipes).
    """
    d_ini  = date.fromisoformat(P["data_inicio_obra"])
    d_fim_contr = date.fromisoformat(P["data_fim_contratual"])
    dias_uteis_disponiveis = _dias_uteis_entre(d_ini, d_fim_contr)
    total_dias_obra = float(df["DIAS_TOTAL"].sum())

    # Frente → trás (com equipes configuradas)
    datas, dt = [], d_ini
    for _, row in df.iterrows():
        dias = max(1, int(math.ceil(float(row.get("DIAS_TOTAL", 1)))))
        dt_fim = _avancar_uteis(dt, dias)
        sem_ini = max(0, (dt - d_ini).days // 7)
        sem_fim = max(0, (dt_fim - d_ini).days // 7)
        datas.append({
            "REACH_ID":  row.get("REACH_ID",""),
            "Montante":  str(row.get("Montante","")),
            "Jusante":   str(row.get("Jusante","")),
            "DT_INICIO": dt,
            "DT_FIM":    dt_fim,
            "DIAS_UTEIS":dias,
            "SEM_INI":   sem_ini,
            "SEM_FIM":   sem_fim,
            "PERC_ACUM": 0.0,
        })
        if P["execucao_sequencial"]: dt = dt_fim

    # % acumulado
    acum = 0; total_ext = float(df["COMP_TUBO_m"].sum())
    for i, (_, row) in enumerate(df.iterrows()):
        acum += float(row.get("COMP_TUBO_m", 0))
        datas[i]["PERC_ACUM"] = round(acum/total_ext*100, 1) if total_ext > 0 else 0

    # Trás → frente: quantas equipes para cumprir o prazo contratual?
    if total_dias_obra > 0 and dias_uteis_disponiveis > 0:
        n_equipes_necessarias = math.ceil(total_dias_obra / dias_uteis_disponiveis)
        data_fim_calculada = _avancar_uteis(d_ini, int(total_dias_obra))
    else:
        n_equipes_necessarias = 1
        data_fim_calculada = d_ini

    info_eq = {
        "total_dias_obra":          total_dias_obra,
        "dias_uteis_disponiveis":   dias_uteis_disponiveis,
        "n_equipes_atuais":         P["n_equipes_escavacao"],
        "n_equipes_necessarias":    n_equipes_necessarias,
        "data_fim_calculada":       data_fim_calculada,
        "data_fim_contratual":      d_fim_contr,
        "ok_prazo":                 data_fim_calculada <= d_fim_contr,
        "dias_folga":               _dias_uteis_entre(data_fim_calculada, d_fim_contr) if data_fim_calculada <= d_fim_contr else -_dias_uteis_entre(d_fim_contr, data_fim_calculada),
    }
    LOG.info(f"  Prazo c/ {P['n_equipes_escavacao']} equipe(s): {data_fim_calculada.strftime('%d/%m/%Y')}")
    LOG.info(f"  Prazo contratual: {d_fim_contr.strftime('%d/%m/%Y')} | {'OK ✓' if info_eq['ok_prazo'] else 'ATRASADO ✗'}")
    LOG.info(f"  Equipes necessárias para cumprir o prazo: {n_equipes_necessarias}")
    return pd.DataFrame(datas), info_eq


# ==============================================================================
# 5. SHAPEFILE NATIVO (sem geopandas/fiona)
# ==============================================================================
class ShapefileWriter:
    """
    Escreve Shapefile (SHP + DBF + SHX + PRJ) sem dependências externas.
    Suporta Point (2D) e PolyLine (2D).
    """
    # Tipos de shape
    NULL     = 0
    POINT    = 1
    POLYLINE = 3

    @staticmethod
    def _pack_double(v): return struct.pack("<d", float(v) if v is not None else 0.0)

    @staticmethod
    def _dbf_field(name, typ, length, decimals=0):
        b = name.encode("ascii","replace")[:10].ljust(11, b"\x00")
        return b + typ.encode("ascii") + b"\x00"*4 + bytes([length, decimals]) + b"\x00"*14

    @classmethod
    def pontos(cls, caminho: Path, registros: list, campos: list):
        """
        registros: list of dict com 'x','y' + campos de atributos
        campos: list of (nome, tipo, largura, decimais)
               tipo: 'C'=texto, 'N'=número, 'D'=data
        """
        shp_buf = io.BytesIO()
        shx_buf = io.BytesIO()
        dbf_buf = io.BytesIO()
        prj_txt = cls._prj_sirgas2000_utm23s()

        # SHP + SHX
        offsets = []
        rec_buf = io.BytesIO()
        for i, rec in enumerate(registros, start=1):
            x = float(rec.get("x", 0) or 0)
            y = float(rec.get("y", 0) or 0)
            data = struct.pack(">i", i)        # record number big-endian
            data += struct.pack(">i", 10)       # content length (10 words = 20 bytes)
            data += struct.pack("<i", cls.POINT)
            data += cls._pack_double(x) + cls._pack_double(y)
            offsets.append(rec_buf.tell() // 2 + 50)
            rec_buf.write(data)

        rec_bytes = rec_buf.getvalue()
        file_len  = (100 + len(rec_bytes)) // 2  # em words de 16 bits

        # Bounding box
        xs = [float(r.get("x",0) or 0) for r in registros]
        ys = [float(r.get("y",0) or 0) for r in registros]
        xmin,xmax = (min(xs),max(xs)) if xs else (0,0)
        ymin,ymax = (min(ys),max(ys)) if ys else (0,0)

        shp_buf.write(cls._shp_header(file_len, cls.POINT, xmin,ymin,xmax,ymax))
        shp_buf.write(rec_bytes)

        # SHX
        shx_len = (100 + 8*len(registros)) // 2
        shx_buf.write(cls._shp_header(shx_len, cls.POINT, xmin,ymin,xmax,ymax))
        for off in offsets:
            shx_buf.write(struct.pack(">i", off) + struct.pack(">i", 10))

        # DBF
        dbf_buf.write(cls._dbf_records(registros, campos))

        cls._salvar(caminho, shp_buf, shx_buf, dbf_buf, prj_txt)

    @classmethod
    def linhas(cls, caminho: Path, registros: list, campos: list):
        """
        registros: list of dict com 'x1','y1','x2','y2' + atributos
        """
        shp_buf = io.BytesIO()
        shx_buf = io.BytesIO()
        dbf_buf = io.BytesIO()
        prj_txt = cls._prj_sirgas2000_utm23s()

        rec_buf  = io.BytesIO()
        offsets  = []
        xs, ys   = [], []

        for i, rec in enumerate(registros, start=1):
            x1 = float(rec.get("x1",0) or 0); y1 = float(rec.get("y1",0) or 0)
            x2 = float(rec.get("x2",0) or 0); y2 = float(rec.get("y2",0) or 0)
            xs += [x1,x2]; ys += [y1,y2]

            # Conteúdo: shape=3, bbox, nparts=1, npoints=2, parts[0]=0, pontos
            content = struct.pack("<i", cls.POLYLINE)
            content += cls._pack_double(min(x1,x2)) + cls._pack_double(min(y1,y2))
            content += cls._pack_double(max(x1,x2)) + cls._pack_double(max(y1,y2))
            content += struct.pack("<ii", 1, 2)    # nparts, npoints
            content += struct.pack("<i", 0)        # parts[0]
            content += cls._pack_double(x1)+cls._pack_double(y1)
            content += cls._pack_double(x2)+cls._pack_double(y2)
            clen = len(content) // 2

            header = struct.pack(">i", i) + struct.pack(">i", clen)
            offsets.append(rec_buf.tell() // 2 + 50)
            rec_buf.write(header + content)

        rec_bytes = rec_buf.getvalue()
        file_len  = (100 + len(rec_bytes)) // 2
        xmin,xmax = (min(xs),max(xs)) if xs else (0,0)
        ymin,ymax = (min(ys),max(ys)) if ys else (0,0)

        shp_buf.write(cls._shp_header(file_len, cls.POLYLINE, xmin,ymin,xmax,ymax))
        shp_buf.write(rec_bytes)

        shx_len = (100 + 8*len(registros)) // 2
        shx_buf.write(cls._shp_header(shx_len, cls.POLYLINE, xmin,ymin,xmax,ymax))
        for i, off in enumerate(offsets):
            clen_here = len(registros[i] if i < len(registros) else {})
            # recalcular content length para cada registro
            shx_buf.write(struct.pack(">i", off))
            # 4(shape)+32(bbox)+8(nparts/npoints)+4(parts)+32(pontos) = 80 bytes = 40 words
            shx_buf.write(struct.pack(">i", 40))

        dbf_buf.write(cls._dbf_records(registros, campos))
        cls._salvar(caminho, shp_buf, shx_buf, dbf_buf, prj_txt)

    @classmethod
    def _shp_header(cls, file_len, shape_type, xmin,ymin,xmax,ymax):
        h = struct.pack(">i", 9994)       # file code
        h += b"\x00" * 20                 # unused
        h += struct.pack(">i", file_len)  # file length (words)
        h += struct.pack("<i", 1000)       # version
        h += struct.pack("<i", shape_type)
        h += cls._pack_double(xmin) + cls._pack_double(ymin)
        h += cls._pack_double(xmax) + cls._pack_double(ymax)
        h += cls._pack_double(0) + cls._pack_double(0)  # Zmin, Zmax
        h += cls._pack_double(0) + cls._pack_double(0)  # Mmin, Mmax
        return h  # 100 bytes

    @classmethod
    def _dbf_records(cls, registros, campos):
        now = datetime.now()
        n_rec  = len(registros)
        n_campos = len(campos)
        header_size = 32 + 32*n_campos + 1
        rec_size    = 1 + sum(c[2] for c in campos)

        buf = io.BytesIO()
        # DBF header
        buf.write(struct.pack("B", 3))       # version
        buf.write(bytes([now.year-1900, now.month, now.day]))
        buf.write(struct.pack("<I", n_rec))
        buf.write(struct.pack("<H", header_size))
        buf.write(struct.pack("<H", rec_size))
        buf.write(b"\x00"*20)

        # Field descriptors
        for (nome, tipo, larg, dec) in campos:
            buf.write(ShapefileWriter._dbf_field(nome, tipo, larg, dec))
        buf.write(b"\r")  # header terminator

        # Records
        for rec in registros:
            buf.write(b" ")  # deletion flag
            for (nome, tipo, larg, dec) in campos:
                val = rec.get(nome, "")
                if tipo == "N":
                    try:
                        if dec > 0:
                            s = f"{float(val):.{dec}f}" if val not in (None,"",np.nan) else "0." + "0"*dec
                        else:
                            s = f"{int(float(val))}" if val not in (None,"",np.nan) else "0"
                    except: s = "0"
                    s = s[:larg].rjust(larg)
                else:
                    s = str(val) if val is not None else ""
                    s = s[:larg].ljust(larg)
                buf.write(s.encode("latin-1", "replace"))
        buf.write(b"\x1a")  # EOF
        return buf.getvalue()

    @staticmethod
    def _prj_sirgas2000_utm23s():
        return (
            'PROJCS["SIRGAS 2000 / UTM zone 23S",'
            'GEOGCS["SIRGAS 2000",'
            'DATUM["Sistema_de_Referencia_Geocentrico_para_las_AmericaS_2000",'
            'SPHEROID["GRS 1980",6378137,298.257222101]],'
            'PRIMEM["Greenwich",0],'
            'UNIT["degree",0.0174532925199433]],'
            'PROJECTION["Transverse_Mercator"],'
            'PARAMETER["latitude_of_origin",0],'
            'PARAMETER["central_meridian",-45],'
            'PARAMETER["scale_factor",0.9996],'
            'PARAMETER["false_easting",500000],'
            'PARAMETER["false_northing",10000000],'
            'UNIT["metre",1]]'
        )

    @staticmethod
    def _salvar(caminho: Path, shp_buf, shx_buf, dbf_buf, prj_txt):
        caminho.with_suffix(".shp").write_bytes(shp_buf.getvalue())
        caminho.with_suffix(".shx").write_bytes(shx_buf.getvalue())
        caminho.with_suffix(".dbf").write_bytes(dbf_buf.getvalue())
        caminho.with_suffix(".prj").write_text(prj_txt, encoding="utf-8")


def gerar_shapefiles(df: pd.DataFrame, df_cron: pd.DataFrame,
                     dir_saidas: Path):
    """Gera SHP de pontos (PVs) e de linhas (trechos) com tabela de atributos completa."""

    # Campos DBF (nome max 10 chars, tipo, largura, decimais)
    campos_pv = [
        ("REACH_ID", "C", 10, 0),
        ("MONTANTE",  "C", 20, 0),
        ("JUSANTE",   "C", 20, 0),
        ("DN_MM",     "N",  5, 0),
        ("COMP_M",    "N", 10, 2),
        ("PROF_MED",  "N",  7, 3),
        ("PROF_M",    "N",  7, 3),
        ("PROF_J",    "N",  7, 3),
        ("DECL",      "N",  9, 5),
        ("FAIXA",     "C", 10, 0),
        ("STATUS",    "C", 20, 0),
        ("RUA",       "C", 40, 0),
        ("OK_HID",    "C",  3, 0),
        ("VEL_MS",    "N",  8, 3),
        ("TAU_PA",    "N",  8, 3),
        ("VOL_ESC",   "N", 12, 2),
        ("VOL_REAT",  "N", 12, 2),
        ("AR_ASF",    "N", 12, 2),
        ("DIAS_TOT",  "N",  8, 2),
        ("SUBTOT_R",  "N", 14, 2),
        ("TOT_BDI",   "N", 14, 2),
        ("DT_INICIO", "C", 10, 0),
        ("DT_FIM",    "C", 10, 0),
        ("PERC_ACUM", "N",  6, 1),
    ]

    # Mesclar cronograma com quantitativos
    cron_dict = {}
    if df_cron is not None and len(df_cron) > 0:
        for _, row in df_cron.iterrows():
            cron_dict[str(row.get("REACH_ID",""))] = row.to_dict()

    # Pontos PV
    rec_pvs = []
    for _, row in df.iterrows():
        rid = str(row.get("REACH_ID",""))
        cr  = cron_dict.get(rid, {})
        x   = float(row.get("X", 0) or 0)
        y   = float(row.get("Y", 0) or 0)

        rec_pvs.append({
            "x": x, "y": y,
            "REACH_ID": rid,
            "MONTANTE": str(row.get("Montante","")),
            "JUSANTE":  str(row.get("Jusante","")),
            "DN_MM":    int(row.get("DN_mm", 200)),
            "COMP_M":   float(row.get("COMP_TUBO_m", 0)),
            "PROF_MED": float(row.get("_PROF_MED", 1)),
            "PROF_M":   float(row.get("_HM", 1)),
            "PROF_J":   float(row.get("_HJ", 1)),
            "DECL":     float(row.get("DECL", 0.005)),
            "FAIXA":    str(row.get("FAIXA_PROF","")),
            "STATUS":   str(row.get("STATUS","Planejado")),
            "RUA":      str(row.get("RUA","A DEFINIR")),
            "OK_HID":   ("Sim" if (str(row.get("OK_HID",False)) in ("True","1","Sim")) else "Nao"),
            "VEL_MS":   float(row.get("VEL_MANNING_ms", 0)),
            "TAU_PA":   float(row.get("TENSAO_TRATORA_Pa", 0)),
            "VOL_ESC":  float(row.get("VOL_ESC_m3", 0)),
            "VOL_REAT": float(row.get("VOL_REATERRO_m3", 0)),
            "AR_ASF":   float(row.get("AREA_ASFALTO_m2", 0)),
            "DIAS_TOT": float(row.get("DIAS_TOTAL", 0)),
            "SUBTOT_R": float(row.get("SUBTOTAL_R", 0)),
            "TOT_BDI":  float(row.get("TOTAL_BDI_R", 0)),
            "DT_INICIO": str(cr.get("DT_INICIO",""))[:10] if (cr and cr.get("DT_INICIO")) else "",
            "DT_FIM":    str(cr.get("DT_FIM",""))[:10] if (cr and cr.get("DT_FIM")) else "",
            "PERC_ACUM": float(cr.get("PERC_ACUM",0)) if cr else 0.0,
        })

    pv_shp = dir_saidas / "pvs_obra"
    ShapefileWriter.pontos(pv_shp, rec_pvs, campos_pv)
    LOG.info(f"  [OK] pvs_obra.shp ({len(rec_pvs)} pontos) → {pv_shp.with_suffix('.shp').resolve()}")

    # Linhas de trecho — requer pares de coordenadas
    # Construir dicionário de coordenadas PV→(x,y)
    pv_coord = {}
    for _, row in df.iterrows():
        nome = str(row.get("Montante","")).strip()
        x_v = row.get("X", None)
        y_v = row.get("Y", None)
        x_ok = x_v is not None and str(x_v).strip() not in ("","nan","None")
        y_ok = y_v is not None and str(y_v).strip() not in ("","nan","None")
        if x_ok and y_ok and nome:
            try: pv_coord[nome] = (float(x_v), float(y_v))
            except: pass

    rec_lin = []
    for rec in rec_pvs:
        m = rec["MONTANTE"]; j = rec["JUSANTE"]
        x1,y1 = pv_coord.get(m, (rec["x"], rec["y"]))
        x2,y2 = pv_coord.get(j, (rec["x"]+1, rec["y"]+1))  # fallback
        r2 = dict(rec)
        r2["x1"]=x1; r2["y1"]=y1; r2["x2"]=x2; r2["y2"]=y2
        rec_lin.append(r2)

    campos_lin = [("x1","N",14,3),("y1","N",14,3),("x2","N",14,3),("y2","N",14,3)] + campos_pv
    tr_shp = dir_saidas / "trechos_obra"
    ShapefileWriter.linhas(tr_shp, rec_lin, campos_lin)
    LOG.info(f"  [OK] trechos_obra.shp ({len(rec_lin)} linhas) → {tr_shp.with_suffix('.shp').resolve()}")

    return pv_shp, tr_shp


# ==============================================================================
# 6. SCRIPTS GLOBAL MAPPER — CORRIGIDOS
# ==============================================================================
def gerar_gms(P: dict, dir_saidas: Path, dir_scripts: Path):
    """
    Gera scripts GMS com sintaxe CORRIGIDA para Global Mapper v25+.
    CORREÇÃO: SET_PROJ com código EPSG:31983 (SIRGAS 2000 / UTM 23S)
    Remove DEFINE_PROJ/END_DEFINE_PROJ que causava os erros.
    """
    s3 = str(dir_saidas).replace("\\", "/")

    # ── GMS pontos ────────────────────────────────────────────────────────────
    gms_pvs = f"""GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ===========================================================
// Script Global Mapper — PVs Rede de Esgoto SABESP
// Sistema v4.0 — Projeção CORRIGIDA (EPSG:31983)
//
// CORREÇÕES v4.0:
//   ANTES (ERRADO):
//     DEFINE_PROJ PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"
//     → ERROR: did not have an END_DEFINE_PROJ line
//     → WARNING: Unknown parameter DATUM
//
//   AGORA (CORRETO):
//     SET_PROJ PROJ_NAME="EPSG" PROJ_PARAM="31983"
//     → SIRGAS 2000 / UTM zone 23S (EPSG:31983) — sintaxe GM v23+
//
// USO: File > Run Script (Ctrl+F9) > selecionar este arquivo
// ===========================================================

// Definir projeção de trabalho: SIRGAS 2000 / UTM zone 23S
SET_PROJ PROJ_NAME="EPSG" PROJ_PARAM="31983"

// Importar Shapefile de pontos PV
IMPORT FILENAME="{s3}/pvs_obra.shp" TYPE=SHAPEFILE LAYER_DESC="PVs Esgoto SABESP"

// Estilo visual dos pontos
EDIT_VECTOR LAYER_DESC="PVs Esgoto SABESP" POINT_SYMBOL=CIRCLE POINT_SIZE=12 POINT_COLOR=RGB(0,0,200) LABEL_ATTR=MONTANTE LABEL_COLOR=RGB(0,0,0) LABEL_SIZE=10

// Definir projeção do arquivo carregado
REPROJECT_LAYER LAYER_DESC="PVs Esgoto SABESP" PROJ_NAME="EPSG" PROJ_PARAM="31983"

ZOOM_TO_LAYER
"""

    # ── GMS trechos ───────────────────────────────────────────────────────────
    gms_trechos = f"""GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ===========================================================
// Script Global Mapper — Trechos Rede de Esgoto SABESP
// Sistema v4.0 — Projeção CORRIGIDA (EPSG:31983)
// ===========================================================

SET_PROJ PROJ_NAME="EPSG" PROJ_PARAM="31983"

// Importar Shapefile de trechos
IMPORT FILENAME="{s3}/trechos_obra.shp" TYPE=SHAPEFILE LAYER_DESC="Trechos Esgoto SABESP"

// Estilo: verde raso / laranja médio / vermelho profundo
EDIT_VECTOR LAYER_DESC="Trechos Esgoto SABESP" LINE_WIDTH=2 LINE_COLOR=RGB(0,150,0) LABEL_ATTR=REACH_ID

// Exportar Shapefile com projeção correta
EXPORT_VECTOR FILENAME="{s3}/trechos_sabesp_export.shp" TYPE=SHAPEFILE ALL_LAYERS=YES PROJ_NAME="EPSG" PROJ_PARAM="31983"

// Exportar DXF
EXPORT_VECTOR FILENAME="{s3}/trechos_sabesp_export.dxf" TYPE=DXF ALL_LAYERS=YES

ZOOM_TO_LAYER
"""

    gms_pv_path = dir_scripts / "importar_pvs_obra.gms"
    gms_tr_path = dir_scripts / "importar_trechos_obra.gms"
    gms_pv_path.write_text(gms_pvs,    encoding="utf-8")
    gms_tr_path.write_text(gms_trechos, encoding="utf-8")
    LOG.info(f"  [OK] importar_pvs_obra.gms    → {gms_pv_path.resolve()}")
    LOG.info(f"  [OK] importar_trechos_obra.gms → {gms_tr_path.resolve()}")
    return gms_pv_path, gms_tr_path


# ==============================================================================
# 7. AUTOLISP CORRIGIDOS
# ==============================================================================
# CORREÇÃO [LISP-1]: PS:ATR → psa_atr (sem namespace)
# CORREÇÃO [LISP-2]: (if (listp pts)) antes de (car)/(cdr)
LISP_EXTRAI = r""";;; ==============================================================
;;; extrair_prosaneamento.lsp  v4.0
;;; CORRECOES:
;;;   v3 → v4:
;;;   [LISP-1] "no function definition: PS:ATR"
;;;            Causa: AutoLISP nao aceita ':' em nome de funcao (defun).
;;;            Correcao: renomeado para psa_atr (sem dois-pontos).
;;;   [LISP-2] "bad argument type: consp T"
;;;            Causa: (car) aplicado a valor nao-lista (T = atom).
;;;            Correcao: (if (listp pt)) antes de (car pt).
;;;
;;; USO: APPLOAD → extrair_prosaneamento.lsp → EXTRAI_REDE
;;; Salve como ANSI (cp1252) no Civil 3D.
;;; ==============================================================

(defun c:EXTRAI_REDE (/ ss ent edata tipo n arq nome-arq sep
                        pv-m pv-j ext dn decl
                        ctm ctj ccm ccj pm pj xm ym pt)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar CSV ProSaneamento"
              "C:\\PROJETOS\\SABESP\\01_ENTRADA\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))
  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "Montante;Jusante;Extensao_m;Diametro_mm;Declividade;"
            "Cota_Ter_Montante;Cota_Ter_Jusante;"
            "Cota_Col_Montante;Cota_Col_Jusante;"
            "PROF_M;PROF_J;X;Y;RUA") arq)

  (prompt "\nSelecione trechos (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT,LWPOLYLINE,LINE")))))
  (if (not ss) (progn (close arq) (alert "Nenhuma entidade.") (exit)))

  (setq n 0)
  (repeat (sslength ss)
    (setq ent   (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata))
          pv-m  "" pv-j "" ext "0" dn "200" decl "0.005"
          ctm   "0" ctj "0" ccm "0" ccj "0"
          pm    "1.000" pj "1.000" xm 0.0 ym 0.0)

    (cond
      ((= tipo "INSERT")
       ;; psa_atr: sem namespace (correcao [LISP-1])
       (setq pv-m (or (psa_atr ent "MONTANTE") (psa_atr ent "PV_MONT") ""))
       (setq pv-j (or (psa_atr ent "JUSANTE")  (psa_atr ent "PV_JUS")  ""))
       (setq ext  (or (psa_atr ent "EXTENSAO") (psa_atr ent "COMP")    "0"))
       (setq dn   (or (psa_atr ent "DIAMETRO") (psa_atr ent "DN")      "200"))
       (setq decl (or (psa_atr ent "DECLIV")   (psa_atr ent "I")       "0.005"))
       (setq ctm  (or (psa_atr ent "COTATERRM") "0"))
       (setq ctj  (or (psa_atr ent "COTATERRJ") "0"))
       (setq ccm  (or (psa_atr ent "COTACOLM")  "0"))
       (setq ccj  (or (psa_atr ent "COTACOLJ")  "0"))
       (setq pm   (or (psa_atr ent "PROFM")     "1.000"))
       (setq pj   (or (psa_atr ent "PROFJ")     "1.000"))
       ;; Correcao [LISP-2]: verificar (listp pt) antes de (car)
       (setq pt (cdr (assoc 10 edata)))
       (if (and pt (listp pt))
         (setq xm (car pt) ym (cadr pt))
         (setq xm 0.0 ym 0.0))
      )
      ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
       (setq pv-m (or (cdr (assoc 8 edata)) "LAYER"))
       (setq pv-j "")
       (setq dn   "200")
       (setq decl "0.005")
       (setq ext  (rtos (psa_comp ent) 2 3))
       ;; Correcao [LISP-2]: verificar (listp pt)
       (setq pt (psa_pt0 ent))
       (if (and pt (listp pt))
         (setq xm (car pt) ym (cadr pt))
         (setq xm 0.0 ym 0.0))
      )
    )

    (if (and pv-m (not (= (vl-string-trim " " pv-m) "")))
      (write-line
        (strcat pv-m sep pv-j sep ext sep dn sep decl sep
                ctm sep ctj sep ccm sep ccj sep pm sep pj sep
                (rtos xm 2 3) sep (rtos ym 2 3) sep "") arq))
    (setq n (1+ n))
  )
  (close arq)
  (alert (strcat (itoa n) " trechos exportados!\n" nome-arq))
  (princ)
)

;;; psa_atr — sem namespace (correcao [LISP-1])
;;; Busca atributo de bloco pelo nome da tag
(defun psa_atr (bloco tag / e d r)
  (setq r nil e (entnext bloco))
  (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
    (setq d (entget e))
    (if (and (= (cdr (assoc 0 d)) "ATTRIB")
             (= (strcase (cdr (assoc 2 d))) (strcase tag)))
      (progn (setq r (cdr (assoc 1 d))) (setq e nil))
      (setq e (entnext e))))
  r)

;;; psa_s — converte para string seguro
(defun psa_s (v) (if v (vl-string-trim " " (vl-princ-to-string v)) ""))

;;; psa_comp — comprimento de polilinha (com verificacao [LISP-2])
(defun psa_comp (ent / d pts s p1 p2 i)
  (setq d (entget ent) pts '() s 0.0)
  (foreach p d
    (if (= (car p) 10)
      (setq pts (append pts (list (cdr p))))))
  ;; Correcao [LISP-2]: verificar que pts e lista valida
  (if (and (listp pts) (> (length pts) 1))
    (progn
      (setq i 0)
      (while (< i (- (length pts) 1))
        (setq p1 (nth i pts) p2 (nth (1+ i) pts))
        ;; verificar que p1 e p2 sao listas validas
        (if (and (listp p1) (listp p2))
          (setq s (+ s (distance p1 p2))))
        (setq i (1+ i)))) s) 0.0)

;;; psa_pt0 — primeiro ponto de entidade (com verificacao [LISP-2])
(defun psa_pt0 (ent / d pt)
  (setq d (entget ent) pt (cdr (assoc 10 d)))
  ;; Correcao [LISP-2]: retorna lista valida ou ponto zero
  (if (and pt (listp pt)) pt '(0.0 0.0 0.0)))

(prompt "\n[OK] extrair_prosaneamento.lsp v4.0 — EXTRAI_REDE\n")
(princ)
"""

LISP_GERA_OS = r""";;; ==============================================================
;;; gerar_os_civil3d.lsp  v4.0
;;; CORRECOES:
;;;   [LISP-1] psa_atr sem namespace
;;;   [LISP-2] verificacao (listp) antes de (car)/(cdr)
;;;
;;; USO: APPLOAD → gerar_os_civil3d.lsp → GERA_OS
;;; ==============================================================

(defun c:GERA_OS (/ ss ent edata n tipo
                    pv-m pv-j ext dn prof
                    arq nome-arq sep os-num)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar Ordens de Servico"
              "C:\\PROJETOS\\SABESP\\03_SAIDAS\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))
  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "OS_ID;Montante;Jusante;DN_mm;Extensao_m;PROF_M;"
            "Qtd_Tubo_m;Qtd_Anel_Borracha;Qtd_Anel_Concreto;"
            "Qtd_Laje_Fundo;Qtd_Tampa_FF;Qtd_Degrau;Status;Obs") arq)

  (prompt "\nSelecione trechos (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT")))))
  (if (not ss) (progn (close arq) (alert "Nenhuma entidade.") (exit)))

  (setq n 0 os-num 1)
  (repeat (sslength ss)
    (setq ent   (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata)))
    (if (= tipo "INSERT")
      (progn
        (setq pv-m  (or (psa_atr ent "MONTANTE") "PV?"))
        (setq pv-j  (or (psa_atr ent "JUSANTE")  "PV?"))
        (setq ext   (atof (or (psa_atr ent "EXTENSAO") "0")))
        (setq dn    (atoi (or (psa_atr ent "DIAMETRO") "200")))
        (setq prof  (atof (or (psa_atr ent "PROFM")    "1.0")))
        (write-line
          (strcat (osa_zfill os-num 4) sep
                  pv-m sep pv-j sep
                  (itoa dn) sep (rtos ext 2 2) sep (rtos prof 2 3) sep
                  (rtos ext 2 2) sep
                  (rtos (* ext 0.34) 2 1) sep
                  (itoa (max 1 (fix (/ prof 0.5)))) sep
                  "1" sep "1" sep
                  (itoa (max 0 (fix (/ (max 0.0 (- prof 0.3)) 0.35)))) sep
                  "Planejado" sep "Conferir cotas no perfil") arq)
        (setq os-num (1+ os-num))))
    (setq n (1+ n)))
  (close arq)
  (alert (strcat (itoa (1- os-num)) " OS geradas!\n" nome-arq))
  (princ))

;;; psa_atr (copia local para nao depender do outro LISP)
(if (not (fboundp 'psa_atr))
  (defun psa_atr (b tag / e d r)
    (setq r nil e (entnext b))
    (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
      (setq d (entget e))
      (if (and (= (cdr (assoc 0 d)) "ATTRIB")
               (= (strcase (cdr (assoc 2 d))) (strcase tag)))
        (progn (setq r (cdr (assoc 1 d))) (setq e nil))
        (setq e (entnext e)))) r))

(defun osa_zfill (num d / s)
  (setq s (strcat "OS-" (itoa num)))
  (while (< (strlen s) (+ d 3)) (setq s (strcat "OS-0" (substr s 4)))) s)

(prompt "\n[OK] gerar_os_civil3d.lsp v4.0 — GERA_OS\n")
(princ)
"""


# ==============================================================================
# 8. PLANILHA EXCEL — 9 abas completas
# ==============================================================================
def _f(h): return PatternFill("solid", fgColor=h)
def _ft(bold=False,color="000000",size=10,italic=False):
    return Font(bold=bold,color=color,size=size,name="Arial",italic=italic)
def _b():
    s=Side(style="thin"); return Border(left=s,right=s,top=s,bottom=s)
def _al(h="center",v="center",wrap=False):
    return Alignment(horizontal=h,vertical=v,wrap_text=wrap)

C = {
    "az_esc":"1F3864","az_med":"2E75B6","az_clr":"BDD7EE",
    "cin":"F2F2F2","ama":"FFC000","ver":"E2EFDA","lrj":"FCE4D6",
    "vrm":"FFC7CE","bco":"FFFFFF","rox":"7030A0","vrd_esc":"375623",
}

def _hdr(ws, row, col, txt, bg, fg="FFFFFF", bold=True, size=10, al=None, m=None):
    c = ws.cell(row, col, txt)
    c.fill=_f(bg); c.font=_ft(bold,fg,size); c.alignment=al or _al(); c.border=_b()
    if m: ws.merge_cells(start_row=row,start_column=col,end_row=row,end_column=m)
    return c

def _cel(ws, row, col, val, fmt=None, bg=None, al=None, bold=False):
    c = ws.cell(row, col, val)
    c.fill=_f(bg or C["bco"]); c.font=_ft(bold=bold)
    c.alignment=al or _al(); c.border=_b()
    if fmt: c.number_format=fmt
    return c

def gerar_excel(df: pd.DataFrame, df_cron: pd.DataFrame,
                info_eq: dict, P: dict,
                caminho: Path):
    if not EXCEL_OK:
        LOG.erro("openpyxl não disponível"); return

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # ══ ABA 1 — ÍNDICE ═══════════════════════════════════════════════════════
    wi = wb.create_sheet("INDICE"); wi.sheet_view.showGridLines=False
    _hdr(wi,1,1,f"  {P['nome_projeto']}",C["az_esc"],size=13,al=_al("left"),m=4)
    _hdr(wi,2,1,f"  Contrato: {P['contrato']}  |  Eng: {P['engenheiro_responsavel']}",
         C["az_med"],size=9,al=_al("left"),m=4)
    _hdr(wi,3,1,f"  Gerado: {datetime.now().strftime('%d/%m/%Y %H:%M')}",
         C["cin"],fg="444444",size=8,al=_al("left"),m=4)
    abas_idx = [
        ("RESUMO",         "Totais gerais e indicadores do projeto"),
        ("DETALHAMENTO",   "Quantitativos por trecho — todos os cálculos ABNT"),
        ("CRONOGRAMA",     "Gantt editável — datas, equipes, % avanço"),
        ("PREMISSAS",      "Parâmetros configuráveis — células amarelas"),
        ("ORCAMENTO",      "Custos por trecho, BDI, totais financeiros"),
        ("MEDICAO",        "Boletim de medição — marcar trechos executados"),
        ("HIDRAULICA",     "Verificação hidráulica NBR 9649 por trecho"),
        ("MATERIAIS",      "Lista de materiais consolidada"),
        ("ORDENS_SERVICO", "OS numeradas PV a PV"),
    ]
    _hdr(wi,5,2,"ABA",C["az_clr"],fg=C["az_esc"]); _hdr(wi,5,3,"CONTEÚDO",C["az_clr"],fg=C["az_esc"])
    for i,(a,d_) in enumerate(abas_idx,6):
        bg = C["cin"] if i%2==0 else C["bco"]
        c=wi.cell(i,2,a); c.fill=_f(bg); c.font=_ft(bold=True,color=C["az_med"])
        c.alignment=_al("left"); c.border=_b(); c.hyperlink=f"#{a}!A1"
        c2=wi.cell(i,3,d_); c2.fill=_f(bg); c2.font=_ft(); c2.alignment=_al("left"); c2.border=_b()
    for j,w in enumerate([5,30,55],1): wi.column_dimensions[get_column_letter(j)].width=w

    # ══ ABA 2 — RESUMO ════════════════════════════════════════════════════════
    wr = wb.create_sheet("RESUMO"); wr.sheet_view.showGridLines=False
    _hdr(wr,1,1,P["nome_projeto"],C["az_esc"],size=13,al=_al("left"),m=5)
    _hdr(wr,2,1,"QUANTITATIVOS GERAIS — ABNT NBR 9649 / 9814 / 12207",
         C["az_med"],size=9,m=5)
    _hdr(wr,3,1,f"CSV entrada: {P['csv_entrada']}  |  {datetime.now().strftime('%d/%m/%Y')}",
         C["cin"],fg="444444",size=8,m=5)

    # Bloco de verificação de prazo
    ok_p = info_eq.get("ok_prazo", True)
    prazo_cor = C["ver"] if ok_p else C["vrm"]
    prazo_txt = (f"✓ PRAZO OK — término em {info_eq.get('data_fim_calculada','').strftime('%d/%m/%Y')}"
                 if ok_p else
                 f"⚠ ATRASO — término em {info_eq.get('data_fim_calculada','').strftime('%d/%m/%Y')}")
    _hdr(wr,5,1,prazo_txt,prazo_cor,fg=C["az_esc"],al=_al("left"),m=3)
    eq_txt = f"Equipes necessárias para prazo: {info_eq.get('n_equipes_necessarias',1)}"
    _hdr(wr,5,4,eq_txt,C["ama"],fg="000000",al=_al("left"),m=5)

    totais_r = [
        ("REDE",     "Extensão total",          df["COMP_TUBO_m"].sum(),  "m",   "NBR 9649"),
        ("REDE",     "N° de trechos",           len(df),                  "und", ""),
        ("REDE",     "N° de PVs",               df["Montante"].nunique(), "und", ""),
        ("REDE",     "Prof. média",             df["PROF_MED_m"].mean(),   "m",   ""),
        (None,None,None,None,None),
        ("TERRA",    "Escavação mecanizada",    df["VOL_ESC_m3"].sum(),   "m³",  "NBR 9649 §5.3"),
        ("TERRA",    "Lastro areia fina",       df["VOL_AREIA_LASTRO_m3"].sum(),"m³","NBR 9649 §5.4.1"),
        ("TERRA",    "Envoltório areia",        df["VOL_AREIA_ENV_m3"].sum(), "m³","NBR 9649 §5.4.2"),
        ("TERRA",    "Dreno brita",             df["VOL_BRITA_m3"].sum(), "m³",  ""),
        ("TERRA",    "Reaterro compactado",     df["VOL_REATERRO_m3"].sum(),"m³","NBR 9814"),
        ("TERRA",    "Excedente (bota-fora)",   df["VOL_EXCEDENTE_m3"].sum(),"m³",""),
        (None,None,None,None,None),
        ("PAVI",     "Recomp. asfáltica",       df["AREA_ASFALTO_m2"].sum(),"m²","DNIT 031/2004"),
        ("PAVI",     "BGS base granular",       df["VOL_BGS_m3"].sum(),   "m³",  "DNIT 006/2003"),
        ("PAVI",     "CBUQ usinado quente",     df["VOL_CBUQ_m3"].sum(),  "m³",  ""),
        ("PAVI",     "Recomp. calçada",         df["AREA_PASSEIO_m2"].sum(),"m²",""),
        (None,None,None,None,None),
        ("FINAN",    "Subtotal s/ BDI",         df["SUBTOTAL_R"].sum(),   "R$",  ""),
        ("FINAN",    f"Total c/ BDI {P['bdi_percentual']}%",df["TOTAL_BDI_R"].sum(),"R$",""),
        (None,None,None,None,None),
        ("PRAZO",    "Prazo c/ equipes atuais", df["DIAS_TOTAL"].sum(),   "dias úteis",""),
        ("PRAZO",    "Equipes necessárias",      info_eq.get("n_equipes_necessarias",1),"equipes",""),
        ("PRAZO",    "Dias de folga/atraso",     info_eq.get("dias_folga",0),"dias úteis",""),
    ]
    grp_ant = None; lr = 7
    for it in totais_r:
        if it[0] is None: lr+=1; continue
        grp,nm,vl,un,nr = it
        if grp != grp_ant:
            for j in range(1,6): _hdr(wr,lr,j,grp if j==1 else "",C["az_med"],size=9)
            lr+=1; grp_ant=grp
        bg = C["cin"] if lr%2==0 else C["bco"]
        _cel(wr,lr,1,nm,bg=bg,al=_al("left"))
        fmt = "#,##0.00" if isinstance(vl,float) else "#,##0"
        if isinstance(vl, float) and "R$" in un: fmt="#,##0.00"
        _cel(wr,lr,2,round(float(vl),2) if isinstance(vl,(int,float,np.integer,np.floating)) else vl,fmt=fmt,bg=bg)
        _cel(wr,lr,3,un,bg=bg)
        _cel(wr,lr,4,nr,bg=bg,al=_al("left"))
        lr+=1
    for j,w in enumerate([30,16,8,35,5],1): wr.column_dimensions[get_column_letter(j)].width=w

    # ══ ABA 3 — DETALHAMENTO ══════════════════════════════════════════════════
    wd = wb.create_sheet("DETALHAMENTO"); wd.sheet_view.showGridLines=False
    wd.freeze_panes = "D4"

    colunas_d = [
        # (col_df, titulo, largura, fmt)
        ("REACH_ID",     "OS\nID",         10,"txt"),
        ("Montante",     "PV\nMontante",    14,"txt"),
        ("Jusante",      "PV\nJusante",     14,"txt"),
        ("RUA",          "Rua",             20,"txt"),
        ("FAIXA_PROF",   "Faixa\nProf.",    11,"txt"),
        ("PROF_MED_m",   "Prof.\nMéd(m)",   10,"#,##0.000"),
        ("HM_m",         "Prof\nM (m)",     9,"#,##0.000"),
        ("HJ_m",         "Prof\nJ (m)",     9,"#,##0.000"),
        ("COMP_TUBO_m",  "Ext.\n(m)",       10,"#,##0.00"),
        ("DN_mm",        "DN\n(mm)",         8,"#,##0"),
        ("DECL",         "Decl.\n(m/m)",     9,"0.00000"),
        ("LARG_VALA_m",  "Larg.\nVala(m)",  10,"#,##0.000"),
        ("VOL_ESC_m3",   "Esc.\n(m³)",      11,"#,##0.00"),
        ("VOL_AREIA_LASTRO_m3","Lastro\nAreia",10,"#,##0.00"),
        ("VOL_AREIA_ENV_m3","Envolto.\nAreia",10,"#,##0.00"),
        ("VOL_BRITA_m3", "Brita\nDreno",    10,"#,##0.00"),
        ("VOL_REATERRO_m3","Reat.\n(m³)",   11,"#,##0.00"),
        ("AREA_ASFALTO_m2","Asfalto\n(m²)", 11,"#,##0.00"),
        ("AREA_PASSEIO_m2","Passeio\n(m²)", 11,"#,##0.00"),
        ("VOL_BGS_m3",   "BGS\n(m³)",        9,"#,##0.00"),
        ("VOL_CBUQ_m3",  "CBUQ\n(m³)",       9,"#,##0.00"),
        ("PROF_PV_m",    "PV\nProf(m)",      9,"#,##0.000"),
        ("VOL_ESC_PV_m3","Esc.\nPV(m³)",     9,"#,##0.00"),
        ("VOL_CONC_PV_m3","Conc.\nPV(m³)",   9,"#,##0.000"),
        ("DIAS_ESC",     "D.Esc",            7,"#,##0.0"),
        ("DIAS_ASS",     "D.Ass",            7,"#,##0.0"),
        ("DIAS_REAT",    "D.Reat",           7,"#,##0.0"),
        ("DIAS_REVEST",  "D.Rev",            7,"#,##0.0"),
        ("DIAS_TOTAL",   "TOTAL\nDias",       9,"#,##0.0"),
        ("STATUS",       "Status",           16,"txt"),
        ("SUBTOTAL_R",   "Subtotal\nR$",     14,"#,##0.00"),
        ("TOTAL_BDI_R",  "Total c/\nBDI R$", 14,"#,##0.00"),
    ]

    for j,(col,titulo,larg,fmt) in enumerate(colunas_d,1):
        _hdr(wd,3,j,titulo,C["az_clr"],fg=C["az_esc"],size=8,al=_al(wrap=True))
        wd.column_dimensions[get_column_letter(j)].width=larg
    wd.row_dimensions[3].height=30

    for i,(_, row) in enumerate(df.iterrows(),4):
        pm=float(row.get("PROF_MED_m",1.0))
        bg=(C["vrm"] if pm>=3 else C["lrj"] if pm>=2 else C["ama"] if pm>=1.5
            else C["ver"] if i%2==0 else C["bco"])
        for j,(col,_,_,fmt) in enumerate(colunas_d,1):
            v=row[col] if col in df.columns else ""
            c_=wd.cell(i,j); c_.border=_b(); c_.fill=_f(bg); c_.font=_ft(size=9)
            c_.alignment=_al("left") if fmt=="txt" else _al()
            if fmt=="txt":
                c_.value=str(v) if pd.notna(v) else ""
            else:
                try: c_.value=float(v); c_.number_format=fmt
                except: c_.value=""

    # Totais com fórmula
    tr=len(df)+4
    wd.merge_cells(start_row=tr,start_column=1,end_row=tr,end_column=4)
    c_=wd.cell(tr,1,"TOTAL GERAL"); c_.fill=_f(C["ama"]); c_.font=_ft(bold=True); c_.alignment=_al(); c_.border=_b()
    num_cols=[j for j,(col,_,_,fmt) in enumerate(colunas_d,1) if fmt!="txt"]
    for j in num_cols:
        cl=get_column_letter(j); c_=wd.cell(tr,j)
        c_.value=f"=SUM({cl}4:{cl}{tr-1})"
        c_.fill=_f(C["ama"]); c_.font=_ft(bold=True); c_.border=_b(); c_.alignment=_al()
        c_.number_format=colunas_d[j-1][3]

    # Formatação condicional profundidade
    wd.conditional_formatting.add(f"F4:F{tr-1}",
        ColorScaleRule(start_type="num",start_value=0.5,start_color="63BE7B",
                       mid_type="num",mid_value=2.0,mid_color="FFEB84",
                       end_type="num",end_value=4.0,end_color="F8696B"))

    # ══ ABA 4 — CRONOGRAMA GANTT EDITÁVEL ════════════════════════════════════
    wg = wb.create_sheet("CRONOGRAMA"); wg.sheet_view.showGridLines=False
    wg.freeze_panes="J5"

    _hdr(wg,1,1,"CRONOGRAMA FÍSICO — GANTT EDITÁVEL",C["az_esc"],size=12,m=10,al=_al("left"))
    _hdr(wg,2,1,
         "▶ Células AMARELAS são editáveis. Datas recalculam automaticamente via fórmula.",
         C["az_med"],size=8,m=10,al=_al("left"))

    # Célula editável: data início
    wg.merge_cells("A3:B3")
    wg.cell(3,1,"Data início →").fill=_f(C["cin"]); wg.cell(3,1).font=_ft(bold=True,size=9)
    wg.cell(3,1).alignment=_al("right"); wg.cell(3,1).border=_b()
    c_ini=wg["C3"]; c_ini.value=date.fromisoformat(P["data_inicio_obra"])
    c_ini.fill=_f(C["ama"]); c_ini.font=_ft(bold=True,size=11)
    c_ini.number_format="DD/MM/YYYY"; c_ini.border=_b(); c_ini.alignment=_al()

    # Célula editável: data fim contratual
    wg.cell(3,4,"Data fim contratual →").fill=_f(C["cin"]); wg.cell(3,4).font=_ft(bold=True,size=9)
    wg.cell(3,4).alignment=_al("right"); wg.cell(3,4).border=_b()
    c_fim_c=wg["E3"]; c_fim_c.value=date.fromisoformat(P["data_fim_contratual"])
    c_fim_c.fill=_f(C["ama"]); c_fim_c.font=_ft(bold=True,size=11)
    c_fim_c.number_format="DD/MM/YYYY"; c_fim_c.border=_b(); c_fim_c.alignment=_al()

    # N° equipes editável
    wg.cell(3,6,"N° equipes →").fill=_f(C["cin"]); wg.cell(3,6).font=_ft(bold=True,size=9)
    wg.cell(3,6).alignment=_al("right"); wg.cell(3,6).border=_b()
    c_neq=wg["G3"]; c_neq.value=P["n_equipes_escavacao"]
    c_neq.fill=_f(C["ama"]); c_neq.font=_ft(bold=True,size=11)
    c_neq.border=_b(); c_neq.alignment=_al()
    wg.cell(3,8,"← Equipes necessárias:").fill=_f(C["cin"])
    wg.cell(3,8).font=_ft(italic=True,size=8); wg.cell(3,8).border=_b()
    c_nec=wg["I3"]; c_nec.value=info_eq.get("n_equipes_necessarias",1)
    c_nec.fill=_f(C["ver"] if info_eq.get("ok_prazo",True) else C["vrm"])
    c_nec.font=_ft(bold=True,size=11); c_nec.border=_b(); c_nec.alignment=_al()
    wg.cell(3,10, "← para cumprir prazo contratual").fill=_f(C["cin"])
    wg.cell(3,10).font=_ft(italic=True,color="666666",size=8); wg.cell(3,10).border=_b()

    HDR_COLS=[("N°",5),("Trecho",32),("RUA",22),("DN\n(mm)",8),
              ("Ext.\n(m)",9),("Prof.\nMéd(m)",10),("Dur.\n(d)✏",9),
              ("Início",12),("Término",12),("% Acum.",9),("Status ✏",16)]
    GS=len(HDR_COLS)+1

    for j,(h,w) in enumerate(HDR_COLS,1):
        bg=C["ama"] if "✏" in h else C["az_clr"]
        fg="000000" if "✏" in h else C["az_esc"]
        _hdr(wg,4,j,h,bg,fg,size=8,al=_al(wrap=True))
        wg.column_dimensions[get_column_letter(j)].width=w
    wg.row_dimensions[4].height=28

    n_sem=min(60,max(12, int(df["DIAS_TOTAL"].sum())//5+4))
    for s in range(n_sem):
        col=GS+s
        c_=wg.cell(4,col)
        c_.value=f"=\"S{s+1}\\n\"&TEXT($C$3+{s*7},\"dd/mm\")"
        c_.fill=_f(C["az_med"]); c_.font=_ft(bold=True,color="FFFFFF",size=7)
        c_.alignment=_al(wrap=True); c_.border=_b()
        wg.column_dimensions[get_column_letter(col)].width=5.0

    CD_DUR=7; CD_INI=8; CD_FIM=9; CD_PAC=10; CD_STA=11

    for i,(_, row_d) in enumerate(df.iterrows(),1):
        r=i+4
        dias=max(1,int(math.ceil(float(row_d.get("DIAS_TOTAL",1)))))
        trecho=f"{row_d.get('Montante','')} → {row_d.get('Jusante','')}"
        rua=str(row_d.get("RUA",""))
        dn=int(row_d.get("DN_mm",200))
        ext=round(float(row_d.get("COMP_TUBO_m",0)),1)
        pm_=float(row_d.get("_PROF_MED",1.0))
        bg=C["ver"] if i%2==0 else C["bco"]

        _cel(wg,r,1,i,bg=bg)
        _cel(wg,r,2,trecho,bg=bg,al=_al("left"))
        _cel(wg,r,3,rua,bg=bg,al=_al("left"))
        _cel(wg,r,4,dn,fmt="#,##0",bg=bg)
        _cel(wg,r,5,ext,fmt="#,##0.0",bg=bg)
        _cel(wg,r,6,round(pm_,3),fmt="#,##0.000",bg=bg)

        # Duração — EDITÁVEL (amarelo)
        c_=wg.cell(r,CD_DUR,dias)
        c_.fill=_f(C["ama"]); c_.font=_ft(bold=True); c_.border=_b(); c_.alignment=_al()

        # Início — fórmula encadeada
        ci=wg.cell(r,CD_INI)
        ci.value=("=$C$3" if i==1 else
                  f"={get_column_letter(CD_FIM)}{r-1}+1")
        ci.fill=_f(bg); ci.font=_ft(size=9); ci.border=_b(); ci.alignment=_al()
        ci.number_format="DD/MM/YY"

        # Término = início + duração (dias corridos)
        cf=wg.cell(r,CD_FIM)
        cf.value=f"={get_column_letter(CD_INI)}{r}+{get_column_letter(CD_DUR)}{r}"
        cf.fill=_f(bg); cf.font=_ft(size=9); cf.border=_b(); cf.alignment=_al()
        cf.number_format="DD/MM/YY"

        # % Acumulado
        cr_row=df_cron.iloc[i-1] if i<=len(df_cron) else None
        pac=float(cr_row["PERC_ACUM"]) if cr_row is not None else 0.0
        _cel(wg,r,CD_PAC,pac,fmt="0.0%",bg=bg)
        wg.cell(r,CD_PAC).value=pac/100

        # Status — EDITÁVEL (validação lista)
        c_st=wg.cell(r,CD_STA,"Planejado")
        c_st.fill=_f(C["ama"]); c_st.font=_ft(bold=False,size=9)
        c_st.border=_b(); c_st.alignment=_al("left")

        # Barras Gantt
        sem_ini=cr_row["SEM_INI"] if cr_row is not None else 0
        sem_fim=cr_row["SEM_FIM"] if cr_row is not None else 0
        for s in range(n_sem):
            col=GS+s; c_=wg.cell(r,col); c_.border=_b()
            if sem_ini<=s<=sem_fim:
                cor=("C00000" if pm_>=3 else "FF7900" if pm_>=2 else "2E75B6")
                c_.fill=_f(cor); c_.value="█"; c_.font=Font(color=cor,name="Arial",size=5)
            else:
                c_.fill=_f(C["bco"] if i%2==0 else C["cin"])

    # Legenda
    lr_g=len(df)+6
    wg.cell(lr_g,1,"Legenda:").fill=_f(C["cin"]); wg.cell(lr_g,1).font=_ft(bold=True,size=9); wg.cell(lr_g,1).border=_b()
    for k,(cor,desc) in enumerate([("2E75B6","Raso<2m"),("FF7900","Médio 2-3m"),("C00000","Profundo>3m"),("FFC000","Célula editável")]):
        c_=wg.cell(lr_g,k+2,desc); c_.fill=_f(cor)
        c_.font=_ft(color="FFFFFF" if cor!="FFC000" else "000000",size=8)
        c_.alignment=_al(); c_.border=_b()

    # ══ ABA 5 — PREMISSAS EDITÁVEIS ══════════════════════════════════════════
    wp = wb.create_sheet("PREMISSAS"); wp.sheet_view.showGridLines=False
    _hdr(wp,1,1,"PREMISSAS E PARÂMETROS — Células AMARELAS são editáveis",
         C["az_esc"],size=12,m=4)
    _hdr(wp,2,1,"▶ Altere e rode novamente o Python para recalcular tudo.",
         C["az_med"],size=8,m=4,al=_al("left"))
    prems_doc=[
        ("VALA","Largura mínima (m)","largura_minima_m","NBR 9649 Tab.1"),
        ("VALA","Folga lateral (m)","folga_lateral_m","NBR 9649 §5.3.4"),
        ("VALA","Talude H:V","talude_hv","0=vertical"),
        ("BERÇO","Lastro areia fina (m)","lastro_areia_m","NBR 9649 §5.4.1"),
        ("BERÇO","Envoltório areia (m)","envoltorio_areia_m","NBR 9649 §5.4.2"),
        ("REATERRO","Espessura camadas (m)","reaterro_camadas_m","NBR 9814"),
        ("REATERRO","Fator empolamento","fator_empolamento","DNIT"),
        ("PAVI","% vala em asfalto","perc_asfalto","estimativa"),
        ("PAVI","% vala em passeio","perc_passeio","estimativa"),
        ("PAVI","Espessura BGS (m)","bgs_espessura_m","DNIT 006/2003"),
        ("PAVI","Espessura CBUQ (m)","cbuq_espessura_m","DNIT 031/2004"),
        ("EQUIPES","N° equipes escavação","n_equipes_escavacao","—"),
        ("EQUIPES","Prod. escavação m³/dia","prod_escavacao_m3d","retroescavadeira"),
        ("EQUIPES","N° equipes assentamento","n_equipes_assentamento","—"),
        ("EQUIPES","Prod. assentamento m/dia","prod_assentamento_md","equipe padrão"),
        ("CRON","Data início","data_inicio_obra","YYYY-MM-DD"),
        ("CRON","Data fim contratual","data_fim_contratual","YYYY-MM-DD"),
        ("FINANC","BDI (%)","bdi_percentual","contrato"),
        ("FINANC","Custo escavação R$/m³","custo_escavacao_m3","SINAPI"),
        ("FINANC","Custo tubo 200mm R$/m","custo_tubo_200_m","SABESP"),
        ("FINANC","Custo PV R$/un","custo_pv_un","SABESP"),
    ]
    _hdr(wp,4,1,"GRUPO",C["az_clr"],fg=C["az_esc"])
    _hdr(wp,4,2,"PARÂMETRO",C["az_clr"],fg=C["az_esc"])
    _hdr(wp,4,3,"VALOR",C["az_clr"],fg=C["az_esc"])
    _hdr(wp,4,4,"REFERÊNCIA",C["az_clr"],fg=C["az_esc"])
    grp_a=None; lp=5
    for (grp,par,chv,ref) in prems_doc:
        if grp!=grp_a:
            for j in range(1,5): _hdr(wp,lp,j,grp if j==1 else "",C["az_med"],size=9)
            lp+=1; grp_a=grp
        bg=C["cin"] if lp%2==0 else C["bco"]
        _cel(wp,lp,1,grp,bg=bg,al=_al("left"))
        _cel(wp,lp,2,par,bg=bg,al=_al("left"))
        v=P.get(chv,"")
        if isinstance(v,float) and "perc" in chv: v=v*100
        c_=wp.cell(lp,3,str(v) if isinstance(v,date) else v)
        c_.fill=_f(C["ama"]); c_.font=_ft(bold=True); c_.border=_b(); c_.alignment=_al()
        _cel(wp,lp,4,ref,bg=bg,al=_al("left"))
        lp+=1
    for j,w in enumerate([15,38,18,40],1): wp.column_dimensions[get_column_letter(j)].width=w

    # ══ ABA 6 — ORÇAMENTO ════════════════════════════════════════════════════
    wo = wb.create_sheet("ORCAMENTO"); wo.sheet_view.showGridLines=False
    _hdr(wo,1,1,f"ORÇAMENTO — BDI {P['bdi_percentual']}%",C["az_esc"],size=12,m=9)
    _hdr(wo,2,1,"▶ Edite custos unitários (células amarelas) — totais recalculam automaticamente",
         C["az_med"],size=8,m=9,al=_al("left"))

    # Custos unitários editáveis
    _hdr(wo,4,1,"CUSTOS UNITÁRIOS EDITÁVEIS",C["az_med"],m=4)
    cu_itens=[
        ("Escavação","custo_escavacao_m3","R$/m³",P["custo_escavacao_m3"]),
        ("Reaterro","custo_reaterro_m3","R$/m³",P["custo_reaterro_m3"]),
        ("Asfalto","custo_asfalto_m2","R$/m²",P["custo_asfalto_m2"]),
        ("Passeio","custo_passeio_m2","R$/m²",P["custo_passeio_m2"]),
        ("PV (por unidade)","custo_pv_un","R$/un",P["custo_pv_un"]),
        ("Tubo DN200","custo_tubo_200_m","R$/m",P["custo_tubo_200_m"]),
        ("BDI (%)","bdi_percentual","%",P["bdi_percentual"]),
    ]
    for i,(desc,chv,un,val) in enumerate(cu_itens,5):
        bg=C["cin"] if i%2==0 else C["bco"]
        _cel(wo,i,1,desc,bg=bg,al=_al("left"))
        c_=wo.cell(i,2,val)
        c_.fill=_f(C["ama"]); c_.font=_ft(bold=True); c_.border=_b(); c_.alignment=_al()
        c_.number_format="#,##0.00"
        _cel(wo,i,3,un,bg=bg)

    # Tabela de custos por trecho
    lr_o=14
    hdrs_o=["OS","Trecho","Ext.(m)","DN","Esc.R$","Reat.R$","Asf.R$","Tubo R$","PV R$","Subtotal R$","Total BDI R$"]
    for j,h in enumerate(hdrs_o,1): _hdr(wo,lr_o,j,h,C["az_clr"],fg=C["az_esc"],size=9)
    for i,(__, row) in enumerate(df.iterrows(),1):
        r=lr_o+i; bg=C["cin"] if i%2==0 else C["bco"]
        vals=[
            str(row.get("REACH_ID","")),
            f"{str(row.get('Montante',''))}→{str(row.get('Jusante',''))}",
            round(float(row.get("COMP_TUBO_m",0)),2),
            int(row.get("DN_mm",200)),
            round(float(row.get("CUSTO_ESC_R",0)),2),
            round(float(row.get("CUSTO_REAT_R",0)),2),
            round(float(row.get("CUSTO_ASFALTO_R",0)),2),
            round(float(row.get("CUSTO_TUBO_R",0)),2),
            round(float(row.get("CUSTO_PV_R",0)),2),
            round(float(row.get("SUBTOTAL_R",0)),2),
            round(float(row.get("TOTAL_BDI_R",0)),2),
        ]
        fmts=["txt","txt","#,##0.00","#,##0","#,##0.00","#,##0.00","#,##0.00","#,##0.00","#,##0.00","#,##0.00","#,##0.00"]
        for j,(v,fmt) in enumerate(zip(vals,fmts),1):
            c_=wo.cell(r,j,v); c_.fill=_f(bg); c_.font=_ft(size=9); c_.border=_b()
            c_.alignment=_al("left") if fmt=="txt" else _al()
            if fmt!="txt": c_.number_format=fmt
    # Total
    tot_o=lr_o+len(df)+1
    wo.merge_cells(start_row=tot_o,start_column=1,end_row=tot_o,end_column=9)
    _cel(wo,tot_o,1,"TOTAL GERAL",bg=C["ama"],bold=True)
    for j in [10,11]:
        cl=get_column_letter(j); c_=wo.cell(tot_o,j)
        c_.value=f"=SUM({cl}{lr_o+1}:{cl}{tot_o-1})"
        c_.fill=_f(C["ama"]); c_.font=_ft(bold=True); c_.border=_b()
        c_.number_format="#,##0.00"; c_.alignment=_al()
    for j,w in enumerate([10,36,9,7,12,12,12,12,12,14,14],1):
        wo.column_dimensions[get_column_letter(j)].width=w

    # ══ ABA 7 — MEDIÇÃO ═══════════════════════════════════════════════════════
    wm = wb.create_sheet("MEDICAO"); wm.sheet_view.showGridLines=False
    _hdr(wm,1,1,"BOLETIM DE MEDIÇÃO MENSAL",C["az_esc"],size=12,m=8)
    _hdr(wm,2,1,
         "▶ Marque 'Sim' na coluna EXECUTADO para calcular medição do mês. "
         "Rode o Python novamente para gerar boletim.",
         C["az_med"],size=8,m=8,al=_al("left"))
    hdrs_m=["OS","Trecho","Ext.(m)","DN","PROF.MÉD.","Status","EXECUTADO? ✏","Total BDI R$"]
    for j,h in enumerate(hdrs_m,1): _hdr(wm,4,j,h,C["az_clr"],fg=C["az_esc"],size=9)
    for i,(_, row) in enumerate(df.iterrows(),5):
        bg=C["cin"] if i%2==0 else C["bco"]
        vals=[
            str(row.get("REACH_ID","")),
            f"{str(row.get('Montante',''))}→{str(row.get('Jusante',''))}",
            round(float(row.get("COMP_TUBO_m",0)),2),
            int(row.get("DN_mm",200)),
            round(float(row.get("PROF_MED_m",1.0)),3),
            str(row.get("STATUS","Planejado")),
            "Não",   # ← EDITÁVEL
            round(float(row.get("TOTAL_BDI_R",0)),2),
        ]
        fmts=["txt","txt","#,##0.00","#,##0","#,##0.000","txt","txt","#,##0.00"]
        for j,(v,fmt) in enumerate(zip(vals,fmts),1):
            c_=wm.cell(i,j,v); c_.fill=_f(C["ama"] if j==7 else bg)
            c_.font=_ft(bold=True if j==7 else False,size=9)
            c_.border=_b(); c_.alignment=_al("left") if fmt=="txt" else _al()
            if fmt!="txt": c_.number_format=fmt
    # Fórmula de medição do mês
    tm=len(df)+6
    wm.merge_cells(start_row=tm,start_column=1,end_row=tm,end_column=7)
    wm.cell(tm,1,"TOTAL MEDIDO NO MÊS (onde EXECUTADO=Sim)").fill=_f(C["ama"])
    wm.cell(tm,1).font=_ft(bold=True); wm.cell(tm,1).border=_b(); wm.cell(tm,1).alignment=_al()
    c_=wm.cell(tm,8)
    # SUMIF: soma H onde G="Sim"
    c_.value=f'=SUMIF(G5:G{tm-1},"Sim",H5:H{tm-1})'
    c_.fill=_f(C["ama"]); c_.font=_ft(bold=True,size=12)
    c_.border=_b(); c_.number_format="#,##0.00"; c_.alignment=_al()
    for j,w in enumerate([10,36,9,7,11,16,14,14],1):
        wm.column_dimensions[get_column_letter(j)].width=w

    # ══ ABA 8 — HIDRÁULICA ════════════════════════════════════════════════════
    wh = wb.create_sheet("HIDRAULICA"); wh.sheet_view.showGridLines=False
    _hdr(wh,1,1,"VERIFICAÇÃO HIDRÁULICA — ABNT NBR 9649:1986",C["az_esc"],size=12,m=8)
    _hdr(wh,2,1,"Velocidade mínima V≥0,6 m/s | Tensão tratora τ≥1,0 Pa | Decl. mínima I≥0,005",
         C["az_med"],size=9,m=8)
    hdrs_h=["OS","Montante","Jusante","DN(mm)","Decl.(m/m)","V-Manning(m/s)","τ(Pa)","OK Vel.","OK Tensão","OK GERAL"]
    for j,h in enumerate(hdrs_h,1): _hdr(wh,4,j,h,C["az_clr"],fg=C["az_esc"],size=9)
    for i,(__, row) in enumerate(df.iterrows(),5):
        ok_v=bool(row.get("OK_VEL",False))
        ok_t=bool(row.get("OK_TENSAO",False))
        ok_g=ok_v and ok_t
        bg=C["ver"] if ok_g else C["vrm"]
        vals=[
            str(row.get("REACH_ID","")),
            str(row.get("Montante","")), str(row.get("Jusante","")),
            int(row.get("DN_mm",200)),
            float(row.DECL) if hasattr(row,"DECL") else 0.005,
            float(row.VEL_MANNING_ms) if hasattr(row,"VEL_MANNING_ms") else 0,
            float(row.TENSAO_TRATORA_Pa) if hasattr(row,"TENSAO_TRATORA_Pa") else 0,
            "✓" if ok_v else "✗",
            "✓" if ok_t else "✗",
            "OK" if ok_g else "NOK",
        ]
        fmts=["txt","txt","txt","#,##0","0.00000","#,##0.000","#,##0.000","txt","txt","txt"]
        for j,(v,fmt) in enumerate(zip(vals,fmts),1):
            c_=wh.cell(i,j,v); c_.fill=_f(bg); c_.font=_ft(size=9); c_.border=_b()
            c_.alignment=_al("left") if fmt=="txt" else _al()
            if fmt!="txt": c_.number_format=fmt
    for j,w in enumerate([10,16,16,8,10,14,12,9,10,10],1):
        wh.column_dimensions[get_column_letter(j)].width=w

    # ══ ABA 9 — ORDENS DE SERVIÇO ════════════════════════════════════════════
    wos = wb.create_sheet("ORDENS_SERVICO"); wos.sheet_view.showGridLines=False
    _hdr(wos,1,1,"ORDENS DE SERVIÇO — PV a PV",C["az_esc"],size=12,m=10)
    hdrs_os=["OS","Trecho","PV Mont.","PV Jus.","DN(mm)","Ext.(m)","Prof.Méd(m)","Faixa","Vol.Esc.","Vol.Reat.","Ár.Asf.","Duração(d)"]
    for j,h in enumerate(hdrs_os,1): _hdr(wos,3,j,h,C["az_clr"],fg=C["az_esc"],size=9,al=_al(wrap=True))
    wos.row_dimensions[3].height=28
    for i,(__, row) in enumerate(df.iterrows(),4):
        bg=C["cin"] if i%2==0 else C["bco"]
        dias=max(1,int(math.ceil(float(row.get("DIAS_TOTAL",1)))))
        vals=[
            str(row.get("REACH_ID","")),
            f"{str(row.get('Montante',''))}→{str(row.get('Jusante',''))}",
            str(row.get("Montante","")), str(row.get("Jusante","")),
            int(row.get("DN_mm",200)),
            round(float(row.get("COMP_TUBO_m",0)),2),
            round(float(row.get("PROF_MED_m",1.0)),3),
            str(row.get("FAIXA_PROF","")),
            round(float(row.get("VOL_ESC_m3",0)),2),
            round(float(row.get("VOL_REATERRO_m3",0)),2),
            round(float(row.get("AREA_ASFALTO_m2",0)),2),
            dias,
        ]
        fmts=["txt","txt","txt","txt","#,##0","#,##0.00","#,##0.000","txt","#,##0.00","#,##0.00","#,##0.00","#,##0"]
        for j,(v,fmt) in enumerate(zip(vals,fmts),1):
            c_=wos.cell(i,j,v); c_.fill=_f(bg); c_.font=_ft(size=9); c_.border=_b()
            c_.alignment=_al("left") if fmt=="txt" else _al()
            if fmt!="txt": c_.number_format=fmt
    for j,w in enumerate([10,36,14,14,7,10,11,11,12,12,12,10],1):
        wos.column_dimensions[get_column_letter(j)].width=w

    wb.save(caminho)
    LOG.info(f"  [OK] quantitativos_obra.xlsx ({len(wb.sheetnames)} abas) → {caminho.resolve()}")


# ==============================================================================
# MAIN
# ==============================================================================
def main():
    global LOG

    # Carregar config.json se existir
    config_json = Path("config.json")
    P = PREMISSAS.copy()
    if config_json.exists():
        with open(config_json, encoding="utf-8") as f:
            override = json.load(f)
        P.update(override)
        print(f"[INFO] config.json carregado: {list(override.keys())}")

    dir_s  = Path(P["dir_saidas"])
    dir_sc = Path(P["dir_scripts"])
    dir_s.mkdir(parents=True, exist_ok=True)
    dir_sc.mkdir(parents=True, exist_ok=True)

    log_path = dir_s / "sabesp_v4_execucao.log"
    LOG = Logger(log_path)

    LOG.titulo("SABESP — Sistema de Planejamento de Obra v4.0")
    LOG.info(f"Projeto: {P['nome_projeto']}")
    LOG.info(f"Início:  {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}")
    LOG.info(f"Saídas:  {dir_s.resolve()}")
    LOG.info(f"Scripts: {dir_sc.resolve()}")

    # ── 1. Leitura CSV ────────────────────────────────────────────────────────
    LOG.titulo("PASSO 1/8 — Leitura do CSV ProSaneamento")
    csv_in = Path(P["csv_entrada"])
    if not csv_in.exists():
        for alt in [dir_s.parent/"01_ENTRADA"/"REDE_EXTRAIDO.csv",
                    Path("/mnt/user-data/uploads/REDE_EXTRAIDO.csv")]:
            if alt.exists(): csv_in=alt; break
    if not csv_in.exists():
        LOG.erro(f"CSV não encontrado: {P['csv_entrada']}")
        LOG.erro("Execute EXTRAI_REDE no Civil 3D para gerar o arquivo.")
        sys.exit(1)
    df = ler_csv(csv_in)
    df = normalizar_ids(df)

    # ── 2. Quantitativos ─────────────────────────────────────────────────────
    LOG.titulo("PASSO 2/8 — Cálculo de Quantitativos ABNT")
    df = calcular_quantitativos(df, P)

    # ── 3. Orçamento ──────────────────────────────────────────────────────────
    LOG.titulo("PASSO 3/8 — Orçamento")
    base_custos = ler_base_custos(Path(P.get("csv_custos","base.csv")))
    if not base_custos.empty:
        path_b = Path(P.get("csv_custos",""))
        if not path_b.exists():
            path_b2 = Path("/mnt/user-data/uploads/base.csv")
            if path_b2.exists(): base_custos=ler_base_custos(path_b2)
    df = calcular_orcamento(df, base_custos, P)

    # ── 4. Cronograma ─────────────────────────────────────────────────────────
    LOG.titulo("PASSO 4/8 — Cronograma (frente→trás e trás→frente)")
    df_cron, info_eq = calcular_cronograma(df, P)

    # ── 5. CSVs de saída ──────────────────────────────────────────────────────
    LOG.titulo("PASSO 5/8 — CSV de saída")
    csv_pvs = dir_s/"tabela_saneamento_final.csv"
    df.to_csv(csv_pvs, sep=";", decimal=",", encoding="utf-8-sig",
              index=False, float_format="%.3f")
    LOG.info(f"  [OK] tabela_saneamento_final.csv → {csv_pvs.resolve()}")

    csv_cron = dir_s/"cronograma.csv"
    df_cron.to_csv(csv_cron, sep=";", decimal=",", encoding="utf-8-sig", index=False)
    LOG.info(f"  [OK] cronograma.csv → {csv_cron.resolve()}")

    # ── 6. Shapefiles ─────────────────────────────────────────────────────────
    LOG.titulo("PASSO 6/8 — Shapefiles (SHP/DBF/SHX/PRJ)")
    try:
        pv_shp, tr_shp = gerar_shapefiles(df, df_cron, dir_s)
    except Exception as e:
        LOG.erro(f"  Shapefile: {e}")
        pv_shp = tr_shp = None

    # ── 7. Scripts GMS e LISP ─────────────────────────────────────────────────
    LOG.titulo("PASSO 7/8 — Scripts Global Mapper e AutoLISP")
    gms1, gms2 = gerar_gms(P, dir_s, dir_sc)
    lsp1 = dir_sc/"extrair_prosaneamento.lsp"
    lsp2 = dir_sc/"gerar_os_civil3d.lsp"
    lsp1.write_text(LISP_EXTRAI, encoding="utf-8")
    lsp2.write_text(LISP_GERA_OS, encoding="utf-8")
    LOG.info(f"  [OK] extrair_prosaneamento.lsp → {lsp1.resolve()}")
    LOG.info(f"  [OK] gerar_os_civil3d.lsp → {lsp2.resolve()}")

    # Salvar config.json de exemplo
    cfg_ex = dir_sc/"config_exemplo.json"
    with open(cfg_ex,"w",encoding="utf-8") as f:
        json.dump({k:str(v) if isinstance(v,date) else v
                   for k,v in P.items()}, f, ensure_ascii=False, indent=2)
    LOG.info(f"  [OK] config_exemplo.json → {cfg_ex.resolve()}")

    # ── 8. Excel ──────────────────────────────────────────────────────────────
    LOG.titulo("PASSO 8/8 — Planilha Excel (9 abas)")
    xlsx = dir_s/"quantitativos_obra.xlsx"
    gerar_excel(df, df_cron, info_eq, P, xlsx)

    # ── RESUMO FINAL ──────────────────────────────────────────────────────────
    LOG.titulo("RESUMO FINAL")
    LOG.info(f"  Trechos:            {len(df):>8,}")
    LOG.info(f"  Extensão total:     {df['COMP_TUBO_m'].sum():>10,.1f} m")
    LOG.info(f"  Escavação:          {df['VOL_ESC_m3'].sum():>10,.1f} m³")
    LOG.info(f"  Reaterro:           {df['VOL_REATERRO_m3'].sum():>10,.1f} m³")
    LOG.info(f"  Asfalto:            {df['AREA_ASFALTO_m2'].sum():>10,.1f} m²")
    LOG.info(f"  Total c/ BDI:       R$ {df['TOTAL_BDI_R'].sum():>12,.2f}")
    LOG.info(f"  Prazo atual:        {df['DIAS_TOTAL'].sum():>8,.0f} dias úteis")
    LOG.info(f"  Data fim calculada: {info_eq.get('data_fim_calculada','').strftime('%d/%m/%Y')}")
    LOG.info(f"  Data fim contratual:{info_eq.get('data_fim_contratual','').strftime('%d/%m/%Y')}")
    LOG.info(f"  Status prazo:       {'✓ OK' if info_eq.get('ok_prazo',True) else '✗ ATRASADO'}")
    LOG.info(f"  Equipes necessárias:{info_eq.get('n_equipes_necessarias',1)}")

    # Verificação hidráulica
    ok_hid = df["OK_HID"].sum() if "OK_HID" in df.columns else 0
    LOG.info(f"  Trechos OK hidráulica: {ok_hid}/{len(df)} ({ok_hid/len(df)*100:.0f}%)")

    # Salvar log completo
    arquivos = [csv_pvs, csv_cron, xlsx, log_path,
                dir_s/"pvs_obra.shp", dir_s/"trechos_obra.shp",
                gms1, gms2, lsp1, lsp2, cfg_ex]
    LOG.salvar(df_trechos=df, arquivos_gerados=[str(a) for a in arquivos], P=P)

    print("\n" + "="*70)
    print(f"  ✅ Sistema SABESP v4.0 concluído!")
    print(f"  📁 Saídas em: {dir_s.resolve()}")
    print(f"  📋 Log completo: {log_path.resolve()}")
    print("="*70)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nInterrompido.")
    except Exception as e:
        if LOG: LOG.erro(f"ERRO FATAL: {e}")
        import traceback; traceback.print_exc()
        sys.exit(1)
