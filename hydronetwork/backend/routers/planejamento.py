"""
Router: Gerar Planejamento XLSX formatado (estilo SABESP v3)
POST /api/gerar-planejamento — recebe trechos JSON, retorna XLSX

Usa openpyxl para gerar planilha com:
  - Cores SABESP (azul escuro, laranja, verde)
  - 7 abas: RESUMO, DETALHAMENTO, CRONOGRAMA, OS, MATERIAIS, PREMISSAS, HIDRAULICA
  - Gantt visual, fórmulas dinâmicas, formatação condicional
"""

import io
import math
import logging
import numpy as np
from datetime import date, timedelta, datetime
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

logger = logging.getLogger("planejamento")
router = APIRouter(tags=["Planejamento"])

try:
    import openpyxl
    from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.formatting.rule import ColorScaleRule
    EXCEL_OK = True
except ImportError:
    EXCEL_OK = False
    logger.warning("openpyxl não instalado — pip install openpyxl")


# ── Pydantic Models ──────────────────────────────────────────────────────────

class TrechoInput(BaseModel):
    montante: str
    jusante: str
    extensao: float
    dn: float  # metros
    material: str = "PVC"
    cotaTerrenoMontante: float = 0
    cotaTerrenoJusante: float = 0
    cotaFundoMontante: float = 0
    cotaFundoJusante: float = 0
    profundidade: float = 1.0
    declividade: float = 0.005
    nomeRua: str = ""
    coordX: float = 0
    coordY: float = 0

class ConfigInput(BaseModel):
    nome: str = "SABESP — Rede de Esgoto Sanitário — Santos/SP"
    contrato: str = "CT-11481051"
    engenheiro: str = "Felipe Nery"
    bdiPercent: float = 25.0
    larguraMinima: float = 0.80
    folgaLateral: float = 0.15
    lastroAreia: float = 0.10
    envoltorioAreia: float = 0.30
    fatorEmpolamento: float = 1.30
    percAsfalto: float = 0.55
    percPasseio: float = 0.30
    prodEscavacao: float = 80
    prodAssentamento: float = 80
    dataInicio: str = "2026-03-16"
    duracaoMeses: int = 24

class PlanejamentoRequest(BaseModel):
    trechos: List[TrechoInput]
    config: Optional[ConfigInput] = None


# ── Estilos ──────────────────────────────────────────────────────────────────

def _f(hex_): return PatternFill("solid", fgColor=hex_)
def _ft(bold=False, color="000000", size=10):
    return Font(bold=bold, color=color, size=size, name="Arial")
def _b():
    s = Side(style="thin")
    return Border(left=s, right=s, top=s, bottom=s)
def _al(h="center", v="center", wrap=False):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap)

AZ_ESC = "1F3864"
AZ_MED = "2E75B6"
AZ_CLR = "BDD7EE"
CIN    = "F2F2F2"
AMA    = "FFC000"
VER    = "E2EFDA"
LRJ    = "FCE4D6"
VRM    = "FFC7CE"
BCO    = "FFFFFF"


def _hdr(ws, row, col, txt, bg, fg="FFFFFF", bold=True, size=10, al=None, merge=None):
    c = ws.cell(row, col, txt)
    c.fill = _f(bg); c.font = _ft(bold, fg, size)
    c.alignment = al or _al(wrap=True); c.border = _b()
    if merge:
        ws.merge_cells(start_row=row, start_column=col, end_row=row, end_column=merge)
    return c

def _cel(ws, row, col, val, fmt=None, bg=None, al=None, bold=False):
    c = ws.cell(row, col, val)
    c.fill = _f(bg or BCO); c.font = _ft(bold=bold)
    c.alignment = al or _al(); c.border = _b()
    if fmt: c.number_format = fmt
    return c


# ── Cálculos ─────────────────────────────────────────────────────────────────

def calcular_quantitativos(trechos, cfg):
    """Calcula volumes, áreas, custos e prazos para cada trecho."""
    resultados = []
    bdi = 1 + cfg.bdiPercent / 100

    for t in trechos:
        ext = t.extensao
        dn_m = t.dn if t.dn < 2 else t.dn / 1000
        prof = max(0.5, t.profundidade)
        larg = max(cfg.larguraMinima, dn_m + 2 * cfg.folgaLateral)

        # Volumes
        esc = larg * prof * ext
        lastro = larg * cfg.lastroAreia * ext
        area_tubo = math.pi * (dn_m / 2) ** 2
        envolt = max(0, (larg * cfg.envoltorioAreia - area_tubo) * ext)
        reat = max(0, esc - area_tubo * ext - lastro - envolt)
        exced = esc * (cfg.fatorEmpolamento - 1)

        # Pavimentação
        area_vala = larg * ext
        asfalto = area_vala * cfg.percAsfalto
        passeio = area_vala * cfg.percPasseio

        # PV
        diam_exc = 1.20 + 2 * 0.12 + 2 * 0.30
        esc_pv = math.pi * (diam_exc / 2) ** 2 * prof
        conc_pv = math.pi * ((0.72) ** 2 - (0.60) ** 2) * prof + math.pi * (0.72) ** 2 * 0.12

        # Prazo
        dias_esc = max(0.25, esc / cfg.prodEscavacao)
        dias_ass = max(0.25, ext / cfg.prodAssentamento)
        dias_reat = max(0.25, reat / 100)
        dias_rev = max(0.10, asfalto / 150)
        dias_total = dias_esc + dias_ass + dias_reat + dias_rev

        # Custos
        custo_esc = esc * 50
        custo_reat = reat * 35
        custo_asf = asfalto * 85
        custo_pass = passeio * 45
        custo_tubo = ext * (1888 if dn_m * 1000 >= 200 else 1648)
        custo_pv = 3000
        subtotal = custo_esc + custo_reat + custo_asf + custo_pass + custo_tubo + custo_pv
        total_bdi = subtotal * bdi

        # Hidráulica Manning
        n_manning = 0.013
        rh = dn_m / 4
        vel = (1 / n_manning) * (rh ** (2 / 3)) * (abs(t.declividade) ** 0.5) if t.declividade > 0 else 0
        tau = 9810 * rh * abs(t.declividade)

        # Faixa profundidade
        if prof < 1.5:
            faixa = "0-1,5m"
        elif prof < 2.5:
            faixa = "1,5-2,5m"
        elif prof < 4.0:
            faixa = "2,5-4,0m"
        else:
            faixa = ">4,0m"

        resultados.append({
            "montante": t.montante, "jusante": t.jusante,
            "rua": t.nomeRua, "faixa": faixa,
            "prof": round(prof, 3), "ext": round(ext, 2),
            "dn_mm": round(dn_m * 1000), "larg": round(larg, 3),
            "decl": round(t.declividade, 6),
            "esc": round(esc, 2), "lastro": round(lastro, 2),
            "envolt": round(envolt, 2), "reat": round(reat, 2),
            "exced": round(exced, 2),
            "asfalto": round(asfalto, 2), "passeio": round(passeio, 2),
            "bgs": round(asfalto * 0.15, 2), "cbuq": round(asfalto * 0.05, 2),
            "esc_pv": round(esc_pv, 2), "conc_pv": round(conc_pv, 3),
            "dias_esc": round(dias_esc, 1), "dias_ass": round(dias_ass, 1),
            "dias_reat": round(dias_reat, 1), "dias_rev": round(dias_rev, 1),
            "dias_total": round(dias_total, 1),
            "vel": round(vel, 3), "tau": round(tau, 2),
            "ok_vel": vel >= 0.6, "ok_tau": tau >= 1.0,
            "subtotal": round(subtotal, 2), "total_bdi": round(total_bdi, 2),
            "ct_m": t.cotaTerrenoMontante, "ct_j": t.cotaTerrenoJusante,
            "cf_m": t.cotaFundoMontante, "cf_j": t.cotaFundoJusante,
            "x": t.coordX, "y": t.coordY,
        })

    return resultados


def _dias_uteis(inicio, n):
    atual = inicio
    cont = 0
    while cont < max(1, int(math.ceil(n))):
        atual += timedelta(days=1)
        if atual.weekday() < 5:
            cont += 1
    return atual


# ── Gerar XLSX ───────────────────────────────────────────────────────────────

def gerar_xlsx(trechos_calc, cfg):
    """Gera XLSX formatado estilo SABESP v3 com 7 abas."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    n = len(trechos_calc)
    dt_ini = date.fromisoformat(cfg.dataInicio)

    # ═══ ABA 1: RESUMO ═══
    wr = wb.create_sheet("RESUMO")
    wr.sheet_view.showGridLines = False

    _hdr(wr, 1, 1, cfg.nome, AZ_ESC, size=13, al=_al("left"), merge=5)
    _hdr(wr, 2, 1, f"QUANTITATIVOS GERAIS | ABNT NBR 9649 / 9814 / 12207 | Eng: {cfg.engenheiro} | {cfg.contrato}", AZ_MED, size=9, merge=5)

    for j, h in enumerate(["SERVIÇO", "QUANTIDADE", "UN", "REFERÊNCIA", "OBS"], 1):
        _hdr(wr, 4, j, h, AZ_CLR, fg=AZ_ESC)

    totais = [
        ("Extensão total", sum(t["ext"] for t in trechos_calc), "m", "NBR 9649"),
        ("Nº de trechos", n, "und", ""),
        ("Nº de PVs", len(set(t["montante"] for t in trechos_calc)), "und", ""),
        ("Profundidade média", sum(t["prof"] for t in trechos_calc) / max(n, 1), "m", ""),
        (None, None, None, None),
        ("Escavação mecanizada", sum(t["esc"] for t in trechos_calc), "m³", "NBR 9649 §5.3"),
        ("Lastro areia fina", sum(t["lastro"] for t in trechos_calc), "m³", "NBR 9649 §5.4.1"),
        ("Envoltório areia", sum(t["envolt"] for t in trechos_calc), "m³", "NBR 9649 §5.4.2"),
        ("Reaterro compactado", sum(t["reat"] for t in trechos_calc), "m³", "NBR 9814"),
        ("Excedente (bota-fora)", sum(t["exced"] for t in trechos_calc), "m³", f"fator {cfg.fatorEmpolamento}"),
        (None, None, None, None),
        ("Recomp. asfáltica", sum(t["asfalto"] for t in trechos_calc), "m²", f"{cfg.percAsfalto*100:.0f}%"),
        ("Recomp. calçada", sum(t["passeio"] for t in trechos_calc), "m²", f"{cfg.percPasseio*100:.0f}%"),
        (None, None, None, None),
        ("Custo total s/ BDI", sum(t["subtotal"] for t in trechos_calc), "R$", ""),
        (f"Custo total c/ BDI {cfg.bdiPercent}%", sum(t["total_bdi"] for t in trechos_calc), "R$", ""),
        (None, None, None, None),
        ("Prazo total estimado", sum(t["dias_total"] for t in trechos_calc), "dias úteis", ""),
    ]

    r = 5
    for item in totais:
        if item[0] is None:
            r += 1
            continue
        bg = CIN if r % 2 == 0 else BCO
        _cel(wr, r, 1, item[0], bg=bg, al=_al("left"))
        fmt = "#,##0.00" if isinstance(item[1], float) else "#,##0"
        _cel(wr, r, 2, round(item[1], 2) if isinstance(item[1], (int, float)) else item[1], fmt=fmt, bg=bg)
        _cel(wr, r, 3, item[2], bg=bg)
        _cel(wr, r, 4, item[3], bg=bg, al=_al("left"))
        r += 1

    for j, w in enumerate([38, 16, 8, 38, 5], 1):
        wr.column_dimensions[get_column_letter(j)].width = w

    # ═══ ABA 2: DETALHAMENTO ═══
    wd = wb.create_sheet("DETALHAMENTO")
    wd.sheet_view.showGridLines = False
    wd.freeze_panes = "D4"

    cols = [
        ("Montante", 14, "txt"), ("Jusante", 14, "txt"), ("Faixa", 10, "txt"),
        ("Prof.(m)", 9, "#,##0.000"), ("Ext.(m)", 10, "#,##0.00"),
        ("DN(mm)", 7, "#,##0"), ("Larg.Vala", 9, "#,##0.000"),
        ("Esc.(m³)", 11, "#,##0.00"), ("Lastro", 10, "#,##0.00"),
        ("Envolt.", 10, "#,##0.00"), ("Reat.(m³)", 11, "#,##0.00"),
        ("Exced.(m³)", 10, "#,##0.00"), ("Asfalto(m²)", 11, "#,##0.00"),
        ("Passeio(m²)", 11, "#,##0.00"), ("BGS(m³)", 8, "#,##0.00"),
        ("CBUQ(m³)", 8, "#,##0.00"), ("EscPV(m³)", 9, "#,##0.00"),
        ("ConcPV(m³)", 9, "#,##0.000"), ("D.Esc", 6, "#,##0.0"),
        ("D.Ass", 6, "#,##0.0"), ("D.Reat", 6, "#,##0.0"),
        ("D.Rev", 6, "#,##0.0"), ("Total(d)", 8, "#,##0.0"),
        ("Subtotal R$", 13, "#,##0.00"), ("Total BDI R$", 13, "#,##0.00"),
    ]

    # Grupos
    grupos = [
        (1, 3, "IDENTIFICAÇÃO", AZ_ESC), (4, 7, "GEOMETRIA", AZ_MED),
        (8, 12, "TERRAPLENAGEM", "4472C4"), (13, 16, "PAVIMENTAÇÃO", "70AD47"),
        (17, 18, "PVs", "ED7D31"), (19, 23, "PRAZO", "7030A0"),
        (24, 25, "CUSTOS", "D94F00"),
    ]
    for c1, c2, titulo, cor in grupos:
        wd.merge_cells(start_row=2, start_column=c1, end_row=2, end_column=c2)
        _hdr(wd, 2, c1, titulo, cor, size=9)

    for j, (titulo, larg, fmt) in enumerate(cols, 1):
        _hdr(wd, 3, j, titulo, AZ_CLR, fg=AZ_ESC, size=8)
        wd.column_dimensions[get_column_letter(j)].width = larg
    wd.row_dimensions[3].height = 28

    keys = [
        "montante", "jusante", "faixa", "prof", "ext", "dn_mm", "larg",
        "esc", "lastro", "envolt", "reat", "exced", "asfalto", "passeio",
        "bgs", "cbuq", "esc_pv", "conc_pv", "dias_esc", "dias_ass",
        "dias_reat", "dias_rev", "dias_total", "subtotal", "total_bdi",
    ]

    for i, t in enumerate(trechos_calc):
        r = i + 4
        prof_v = t["prof"]
        bg = VRM if prof_v >= 3 else LRJ if prof_v >= 2 else AMA if prof_v >= 1.5 else VER if i % 2 == 0 else BCO

        for j, key in enumerate(keys, 1):
            val = t[key]
            fmt = cols[j - 1][2]
            c = wd.cell(r, j)
            c.border = _b()
            c.fill = _f(bg)
            c.font = _ft(size=9)
            c.alignment = _al("left") if fmt == "txt" else _al()
            if fmt == "txt":
                c.value = str(val)
            else:
                try:
                    c.value = float(val)
                    c.number_format = fmt
                except:
                    c.value = ""

    # Totais
    tr = n + 4
    wd.merge_cells(start_row=tr, start_column=1, end_row=tr, end_column=3)
    _cel(wd, tr, 1, "TOTAL GERAL", bg=AMA, bold=True)
    for j in range(4, len(cols) + 1):
        if cols[j - 1][2] != "txt":
            cl = get_column_letter(j)
            c = wd.cell(tr, j)
            c.value = f"=SUM({cl}4:{cl}{tr - 1})"
            c.fill = _f(AMA)
            c.font = _ft(bold=True)
            c.border = _b()
            c.number_format = cols[j - 1][2]

    # Formatação condicional profundidade
    wd.conditional_formatting.add(
        f"D4:D{tr - 1}",
        ColorScaleRule(
            start_type="num", start_value=0.5, start_color="63BE7B",
            mid_type="num", mid_value=2.0, mid_color="FFEB84",
            end_type="num", end_value=4.0, end_color="F8696B",
        ),
    )

    # ═══ ABA 3: CRONOGRAMA GANTT ═══
    wg = wb.create_sheet("CRONOGRAMA")
    wg.sheet_view.showGridLines = False
    wg.freeze_panes = "I4"

    _hdr(wg, 1, 1, "CRONOGRAMA FÍSICO — REDE DE ESGOTO SANITÁRIO", AZ_ESC, size=12, merge=8, al=_al("left"))
    _hdr(wg, 2, 1, f"Início: {dt_ini.strftime('%d/%m/%Y')} | Eng: {cfg.engenheiro} | {cfg.contrato}", AZ_MED, size=9, merge=8, al=_al("left"))

    hdrs_g = ["Nº", "Trecho", "DN(mm)", "Ext.(m)", "Início", "Término", "Dias", "Fase Crítica"]
    for j, h in enumerate(hdrs_g, 1):
        _hdr(wg, 3, j, h, AZ_CLR, fg=AZ_ESC, size=9)

    dt_atual = dt_ini
    semanas = {}
    max_sem = 0

    for i, t in enumerate(trechos_calc):
        r = i + 4
        dias = max(1, int(math.ceil(t["dias_total"])))
        dt_fim = _dias_uteis(dt_atual, dias)
        trecho = f"{t['montante']} → {t['jusante']}"

        bg = CIN if i % 2 == 0 else BCO
        _cel(wg, r, 1, i + 1, bg=bg)
        _cel(wg, r, 2, trecho, bg=bg, al=_al("left"))
        _cel(wg, r, 3, t["dn_mm"], bg=bg)
        _cel(wg, r, 4, t["ext"], fmt="#,##0.1", bg=bg)

        c5 = wg.cell(r, 5, dt_atual)
        c5.fill = _f(bg); c5.number_format = "DD/MM/YYYY"; c5.border = _b(); c5.alignment = _al()
        c6 = wg.cell(r, 6, dt_fim)
        c6.fill = _f(bg); c6.number_format = "DD/MM/YYYY"; c6.border = _b(); c6.alignment = _al()

        _cel(wg, r, 7, dias, bg=bg)

        fase = "▲ PROFUNDA >3m" if t["prof"] >= 3 else "▼ MÉDIA 2-3m" if t["prof"] >= 2 else "● RASA <2m"
        _cel(wg, r, 8, fase, bg=bg, al=_al("left"))

        # Semanas Gantt
        sem_ini = max(0, (dt_atual - dt_ini).days // 7)
        sem_fim = max(sem_ini, (dt_fim - dt_ini).days // 7)
        for s in range(sem_ini, sem_fim + 1):
            semanas.setdefault(s, []).append(r)
            max_sem = max(max_sem, s)

        dt_atual = dt_fim

    # Cabeçalhos de semanas
    for s in range(min(max_sem + 1, 52)):
        col = s + 9
        dt_s = dt_ini + timedelta(weeks=s)
        c = wg.cell(3, col, f"S{s + 1}\n{dt_s.strftime('%d/%m')}")
        c.fill = _f(AZ_MED)
        c.font = _ft(True, "FFFFFF", 7)
        c.alignment = _al(wrap=True)
        c.border = _b()
        wg.column_dimensions[get_column_letter(col)].width = 5

    # Barras Gantt
    g_fill = _f(AZ_MED)
    for s, rows in semanas.items():
        col = s + 9
        if col > 60:
            continue
        for r in rows:
            c = wg.cell(r, col, "█")
            c.fill = g_fill
            c.font = Font(color=AZ_MED, name="Arial", size=7)
            c.alignment = _al()
            c.border = _b()

    for j, w in enumerate([5, 32, 7, 9, 11, 11, 7, 20], 1):
        wg.column_dimensions[get_column_letter(j)].width = w

    # ═══ ABA 4: ORDENS DE SERVIÇO ═══
    wo = wb.create_sheet("ORDENS_SERVICO")
    wo.sheet_view.showGridLines = False

    _hdr(wo, 1, 1, "ORDENS DE SERVIÇO — REDE DE ESGOTO SABESP", AZ_ESC, size=12, merge=12)
    hdrs_os = ["Nº OS", "Trecho", "PV Mont", "PV Jus", "DN(mm)", "Ext.(m)",
               "Prof.Méd(m)", "Faixa", "Vol.Esc.", "Vol.Reat.", "Ár.Asf.", "Duração(d)"]
    for j, h in enumerate(hdrs_os, 1):
        _hdr(wo, 2, j, h, AZ_CLR, fg=AZ_ESC, size=9)

    for i, t in enumerate(trechos_calc):
        r = i + 3
        bg = CIN if i % 2 == 0 else BCO
        vals = [
            f"OS-{i + 1:04d}", f"{t['montante']} → {t['jusante']}",
            t["montante"], t["jusante"], t["dn_mm"],
            t["ext"], t["prof"], t["faixa"],
            t["esc"], t["reat"], t["asfalto"],
            int(math.ceil(t["dias_total"])),
        ]
        fmts = ["", "", "", "", "#,##0", "#,##0.00", "#,##0.000", "",
                "#,##0.00", "#,##0.00", "#,##0.00", "#,##0"]
        for j, (v, fmt) in enumerate(zip(vals, fmts), 1):
            _cel(wo, r, j, v, fmt=fmt or None, bg=bg, al=_al("left") if j <= 4 or j == 8 else _al())

    for j, w in enumerate([10, 30, 12, 12, 7, 9, 10, 10, 11, 11, 11, 9], 1):
        wo.column_dimensions[get_column_letter(j)].width = w

    # ═══ ABA 5: HIDRÁULICA ═══
    wh = wb.create_sheet("HIDRAULICA")
    wh.sheet_view.showGridLines = False

    _hdr(wh, 1, 1, "VERIFICAÇÃO HIDRÁULICA — ABNT NBR 9649:1986", AZ_ESC, size=12, merge=10)
    _hdr(wh, 2, 1, "V ≥ 0,6 m/s | σ ≥ 1,0 Pa | I ≥ 0,005", AZ_MED, size=9, merge=10)

    hdrs_h = ["Nº", "Montante", "Jusante", "DN(mm)", "Decl.(m/m)", "V Manning(m/s)", "σ(Pa)", "OK Vel", "OK Tensão", "OK GERAL"]
    for j, h in enumerate(hdrs_h, 1):
        _hdr(wh, 3, j, h, AZ_CLR, fg=AZ_ESC, size=9)

    for i, t in enumerate(trechos_calc):
        r = i + 4
        ok_g = t["ok_vel"] and t["ok_tau"]
        bg = VER if ok_g else VRM
        vals = [i + 1, t["montante"], t["jusante"], t["dn_mm"],
                t["decl"], t["vel"], t["tau"],
                "✓" if t["ok_vel"] else "✗",
                "✓" if t["ok_tau"] else "✗",
                "OK" if ok_g else "NOK"]
        fmts = ["#,##0", "", "", "#,##0", "0.00000", "#,##0.000", "#,##0.000", "", "", ""]
        for j, (v, fmt) in enumerate(zip(vals, fmts), 1):
            _cel(wh, r, j, v, fmt=fmt or None, bg=bg)

    for j, w in enumerate([5, 14, 14, 7, 10, 13, 10, 8, 9, 9], 1):
        wh.column_dimensions[get_column_letter(j)].width = w

    # ═══ ABA 6: PREMISSAS ═══
    wp = wb.create_sheet("PREMISSAS")
    wp.sheet_view.showGridLines = False

    _hdr(wp, 1, 1, "PREMISSAS E PARÂMETROS — ABNT NBR", AZ_ESC, size=12, merge=4)

    for j, h in enumerate(["PARÂMETRO", "VALOR", "UNIDADE", "REFERÊNCIA"], 1):
        _hdr(wp, 2, j, h, AZ_CLR, fg=AZ_ESC)

    premissas = [
        ("Largura mínima de vala", cfg.larguraMinima, "m", "NBR 9649 Tab.1"),
        ("Folga lateral", cfg.folgaLateral, "m", "NBR 9649 §5.3.4"),
        ("Lastro de areia", cfg.lastroAreia, "m", "NBR 9649 §5.4.1"),
        ("Envoltório de areia", cfg.envoltorioAreia, "m", "NBR 9649 §5.4.2"),
        ("Fator empolamento", cfg.fatorEmpolamento, "—", "DNIT"),
        ("% asfalto", cfg.percAsfalto * 100, "%", "Projeto"),
        ("% passeio", cfg.percPasseio * 100, "%", "Projeto"),
        ("BDI", cfg.bdiPercent, "%", "Contrato"),
        ("Prod. escavação", cfg.prodEscavacao, "m³/d", "Retroescavadeira"),
        ("Prod. assentamento", cfg.prodAssentamento, "m/d", "Equipe padrão"),
        ("Data início", cfg.dataInicio, "—", "Contrato"),
        ("Projeto", cfg.nome, "—", ""),
        ("Engenheiro", cfg.engenheiro, "—", ""),
        ("Contrato", cfg.contrato, "—", ""),
    ]
    for i, (par, val, un, ref) in enumerate(premissas, 3):
        bg = CIN if i % 2 == 0 else BCO
        _cel(wp, i, 1, par, bg=bg, al=_al("left"))
        _cel(wp, i, 2, val, bg=bg)
        _cel(wp, i, 3, un, bg=bg)
        _cel(wp, i, 4, ref, bg=bg, al=_al("left"))

    for j, w in enumerate([35, 14, 10, 35], 1):
        wp.column_dimensions[get_column_letter(j)].width = w

    # ═══ ABA 7: MATERIAIS ═══
    wm = wb.create_sheet("MATERIAIS")
    wm.sheet_view.showGridLines = False
    _hdr(wm, 1, 1, "LISTA DE MATERIAIS — CONSOLIDADA", AZ_ESC, size=12, merge=5)

    mats = [
        ("Tubo PVC DN 200mm", "m", sum(t["ext"] for t in trechos_calc), 38.42),
        ("Areia fina (lastro)", "m³", sum(t["lastro"] for t in trechos_calc), 98.50),
        ("Areia média (envoltório)", "m³", sum(t["envolt"] for t in trechos_calc), 98.50),
        ("Concreto PV fck25", "m³", sum(t["conc_pv"] for t in trechos_calc), 420.00),
        ("CBUQ usinado", "m³", sum(t["cbuq"] for t in trechos_calc), 380.00),
        ("BGS base granular", "m³", sum(t["bgs"] for t in trechos_calc), 95.00),
        ("Anel PV pré-moldado", "un", n * 4, 350.00),
        ("Tampa FF Ø0,60m", "un", n, 420.00),
    ]
    for j, h in enumerate(["MATERIAL", "UN", "QTD", "CUSTO UNIT.", "TOTAL"], 1):
        _hdr(wm, 2, j, h, AZ_CLR, fg=AZ_ESC)
    for i, (mat, un, qtd, cu) in enumerate(mats, 3):
        bg = CIN if i % 2 == 0 else BCO
        _cel(wm, i, 1, mat, bg=bg, al=_al("left"))
        _cel(wm, i, 2, un, bg=bg)
        _cel(wm, i, 3, round(qtd, 2), fmt="#,##0.00", bg=bg)
        _cel(wm, i, 4, cu, fmt="#,##0.00", bg=bg)
        _cel(wm, i, 5, round(qtd * cu, 2), fmt="#,##0.00", bg=bg)

    for j, w in enumerate([35, 6, 12, 12, 14], 1):
        wm.column_dimensions[get_column_letter(j)].width = w

    return wb


# ── Endpoint ─────────────────────────────────────────────────────────────────

@router.post("/api/gerar-planejamento")
async def gerar_planejamento(req: PlanejamentoRequest):
    """Recebe trechos JSON, retorna XLSX formatado SABESP."""
    if not EXCEL_OK:
        raise HTTPException(status_code=500, detail="openpyxl não instalado no servidor")

    if not req.trechos:
        raise HTTPException(status_code=400, detail="Nenhum trecho enviado")

    cfg = req.config or ConfigInput()
    logger.info(f"Gerando planejamento: {len(req.trechos)} trechos | {cfg.nome}")

    try:
        trechos_calc = calcular_quantitativos(req.trechos, cfg)
        wb = gerar_xlsx(trechos_calc, cfg)

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        filename = f"planejamento_{len(req.trechos)}_trechos_sabesp.xlsx"
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except Exception as e:
        logger.exception("Erro ao gerar planejamento")
        raise HTTPException(status_code=500, detail=str(e))
