#!/usr/bin/env python3
"""
GERAR_PDF_PERDAS.PY — Relatorio PDF de Gestao de Perdas
ConstruData - HydroNetwork · FCN Construcoes e Saneamento
"""
import json, math, os, io
from datetime import datetime

try:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.units import mm, cm
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, HRFlowable
    from reportlab.lib.enums import TA_CENTER, TA_RIGHT, TA_LEFT
    _HAS_REPORTLAB = True
except ImportError:
    _HAS_REPORTLAB = False

W, H = (595.27, 841.89)  # A4


def _cor(hex_str):
    if not _HAS_REPORTLAB:
        return None
    h = hex_str.lstrip('#')
    return colors.Color(int(h[0:2],16)/255, int(h[2:4],16)/255, int(h[4:6],16)/255)


AZUL = _cor('#003366')
AGUA = _cor('#0088cc')
VERM = _cor('#cc0033')
VERDE = _cor('#008844')
CINZA = _cor('#666666')
BG_AZUL = _cor('#e8f4ff')
BG_VERM = _cor('#fff0f0')


def gerar_pdf_perdas(relatorio, out_path=None, nucleo=""):
    """
    Gera PDF profissional do relatorio de perdas.
    Se out_path for None, retorna bytes do PDF.
    """
    if not _HAS_REPORTLAB:
        raise ImportError("reportlab nao instalado. pip install reportlab")

    buffer = io.BytesIO() if out_path is None else None
    target = buffer if buffer else out_path

    doc = SimpleDocTemplate(target, pagesize=A4,
        topMargin=20*mm, bottomMargin=20*mm, leftMargin=18*mm, rightMargin=18*mm)

    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle('Titulo', parent=styles['Title'], fontSize=18, textColor=AZUL, spaceAfter=4))
    styles.add(ParagraphStyle('Sub', parent=styles['Normal'], fontSize=10, textColor=CINZA, spaceAfter=12))
    styles.add(ParagraphStyle('H2', parent=styles['Heading2'], fontSize=13, textColor=AGUA, spaceBefore=14, spaceAfter=8, borderWidth=0))
    styles.add(ParagraphStyle('Body', parent=styles['Normal'], fontSize=10, leading=14, spaceAfter=6))
    styles.add(ParagraphStyle('Small', parent=styles['Normal'], fontSize=8, textColor=CINZA, leading=10))
    styles.add(ParagraphStyle('Center', parent=styles['Normal'], alignment=TA_CENTER, fontSize=10))

    story = []

    # CAPA
    story.append(Spacer(1, 30*mm))
    story.append(Paragraph("RELATORIO DE GESTAO DE PERDAS DE AGUA", styles['Titulo']))
    story.append(Paragraph("Metodologia IWA — Balanco Hidrico + UARL + ILI", styles['Sub']))
    story.append(Spacer(1, 6*mm))

    info = [
        ["Contrato:", "CT 11481051 — SLNR Santos — SABESP"],
        ["Empresa:", "FCN Construcoes e Saneamento"],
        ["Plataforma:", "ConstruData - HydroNetwork"],
        ["Nucleo:", nucleo or relatorio.get("meta",{}).get("nucleo","—")],
        ["Data:", datetime.now().strftime("%d/%m/%Y")],
    ]
    t = Table(info, colWidths=[35*mm, 120*mm])
    t.setStyle(TableStyle([
        ('FONTNAME', (0,0), (0,-1), 'Helvetica-Bold'),
        ('FONTSIZE', (0,0), (-1,-1), 10),
        ('TEXTCOLOR', (0,0), (0,-1), AZUL),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t)
    story.append(PageBreak())

    # 1. INFRAESTRUTURA
    infra = relatorio.get("infraestrutura", {})
    story.append(Paragraph("1. INFRAESTRUTURA DA REDE", styles['H2']))

    dados_infra = [
        ["Parametro", "Valor"],
        ["Extensao da rede", f"{infra.get('extensao_km',0):.2f} km"],
        ["N de PVs", str(infra.get("n_pvs", 0))],
        ["N de trechos", str(infra.get("n_trechos", 0))],
        ["Conexoes estimadas", str(infra.get("n_conexoes_est", 0))],
        ["Extensao ramais", f"{infra.get('ramal_km_est',0):.2f} km"],
        ["Pressao media", f"{infra.get('pressao_media_mca',25)} m.c.a."],
    ]
    t = Table(dados_infra, colWidths=[80*mm, 80*mm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), AZUL),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
        ('FONTSIZE', (0,0), (-1,-1), 9),
        ('GRID', (0,0), (-1,-1), 0.5, colors.lightgrey),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, BG_AZUL]),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ('TOPPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t)
    story.append(Spacer(1, 6*mm))

    # 2. UARL
    uarl = relatorio.get("uarl", {})
    story.append(Paragraph("2. UARL — PERDAS REAIS INEVITAVEIS", styles['H2']))
    story.append(Paragraph("UARL = (18 x Lm + 0.8 x Nc + 25 x Lp) x P", styles['Small']))
    story.append(Paragraph(
        f"O minimo tecnico de perda para esta infraestrutura e "
        f"<b>{uarl.get('uarl_litros_dia',0):,.0f} L/dia</b> = "
        f"<b>{uarl.get('uarl_m3_ano',0):,.0f} m3/ano</b>.", styles['Body']))

    comp = uarl.get("componentes", {})
    uarl_total = uarl.get('uarl_litros_dia', 1) or 1
    uarl_data = [
        ["Componente", "Valor (L/dia)", "% do UARL"],
        ["Rede (18 x km)", f"{comp.get('rede',0):,.0f}",
         f"{comp.get('rede',0)/uarl_total*100:.1f}%"],
        ["Conexoes (0.8 x N)", f"{comp.get('conexoes',0):,.0f}",
         f"{comp.get('conexoes',0)/uarl_total*100:.1f}%"],
        ["Ramais (25 x km)", f"{comp.get('ramais',0):,.0f}",
         f"{comp.get('ramais',0)/uarl_total*100:.1f}%"],
        ["TOTAL", f"{uarl.get('uarl_litros_dia',0):,.0f}", "100%"],
    ]
    t = Table(uarl_data, colWidths=[60*mm, 50*mm, 40*mm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), AGUA),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
        ('FONTNAME', (0,-1), (-1,-1), 'Helvetica-Bold'),
        ('FONTSIZE', (0,0), (-1,-1), 9),
        ('GRID', (0,0), (-1,-1), 0.5, colors.lightgrey),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t)
    story.append(Spacer(1, 6*mm))

    # 3. BALANCO HIDRICO / ANALISE PREVENTIVA
    balanco = relatorio.get("balanco_hidrico")
    ili_data = relatorio.get("ili")

    if balanco:
        story.append(Paragraph("3. BALANCO HIDRICO — Metodologia IWA", styles['H2']))
        story.append(Paragraph(
            f"NRW: <b>{balanco['nrw_pct']:.1f}%</b> | "
            f"Perdas Reais: <b>{balanco['perdas_reais_pct']:.1f}%</b> | "
            f"Receita perdida: <b>R$ {balanco['receita_perdida_rs']:,.0f}/mes</b>", styles['Body']))

        if ili_data:
            story.append(Paragraph("4. ILI — Infrastructure Leakage Index", styles['H2']))
            story.append(Paragraph(
                f"ILI = {ili_data.get('ili',0):.2f} — <b>{ili_data.get('classificacao','')}</b>", styles['Body']))
    else:
        story.append(Paragraph("3. ANALISE PREVENTIVA (Rede Nova)", styles['H2']))
        story.append(Paragraph(
            "Sem dados de macromedicao. O UARL calculado serve para dimensionar DMAs "
            "e planejar a instalacao de instrumentacao desde o comissionamento.", styles['Body']))

    story.append(PageBreak())

    # RISCO
    risco = relatorio.get("risco", {})
    resumo_risco = risco.get("resumo", {})
    sec = 5 if balanco else 3

    story.append(Paragraph(f"{sec}. MAPA DE RISCO DE RUPTURA", styles['H2']))
    story.append(Paragraph(
        f"Custo total de risco: <b>R$ {resumo_risco.get('custo_risco_total_ano',0):,.0f}/ano</b>", styles['Body']))

    por_nivel = resumo_risco.get("por_nivel", {})
    risco_data = [["Nivel", "Trechos", "Extensao (m)", "Custo Risco (R$/ano)"]]
    for nivel in ["BAIXO", "MEDIO", "ALTO", "CRITICO"]:
        d = por_nivel.get(nivel, {"n":0, "ext":0, "custo":0})
        if d["n"] > 0:
            risco_data.append([nivel, str(d["n"]), f"{d['ext']:,.0f}", f"R$ {d['custo']:,.0f}"])

    t = Table(risco_data, colWidths=[35*mm, 30*mm, 40*mm, 50*mm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), AZUL),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
        ('FONTSIZE', (0,0), (-1,-1), 9),
        ('GRID', (0,0), (-1,-1), 0.5, colors.lightgrey),
        ('BOTTOMPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(t)
    story.append(Spacer(1, 6*mm))

    # DMAs
    dmas = relatorio.get("dmas", {})
    sec += 1
    story.append(Paragraph(f"{sec}. DMAs RECOMENDADOS", styles['H2']))

    dma_list = dmas.get("dmas", [])
    if dma_list:
        dma_data = [["DMA", "PVs", "Extensao", "Ligacoes", "Macromedidor"]]
        for d in dma_list:
            dma_data.append([d["dma_id"], str(d["n_pvs"]), f"{d['extensao_m']}m",
                           f"~{d['n_ligacoes_est']}", d["monitoramento"]["macro_medidor"]])
        t = Table(dma_data, colWidths=[30*mm, 20*mm, 30*mm, 28*mm, 35*mm])
        t.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), AGUA),
            ('TEXTCOLOR', (0,0), (-1,0), colors.white),
            ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
            ('FONTSIZE', (0,0), (-1,-1), 9),
            ('GRID', (0,0), (-1,-1), 0.5, colors.lightgrey),
            ('BOTTOMPADDING', (0,0), (-1,-1), 4),
        ]))
        story.append(t)

    story.append(Spacer(1, 8*mm))

    # RECOMENDACOES
    sec += 1
    story.append(Paragraph(f"{sec}. RECOMENDACOES", styles['H2']))
    recs = relatorio.get("recomendacoes", [])
    for i, r in enumerate(recs):
        story.append(Paragraph(f"<b>{i+1}.</b> {r}", styles['Body']))

    # ASSINATURAS
    story.append(Spacer(1, 20*mm))
    sig = Table([["_"*40, "_"*40]], colWidths=[80*mm, 80*mm])
    sig.setStyle(TableStyle([
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('FONTSIZE', (0,0), (-1,-1), 9),
        ('TOPPADDING', (0,0), (-1,-1), 20),
    ]))
    story.append(sig)
    sig2 = Table([["Responsavel Tecnico", "Gerencia de Perdas"]], colWidths=[80*mm, 80*mm])
    sig2.setStyle(TableStyle([
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('FONTSIZE', (0,0), (-1,-1), 8),
        ('TEXTCOLOR', (0,0), (-1,-1), CINZA),
    ]))
    story.append(sig2)

    doc.build(story)

    if buffer:
        return buffer.getvalue()
    return out_path
