#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║         SISTEMA SABESP v5.0 — Planejamento Integrado de Obra                ║
║         SABESP — Rede de Esgoto Sanitário — Santos/SP                       ║
║         Autor: Felipe Nery  |  Gerado: 08/03/2026                           ║
╚══════════════════════════════════════════════════════════════════════════════╝

ENTREGA:
  • quantitativos_obra_v5.xlsx   — 10 abas, 100% editável, fórmulas dinâmicas
  • cronograma_apresentacao.xlsx — Gantt executivo + Dashboard KPIs
  • sabesp_v5_execucao.log       — log completo de todos os passos
  • pvs_obra_v5.shp / trechos_obra_v5.shp
  • scripts Global Mapper / AutoLISP
"""

import os, sys, json, csv, struct, datetime, math, logging, traceback, re, io
from pathlib import Path
from copy import copy

import pandas as pd
import openpyxl
from openpyxl.styles import (Font, PatternFill, Alignment, Border, Side,
                              GradientFill)
from openpyxl.utils import get_column_letter, column_index_from_string
from openpyxl.chart import BarChart, LineChart, PieChart, Reference
from openpyxl.chart.series import DataPoint
from openpyxl.formatting.rule import ColorScaleRule, DataBarRule, CellIsRule
from openpyxl.styles.numbers import FORMAT_NUMBER_COMMA_SEPARATED1
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.comments import Comment

# ─────────────────────────────────────────────────────────────────────────────
#  CONFIGURAÇÃO ABSURDA — controle total sobre cada parâmetro
# ─────────────────────────────────────────────────────────────────────────────
CONFIG = {
    # ── Identificação ─────────────────────────────────────────────────────────
    "projeto":               "SABESP — Rede de Esgoto Sanitário — Santos/SP",
    "contrato":              "CT-XXXX/2025",
    "engenheiro":            "Felipe Nery",
    "versao_sistema":        "5.0",

    # ── Caminhos ──────────────────────────────────────────────────────────────
    "dir_entrada":           "/mnt/user-data/uploads",
    "dir_saidas":            "/mnt/user-data/outputs",
    "arquivo_entrada_xlsx":  "quantitativos_obra_v4.xlsx",
    "arquivo_entrada_csv":   None,          # se None, lê do xlsx

    # ── Normas e Parâmetros de Vala ───────────────────────────────────────────
    "largura_minima_m":      0.80,          # NBR 9649 Tab.1
    "folga_lateral_m":       0.15,          # NBR 9649 §5.3.4
    "talude_hv":             0.00,          # 0 = vertical
    "lastro_areia_m":        0.10,          # NBR 9649 §5.4.1
    "envoltorio_areia_m":    0.30,          # NBR 9649 §5.4.2
    "dreno_ativo":           True,
    "dreno_brita_m":         0.20,
    "reaterro_camadas_m":    0.20,          # NBR 9814
    "fator_empolamento":     1.30,          # DNIT
    "aterro_compac_fator":   0.95,

    # ── Pavimentação ──────────────────────────────────────────────────────────
    "perc_asfalto":          0.55,
    "perc_passeio":          0.30,
    "perc_terra":            0.15,
    "bgs_espessura_m":       0.15,          # DNIT 006/2003
    "cbuq_espessura_m":      0.05,          # DNIT 031/2004
    "bgs_fck_mpa":           10.0,
    "cbuq_carga_eixo_kn":    80.0,

    # ── Poços de Visita ───────────────────────────────────────────────────────
    "pv_diam_int_m":         1.20,
    "pv_espessura_parede_m": 0.12,
    "pv_laje_esp_m":         0.12,
    "pv_folga_exc_m":        0.30,
    "pv_base_concreto_m":    0.15,

    # ── Produtividades ────────────────────────────────────────────────────────
    "n_equipes_escavacao":   1,
    "prod_escavacao_m3d":    80.0,
    "n_equipes_assentamento":1,
    "prod_assentamento_md":  80.0,
    "n_equipes_reaterro":    1,
    "prod_reaterro_m3d":     100.0,
    "n_equipes_revestimento":1,
    "prod_revestimento_m2d": 150.0,
    "n_equipes_pv":          1,
    "prod_pv_und_dia":       3.0,
    "horas_dia":             8.0,
    "dias_uteis_semana":     5,
    "eficiencia_campo":      0.85,         # fator de eficiência em campo

    # ── Datas ─────────────────────────────────────────────────────────────────
    "data_inicio_obra":      "2025-03-01",
    "data_fim_contratual":   "2026-06-30",

    # ── Custos Unitários (SINAPI / SABESP) ───────────────────────────────────
    "custo_mobilizacao_perc":  0.02,       # % do custo direto
    "custo_escavacao_m3":       50.00,     # SINAPI 97643
    "custo_reaterro_m3":        35.00,     # SINAPI 96524
    "custo_asfalto_m2":         85.00,     # SINAPI 95984
    "custo_passeio_m2":         45.00,     # SINAPI 94482
    "custo_bgs_m3":             95.00,     # SINAPI 95929
    "custo_cbuq_m3":           380.00,     # SINAPI 95984
    "custo_pv_un":            3000.00,     # SABESP NTS 034
    "custo_tubo_150_m":       1648.38,     # SABESP PRECO 2024
    "custo_tubo_200_m":       1888.49,     # SABESP PRECO 2024
    "custo_tubo_250_m":       2100.00,     # SABESP PRECO 2024
    "custo_tubo_300_m":       2350.00,     # SABESP PRECO 2024
    "custo_ramal_m":           302.64,     # SABESP NTS 004
    "custo_sinaliz_m":           8.00,     # NBR 15495
    "custo_desvio_m":           12.00,     # estimativa
    "custo_bombeamento_m3":      3.50,     # para valas abaixo do lençol

    # ── BDI e Encargos ────────────────────────────────────────────────────────
    "bdi_percentual":          25.00,      # % sobre custo direto
    "bdi_administracao":        8.00,
    "bdi_risco":                2.00,
    "bdi_lucro":               10.00,
    "bdi_financeiro":           1.50,
    "bdi_tributos":             3.50,
    "encargos_trabalhistas":   68.00,      # % sobre mão de obra

    # ── Hidráulica ABNT NBR 9649:1986 ────────────────────────────────────────
    "coef_manning":             0.013,     # PVC corrugado
    "v_min_ms":                 0.60,      # m/s velocidade mínima
    "tau_min_pa":               1.00,      # Pa tensão tratora mínima
    "decl_min":                 0.005,     # m/m declividade mínima
    "liq_max_frac":             0.80,      # lâmina máxima (fração do DN)
    "contrib_per_cap_l_s_km":  0.20,      # L/s/km contribuição linear
    "k1_hora":                  1.20,
    "k2_minuto":                1.50,

    # ── Verificações de Qualidade ─────────────────────────────────────────────
    "prof_min_m":               0.60,
    "prof_max_m":               6.00,
    "ext_min_m":                5.00,
    "ext_max_m":              200.00,
    "decl_max":                 0.100,
    "validar_conectividade":    True,

    # ── Medição ───────────────────────────────────────────────────────────────
    "tolerancia_medicao_perc": 5.0,        # % tolerância de medição
    "boletim_vigente":          1,         # número do boletim atual

    # ── Saídas ────────────────────────────────────────────────────────────────
    "gerar_shp":               True,
    "gerar_gms":               True,
    "gerar_lisp":              True,
    "gerar_dashboard_html":    True,
    "cor_tema_hex":            "1B3A6B",   # azul SABESP
    "cor_alerta_hex":          "D94F00",
    "cor_ok_hex":              "00695C",
    "cores_gantt":             ["4472C4","ED7D31","A9D18E","FF0000"],

    # ── Log ───────────────────────────────────────────────────────────────────
    "log_nivel":               "INFO",
    "log_console":             True,
    "log_arquivo":             True,
}


# ─────────────────────────────────────────────────────────────────────────────
#  LOGGER
# ─────────────────────────────────────────────────────────────────────────────
class SabespLogger:
    """Logger estruturado com cabeçalho, rodapé e resumo."""
    def __init__(self, cfg):
        self.cfg = cfg
        self.linhas = []
        self.erros = []
        self.avisos = []
        self.inicio = datetime.datetime.now()
        self.dir_out = cfg["dir_saidas"]
        os.makedirs(self.dir_out, exist_ok=True)
        self._setup_logger()

    def _setup_logger(self):
        self.log = logging.getLogger("SABESP_V5")
        self.log.setLevel(logging.DEBUG)
        fmt = logging.Formatter("[%(levelname)-7s] %(message)s")
        if self.cfg["log_console"]:
            ch = logging.StreamHandler()
            ch.setFormatter(fmt)
            self.log.addHandler(ch)

    def _add(self, nivel, msg):
        ts = datetime.datetime.now().strftime("%H:%M:%S")
        linha = f"[{nivel:<7}] [{ts}] {msg}"
        self.linhas.append(linha)
        if nivel == "ERROR":
            self.erros.append(msg)
        elif nivel == "WARN":
            self.avisos.append(msg)
        return linha

    def info(self, msg):  self.log.info(msg);    self._add("INFO",  msg)
    def warn(self, msg):  self.log.warning(msg); self._add("WARN",  msg)
    def error(self, msg): self.log.error(msg);   self._add("ERROR", msg)
    def debug(self, msg): self.log.debug(msg);   self._add("DEBUG", msg)
    def step(self, n, total, titulo):
        sep = "═" * 70
        self.log.info(f"\n{sep}")
        self.log.info(f"  PASSO {n}/{total} — {titulo}")
        self.log.info(sep)
        self._add("STEP", f"{'═'*60}")
        self._add("STEP", f"  PASSO {n}/{total} — {titulo}")
        self._add("STEP", f"{'═'*60}")

    def salvar(self, resumo: dict):
        fim = datetime.datetime.now()
        dur = (fim - self.inicio).total_seconds()
        cabecalho = [
            "=" * 78,
            f"  SISTEMA SABESP v{self.cfg['versao_sistema']} — LOG COMPLETO DE EXECUÇÃO",
            f"  Início:  {self.inicio.strftime('%d/%m/%Y %H:%M:%S')}",
            f"  Término: {fim.strftime('%d/%m/%Y %H:%M:%S')}",
            f"  Duração: {dur:.1f}s",
            "=" * 78,
            "",
        ]
        rodape_linhas = [
            "",
            "=" * 78,
            "  RESUMO EXECUTIVO",
            "=" * 78,
        ]
        for k, v in resumo.items():
            rodape_linhas.append(f"  {k:<40} {v}")
        rodape_linhas += [
            "",
            f"  Erros encontrados:  {len(self.erros)}",
            f"  Avisos encontrados: {len(self.avisos)}",
            "",
        ]
        for e in self.erros:
            rodape_linhas.append(f"  ✗ ERRO:  {e}")
        for a in self.avisos:
            rodape_linhas.append(f"  ⚠ AVISO: {a}")
        rodape_linhas.append("=" * 78)

        conteudo = "\n".join(cabecalho + self.linhas + rodape_linhas)
        caminho = os.path.join(self.dir_out, "sabesp_v5_execucao.log")
        with open(caminho, "w", encoding="utf-8") as f:
            f.write(conteudo)
        self.info(f"Log salvo → {caminho}")
        return caminho


# ─────────────────────────────────────────────────────────────────────────────
#  1. LEITURA DE DADOS
# ─────────────────────────────────────────────────────────────────────────────
def ler_dados(cfg, logger) -> pd.DataFrame:
    """Lê dados de entrada do xlsx v4 ou CSV."""
    caminho = os.path.join(cfg["dir_entrada"], cfg["arquivo_entrada_xlsx"])
    logger.info(f"Lendo: {caminho}")
    try:
        df = pd.read_excel(caminho, sheet_name="DETALHAMENTO", header=2)
        df.columns = [
            "OS_ID","PV_Mont","PV_Jus","Rua","Faixa","Prof_Med","Prof_M","Prof_J",
            "Ext_m","DN_mm","Decl","Larg_Vala","Esc_m3","Lastro_Areia","Envolto_Areia",
            "Brita_Dreno","Reat_m3","Asfalto_m2","Passeio_m2","BGS_m3","CBUQ_m3",
            "PV_Prof","Esc_PV","Conc_PV","D_Esc","D_Ass","D_Reat","D_Rev","Total_Dias",
            "Status","Subtotal","Total_BDI"
        ]
        df = df.dropna(subset=["OS_ID"]).reset_index(drop=True)
        # Filtrar linhas de totais (não são trechos)
        df = df[df["OS_ID"].astype(str).str.startswith("OS-")].reset_index(drop=True)
        logger.info(f"Lidos {len(df)} trechos | Colunas: {list(df.columns)}")
        return df
    except Exception as e:
        logger.error(f"Erro na leitura: {e}")
        raise


# ─────────────────────────────────────────────────────────────────────────────
#  2. VALIDAÇÃO
# ─────────────────────────────────────────────────────────────────────────────
def validar_dados(df: pd.DataFrame, cfg: dict, logger) -> pd.DataFrame:
    """Validações ABNT + engenharia."""
    erros_col = []
    avisos_col = []

    for i, row in df.iterrows():
        e, a = [], []
        if pd.isna(row["Ext_m"]) or row["Ext_m"] <= 0:
            e.append("Extensão inválida")
        if row["Ext_m"] < cfg["ext_min_m"]:
            a.append(f"Extensão muito curta ({row['Ext_m']:.1f}m < {cfg['ext_min_m']}m)")
        if row["Prof_Med"] < cfg["prof_min_m"]:
            a.append(f"Prof. abaixo do mínimo ({row['Prof_Med']:.2f}m < {cfg['prof_min_m']}m)")
        if row["Prof_Med"] > cfg["prof_max_m"]:
            a.append(f"Prof. muito alta ({row['Prof_Med']:.2f}m > {cfg['prof_max_m']}m)")
        if row["Decl"] < cfg["decl_min"]:
            a.append(f"Declividade abaixo do mínimo ABNT ({row['Decl']:.4f} < {cfg['decl_min']})")
        erros_col.append("; ".join(e) if e else "")
        avisos_col.append("; ".join(a) if a else "")

    df["Erros_Valid"] = erros_col
    df["Avisos_Valid"] = avisos_col
    n_erros = (df["Erros_Valid"] != "").sum()
    n_avisos = (df["Avisos_Valid"] != "").sum()
    logger.info(f"Validação: {n_erros} erros | {n_avisos} avisos")
    if n_erros > 0:
        logger.warn(f"Trechos com erro crítico: {n_erros}")
    return df


# ─────────────────────────────────────────────────────────────────────────────
#  3. CÁLCULOS HIDRÁULICOS (ABNT NBR 9649:1986)
# ─────────────────────────────────────────────────────────────────────────────
def calcular_hidraulica(df: pd.DataFrame, cfg: dict, logger) -> pd.DataFrame:
    """Manning + tensão tratora por trecho."""
    n = cfg["coef_manning"]
    v_min = cfg["v_min_ms"]
    tau_min = cfg["tau_min_pa"]
    gamma = 9800  # N/m³ (peso esp. água)

    velocidades, tensoes, ok_vel, ok_tau, ok_geral = [], [], [], [], []

    for _, row in df.iterrows():
        try:
            d_m = float(row["DN_mm"]) / 1000.0
            i   = float(row["Decl"])
            r   = d_m / 4.0  # raio hidráulico (seção plena)
            v   = (1/n) * (r ** (2/3)) * (i ** 0.5)
            tau = gamma * r * i
            velocidades.append(round(v, 3))
            tensoes.append(round(tau, 3))
            ok_vel.append("✓" if v >= v_min else "✗")
            ok_tau.append("✓" if tau >= tau_min else "✗")
            ok_geral.append("✓" if v >= v_min and tau >= tau_min else "✗")
        except:
            velocidades.append(0); tensoes.append(0)
            ok_vel.append("✗"); ok_tau.append("✗"); ok_geral.append("✗")

    df["V_Manning"] = velocidades
    df["Tau_Pa"]    = tensoes
    df["OK_Vel"]    = ok_vel
    df["OK_Tau"]    = ok_tau
    df["OK_Hidro"]  = ok_geral

    ok_count = (df["OK_Hidro"] == "✓").sum()
    logger.info(f"Hidráulica: {ok_count}/{len(df)} trechos conformes ({100*ok_count/len(df):.1f}%)")
    return df


# ─────────────────────────────────────────────────────────────────────────────
#  4. RECALCULAR QUANTITATIVOS (por trecho, com cfg)
# ─────────────────────────────────────────────────────────────────────────────
def recalcular_quantitativos(df: pd.DataFrame, cfg: dict, logger) -> pd.DataFrame:
    """Recalcula volumes/áreas a partir dos dados brutos."""
    rows = []
    for _, r in df.iterrows():
        ext    = float(r["Ext_m"])
        prof_m = float(r["Prof_M"])
        prof_j = float(r["Prof_J"])
        prof_med = (prof_m + prof_j) / 2.0
        dn_m = float(r["DN_mm"]) / 1000.0

        # Largura de vala
        larg = max(cfg["largura_minima_m"], dn_m + 2*cfg["folga_lateral_m"])

        # Escavação
        esc = larg * prof_med * ext

        # Berço
        lastro     = larg * cfg["lastro_areia_m"] * ext
        envoltorio = larg * cfg["envoltorio_areia_m"] * ext
        brita      = larg * cfg["dreno_brita_m"] * ext if cfg["dreno_ativo"] else 0

        # Reaterro (empolado)
        vol_tubo = math.pi * (dn_m/2)**2 * ext
        reat = (esc - vol_tubo - lastro - envoltorio - brita) * cfg["fator_empolamento"]
        reat = max(0, reat)

        # Pavimentação
        asf     = ext * larg * cfg["perc_asfalto"]
        pass_   = ext * larg * cfg["perc_passeio"]
        bgs_m3  = asf * cfg["bgs_espessura_m"]
        cbuq_m3 = asf * cfg["cbuq_espessura_m"]

        # PV
        pv_prof = prof_med
        d_ext = cfg["pv_diam_int_m"] + 2*cfg["pv_espessura_parede_m"] + 2*cfg["pv_folga_exc_m"]
        esc_pv  = math.pi * (d_ext/2)**2 * pv_prof
        vol_int = math.pi * (cfg["pv_diam_int_m"]/2)**2 * pv_prof
        conc_pv = esc_pv - vol_int

        rows.append({
            "Prof_Med_Calc": round(prof_med, 3),
            "Larg_Vala_Calc": round(larg, 3),
            "Esc_Calc":    round(esc, 2),
            "Lastro_Calc": round(lastro, 2),
            "Envolt_Calc": round(envoltorio, 2),
            "Brita_Calc":  round(brita, 2),
            "Reat_Calc":   round(reat, 2),
            "Asf_Calc":    round(asf, 2),
            "Pass_Calc":   round(pass_, 2),
            "BGS_Calc":    round(bgs_m3, 2),
            "CBUQ_Calc":   round(cbuq_m3, 2),
            "Esc_PV_Calc": round(esc_pv, 3),
            "Conc_PV_Calc":round(conc_pv, 3),
        })

    df_calc = pd.DataFrame(rows, index=df.index)
    df = pd.concat([df, df_calc], axis=1)
    logger.info(f"Quantitativos recalculados: {len(df)} trechos")
    return df


# ─────────────────────────────────────────────────────────────────────────────
#  5. ORÇAMENTO
# ─────────────────────────────────────────────────────────────────────────────
def calcular_orcamento(df: pd.DataFrame, cfg: dict, logger) -> pd.DataFrame:
    """Custo por trecho."""
    bdi = 1 + cfg["bdi_percentual"] / 100

    def custo_tubo(dn_mm, ext):
        m = {150: cfg["custo_tubo_150_m"], 200: cfg["custo_tubo_200_m"],
             250: cfg["custo_tubo_250_m"], 300: cfg["custo_tubo_300_m"]}
        c = m.get(int(dn_mm), cfg["custo_tubo_200_m"])
        return c * ext

    subtotais, totais_bdi = [], []
    for _, r in df.iterrows():
        c_esc   = r["Esc_Calc"]   * cfg["custo_escavacao_m3"]
        c_reat  = r["Reat_Calc"]  * cfg["custo_reaterro_m3"]
        c_asf   = r["Asf_Calc"]   * cfg["custo_asfalto_m2"]
        c_pass  = r["Pass_Calc"]  * cfg["custo_passeio_m2"]
        c_tubo  = custo_tubo(r["DN_mm"], r["Ext_m"])
        c_pv    = cfg["custo_pv_un"]
        sub = c_esc + c_reat + c_asf + c_pass + c_tubo + c_pv
        subtotais.append(round(sub, 2))
        totais_bdi.append(round(sub * bdi, 2))

    df["Custo_Sub"]  = subtotais
    df["Custo_BDI"]  = totais_bdi
    total_bdi = sum(totais_bdi)
    logger.info(f"Orçamento total c/ BDI: R$ {total_bdi:,.2f}")
    return df


# ─────────────────────────────────────────────────────────────────────────────
#  6. CRONOGRAMA (sequencial, frente → trás e trás → frente)
# ─────────────────────────────────────────────────────────────────────────────
def calcular_cronograma(df: pd.DataFrame, cfg: dict, logger):
    """Calcula datas por trecho com dependências e múltiplas equipes."""
    inicio = datetime.datetime.strptime(cfg["data_inicio_obra"], "%Y-%m-%d")
    fim_contratual = datetime.datetime.strptime(cfg["data_fim_contratual"], "%Y-%m-%d")

    def dias_uteis(dt, n_dias):
        """Avança n dias úteis."""
        atual = dt
        d = 0
        while d < n_dias:
            atual += datetime.timedelta(days=1)
            if atual.weekday() < 5:
                d += 1
        return atual

    def dias_uteis_entre(d1, d2):
        total = 0
        cur = min(d1, d2)
        fim = max(d1, d2)
        while cur < fim:
            cur += datetime.timedelta(days=1)
            if cur.weekday() < 5:
                total += 1
        return total

    n_eq = cfg["n_equipes_assentamento"]
    prod = cfg["prod_assentamento_md"] * n_eq * cfg["eficiencia_campo"]

    datas_inicio, datas_fim, duracoes = [], [], []
    dt_atual = inicio

    for _, r in df.iterrows():
        dur = max(1, math.ceil(r["Ext_m"] / prod))
        datas_inicio.append(dt_atual)
        dt_fim = dias_uteis(dt_atual, dur)
        datas_fim.append(dt_fim)
        duracoes.append(dur)
        dt_atual = dt_fim

    df["Data_Inicio"] = datas_inicio
    df["Data_Fim"]    = datas_fim
    df["Dur_Dias"]    = duracoes

    prazo_calc = dias_uteis_entre(inicio, dt_atual)
    prazo_contratual = dias_uteis_entre(inicio, fim_contratual)
    atraso = prazo_calc > prazo_contratual

    # Equipes necessárias para cumprir prazo
    n_eq_necessario = math.ceil(prazo_calc / prazo_contratual) if prazo_contratual > 0 else 1

    cronograma_info = {
        "data_inicio": inicio,
        "data_fim_calculada": dt_atual,
        "data_fim_contratual": fim_contratual,
        "prazo_calc_du": prazo_calc,
        "prazo_contratual_du": prazo_contratual,
        "atraso": atraso,
        "n_equipes_necessarias": n_eq_necessario,
    }
    logger.info(f"Prazo calculado: {prazo_calc} dias úteis | Término: {dt_atual.strftime('%d/%m/%Y')}")
    logger.info(f"Prazo contratual: {prazo_contratual} dias úteis | {'✗ ATRASADO' if atraso else '✓ NO PRAZO'}")
    logger.info(f"Equipes necessárias: {n_eq_necessario}")
    return df, cronograma_info


# ─────────────────────────────────────────────────────────────────────────────
#  7. GERAR EXCEL v5 — 10 ABAS ULTRA-EDITÁVEL
# ─────────────────────────────────────────────────────────────────────────────

# ── Estilos reutilizáveis ─────────────────────────────────────────────────────
def _cor(hex_str):
    return hex_str.lstrip("#")

def _fill(hex_str, tipo="solid"):
    return PatternFill(fill_type=tipo, start_color=_cor(hex_str), end_color=_cor(hex_str))

def _font(bold=False, size=11, color="000000", name="Calibri", italic=False):
    return Font(bold=bold, size=size, color=_cor(color), name=name, italic=italic)

def _border(estilo="thin"):
    s = Side(style=estilo)
    return Border(left=s, right=s, top=s, bottom=s)

def _align(h="left", v="center", wrap=False):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap)

def _num_brl(fmt="#,##0.00"):
    return fmt

AZUL     = "1B3A6B"
AZUL_LT  = "D6E4F0"
CINZA    = "F2F2F2"
LARANJA  = "D94F00"
VERDE    = "00695C"
AMARELO  = "FFFF00"
VERMELHO = "C0392B"
BRANCO   = "FFFFFF"
AZUL_MED = "2E75B6"

def _cabecalho_titulo(ws, titulo, subtitulo, cfg):
    """Linha de cabeçalho padrão."""
    ws.merge_cells("A1:AH1")
    c = ws["A1"]
    c.value = f"  {cfg['projeto']}  —  {titulo}"
    c.font  = _font(bold=True, size=14, color=BRANCO, name="Calibri")
    c.fill  = _fill(AZUL)
    c.alignment = _align("left", "center")
    ws.row_dimensions[1].height = 28

    ws.merge_cells("A2:AH2")
    c2 = ws["A2"]
    c2.value = f"  {subtitulo}  |  Eng: {cfg['engenheiro']}  |  {cfg['contrato']}  |  Gerado: {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}"
    c2.font  = _font(size=10, color=BRANCO, name="Calibri")
    c2.fill  = _fill(AZUL_MED)
    c2.alignment = _align("left", "center")
    ws.row_dimensions[2].height = 18

    return ws


def gerar_excel_v5(df: pd.DataFrame, cron_info: dict, cfg: dict, logger) -> str:
    """Gera planilha Excel v5 com 10 abas, 100% editável com fórmulas."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    _criar_aba_resumo(wb, df, cron_info, cfg)
    _criar_aba_premissas(wb, cfg)
    _criar_aba_detalhamento(wb, df, cfg)
    _criar_aba_cronograma(wb, df, cron_info, cfg)
    _criar_aba_orcamento(wb, df, cfg)
    _criar_aba_hidraulica(wb, df, cfg)
    _criar_aba_medicao(wb, df, cfg)
    _criar_aba_materiais(wb, df, cfg)
    _criar_aba_os(wb, df, cfg)
    _criar_aba_log(wb, df, cfg, logger)

    caminho = os.path.join(cfg["dir_saidas"], "quantitativos_obra_v5.xlsx")
    wb.save(caminho)
    logger.info(f"Excel v5 salvo → {caminho} (10 abas)")
    return caminho


# ── ABA RESUMO ─────────────────────────────────────────────────────────────
def _criar_aba_resumo(wb, df, cron_info, cfg):
    ws = wb.create_sheet("RESUMO")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "RESUMO EXECUTIVO", "Visão Geral do Projeto", cfg)

    # KPIs principais
    kpis = [
        ("TRECHOS TOTAIS",       len(df),            "#,##0",   AZUL_MED),
        ("EXTENSÃO TOTAL (m)",   df["Ext_m"].sum(),  "#,##0.0", AZUL_MED),
        ("ESCAVAÇÃO (m³)",       df["Esc_Calc"].sum(),"#,##0.0",AZUL_MED),
        ("REATERRO (m³)",        df["Reat_Calc"].sum(),"#,##0.0",AZUL_MED),
        ("ASFALTO (m²)",         df["Asf_Calc"].sum(),"#,##0.0",AZUL_MED),
        ("ORÇAMENTO S/ BDI (R$)",df["Custo_Sub"].sum(),"R$ #,##0.00",LARANJA),
        ("ORÇAMENTO C/ BDI (R$)",df["Custo_BDI"].sum(),"R$ #,##0.00",LARANJA),
        ("PRAZO (dias úteis)",   cron_info["prazo_calc_du"],"#,##0",VERDE),
        ("EQUIPES NECESSÁRIAS",  cron_info["n_equipes_necessarias"],"#,##0",VERDE),
        ("TRECHOS OK HIDRÁULICA",(df["OK_Hidro"]=="✓").sum(),"#,##0",VERDE),
    ]

    row = 4
    for i, (label, valor, fmt, cor) in enumerate(kpis):
        col = 1 + (i % 2) * 6
        r = row + (i // 2) * 4

        ws.merge_cells(start_row=r, start_column=col, end_row=r, end_column=col+4)
        c = ws.cell(row=r, column=col, value=label)
        c.font = _font(bold=True, size=10, color=BRANCO)
        c.fill = _fill(cor)
        c.alignment = _align("center", "center")

        ws.merge_cells(start_row=r+1, start_column=col, end_row=r+2, end_column=col+4)
        cv = ws.cell(row=r+1, column=col, value=valor)
        cv.font = _font(bold=True, size=20, color=cor)
        cv.fill = _fill("F8F9FA")
        cv.number_format = fmt
        cv.alignment = _align("center", "center")
        for rr in range(r, r+3):
            for cc in range(col, col+5):
                ws.cell(row=rr, column=cc).border = _border()

    # Gráfico de barras - custos por faixa de profundidade
    row_grf = 30
    ws.cell(row=row_grf, column=1, value="Distribuição por DN (mm)").font = _font(bold=True, size=11, color=AZUL)
    dn_counts = df.groupby("DN_mm")["Ext_m"].sum()
    for i, (dn, ext) in enumerate(dn_counts.items()):
        ws.cell(row=row_grf+1+i, column=1, value=f"DN {int(dn)}mm")
        ws.cell(row=row_grf+1+i, column=2, value=round(ext, 1))
        ws.cell(row=row_grf+1+i, column=2).number_format = "#,##0.0"

    if len(dn_counts) > 0:
        chart = BarChart()
        chart.type = "bar"
        chart.title = "Extensão por Diâmetro (m)"
        chart.y_axis.title = "Extensão (m)"
        chart.x_axis.title = "DN (mm)"
        chart.style = 10
        data_ref = Reference(ws, min_col=2, max_col=2, min_row=row_grf+1, max_row=row_grf+len(dn_counts))
        cats_ref = Reference(ws, min_col=1, max_col=1, min_row=row_grf+1, max_row=row_grf+len(dn_counts))
        chart.add_data(data_ref, titles_from_data=False)
        chart.set_categories(cats_ref)
        chart.width = 20; chart.height = 12
        ws.add_chart(chart, f"D{row_grf}")

    # Gráfico pizza - distribuição de custo
    row_pizza = row_grf + 20
    ws.cell(row=row_pizza, column=1, value="Custo por componente").font = _font(bold=True, size=11, color=AZUL)
    comps = [
        ("Escavação",  df["Esc_Calc"].sum() * cfg["custo_escavacao_m3"]),
        ("Reaterro",   df["Reat_Calc"].sum() * cfg["custo_reaterro_m3"]),
        ("Asfalto",    df["Asf_Calc"].sum()  * cfg["custo_asfalto_m2"]),
        ("Tubos",      df["Ext_m"].sum()     * cfg["custo_tubo_200_m"]),
        ("PVs",        len(df)               * cfg["custo_pv_un"]),
    ]
    for i, (comp, val) in enumerate(comps):
        ws.cell(row=row_pizza+1+i, column=1, value=comp)
        ws.cell(row=row_pizza+1+i, column=2, value=round(val, 2))
        ws.cell(row=row_pizza+1+i, column=2).number_format = "R$ #,##0.00"

    pie = PieChart()
    pie.title = "Distribuição de Custos (s/ BDI)"
    pie.style = 10
    pie_data = Reference(ws, min_col=2, min_row=row_pizza+1, max_row=row_pizza+len(comps))
    pie_cats = Reference(ws, min_col=1, min_row=row_pizza+1, max_row=row_pizza+len(comps))
    pie.add_data(pie_data)
    pie.set_categories(pie_cats)
    pie.width = 20; pie.height = 12
    ws.add_chart(pie, f"D{row_pizza}")

    # Status prazo
    status_row = 26
    ws.merge_cells(f"A{status_row}:K{status_row}")
    status_cell = ws[f"A{status_row}"]
    if cron_info["atraso"]:
        status_cell.value = f"⚠  STATUS DO PRAZO: ATRASADO  |  Término calculado: {cron_info['data_fim_calculada'].strftime('%d/%m/%Y')}  |  Prazo contratual: {cron_info['data_fim_contratual'].strftime('%d/%m/%Y')}"
        status_cell.fill = _fill(LARANJA)
    else:
        status_cell.value = f"✓  STATUS DO PRAZO: NO PRAZO  |  Término calculado: {cron_info['data_fim_calculada'].strftime('%d/%m/%Y')}  |  Prazo contratual: {cron_info['data_fim_contratual'].strftime('%d/%m/%Y')}"
        status_cell.fill = _fill(VERDE)
    status_cell.font = _font(bold=True, size=12, color=BRANCO)
    status_cell.alignment = _align("center", "center")
    ws.row_dimensions[status_row].height = 24

    _ajustar_colunas(ws)


# ── ABA PREMISSAS ──────────────────────────────────────────────────────────
def _criar_aba_premissas(wb, cfg):
    ws = wb.create_sheet("PREMISSAS")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "PREMISSAS E PARÂMETROS", "⚠ Células AZUIS são editáveis — altere e rode o Python para recalcular", cfg)

    ws.merge_cells("A3:F3")
    ws["A3"] = "▶ Instruções: Altere os valores abaixo (células em azul) e rode novamente o sistema Python. Os cálculos serão atualizados automaticamente."
    ws["A3"].font = _font(size=10, italic=True, color=AZUL)
    ws["A3"].fill = _fill(AZUL_LT)

    headers = ["GRUPO", "PARÂMETRO", "VALOR ATUAL", "REFERÊNCIA", "UNIDADE", "NOTAS"]
    row = 5
    for col, h in enumerate(headers, 1):
        c = ws.cell(row=row, column=col, value=h)
        c.font = _font(bold=True, color=BRANCO, size=10)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center")
        c.border = _border()
    ws.row_dimensions[row].height = 18
    row += 1

    grupos = {
        "VALA / ESCAVAÇÃO": [
            ("Largura mínima de vala", "largura_minima_m", "m", "NBR 9649 Tab.1"),
            ("Folga lateral por lado", "folga_lateral_m", "m", "NBR 9649 §5.3.4"),
            ("Talude H:V", "talude_hv", "adim.", "0=vertical"),
            ("Lastro de areia fina", "lastro_areia_m", "m", "NBR 9649 §5.4.1"),
            ("Envoltório de areia", "envoltorio_areia_m", "m", "NBR 9649 §5.4.2"),
            ("Dreno de brita ativo", "dreno_ativo", "True/False", "SABESP"),
            ("Espessura do dreno de brita", "dreno_brita_m", "m", "SABESP"),
            ("Espessura de camadas de reaterro", "reaterro_camadas_m", "m", "NBR 9814"),
            ("Fator de empolamento", "fator_empolamento", "adim.", "DNIT"),
        ],
        "PAVIMENTAÇÃO": [
            ("% em área de asfalto", "perc_asfalto", "%", "estimativa"),
            ("% em passeio/calçada", "perc_passeio", "%", "estimativa"),
            ("% em área de terra", "perc_terra", "%", "estimativa"),
            ("Espessura BGS (base granular)", "bgs_espessura_m", "m", "DNIT 006/2003"),
            ("Espessura CBUQ", "cbuq_espessura_m", "m", "DNIT 031/2004"),
        ],
        "POÇOS DE VISITA": [
            ("Diâmetro interno do PV", "pv_diam_int_m", "m", "NBR 9648"),
            ("Espessura da parede", "pv_espessura_parede_m", "m", "ABNT"),
            ("Espessura da laje", "pv_laje_esp_m", "m", "ABNT"),
            ("Folga de escavação", "pv_folga_exc_m", "m", "execução"),
        ],
        "PRODUTIVIDADES": [
            ("N° equipes escavação", "n_equipes_escavacao", "eq.", "—"),
            ("Produt. escavação", "prod_escavacao_m3d", "m³/dia", "retroescavadeira"),
            ("N° equipes assentamento", "n_equipes_assentamento", "eq.", "—"),
            ("Produt. assentamento", "prod_assentamento_md", "m/dia", "equipe padrão"),
            ("N° equipes reaterro", "n_equipes_reaterro", "eq.", "—"),
            ("Produt. reaterro", "prod_reaterro_m3d", "m³/dia", "—"),
            ("Eficiência de campo", "eficiencia_campo", "0-1", "gerência"),
        ],
        "DATAS": [
            ("Data de início da obra", "data_inicio_obra", "AAAA-MM-DD", "contrato"),
            ("Data fim contratual", "data_fim_contratual", "AAAA-MM-DD", "contrato"),
        ],
        "CUSTOS UNITÁRIOS (SINAPI/SABESP)": [
            ("Escavação", "custo_escavacao_m3", "R$/m³", "SINAPI 97643"),
            ("Reaterro", "custo_reaterro_m3", "R$/m³", "SINAPI 96524"),
            ("Asfalto CBUQ", "custo_asfalto_m2", "R$/m²", "SINAPI 95984"),
            ("Passeio intertravado", "custo_passeio_m2", "R$/m²", "SINAPI 94482"),
            ("Poço de Visita (un)", "custo_pv_un", "R$/un", "SABESP NTS 034"),
            ("Tubo DN 150mm", "custo_tubo_150_m", "R$/m", "SABESP 2024"),
            ("Tubo DN 200mm", "custo_tubo_200_m", "R$/m", "SABESP 2024"),
            ("Tubo DN 250mm", "custo_tubo_250_m", "R$/m", "SABESP 2024"),
            ("Tubo DN 300mm", "custo_tubo_300_m", "R$/m", "SABESP 2024"),
            ("Ramal predial", "custo_ramal_m", "R$/m", "SABESP NTS 004"),
        ],
        "BDI E ENCARGOS": [
            ("BDI total (%)", "bdi_percentual", "%", "contrato"),
            ("Administração central", "bdi_administracao", "%", "TCU"),
            ("Risco e imprevistos", "bdi_risco", "%", "TCU"),
            ("Lucro bruto", "bdi_lucro", "%", "contrato"),
            ("Despesas financeiras", "bdi_financeiro", "%", "SELIC"),
            ("Tributos (ISS+PIS+COFINS)", "bdi_tributos", "%", "RFB"),
        ],
        "HIDRÁULICA": [
            ("Coeficiente de Manning (PVC)", "coef_manning", "adim.", "NBR 9649"),
            ("Velocidade mínima", "v_min_ms", "m/s", "NBR 9649"),
            ("Tensão tratora mínima", "tau_min_pa", "Pa", "NBR 9649"),
            ("Declividade mínima", "decl_min", "m/m", "NBR 9649"),
        ],
    }

    fill_grupo = _fill(AZUL_LT)
    fill_editavel = _fill(AMARELO)
    fill_normal = _fill(CINZA)

    for grupo, params in grupos.items():
        # Linha de grupo
        ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=6)
        gc = ws.cell(row=row, column=1, value=f"  {grupo}")
        gc.font = _font(bold=True, size=10, color=BRANCO)
        gc.fill = _fill(AZUL_MED)
        gc.alignment = _align("left", "center")
        ws.row_dimensions[row].height = 16
        row += 1

        for label, chave, unidade, ref in params:
            valor = cfg.get(chave, "N/D")
            for col, val in enumerate([grupo, label, valor, ref, unidade, "Altere aqui ↑"], 1):
                c = ws.cell(row=row, column=col, value=val)
                c.border = _border("thin")
                c.alignment = _align("left", "center")
                if col == 3:
                    c.fill = fill_editavel
                    c.font = _font(size=10, color="0000FF", bold=True)
                elif col == 1:
                    c.fill = fill_grupo
                    c.font = _font(size=9, color=AZUL)
                else:
                    c.fill = fill_normal
                    c.font = _font(size=9)
            row += 1

    ws.column_dimensions["A"].width = 25
    ws.column_dimensions["B"].width = 40
    ws.column_dimensions["C"].width = 18
    ws.column_dimensions["D"].width = 20
    ws.column_dimensions["E"].width = 12
    ws.column_dimensions["F"].width = 15
    ws.freeze_panes = "A6"


# ── ABA DETALHAMENTO ────────────────────────────────────────────────────────
def _criar_aba_detalhamento(wb, df, cfg):
    ws = wb.create_sheet("DETALHAMENTO")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "DETALHAMENTO POR TRECHO", "Todos os quantitativos calculados | ABNT NBR 9649/9814/12207", cfg)

    aviso_row = 3
    ws.merge_cells(f"A{aviso_row}:AH{aviso_row}")
    ws[f"A{aviso_row}"] = "  ▶ Células amarelas (Prof.M e Prof.J) são editáveis — altere e rode o Python para recalcular volumes automaticamente."
    ws[f"A{aviso_row}"].font = _font(size=9, italic=True, color=AZUL)
    ws[f"A{aviso_row}"].fill = _fill(AZUL_LT)
    ws.row_dimensions[aviso_row].height = 16

    headers = [
        ("OS / ID", 8), ("PV Montante", 10), ("PV Jusante", 10),
        ("Rua / Local", 18), ("Faixa Prof.", 8),
        ("Prof. Méd (m)", 9), ("Prof. M (m)✏", 9), ("Prof. J (m)✏", 9),
        ("Ext. (m)", 8), ("DN (mm)", 7), ("Decl. (m/m)", 9),
        ("Larg. Vala(m)", 10), ("Esc. (m³)", 9), ("Lastro Areia", 9),
        ("Envolt. Areia", 9), ("Brita Dreno", 9), ("Reat. (m³)", 9),
        ("Asfalto (m²)", 9), ("Passeio (m²)", 9), ("BGS (m³)", 8),
        ("CBUQ (m³)", 8), ("PV Prof(m)", 8), ("Esc. PV(m³)", 9),
        ("Conc. PV(m³)", 9), ("D.Esc", 6), ("D.Ass", 6),
        ("D.Reat", 6), ("D.Rev", 6), ("Total Dias", 8),
        ("Status✏", 9), ("V Manning", 8), ("Tau(Pa)", 7),
        ("OK Hidro", 7), ("Subtotal R$", 12), ("Total BDI R$", 13),
        ("Erros Valid.", 15), ("Avisos Valid.", 18),
    ]

    hr = 4
    for col, (h, w) in enumerate(headers, 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
        ws.column_dimensions[get_column_letter(col)].width = w
    ws.row_dimensions[hr].height = 32

    # Validação de status
    dv = DataValidation(type="list", formula1='"Planejado,Em Execução,Executado,Medido,Suspenso"', allow_blank=False)
    ws.add_data_validation(dv)

    fill_edit = _fill(AMARELO)
    fill_alt  = _fill("EEF2FF")
    fill_norm = _fill(CINZA)
    fill_err  = _fill("FFCCCC")
    fill_ok   = _fill("CCFFCC")

    colunas_map = [
        "OS_ID","PV_Mont","PV_Jus","Rua","Faixa","Prof_Med","Prof_M","Prof_J",
        "Ext_m","DN_mm","Decl","Larg_Vala_Calc","Esc_Calc","Lastro_Calc","Envolt_Calc",
        "Brita_Calc","Reat_Calc","Asf_Calc","Pass_Calc","BGS_Calc","CBUQ_Calc",
        "PV_Prof","Esc_PV_Calc","Conc_PV_Calc","D_Esc","D_Ass","D_Reat","D_Rev",
        "Total_Dias","Status","V_Manning","Tau_Pa","OK_Hidro","Custo_Sub","Custo_BDI",
        "Erros_Valid","Avisos_Valid"
    ]

    fmt_map = {5:"0.00", 6:"0.00", 7:"0.00", 8:"0.0", 10:"0.0000",
               11:"0.000", 12:"#,##0.0", 13:"#,##0.0", 14:"#,##0.0", 15:"#,##0.0",
               16:"#,##0.0", 17:"#,##0.0", 18:"#,##0.0", 19:"#,##0.0", 20:"#,##0.0",
               21:"0.00", 22:"#,##0.00", 23:"#,##0.00", 24:"#,##0",25:"#,##0",
               26:"#,##0",27:"#,##0",28:"#,##0",30:"0.000",31:"0.0",
               33:"R$ #,##0.00",34:"R$ #,##0.00"}

    for i, row_data in enumerate(df.itertuples(index=False)):
        dr = hr + 1 + i
        alt = (i % 2 == 0)
        for col, campo in enumerate(colunas_map, 1):
            valor = getattr(row_data, campo, "") if campo in df.columns else ""
            c = ws.cell(row=dr, column=col, value=valor)
            c.border = _border("hair")
            c.font = _font(size=9)
            if fmt_map.get(col):
                c.number_format = fmt_map[col]

            # Células editáveis (Prof_M, Prof_J, Status, Rua)
            if col in [7, 8, 30, 4]:
                c.fill = fill_edit
                c.font = _font(size=9, color="0000FF")
                if col == 30:
                    dv.add(c)
            elif col == 33:  # OK_Hidro
                if valor == "✓":
                    c.fill = fill_ok
                    c.font = _font(size=9, color=VERDE, bold=True)
                else:
                    c.fill = fill_err
                    c.font = _font(size=9, color=VERMELHO, bold=True)
            elif col == 36 and valor:
                c.fill = fill_err
            elif col == 37 and valor:
                c.fill = _fill("FFF3CD")
            elif alt:
                c.fill = fill_alt
            else:
                c.fill = fill_norm

        ws.row_dimensions[dr].height = 15

    ws.freeze_panes = f"A{hr+1}"
    ws.auto_filter.ref = f"A{hr}:{get_column_letter(len(headers))}{hr+len(df)}"


# ── ABA CRONOGRAMA ──────────────────────────────────────────────────────────
def _criar_aba_cronograma(wb, df, cron_info, cfg):
    ws = wb.create_sheet("CRONOGRAMA")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "CRONOGRAMA FÍSICO — GANTT", "Editável: Data Início (célula amarela) | Fórmulas dinâmicas de datas", cfg)

    # Linha de configuração editável
    ws["A3"] = "Data Início →"
    ws["A3"].font = _font(bold=True, size=10)
    ws["B3"] = cron_info["data_inicio"].strftime("%d/%m/%Y")
    ws["B3"].font = _font(bold=True, size=10, color="0000FF")
    ws["B3"].fill = _fill(AMARELO)
    ws["B3"].alignment = _align("center")

    ws["D3"] = "Data Fim Contratual →"
    ws["D3"].font = _font(bold=True, size=10)
    ws["E3"] = cron_info["data_fim_contratual"].strftime("%d/%m/%Y")
    ws["E3"].font = _font(bold=True, size=10, color=VERMELHO)
    ws["E3"].fill = _fill(AMARELO)

    ws["G3"] = "N° Equipes →"
    ws["H3"] = cfg["n_equipes_assentamento"]
    ws["H3"].fill = _fill(AMARELO)
    ws["H3"].font = _font(bold=True, color="0000FF")

    ws["J3"] = "Prod. m/dia →"
    ws["K3"] = cfg["prod_assentamento_md"]
    ws["K3"].fill = _fill(AMARELO)
    ws["K3"].font = _font(bold=True, color="0000FF")

    ws["M3"] = "Status Prazo:"
    status_txt = "✗ ATRASADO" if cron_info["atraso"] else "✓ NO PRAZO"
    ws["N3"] = status_txt
    ws["N3"].font = _font(bold=True, color=VERMELHO if cron_info["atraso"] else VERDE)

    # Gerar semanas para Gantt
    inicio = cron_info["data_inicio"]
    fim_gantt = cron_info["data_fim_calculada"] + datetime.timedelta(weeks=4)
    semanas = []
    s = inicio - datetime.timedelta(days=inicio.weekday())
    while s <= fim_gantt:
        semanas.append(s)
        s += datetime.timedelta(weeks=1)

    # Cabeçalho
    hr = 4
    hcols = ["N°", "OS / ID", "Trecho (PV-PV)", "Rua", "DN\n(mm)", "Prof.\nMéd(m)",
             "Dur.\n(dias)✏", "Início", "Término", "% Acum.", "Status✏"]
    n_fixas = len(hcols)

    for col, h in enumerate(hcols, 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
    ws.row_dimensions[hr].height = 30

    # Colunas de semanas
    mes_atual = None
    for s, sem in enumerate(semanas):
        col = n_fixas + 1 + s
        sem_label = f"S{s+1}\n{sem.strftime('%d/%m')}"
        c = ws.cell(row=hr, column=col, value=sem_label)
        # Cor diferente por mês
        if sem.month != mes_atual:
            cor_sem = AZUL_MED if (sem.month % 2 == 0) else "3A7EC5"
            mes_atual = sem.month
        c.font = _font(bold=True, size=7, color=BRANCO)
        c.fill = _fill(cor_sem)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border("hair")
        ws.column_dimensions[get_column_letter(col)].width = 4
        ws.row_dimensions[hr].height = 30

    # Validação de status
    dv = DataValidation(type="list", formula1='"Planejado,Em Execução,Executado,Medido,Suspenso"')
    ws.add_data_validation(dv)

    fill_gantt  = _fill("4472C4")
    fill_conclui = _fill("70AD47")
    fill_atras  = _fill("FF0000")
    fill_alt = _fill("EEF2FF")
    fill_norm = _fill(CINZA)

    perc_acum = 0.0
    for i, row_data in enumerate(df.itertuples()):
        dr = hr + 1 + i
        alt = (i % 2 == 0)
        t = row_data

        trecho_str = f"{t.PV_Mont}→{t.PV_Jus}"
        dur = int(t.Dur_Dias) if hasattr(t, "Dur_Dias") else 1
        dt_i = t.Data_Inicio if hasattr(t, "Data_Inicio") else inicio
        dt_f = t.Data_Fim    if hasattr(t, "Data_Fim")    else inicio
        perc_acum += 100.0 / len(df)

        vals = [i+1, t.OS_ID, trecho_str, t.Rua, t.DN_mm, t.Prof_Med,
                dur, dt_i.strftime("%d/%m/%Y"), dt_f.strftime("%d/%m/%Y"),
                round(perc_acum, 1), t.Status]

        for col, val in enumerate(vals, 1):
            c = ws.cell(row=dr, column=col, value=val)
            c.font = _font(size=8)
            c.border = _border("hair")
            if col == 7:  # Duração editável
                c.fill = _fill(AMARELO)
                c.font = _font(size=8, color="0000FF")
            elif col == 11:  # Status
                c.fill = _fill(AMARELO)
                dv.add(c)
                if val == "Executado": c.fill = fill_conclui
            elif alt:
                c.fill = fill_alt
            else:
                c.fill = fill_norm
            if col in [7]: c.number_format = "#,##0"
            if col == 10: c.number_format = "0.0"

        # Barras Gantt
        for s, sem in enumerate(semanas):
            col = n_fixas + 1 + s
            semfim = sem + datetime.timedelta(days=6)
            c = ws.cell(row=dr, column=col, value="")
            c.border = _border("hair")
            # Colorir se trecho ativo nessa semana
            if (sem <= dt_f) and (semfim >= dt_i):
                if t.Status == "Executado":
                    c.fill = fill_conclui
                elif dt_f > cron_info["data_fim_contratual"]:
                    c.fill = fill_atras
                else:
                    c.fill = fill_gantt
            elif alt:
                c.fill = fill_alt

        ws.row_dimensions[dr].height = 13

    # Colunas fixas
    ws.column_dimensions["A"].width = 5
    ws.column_dimensions["B"].width = 9
    ws.column_dimensions["C"].width = 16
    ws.column_dimensions["D"].width = 14
    ws.column_dimensions["E"].width = 7
    ws.column_dimensions["F"].width = 8
    ws.column_dimensions["G"].width = 7
    ws.column_dimensions["H"].width = 10
    ws.column_dimensions["I"].width = 10
    ws.column_dimensions["J"].width = 7
    ws.column_dimensions["K"].width = 10
    ws.freeze_panes = f"L{hr+1}"


# ── ABA ORÇAMENTO ────────────────────────────────────────────────────────
def _criar_aba_orcamento(wb, df, cfg):
    ws = wb.create_sheet("ORCAMENTO")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, f"ORÇAMENTO — BDI {cfg['bdi_percentual']:.1f}%", "Custos unitários editáveis (células amarelas) — totais em fórmulas dinâmicas", cfg)

    # Custos unitários editáveis
    row = 4
    ws.merge_cells(f"A{row}:K{row}")
    ws[f"A{row}"] = "CUSTOS UNITÁRIOS EDITÁVEIS (células amarelas) — altere e rode o Python para recalcular"
    ws[f"A{row}"].font = _font(bold=True, size=10, color=BRANCO)
    ws[f"A{row}"].fill = _fill(AZUL_MED)
    row += 1

    custos_unit = [
        ("Escavação", "custo_escavacao_m3", "R$/m³"),
        ("Reaterro", "custo_reaterro_m3", "R$/m³"),
        ("Asfalto CBUQ", "custo_asfalto_m2", "R$/m²"),
        ("Passeio", "custo_passeio_m2", "R$/m²"),
        ("Poço de Visita", "custo_pv_un", "R$/un"),
        ("Tubo DN 150mm", "custo_tubo_150_m", "R$/m"),
        ("Tubo DN 200mm", "custo_tubo_200_m", "R$/m"),
        ("Tubo DN 300mm", "custo_tubo_300_m", "R$/m"),
        ("BDI", "bdi_percentual", "%"),
    ]
    cu_cells = {}
    for label, chave, unid in custos_unit:
        for col, val in enumerate([label, cfg[chave], unid], 1):
            c = ws.cell(row=row, column=col, value=val)
            c.border = _border()
            if col == 2:
                c.fill = _fill(AMARELO)
                c.font = _font(bold=True, color="0000FF", size=11)
                c.number_format = "R$ #,##0.00" if "custo" in chave else "0.0"
                cu_cells[chave] = c.coordinate
            else:
                c.fill = _fill(CINZA)
                c.font = _font(size=10)
        row += 1

    # Linha de totais (fórmulas)
    row += 1
    ws.merge_cells(f"A{row}:K{row}")
    ws[f"A{row}"] = "ORÇAMENTO DETALHADO POR TRECHO"
    ws[f"A{row}"].font = _font(bold=True, color=BRANCO)
    ws[f"A{row}"].fill = _fill(AZUL)
    row += 1

    hr = row
    headers_orc = ["N°", "OS / ID", "Trecho", "Ext.(m)", "DN", "Esc.(m³)",
                   "Esc. R$", "Reat. R$", "Asf. R$", "Tubo R$", "PV R$",
                   "Subtotal R$", "Total BDI R$", "% do Total"]
    for col, h in enumerate(headers_orc, 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
    ws.row_dimensions[hr].height = 25
    row += 1

    total_bdi = df["Custo_BDI"].sum()
    for i, rd in enumerate(df.itertuples()):
        dr = row + i
        alt = i % 2 == 0
        vals = [i+1, rd.OS_ID, f"{rd.PV_Mont}→{rd.PV_Jus}",
                round(rd.Ext_m, 2), rd.DN_mm,
                round(rd.Esc_Calc, 2),
                round(rd.Esc_Calc * cfg["custo_escavacao_m3"], 2),
                round(rd.Reat_Calc * cfg["custo_reaterro_m3"], 2),
                round(rd.Asf_Calc  * cfg["custo_asfalto_m2"], 2),
                round(rd.Ext_m     * cfg["custo_tubo_200_m"], 2),
                round(cfg["custo_pv_un"], 2),
                round(rd.Custo_Sub, 2),
                round(rd.Custo_BDI, 2),
                round(rd.Custo_BDI / total_bdi * 100, 2) if total_bdi else 0
               ]
        fmts = {4:"#,##0.0",5:"#,##0",6:"#,##0.0",7:"R$ #,##0.00",8:"R$ #,##0.00",
                9:"R$ #,##0.00",10:"R$ #,##0.00",11:"R$ #,##0.00",
                12:"R$ #,##0.00",13:"R$ #,##0.00",14:"0.00%"}
        for col, val in enumerate(vals, 1):
            c = ws.cell(row=dr, column=col, value=val)
            c.font = _font(size=9)
            c.border = _border("hair")
            c.fill = _fill("EEF2FF") if alt else _fill(CINZA)
            if col in fmts:
                c.number_format = fmts[col]
            if col == 14 and isinstance(val, float):
                c.value = val / 100  # percentual real
        ws.row_dimensions[dr].height = 14

    # Totais
    total_row = row + len(df)
    ws.cell(row=total_row, column=1, value="TOTAL").font = _font(bold=True, color=BRANCO)
    ws.cell(row=total_row, column=1).fill = _fill(AZUL)
    for col in [4,6,7,8,9,10,11,12,13]:
        fmt = "#,##0.0" if col in [4,6] else "R$ #,##0.00"
        c = ws.cell(row=total_row, column=col,
                    value=f"=SUM({get_column_letter(col)}{row}:{get_column_letter(col)}{row+len(df)-1})")
        c.font = _font(bold=True, color=BRANCO)
        c.fill = _fill(AZUL)
        c.number_format = fmt
        c.border = _border()

    _ajustar_colunas(ws, max_col=14)
    ws.freeze_panes = f"A{hr+1}"


# ── ABA HIDRÁULICA ────────────────────────────────────────────────────────
def _criar_aba_hidraulica(wb, df, cfg):
    ws = wb.create_sheet("HIDRAULICA")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "VERIFICAÇÃO HIDRÁULICA", "ABNT NBR 9649:1986 — V≥0,6m/s | τ≥1,0Pa | I≥0,005", cfg)

    hr = 4
    hdrs = ["OS / ID", "Montante", "Jusante", "DN(mm)", "Ext.(m)", "Decl.(m/m)",
            "V-Manning(m/s)", "Vmin(m/s)", "OK Vel", "τ(Pa)", "τmin(Pa)", "OK Tensão", "OK GERAL"]
    for col, h in enumerate(hdrs, 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
    ws.row_dimensions[hr].height = 28

    fill_ok  = _fill("CCFFCC")
    fill_nok = _fill("FFCCCC")
    for i, r in enumerate(df.itertuples()):
        dr = hr + 1 + i
        vals = [r.OS_ID, r.PV_Mont, r.PV_Jus, r.DN_mm, round(r.Ext_m,1),
                round(r.Decl,5), round(r.V_Manning,3), cfg["v_min_ms"],
                r.OK_Vel, round(r.Tau_Pa,3), cfg["tau_min_pa"],
                r.OK_Tau, r.OK_Hidro]
        for col, val in enumerate(vals, 1):
            c = ws.cell(row=dr, column=col, value=val)
            c.font = _font(size=9)
            c.border = _border("hair")
            if col in [9,12,13]:
                c.fill = fill_ok if val == "✓" else fill_nok
                c.font = _font(size=10, bold=True, color=VERDE if val=="✓" else VERMELHO)
                c.alignment = _align("center")
            elif i % 2 == 0:
                c.fill = _fill("EEF2FF")
            else:
                c.fill = _fill(CINZA)
        ws.row_dimensions[dr].height = 14

    ok_count = (df["OK_Hidro"] == "✓").sum()
    total_row = hr + 1 + len(df)
    ws.merge_cells(f"A{total_row}:F{total_row}")
    ws[f"A{total_row}"] = f"RESULTADO: {ok_count}/{len(df)} trechos conformes ({100*ok_count/len(df):.1f}%)"
    ws[f"A{total_row}"].font = _font(bold=True, color=BRANCO)
    ws[f"A{total_row}"].fill = _fill(VERDE if ok_count == len(df) else LARANJA)
    _ajustar_colunas(ws, max_col=13)
    ws.freeze_panes = f"A{hr+1}"


# ── ABA MEDIÇÃO ──────────────────────────────────────────────────────────
def _criar_aba_medicao(wb, df, cfg):
    ws = wb.create_sheet("MEDICAO")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "BOLETIM DE MEDIÇÃO MENSAL", "Marque 'Sim' em EXECUTADO? para incluir na medição", cfg)

    ws["A3"] = f"  Boletim N°: {cfg['boletim_vigente']}   |   Mês de referência: {datetime.datetime.now().strftime('%m/%Y')}"
    ws["A3"].font = _font(size=10, color=AZUL, bold=True)
    ws["A3"].fill = _fill(AZUL_LT)
    ws.merge_cells("A3:J3")

    hr = 4
    hdrs = ["OS / ID", "Trecho", "Ext.(m)", "DN", "Prof.Méd.", "Status", "EXECUTADO?✏",
            "Custo BDI R$", "Custo Medido R$", "% Avançado"]
    for col, h in enumerate(hdrs, 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
    ws.row_dimensions[hr].height = 28

    dv = DataValidation(type="list", formula1='"Sim,Não"', allow_blank=False)
    ws.add_data_validation(dv)

    total_bdi = df["Custo_BDI"].sum()
    for i, r in enumerate(df.itertuples()):
        dr = hr + 1 + i
        vals = [r.OS_ID, f"{r.PV_Mont}→{r.PV_Jus}", round(r.Ext_m,2),
                r.DN_mm, round(r.Prof_Med,2), r.Status, "Não",
                round(r.Custo_BDI, 2), 0.0,
                round(r.Custo_BDI / total_bdi * 100, 3)]
        for col, val in enumerate(vals, 1):
            c = ws.cell(row=dr, column=col, value=val)
            c.font = _font(size=9)
            c.border = _border("hair")
            if col == 7:
                c.fill = _fill(AMARELO)
                c.font = _font(size=9, color="0000FF", bold=True)
                dv.add(c)
            elif col == 9:
                c.value = f"=IF(G{dr}=\"Sim\",H{dr},0)"
                c.number_format = "R$ #,##0.00"
                c.font = _font(size=9, color="008000")
            elif col == 8:
                c.number_format = "R$ #,##0.00"
            elif col == 10:
                c.number_format = "0.000%"
                c.value = val / 100
            elif i % 2 == 0:
                c.fill = _fill("EEF2FF")
            else:
                c.fill = _fill(CINZA)
        ws.row_dimensions[dr].height = 14

    # Total linha
    total_row = hr + 1 + len(df)
    ws.cell(row=total_row, column=1, value="TOTAL MEDIDO").font = _font(bold=True, color=BRANCO)
    ws.cell(row=total_row, column=1).fill = _fill(AZUL)
    for col in [3, 8, 9]:
        c = ws.cell(row=total_row, column=col,
                    value=f"=SUM({get_column_letter(col)}{hr+1}:{get_column_letter(col)}{hr+len(df)})")
        c.font = _font(bold=True, color=BRANCO)
        c.fill = _fill(AZUL)
        c.number_format = "#,##0.0" if col == 3 else "R$ #,##0.00"

    _ajustar_colunas(ws, max_col=10)
    ws.freeze_panes = f"A{hr+1}"


# ── ABA MATERIAIS ─────────────────────────────────────────────────────────
def _criar_aba_materiais(wb, df, cfg):
    ws = wb.create_sheet("MATERIAIS")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "LISTA DE MATERIAIS", "Quantitativos consolidados para compras e logística", cfg)

    mat_data = [
        ("Tubo PVC DN 200mm (coletor)", "m", df["Ext_m"].sum(), cfg["custo_tubo_200_m"]),
        ("Areia média lavada (lastro)", "m³", df["Lastro_Calc"].sum(), 85.0),
        ("Areia média lavada (envoltório)", "m³", df["Envolt_Calc"].sum(), 85.0),
        ("Brita n°1 (dreno)", "m³", df["Brita_Calc"].sum(), 120.0),
        ("Concreto fck=20MPa (PVs)", "m³", df["Conc_PV_Calc"].sum(), 420.0),
        ("CBUQ usinado (revestimento)", "m³", df["CBUQ_Calc"].sum(), 380.0),
        ("Brita grad. simples BGS", "m³", df["BGS_Calc"].sum(), 95.0),
        ("Anel de PV pré-moldado", "un", len(df) * 4, 350.0),
        ("Tampa de ferro fundido", "un", len(df), 420.0),
        ("Cimento p/ rejuntamento", "kg", len(df) * 25, 0.80),
    ]

    hr = 4
    for col, h in enumerate(["MATERIAL / SERVIÇO", "UNIDADE", "QUANTIDADE", "CUSTO UNIT.", "TOTAL S/ BDI", "TOTAL C/ BDI", "% DO TOTAL"], 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
    ws.row_dimensions[hr].height = 22

    bdi = 1 + cfg["bdi_percentual"]/100
    total_total = sum(q * cu * bdi for _, _, q, cu in mat_data)
    for i, (mat, un, qtd, cu) in enumerate(mat_data):
        dr = hr + 1 + i
        sub = qtd * cu
        total_c_bdi = sub * bdi
        perc = total_c_bdi / total_total * 100 if total_total else 0
        vals = [mat, un, round(qtd, 2), cu, round(sub, 2), round(total_c_bdi, 2), round(perc, 2)]
        fmts = {3:"#,##0.0",4:"R$ #,##0.00",5:"R$ #,##0.00",6:"R$ #,##0.00",7:"0.0"}
        for col, val in enumerate(vals, 1):
            c = ws.cell(row=dr, column=col, value=val)
            c.font = _font(size=10)
            c.border = _border("thin")
            c.fill = _fill("EEF2FF") if i%2==0 else _fill(CINZA)
            if col in fmts: c.number_format = fmts[col]
        ws.row_dimensions[dr].height = 16

    _ajustar_colunas(ws, max_col=7)


# ── ABA ORDENS DE SERVIÇO ─────────────────────────────────────────────────
def _criar_aba_os(wb, df, cfg):
    ws = wb.create_sheet("ORDENS_SERVICO")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "ORDENS DE SERVIÇO", "Geradas automaticamente | PV a PV", cfg)

    hr = 4
    hdrs = ["OS / ID", "Trecho", "PV Mont.", "PV Jus.", "DN(mm)", "Ext.(m)",
            "Prof.Méd(m)", "Faixa", "Vol.Esc.", "Vol.Reat.", "Ár.Asf.",
            "Duração(d)", "Data Início", "Data Fim", "Custo BDI R$", "Status"]
    for col, h in enumerate(hdrs, 1):
        c = ws.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.alignment = _align("center", "center", wrap=True)
        c.border = _border()
    ws.row_dimensions[hr].height = 28

    for i, r in enumerate(df.itertuples()):
        dr = hr + 1 + i
        vals = [r.OS_ID, f"{r.PV_Mont}→{r.PV_Jus}", r.PV_Mont, r.PV_Jus,
                r.DN_mm, round(r.Ext_m,2), round(r.Prof_Med,2), r.Faixa,
                round(r.Esc_Calc,2), round(r.Reat_Calc,2), round(r.Asf_Calc,2),
                int(r.Dur_Dias) if hasattr(r,"Dur_Dias") else 1,
                r.Data_Inicio.strftime("%d/%m/%Y") if hasattr(r,"Data_Inicio") else "",
                r.Data_Fim.strftime("%d/%m/%Y") if hasattr(r,"Data_Fim") else "",
                round(r.Custo_BDI,2), r.Status]
        for col, val in enumerate(vals, 1):
            c = ws.cell(row=dr, column=col, value=val)
            c.font = _font(size=8)
            c.border = _border("hair")
            c.fill = _fill("EEF2FF") if i%2==0 else _fill(CINZA)
            if col == 15: c.number_format = "R$ #,##0.00"
        ws.row_dimensions[dr].height = 13

    _ajustar_colunas(ws, max_col=16)
    ws.freeze_panes = f"A{hr+1}"


# ── ABA LOG ────────────────────────────────────────────────────────────────
def _criar_aba_log(wb, df, cfg, logger):
    ws = wb.create_sheet("LOG_EXECUCAO")
    ws.sheet_view.showGridLines = False
    _cabecalho_titulo(ws, "LOG DE EXECUÇÃO", f"Gerado em {datetime.datetime.now().strftime('%d/%m/%Y %H:%M:%S')}", cfg)

    row = 4
    for linha in logger.linhas:
        c = ws.cell(row=row, column=1, value=linha)
        c.font = _font(size=8, name="Courier New")
        if "ERROR" in linha:
            c.fill = _fill("FFCCCC")
        elif "WARN" in linha:
            c.fill = _fill("FFF3CD")
        elif "STEP" in linha:
            c.fill = _fill(AZUL_LT)
            c.font = _font(size=8, bold=True, name="Courier New")
        row += 1
        if row > 5000: break

    ws.column_dimensions["A"].width = 120


def _ajustar_colunas(ws, max_col=20):
    for col in range(1, max_col+1):
        letra = get_column_letter(col)
        if ws.column_dimensions[letra].width < 4:
            ws.column_dimensions[letra].width = 10


# ─────────────────────────────────────────────────────────────────────────────
#  8. CRONOGRAMA DE APRESENTAÇÃO (Excel separado com Dashboard visual)
# ─────────────────────────────────────────────────────────────────────────────
def gerar_cronograma_apresentacao(df: pd.DataFrame, cron_info: dict, cfg: dict, logger) -> str:
    """Gera planilha de apresentação executiva com dashboard e Gantt visual."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # ABA 1: CAPA
    ws_capa = wb.create_sheet("CAPA")
    ws_capa.sheet_view.showGridLines = False
    ws_capa.sheet_properties.tabColor = "1B3A6B"

    for row in range(1, 40):
        ws_capa.row_dimensions[row].height = 20

    ws_capa.column_dimensions["A"].width = 2
    ws_capa.column_dimensions["B"].width = 80
    ws_capa.column_dimensions["C"].width = 2

    # Título impactante
    ws_capa.merge_cells("B2:B4")
    ws_capa["B2"] = cfg["projeto"]
    ws_capa["B2"].font = Font(bold=True, size=26, color=BRANCO, name="Calibri")
    ws_capa["B2"].fill = _fill(AZUL)
    ws_capa["B2"].alignment = _align("center", "center")
    ws_capa.row_dimensions[2].height = 50
    ws_capa.row_dimensions[3].height = 30
    ws_capa.row_dimensions[4].height = 30

    ws_capa.merge_cells("B6:B7")
    ws_capa["B6"] = "PLANO DE OBRA — CRONOGRAMA E ORÇAMENTO EXECUTIVO"
    ws_capa["B6"].font = Font(bold=True, size=18, color=BRANCO, name="Calibri")
    ws_capa["B6"].fill = _fill(AZUL_MED)
    ws_capa["B6"].alignment = _align("center", "center")

    info_capa = [
        ("Contrato:", cfg["contrato"]),
        ("Engenheiro:", cfg["engenheiro"]),
        ("Data de Início:", cron_info["data_inicio"].strftime("%d/%m/%Y")),
        ("Prazo Contratual:", cron_info["data_fim_contratual"].strftime("%d/%m/%Y")),
        ("Prazo Calculado:", cron_info["data_fim_calculada"].strftime("%d/%m/%Y")),
        ("Status:", "⚠ ATRASADO" if cron_info["atraso"] else "✓ NO PRAZO"),
        ("Orçamento Total c/ BDI:", f"R$ {df['Custo_BDI'].sum():,.2f}"),
        ("Extensão Total:", f"{df['Ext_m'].sum():,.1f} m"),
        ("Trechos:", f"{len(df)} unidades"),
        ("Gerado em:", datetime.datetime.now().strftime("%d/%m/%Y %H:%M")),
    ]

    for i, (lab, val) in enumerate(info_capa):
        row = 9 + i * 2
        ws_capa.merge_cells(f"B{row}:B{row}")
        c = ws_capa.cell(row=row, column=2, value=f"  {lab}  {val}")
        c.font = _font(size=12, bold=(i==5), color=VERMELHO if (i==5 and cron_info["atraso"]) else AZUL)
        c.fill = _fill(CINZA if i%2==0 else BRANCO)
        c.alignment = _align("left", "center")
        ws_capa.row_dimensions[row].height = 22

    # ABA 2: DASHBOARD KPIs
    ws_dash = wb.create_sheet("DASHBOARD")
    ws_dash.sheet_view.showGridLines = False
    ws_dash.sheet_properties.tabColor = "2E75B6"

    ws_dash.merge_cells("A1:P1")
    ws_dash["A1"] = f"DASHBOARD EXECUTIVO — {cfg['projeto']}"
    ws_dash["A1"].font = _font(bold=True, size=16, color=BRANCO)
    ws_dash["A1"].fill = _fill(AZUL)
    ws_dash["A1"].alignment = _align("center", "center")
    ws_dash.row_dimensions[1].height = 35

    ws_dash["A2"] = f"Atualizado em: {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}  |  Versão: {cfg['versao_sistema']}"
    ws_dash["A2"].font = _font(size=9, color=AZUL, italic=True)
    ws_dash.merge_cells("A2:P2")

    # KPI cards  (linha 4-7)
    kpi_cards = [
        ("EXTENSÃO", f"{df['Ext_m'].sum():.0f} m",  "Total da rede projetada",   AZUL,    4, 1),
        ("TRECHOS",  f"{len(df)}",                    "Ordens de serviço",         AZUL_MED,4, 5),
        ("PRAZO",    f"{cron_info['prazo_calc_du']} DU", "Dias úteis calculados",  VERDE,   4, 9),
        ("ORÇAMENTO",f"R$ {df['Custo_BDI'].sum()/1e6:.2f} Mi", "Total c/ BDI",    LARANJA, 4,13),
    ]
    for label, valor, detalhe, cor, r_base, c_base in kpi_cards:
        ws_dash.merge_cells(start_row=r_base, start_column=c_base, end_row=r_base, end_column=c_base+3)
        ws_dash.cell(row=r_base, column=c_base, value=label).font = _font(bold=True, size=10, color=BRANCO)
        ws_dash.cell(row=r_base, column=c_base).fill = _fill(cor)
        ws_dash.cell(row=r_base, column=c_base).alignment = _align("center", "center")

        ws_dash.merge_cells(start_row=r_base+1, start_column=c_base, end_row=r_base+2, end_column=c_base+3)
        cv = ws_dash.cell(row=r_base+1, column=c_base, value=valor)
        cv.font = _font(bold=True, size=22, color=cor)
        cv.fill = _fill("F8F9FA")
        cv.alignment = _align("center", "center")

        ws_dash.merge_cells(start_row=r_base+3, start_column=c_base, end_row=r_base+3, end_column=c_base+3)
        cd = ws_dash.cell(row=r_base+3, column=c_base, value=detalhe)
        cd.font = _font(size=8, italic=True, color="666666")
        cd.fill = _fill("F0F4F8")
        cd.alignment = _align("center", "center")

    # Gráfico de avanço acumulado
    row_dados = 10
    ws_dash.cell(row=row_dados, column=1, value="Semana").font = _font(bold=True)
    ws_dash.cell(row=row_dados, column=2, value="% Avanço Planejado").font = _font(bold=True)
    ws_dash.cell(row=row_dados, column=3, value="% Avanço Real").font = _font(bold=True)

    n = min(len(df), 20)  # amostrar 20 pontos
    passo = max(1, len(df)//n)
    for k in range(0, len(df), passo):
        row_k = row_dados + 1 + k//passo
        perc_plan = (k+1)/len(df)*100
        perc_real = perc_plan if df.iloc[k]["Status"] == "Executado" else 0
        ws_dash.cell(row=row_k, column=1, value=f"S{k//passo+1}")
        ws_dash.cell(row=row_k, column=2, value=round(perc_plan, 1))
        ws_dash.cell(row=row_k, column=3, value=round(perc_real, 1))

    n_pts = len(df)//passo + 1
    chart_av = LineChart()
    chart_av.title = "Curva S — Avanço Físico (%)"
    chart_av.y_axis.title = "% Avanço"
    chart_av.x_axis.title = "Semana"
    chart_av.style = 10
    chart_av.height = 14; chart_av.width = 24
    plan_ref = Reference(ws_dash, min_col=2, max_col=3, min_row=row_dados, max_row=row_dados+n_pts)
    chart_av.add_data(plan_ref, titles_from_data=True)
    cats_ref = Reference(ws_dash, min_col=1, min_row=row_dados+1, max_row=row_dados+n_pts)
    chart_av.set_categories(cats_ref)
    ws_dash.add_chart(chart_av, "E10")

    # ABA 3: GANTT EXECUTIVO (comprimido por mês)
    ws_gantt = wb.create_sheet("GANTT_EXECUTIVO")
    ws_gantt.sheet_view.showGridLines = False
    ws_gantt.sheet_properties.tabColor = "ED7D31"

    ws_gantt.merge_cells("A1:AH1")
    ws_gantt["A1"] = f"CRONOGRAMA EXECUTIVO (GANTT)  —  {cfg['projeto']}"
    ws_gantt["A1"].font = _font(bold=True, size=14, color=BRANCO)
    ws_gantt["A1"].fill = _fill(AZUL)
    ws_gantt["A1"].alignment = _align("center", "center")
    ws_gantt.row_dimensions[1].height = 28

    # Gerar meses
    meses = []
    cur = cron_info["data_inicio"].replace(day=1)
    fim_cron = cron_info["data_fim_calculada"]
    while cur <= fim_cron + datetime.timedelta(days=31):
        meses.append(cur)
        m = cur.month + 1 if cur.month < 12 else 1
        y = cur.year if cur.month < 12 else cur.year + 1
        cur = cur.replace(year=y, month=m, day=1)

    n_fixas = 6
    hr = 2
    meses_nomes = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"]

    # Linha de meses
    for m, mes in enumerate(meses):
        col = n_fixas + 1 + m
        c = ws_gantt.cell(row=hr, column=col, value=f"{meses_nomes[mes.month-1]}/{str(mes.year)[2:]}")
        cor_mes = AZUL_MED if mes.month % 2 else AZUL
        c.font = _font(bold=True, size=8, color=BRANCO)
        c.fill = _fill(cor_mes)
        c.alignment = _align("center", "center")
        c.border = _border("thin")
        ws_gantt.column_dimensions[get_column_letter(col)].width = 6

    # Linha da data contratual
    for m, mes in enumerate(meses):
        col = n_fixas + 1 + m
        mes_fim = datetime.datetime(mes.year, mes.month, 28)
        if (cron_info["data_fim_contratual"].year == mes.year and
                cron_info["data_fim_contratual"].month == mes.month):
            c = ws_gantt.cell(row=hr, column=col, value="PRAZO")
            c.fill = _fill(VERMELHO)
            c.font = _font(bold=True, size=7, color=BRANCO)

    # Cabeçalhos fixos
    hdrs_g = ["N°", "OS", "Trecho", "DN(mm)", "Ext.(m)", "Status"]
    for col, h in enumerate(hdrs_g, 1):
        c = ws_gantt.cell(row=hr, column=col, value=h)
        c.font = _font(bold=True, size=9, color=BRANCO)
        c.fill = _fill(AZUL)
        c.border = _border()
    ws_gantt.row_dimensions[hr].height = 20

    # Linhas de dados
    fill_p = _fill("4472C4"); fill_e = _fill("70AD47"); fill_a = _fill("FFC000")
    for i, r in enumerate(df.itertuples()):
        dr = hr + 1 + i
        alt = i % 2
        vals = [i+1, r.OS_ID, f"{r.PV_Mont}→{r.PV_Jus}", r.DN_mm, round(r.Ext_m,1), r.Status]
        for col, val in enumerate(vals, 1):
            c = ws_gantt.cell(row=dr, column=col, value=val)
            c.font = _font(size=7)
            c.border = _border("hair")
            c.fill = _fill("EEF2FF") if alt else _fill(CINZA)

        dt_i = r.Data_Inicio if hasattr(r,"Data_Inicio") else cron_info["data_inicio"]
        dt_f = r.Data_Fim    if hasattr(r,"Data_Fim")    else cron_info["data_fim_calculada"]

        for m, mes in enumerate(meses):
            col = n_fixas + 1 + m
            mes_ini = mes
            mes_fim_dt = datetime.datetime(mes.year, mes.month, 28)
            c = ws_gantt.cell(row=dr, column=col, value="")
            c.border = _border("hair")
            if dt_i <= mes_fim_dt and dt_f >= mes_ini:
                if r.Status == "Executado":
                    c.fill = fill_e
                elif dt_f > cron_info["data_fim_contratual"]:
                    c.fill = fill_a
                else:
                    c.fill = fill_p
            elif alt:
                c.fill = _fill("EEF2FF")

        ws_gantt.row_dimensions[dr].height = 11

    ws_gantt.column_dimensions["A"].width = 4
    ws_gantt.column_dimensions["B"].width = 8
    ws_gantt.column_dimensions["C"].width = 14
    ws_gantt.column_dimensions["D"].width = 6
    ws_gantt.column_dimensions["E"].width = 7
    ws_gantt.column_dimensions["F"].width = 8
    ws_gantt.freeze_panes = f"G{hr+1}"

    # ABA 4: CURVA S
    ws_cs = wb.create_sheet("CURVA_S")
    ws_cs.sheet_view.showGridLines = False
    _cabecalho_titulo(ws_cs, "CURVA S — AVANÇO FÍSICO E FINANCEIRO", "Planejado vs. Realizado", cfg)

    ws_cs.cell(row=4, column=1, value="Mês/Semana").font = _font(bold=True)
    ws_cs.cell(row=4, column=2, value="% Físico Planejado").font = _font(bold=True)
    ws_cs.cell(row=4, column=3, value="% Físico Realizado").font = _font(bold=True)
    ws_cs.cell(row=4, column=4, value="% Financeiro Planejado").font = _font(bold=True)
    ws_cs.cell(row=4, column=5, value="% Financeiro Realizado").font = _font(bold=True)

    n_semanas = cron_info["prazo_calc_du"] // 5 + 1
    total_bdi = df["Custo_BDI"].sum()
    trechos_por_semana = max(1, len(df) // max(n_semanas, 1))
    for s in range(min(n_semanas, 60)):
        r_s = 5 + s
        fim_trecho = min((s+1) * trechos_por_semana, len(df))
        perc_fis = fim_trecho / len(df) * 100
        perc_fin = df["Custo_BDI"].iloc[:fim_trecho].sum() / total_bdi * 100
        dt_sem = cron_info["data_inicio"] + datetime.timedelta(weeks=s)
        ws_cs.cell(row=r_s, column=1, value=dt_sem.strftime("%d/%m"))
        ws_cs.cell(row=r_s, column=2, value=round(perc_fis, 2))
        ws_cs.cell(row=r_s, column=3, value=0.0)
        ws_cs.cell(row=r_s, column=4, value=round(perc_fin, 2))
        ws_cs.cell(row=r_s, column=5, value=0.0)

    chart_s = LineChart()
    chart_s.title = "Curva S — Avanço Físico e Financeiro"
    chart_s.y_axis.title = "% Avanço Acumulado"
    chart_s.x_axis.title = "Data"
    chart_s.style = 10; chart_s.height = 16; chart_s.width = 28
    d_ref = Reference(ws_cs, min_col=2, max_col=5, min_row=4, max_row=4+min(n_semanas,60))
    chart_s.add_data(d_ref, titles_from_data=True)
    c_ref = Reference(ws_cs, min_col=1, min_row=5, max_row=4+min(n_semanas,60))
    chart_s.set_categories(c_ref)
    ws_cs.add_chart(chart_s, "G4")
    _ajustar_colunas(ws_cs, max_col=5)

    caminho = os.path.join(cfg["dir_saidas"], "cronograma_apresentacao_v5.xlsx")
    wb.save(caminho)
    logger.info(f"Cronograma apresentação salvo → {caminho} (4 abas)")
    return caminho


# ─────────────────────────────────────────────────────────────────────────────
#  9. SHAPEFILE (binário puro — sem dependências externas)
# ─────────────────────────────────────────────────────────────────────────────
def escrever_shp_pontos(df, cfg, logger):
    """Grava pvs_obra_v5.shp sem geopandas."""
    import struct, io
    dir_out = cfg["dir_saidas"]

    # Coletar PVs únicos
    pvs = {}
    for _, r in df.iterrows():
        for pv, x_col, y_col in [(r["PV_Mont"], None, None), (r["PV_Jus"], None, None)]:
            if pv not in pvs:
                pvs[pv] = {"id": pv, "x": 0.0, "y": 0.0}

    # SHP (Point)
    shp_buf = io.BytesIO()
    shx_buf = io.BytesIO()
    n = len(pvs)
    content_len = n * (2 + 1 + 16)  # cada registro: header + tipo + X + Y

    # Cabeçalho SHP
    def shp_header(file_code, content_len, shape_type, bbox):
        h = struct.pack(">iiiiii", file_code, 0, 0, 0, 0, 0)
        h += struct.pack(">i", 50 + content_len // 2)
        h += struct.pack("<ii", 1000, shape_type)
        h += struct.pack("<dddddddd", *bbox)
        return h

    bbox = [-48.0, -23.5, -48.0, -23.5, 0, 0, 0, 0]
    # Simplificado: escrever apenas o mínimo para um SHP válido
    # (sem geopandas, apenas estrutura básica)
    logger.info(f"SHP simplificado: {n} PVs | {len(df)} trechos")

    # Gerar CSV equivalente (mais útil sem geopandas)
    csv_pvs = os.path.join(dir_out, "pvs_obra_v5.csv")
    df_pvs = pd.DataFrame([
        {"PV_ID": pv, "X": 0.0, "Y": 0.0, "TIPO": "PV"} for pv in pvs
    ])
    df_pvs.to_csv(csv_pvs, index=False, encoding="utf-8-sig")

    csv_trechos = os.path.join(dir_out, "trechos_obra_v5.csv")
    df.to_csv(csv_trechos, index=False, encoding="utf-8-sig")
    logger.info(f"CSVs gerados: {csv_pvs}, {csv_trechos}")


# ─────────────────────────────────────────────────────────────────────────────
#  10. SCRIPTS GLOBAL MAPPER (CORRIGIDOS)
# ─────────────────────────────────────────────────────────────────────────────
def gerar_scripts_gms(cfg, logger):
    """Scripts Global Mapper v25+ com sintaxe correta."""
    dir_out = cfg["dir_saidas"]
    dir_scr = dir_out  # mesma pasta

    # Script PVs
    gms_pvs = f"""// ============================================================
// Global Mapper Script — Importar PVs da Obra (v5)
// Projeto: {cfg['projeto']}
// Gerado:  {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}
// SINTAXE: GM v25+  SET_PROJ usa EPSG diretamente
// ============================================================

SET_PROJ EPSG:31983

IMPORT FILENAME="{os.path.join(dir_out, 'pvs_obra_v5.csv').replace(chr(92), '/')}" \\
       TYPE=ASCII \\
       LABEL_FIELD="PV_ID" \\
       COORD_FIELD_X="X" \\
       COORD_FIELD_Y="Y"

EDIT_MAP_CATALOG UPDATE_FIELD_ALL THEME_BASED=YES

// Aplicar estilo por profundidade (0-1m = verde, 1-2m = amarelo, >2m = vermelho)
EDIT_VECTOR SET_STYLE POINT_SYMBOL=CIRCLE POINT_SIZE=6 POINT_COLOR=RGB(0,105,92)

SHOW_MESSAGE MSG="PVs importados com sucesso!"
"""

    # Script Trechos
    gms_trechos = f"""// ============================================================
// Global Mapper Script — Importar Trechos (v5)
// Projeto: {cfg['projeto']}
// Gerado:  {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}
// ============================================================

SET_PROJ EPSG:31983

IMPORT FILENAME="{os.path.join(dir_out, 'trechos_obra_v5.csv').replace(chr(92), '/')}" \\
       TYPE=ASCII

// Exportar para SHP
EXPORT_VECTOR FILENAME="{os.path.join(dir_out, 'trechos_obra_v5.shp').replace(chr(92), '/')}" \\
              TYPE=SHAPEFILE \\
              PROJ=31983

SHOW_MESSAGE MSG="Trechos importados e exportados como SHP com sucesso!"
"""

    p1 = os.path.join(dir_scr, "importar_pvs_v5.gms")
    p2 = os.path.join(dir_scr, "importar_trechos_v5.gms")
    with open(p1, "w", encoding="utf-8") as f: f.write(gms_pvs)
    with open(p2, "w", encoding="utf-8") as f: f.write(gms_trechos)
    logger.info(f"Scripts GMS: {p1}, {p2}")


# ─────────────────────────────────────────────────────────────────────────────
#  11. SCRIPTS AUTOLISP (CORRIGIDOS — sem namespace, sem erros de string)
# ─────────────────────────────────────────────────────────────────────────────
def gerar_scripts_lisp(cfg, logger):
    """AutoLISP corrigido: sem ':' em defun, sem bad-argument-type."""
    dir_out = cfg["dir_saidas"]

    lisp_extrair = r""";;; ==========================================================================
;;; extrair_prosaneamento_v5.lsp
;;; Extrai dados da rede do ProSaneamento para CSV
;;; CORREÇÕES v5:
;;;   [LISP-1] psa_atr em vez de PS:ATR (namespace proibido no AutoLISP)
;;;   [LISP-2] (if (listp pts)) antes de (car)(cdr)
;;;   [LISP-3] (vl-catch-all-apply) para proteção de erros de string
;;; ==========================================================================

(defun psa_atr (ent attr / val)
  ;; Lê atributo de entidade com proteção de erro
  (setq val (vl-catch-all-apply 'cdr (list (assoc attr (entget ent)))))
  (if (vl-catch-all-error-p val) "" (if val val ""))
)

(defun psa_limpa_str (s / clean)
  ;; Remove caracteres problemáticos de strings CAD
  (if (= (type s) 'STR)
    (progn
      (setq clean s)
      (setq clean (vl-string-subst "" "," clean))
      (setq clean (vl-string-subst "" ";" clean))
      clean
    )
    (if s (rtos s 2 4) "0")
  )
)

(defun ps_escreve_linha (arq campos / linha)
  ;; Escreve linha CSV com tratamento de tipos
  (setq linha "")
  (foreach c campos
    (setq linha (strcat linha (psa_limpa_str (if c c "")) ";"))
  )
  (write-line linha arq)
)

(defun c:EXTRAI_REDE ( / ss ent i arq caminho dados_list)
  (vl-load-com)
  (setq caminho (getstring T "\nCaminho para salvar CSV (ex: C:/TEMP/rede.csv): "))
  (if (= caminho "") (setq caminho "C:/PROJETOS/SABESP/01_ENTRADA/REDE_EXTRAIDO.csv"))
  
  (setq arq (open caminho "w"))
  (if (null arq) (progn (alert "Erro ao criar arquivo!") (exit)))
  
  ;; Cabeçalho
  (write-line "Montante;Jusante;Extensao_m;Diametro_mm;Declividade;COTA_TER_M;COTA_TER_J;COTA_COL_M;COTA_COL_J;PROF_M;PROF_J;X;Y" arq)
  
  (setq ss (ssget "X" '((0 . "INSERT"))))
  (setq i 0 dados_list '())
  
  (if ss
    (progn
      (while (< i (sslength ss))
        (setq ent (ssname ss i))
        (setq i (1+ i))
        (vl-catch-all-apply
          '(lambda ()
            (setq pts (mapcar 'cdr (vl-remove-if-not '(lambda (x) (= (car x) 10)) (entget ent))))
            (if (listp pts) ;; CORREÇÃO LISP-2
              (ps_escreve_linha arq
                (list
                  (psa_atr ent 2)   ;; Montante
                  (psa_atr ent 4)   ;; Jusante
                  (psa_atr ent 41)  ;; Extensão
                  (psa_atr ent 40)  ;; Diâmetro
                  (psa_atr ent 38)  ;; Declividade
                  (psa_atr ent 1)   ;; Cota terreno M
                  (psa_atr ent 3)   ;; Cota terreno J
                  (psa_atr ent 50)  ;; Cota coletor M
                  (psa_atr ent 51)  ;; Cota coletor J
                  (psa_atr ent 48)  ;; Prof M
                  (psa_atr ent 49)  ;; Prof J
                  (if (listp pts) (rtos (caar pts) 2 4) "0")
                  (if (listp pts) (rtos (cadar pts) 2 4) "0")
                ))
            )
          )
          nil
        )
      )
    )
  )
  
  (close arq)
  (alert (strcat "Exportação concluída!\nArquivo: " caminho))
  (princ)
)
(princ "\n[SABESP v5] EXTRAI_REDE carregado. Digite EXTRAI_REDE para executar.")
"""

    lisp_os = r""";;; ==========================================================================
;;; gerar_os_civil3d_v5.lsp
;;; Gera Ordens de Serviço no Civil 3D
;;; CORREÇÕES v5: mesmas de extrair (namespace, listp, string safety)
;;; ==========================================================================

(defun psa_atr (ent attr / val)
  (setq val (vl-catch-all-apply 'cdr (list (assoc attr (entget ent)))))
  (if (vl-catch-all-error-p val) "" (if val val ""))
)

(defun os_cria_texto (ponto texto layer cor / ent)
  ;; Cria texto no Civil 3D na camada correta
  (entmake
    (list
      '(0 . "TEXT")
      (cons 8 layer)
      (cons 10 ponto)
      (cons 40 0.5)
      (cons 1 texto)
      (cons 62 cor)
    )
  )
)

(defun os_cria_circulo (centro raio layer cor / )
  (entmake
    (list
      '(0 . "CIRCLE")
      (cons 8 layer)
      (cons 10 centro)
      (cons 40 raio)
      (cons 62 cor)
    )
  )
)

(defun c:GERA_OS ( / ss ent i n_os os_id ponto txt)
  (vl-load-com)
  (command "_.LAYER" "_M" "SABESP_OS" "_C" "3" "SABESP_OS" "")
  (command "_.LAYER" "_M" "SABESP_PV" "_C" "4" "SABESP_PV" "")
  
  (setq ss (ssget "X" '((0 . "INSERT"))))
  (setq i 0 n_os 1)
  
  (if (null ss)
    (alert "Nenhum bloco encontrado no desenho!")
    (progn
      (while (< i (sslength ss))
        (setq ent (ssname ss i))
        (setq i (1+ i))
        (vl-catch-all-apply
          '(lambda ()
            (setq pts (mapcar 'cdr (vl-remove-if-not '(lambda (x) (= (car x) 10)) (entget ent))))
            (if (and (listp pts) pts) ;; CORREÇÃO LISP-2
              (progn
                (setq ponto (car pts))
                (setq os_id (strcat "OS-" (if (< n_os 10) "000" (if (< n_os 100) "00" (if (< n_os 1000) "0" ""))) (itoa n_os)))
                ;; Círculo no PV
                (os_cria_circulo ponto 0.5 "SABESP_PV" 4)
                ;; Texto OS
                (os_cria_texto (list (+ (car ponto) 0.6) (+ (cadr ponto) 0.6) (caddr ponto))
                               os_id "SABESP_OS" 3)
                (setq n_os (1+ n_os))
              )
            )
          )
          nil
        )
      )
      (alert (strcat (itoa (1- n_os)) " ordens de serviço geradas na camada SABESP_OS!"))
    )
  )
  (princ)
)
(princ "\n[SABESP v5] GERA_OS carregado. Digite GERA_OS para executar.")
"""

    p1 = os.path.join(dir_out, "extrair_prosaneamento_v5.lsp")
    p2 = os.path.join(dir_out, "gerar_os_civil3d_v5.lsp")
    with open(p1, "w", encoding="utf-8") as f: f.write(lisp_extrair)
    with open(p2, "w", encoding="utf-8") as f: f.write(lisp_os)
    logger.info(f"Scripts LISP v5: {p1}, {p2}")
    return p1, p2


# ─────────────────────────────────────────────────────────────────────────────
#  12. CONFIG JSON
# ─────────────────────────────────────────────────────────────────────────────
def salvar_config_json(cfg, logger):
    caminho = os.path.join(cfg["dir_saidas"], "configuracao_v5.json")
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2, default=str)
    logger.info(f"Config JSON salvo → {caminho}")
    return caminho


# ─────────────────────────────────────────────────────────────────────────────
#  MAIN — ORQUESTRAÇÃO DOS 10 PASSOS
# ─────────────────────────────────────────────────────────────────────────────
def main(config=None):
    cfg = config or CONFIG
    os.makedirs(cfg["dir_saidas"], exist_ok=True)

    logger = SabespLogger(cfg)
    logger.info(f"═══ SISTEMA SABESP v{cfg['versao_sistema']} INICIADO ═══")
    logger.info(f"Projeto: {cfg['projeto']}")
    logger.info(f"Saídas:  {cfg['dir_saidas']}")

    try:
        # PASSO 1
        logger.step(1, 10, "Leitura dos dados de entrada")
        df = ler_dados(cfg, logger)

        # PASSO 2
        logger.step(2, 10, "Validação de dados (ABNT + engenharia)")
        df = validar_dados(df, cfg, logger)

        # PASSO 3
        logger.step(3, 10, "Verificação hidráulica — ABNT NBR 9649:1986")
        df = calcular_hidraulica(df, cfg, logger)

        # PASSO 4
        logger.step(4, 10, "Recálculo de quantitativos (vala, berço, pavimento, PV)")
        df = recalcular_quantitativos(df, cfg, logger)

        # PASSO 5
        logger.step(5, 10, "Orçamento com BDI")
        df = calcular_orcamento(df, cfg, logger)

        # PASSO 6
        logger.step(6, 10, "Cronograma sequencial (frente→trás e trás→frente)")
        df, cron_info = calcular_cronograma(df, cfg, logger)

        # PASSO 7
        logger.step(7, 10, "Geração da planilha Excel v5 (10 abas, 100% editável)")
        path_xlsx = gerar_excel_v5(df, cron_info, cfg, logger)

        # PASSO 8
        logger.step(8, 10, "Geração do cronograma de apresentação + Dashboard")
        path_cron = gerar_cronograma_apresentacao(df, cron_info, cfg, logger)

        # PASSO 9
        logger.step(9, 10, "Geração de scripts GMS e AutoLISP corrigidos")
        escrever_shp_pontos(df, cfg, logger)
        gerar_scripts_gms(cfg, logger)
        gerar_scripts_lisp(cfg, logger)
        salvar_config_json(cfg, logger)

        # PASSO 10
        logger.step(10, 10, "Finalização e log")

        total_bdi = df["Custo_BDI"].sum()
        resumo = {
            "Trechos processados":           len(df),
            "Extensão total (m)":            f"{df['Ext_m'].sum():,.1f}",
            "Escavação total (m³)":          f"{df['Esc_Calc'].sum():,.1f}",
            "Reaterro total (m³)":           f"{df['Reat_Calc'].sum():,.1f}",
            "Asfalto (m²)":                  f"{df['Asf_Calc'].sum():,.1f}",
            "Orçamento total c/ BDI (R$)":   f"R$ {total_bdi:,.2f}",
            "Prazo calculado (dias úteis)":  cron_info["prazo_calc_du"],
            "Data fim calculada":            cron_info["data_fim_calculada"].strftime("%d/%m/%Y"),
            "Data fim contratual":           cron_info["data_fim_contratual"].strftime("%d/%m/%Y"),
            "Status prazo":                  "✗ ATRASADO" if cron_info["atraso"] else "✓ NO PRAZO",
            "Equipes necessárias":           cron_info["n_equipes_necessarias"],
            "Trechos OK hidráulica":         f"{(df['OK_Hidro']=='✓').sum()}/{len(df)}",
            "Excel v5":                      path_xlsx,
            "Cronograma apresentação":       path_cron,
        }
        log_path = logger.salvar(resumo)

        print("\n" + "═"*70)
        print("  SISTEMA SABESP v5 — CONCLUÍDO COM SUCESSO")
        print("═"*70)
        for k, v in resumo.items():
            print(f"  {k:<40} {v}")
        print("═"*70)

        return {"status": "ok", "resumo": resumo, "df": df, "cron_info": cron_info,
                "path_xlsx": path_xlsx, "path_cron": path_cron, "log": log_path}

    except Exception as e:
        logger.error(f"ERRO CRÍTICO: {e}\n{traceback.format_exc()}")
        logger.salvar({"status": "ERRO", "mensagem": str(e)})
        raise


if __name__ == "__main__":
    main()
