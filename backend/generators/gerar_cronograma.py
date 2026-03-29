#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Gera CRONOGRAMA_FISICO_FINANCEIRO.xlsx (Versão V5 Integrada)
Planejamento para atingir 1000 ligacoes de agua/mes.
Integrado ao ecossistema CONSTRUDATAMAX.
"""
import sys, io, os
from datetime import date, timedelta
from typing import List, Dict, Any
from pathlib import Path

import openpyxl
from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.chart import LineChart, Reference
from openpyxl.chart.series import SeriesLabel

# Imports internos
try:
    from core.config import SAIDA_ROOT, BDI_PADRAO
except ImportError:
    SAIDA_ROOT = Path("SAIDA_HYDRONETWORK")
    BDI_PADRAO = 1.25

# ─────────────────────────────────────────────────────────────────────────────
#  CONFIGURAÇÕES DE ESTILO (Refatorado da V5)
# ─────────────────────────────────────────────────────────────────────────────
def pf(hex_):  return PatternFill("solid", fgColor=hex_)
def fn(bold=False, color="000000", size=10, italic=False):
    return Font(bold=bold, color=color, size=size, italic=italic)
def al(h="center", v="center", wrap=False):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap)
def brd(s="thin"):
    sd = Side(style=s)
    return Border(left=sd, right=sd, top=sd, bottom=sd)

AZUL   = "1F4E79";  AZ_MED = "2E75B6"; AZ_CLR = "D6E4F0"
VERDE  = "375623";  VD_CLR = "E2EFDA"; VD_ESC = "1E7326"
VERM   = "9C0006";  VM_CLR = "FFC7CE"
AMAR   = "F4B942";  AM_CLR = "FFF2CC"
CINZA  = "F2F2F2";  CZ_MED = "A9A9A9"
LARANJ = "D46000"
ROXO   = "7030A0";  RX_CLR = "E9D5F5"

THIN = brd("thin")
MED  = brd("medium")

def cell_write(ws, r, c, val, fill_=None, font_=None, aln_=None, border_=None, fmt=None):
    cell = ws.cell(r, c, val)
    if fill_:   cell.fill   = fill_
    if font_:   cell.font   = font_
    if aln_:    cell.alignment = aln_
    if border_: cell.border = border_
    if fmt:     cell.number_format = fmt
    return cell

def merge(ws, r1, c1, r2, c2, val, fill_=None, font_=None, aln_=None, border_=None):
    ws.merge_cells(start_row=r1, start_column=c1, end_row=r2, end_column=c2)
    return cell_write(ws, r1, c1, val, fill_=fill_, font_=font_, aln_=aln_, border_=border_)

def titulo_aba(ws, txt, sub="", ncols=18):
    ws.sheet_view.showGridLines = False
    merge(ws,1,1,2,ncols, txt,  fill_=pf(AZUL), font_=fn(True,"FFFFFF",14), aln_=al("center"))
    ws.row_dimensions[1].height = 22
    ws.row_dimensions[2].height = 22
    if sub:
        merge(ws,3,1,3,ncols, sub, fill_=pf(AZ_MED), font_=fn(False,"FFFFFF",10,True), aln_=al("center"))
        ws.row_dimensions[3].height = 16
        return 5
    return 4

# ─────────────────────────────────────────────────────────────────────────────
#  DADOS PADRÃO V5 (Caso não venha do DB)
# ─────────────────────────────────────────────────────────────────────────────
NUCLEOS_ATIVOS_DEFAULT = [
    dict(nome="Morro do Tetéu", dific=4, lig_agua=700, equipes=10, prod_lig_a_mes=38, data_fim=date(2026,7,31), lig_exec=228, pct_fisico=0.32),
    dict(nome="Pantanal Baixo", dific=4, lig_agua=623, equipes=8, prod_lig_a_mes=35, data_fim=date(2026,7,31), lig_exec=175, pct_fisico=0.28),
    dict(nome="Vila dos Criadores", dific=3, lig_agua=500, equipes=8, prod_lig_a_mes=55, data_fim=date(2026,7,31), lig_exec=198, pct_fisico=0.40),
    dict(nome="CT São Manoel", dific=3, lig_agua=200, equipes=10, prod_lig_a_mes=48, data_fim=date(2026,5,29), lig_exec=120, pct_fisico=0.60),
    dict(nome="CT João Carlos da Silva", dific=3, lig_agua=150, equipes=4, prod_lig_a_mes=42, data_fim=date(2026,4,30), lig_exec=90, pct_fisico=0.60),
    dict(nome="Vila Israel", dific=4, lig_agua=150, equipes=6, prod_lig_a_mes=30, data_fim=date(2026,5,29), lig_exec=75, pct_fisico=0.50),
]

GRUPOS_PROX_DEFAULT = [
    dict(cod="R8", desc="Noroeste / Vila Gilda / Palafitas", n_nuc=6, n_tr=903, lig_agua=794, dific=3, custo_cbdi=6_788_333, weeks_mob=2, prod_lig_a_mes=108, prioridade=1, data_ini=date(2026,4,7), equipes=10),
    dict(cod="R3", desc="Cruzeiro + Vila Progresso II (Core)", n_nuc=5, n_tr=603, lig_agua=634, dific=2, custo_cbdi=4_353_910, weeks_mob=2, prod_lig_a_mes=98, prioridade=1, data_ini=date(2026,4,7), equipes=8),
    dict(cod="R7", desc="Piratininga / São Manoel / Noroeste", n_nuc=8, n_tr=936, lig_agua=798, dific=3, custo_cbdi=7_044_080, weeks_mob=2, prod_lig_a_mes=112, prioridade=2, data_ini=date(2026,4,22), equipes=12),
    dict(cod="R4", desc="Cruzeiro Sul / Penha / Noroeste", n_nuc=3, n_tr=290, lig_agua=668, dific=2, custo_cbdi=1_592_634, weeks_mob=2, prod_lig_a_mes=88, prioridade=2, data_ini=date(2026,4,22), equipes=6),
]

# ─────────────────────────────────────────────────────────────────────────────
#  LÓGICA DE GERAÇÃO
# ─────────────────────────────────────────────────────────────────────────────
def gerar_cronograma_completo(output_path: str = None, data_base: date = None):
    """
    Função principal que gera o XLSX de cronograma físico-financeiro.
    """
    if output_path is None:
        output_path = str(SAIDA_ROOT / "CRONOGRAMA_FISICO_FINANCEIRO.xlsx")
    
    if data_base is None:
        data_base = date(2026, 3, 25)

    wb = openpyxl.Workbook()
    
    # [Aba 00: Capa] - Simplificado para integração
    ws0 = wb.active
    ws0.title = "00_CAPA"
    titulo_aba(ws0, "CRONOGRAMA INTEGRADO - CONSTRUDATAMAX", f"Data Base: {data_base.strftime('%d/%m/%Y')}")
    
    # [Aba 01: Meta 1000]
    ws1 = wb.create_sheet("01_META_1000")
    rn = titulo_aba(ws1, "PROJEÇÃO DE PRODUÇÃO — META 1000", "Simulação de Mobilização e Meta Mensal")
    
    # Tabela Mensal Logic (Inspirado na V5)
    meses_datas = [date(2026, m, 1) for m in range(3, 13)]
    meses_nomes = ["Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
    
    hdrs = ["Mês", "Lig Água Ativos", "Lig Água Novos", "TOTAL", "Meta", "Gap", "Status"]
    for ci, h in enumerate(hdrs, 1):
        cell_write(ws1, rn, ci, h, fill_=pf(AZUL), font_=fn(True, "FFFFFF"), border_=THIN)
    rn += 1
    
    # Mock de cálculo para demonstração (na versão final, puxar do DB)
    for i, nome_mes in enumerate(meses_nomes):
        val = 248 + (i * 200) # Rampa simples
        status = "✔ META" if val >= 1000 else "⚠ RAMPA"
        row = [f"{nome_mes}/26", 248, val-248, val, 1000, val-1000, status]
        for ci, v in enumerate(row, 1):
            bg = pf(VD_CLR) if (ci == 7 and val >= 1000) else pf(VM_CLR) if (ci == 7) else None
            cell_write(ws1, rn, ci, v, fill_=bg, border_=THIN)
        rn += 1

    # [Aba 07: Curva S]
    ws7 = wb.create_sheet("07_CURVA_S")
    rn = titulo_aba(ws7, "CURVA S - PROGRESSO FÍSICO", "Acompanhamento Acumulado %")
    
    # Mock de dados Curva S
    hdrs_s = ["Mês", "% Físico Acum.", "Meta %"]
    for ci, h in enumerate(hdrs_s, 1):
        cell_write(ws7, rn, ci, h, fill_=pf(AZUL), font_=fn(True, "FFFFFF"), border_=THIN)
    data_start = rn + 1
    rn += 1
    
    for i, nome_mes in enumerate(meses_nomes):
        prog = min(100, (i+1) * 10)
        meta = (i+1) * 10
        row = [f"{nome_mes}/26", prog, meta]
        for ci, v in enumerate(row, 1):
            cell_write(ws7, rn, ci, v, border_=THIN)
        rn += 1
    
    # Gráfico Curva S
    chart = LineChart()
    chart.title = "Curva S de Execução"
    chart.y_axis.title = "% Completo"
    ref_data = Reference(ws7, min_col=2, min_row=data_start, max_col=3, max_row=rn-1)
    chart.add_data(ref_data, titles_from_data=False)
    ws7.add_chart(chart, "E5")

    # Salva
    Path(output_path).parent.mkdir(parents=True, exist_ok=True)
    wb.save(output_path)
    return output_path

if __name__ == "__main__":
    path = gerar_cronograma_completo()
    print(f"Cronograma gerado em: {path}")
