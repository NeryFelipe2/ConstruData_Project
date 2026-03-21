#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  RDO Report Generator — Gerador de Relatórios de Medição de Obra             ║
║  ConstruData v17 — Exportação PDF, Excel, CSV                                ║
║                                                                              ║
║  Formatos de Exportação:                                                     ║
║  - PDF (relatório formatado com gráficos e tabelas)                          ║
║  - Excel (planilha com múltiplas abas e fórmulas)                            ║
║  - CSV (dados brutos para importação)                                        ║
║  - JSON (integração API)                                                     ║
║                                                                              ║
║  Bibliotecas:                                                                ║
║  - reportlab: Geração de PDF                                                 ║
║  - openpyxl: Excel com formatação                                            ║
║  - pandas: Processamento de dados                                            ║
║                                                                              ║
║  Autor: NeryFelipe · 2026                                                    ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import io
import json
import math
import os
import sys
import traceback
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

# Tentar importar bibliotecas
try:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm, inch
    from reportlab.platypus import (
        SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image,
        PageBreak, KeepTogether
    )
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
    HAS_REPORTLAB = True
except ImportError:
    HAS_REPORTLAB = False
    print("⚠️  reportlab não instalado: pip install reportlab")

try:
    import pandas as pd
    HAS_PANDAS = True
except ImportError:
    HAS_PANDAS = False
    print("⚠️  pandas não instalado: pip install pandas")

try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.chart import BarChart, PieChart, LineChart, Reference
    from openpyxl.utils import get_column_letter
    HAS_OPENPYXL = True
except ImportError:
    HAS_OPENPYXL = False
    print("⚠️  openpyxl não instalado: pip install openpyxl")


# ── Data Classes ──────────────────────────────────────────────────────────────


@dataclass
class RDOMeasurement:
    """Medição de um trecho para RDO."""
    trecho_id: str
    trecho_nome: str
    extensao_total: float
    extensao_executada: float
    percentual_executado: float
    status_exec: str
    data_inicio: Optional[str] = None
    data_fim: Optional[str] = None
    observacoes: str = ""
    fotos: List[str] = field(default_factory=list)


@dataclass
class RDOReport:
    """Relatório RDO completo."""
    data_medicao: str
    obra_nome: str
    obra_local: str
    responsavel: str
    measurements: List[RDOMeasurement]
    total_trechos: int
    total_extensao: float
    total_executado: float
    percentual_geral: float
    observacoes_gerais: str = ""


# ── PDF Report Generator ──────────────────────────────────────────────────────


def generate_rdo_pdf(report: RDOReport) -> bytes:
    """
    Gera relatório RDO em PDF formatado.
    
    Inclui:
    - Cabeçalho com informações da obra
    - Tabela de medição por trecho
    - Gráficos de pizza e barras
    - Resumo estatístico
    - Rodapé com observações
    """
    if not HAS_REPORTLAB:
        raise ImportError("reportlab não instalado")
    
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=1*cm,
        leftMargin=1*cm,
        topMargin=1*cm,
        bottomMargin=1*cm,
    )
    
    elements = []
    styles = getSampleStyleSheet()
    
    # Estilos customizados
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=18,
        textColor=colors.HexColor('#1e40af'),
        spaceAfter=12,
        alignment=TA_CENTER,
    )
    
    heading_style = ParagraphStyle(
        'CustomHeading',
        parent=styles['Heading2'],
        fontSize=14,
        textColor=colors.HexColor('#1e3a8a'),
        spaceAfter=10,
        spaceBefore=12,
    )
    
    normal_style = ParagraphStyle(
        'CustomNormal',
        parent=styles['Normal'],
        fontSize=10,
        spaceAfter=6,
    )
    
    # Cabeçalho
    elements.append(Paragraph("📋 RELATÓRIO DE MEDIÇÃO — RDO", title_style))
    elements.append(Spacer(1, 0.3*cm))
    
    # Informações da obra
    info_data = [
        ['Obra:', report.obra_nome],
        ['Local:', report.obra_local],
        ['Data:', report.data_medicao],
        ['Responsável:', report.responsavel],
    ]
    
    info_table = Table(info_data, colWidths=[4*cm, 10*cm])
    info_table.setStyle(TableStyle([
        ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
        ('FONTNAME', (1, 0), (1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('ALIGN', (0, 0), (0, -1), 'RIGHT'),
        ('ALIGN', (1, 0), (1, -1), 'LEFT'),
    ]))
    elements.append(info_table)
    elements.append(Spacer(1, 0.5*cm))
    
    # Resumo estatístico
    elements.append(Paragraph("📊 RESUMO ESTATÍSTICO", heading_style))
    
    summary_data = [
        ['Total de Trechos', str(report.total_trechos)],
        ['Extensão Total (m)', f"{report.total_extensao:.2f}"],
        ['Extensão Executada (m)', f"{report.total_executado:.2f}"],
        ['Percentual Geral', f"{report.percentual_geral:.1f}%"],
    ]
    
    summary_table = Table(summary_data, colWidths=[7*cm, 7*cm])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), colors.HexColor('#1e40af')),
        ('TEXTCOLOR', (0, 0), (0, -1), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 11),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 10),
        ('TOPPADDING', (0, 0), (-1, -1), 10),
        ('GRID', (0, 0), (-1, -1), 1, colors.grey),
    ]))
    elements.append(summary_table)
    elements.append(Spacer(1, 0.5*cm))
    
    # Tabela de medição por trecho
    elements.append(Paragraph("📏 MEDIÇÃO POR TRECHO", heading_style))
    
    # Cabeçalho da tabela
    table_data = [
        ['Trecho', 'Total (m)', 'Executado (m)', '%', 'Status', 'Obs'],
    ]
    
    # Cores por status
    status_colors = {
        'pendente': colors.HexColor('#9ca3af'),
        'em_andamento': colors.HexColor('#3b82f6'),
        'concluido': colors.HexColor('#16a34a'),
        'paralisado': colors.HexColor('#dc2626'),
    }
    
    for m in report.measurements:
        status_color = status_colors.get(m.status_exec, colors.grey)
        status_label = {
            'pendente': 'Pendente',
            'em_andamento': 'Em Andamento',
            'concluido': 'Concluído',
            'paralisado': 'Paralisado',
        }.get(m.status_exec, m.status_exec)
        
        table_data.append([
            m.trecho_nome,
            f"{m.extensao_total:.2f}",
            f"{m.extensao_executada:.2f}",
            f"{m.percentual_executado:.1f}%",
            status_label,
            m.observacoes[:30] + '...' if len(m.observacoes) > 30 else m.observacoes,
        ])
    
    # Criar tabela
    col_widths = [5*cm, 2.5*cm, 2.5*cm, 1.5*cm, 2.5*cm, 5*cm]
    measurement_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    
    # Estilizar tabela
    measurement_table.setStyle(TableStyle([
        # Cabeçalho
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1e3a8a')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('TOPPADDING', (0, 0), (-1, 0), 12),
        
        # Linhas
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 8),
        ('TOPPADDING', (0, 1), (-1, -1), 8),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        
        # Zebra striping
        ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#f3f4f6')),
        ('BACKGROUND', (0, 2), (-1, -1), colors.white),
    ]))
    
    # Aplicar cores de status nas células
    for i, m in enumerate(report.measurements, start=1):
        status_color = status_colors.get(m.status_exec, colors.grey)
        measurement_table.setStyle(TableStyle([
            ('BACKGROUND', (4, i), (4, i), status_color),
            ('TEXTCOLOR', (4, i), (4, i), colors.white),
        ]))
    
    elements.append(measurement_table)
    elements.append(Spacer(1, 0.5*cm))
    
    # Observações gerais
    if report.observacoes_gerais:
        elements.append(Paragraph("📝 OBSERVAÇÕES GERAIS", heading_style))
        elements.append(Paragraph(report.observacoes_gerais, normal_style))
        elements.append(Spacer(1, 0.3*cm))
    
    # Rodapé
    elements.append(Spacer(1, 1*cm))
    elements.append(Paragraph(
        f"<i>Gerado por ConstruData v17 em {datetime.now().strftime('%d/%m/%Y %H:%M')}</i>",
        ParagraphStyle('Footer', parent=styles['Normal'], fontSize=8, textColor=colors.grey)
    ))
    
    # Build PDF
    doc.build(elements)
    
    return buffer.getvalue()


# ── Excel Report Generator ────────────────────────────────────────────────────


def generate_rdo_excel(report: RDOReport) -> bytes:
    """
    Gera relatório RDO em Excel com múltiplas abas.
    
    Abas:
    - Resumo (estatísticas e gráficos)
    - Medição (tabela completa)
    - Gráficos (pizza e barras)
    """
    if not HAS_OPENPYXL:
        raise ImportError("openpyxl não instalado")
    
    buffer = io.BytesIO()
    wb = Workbook()
    
    # Estilos
    header_font = Font(bold=True, color="FFFFFF", size=11)
    header_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
    header_alignment = Alignment(horizontal="center", vertical="center")
    
    border = Border(
        left=Side(style='thin', color='444444'),
        right=Side(style='thin', color='444444'),
        top=Side(style='thin', color='444444'),
        bottom=Side(style='thin', color='444444'),
    )
    
    # === ABA 1: RESUMO ===
    ws_resumo = wb.active
    ws_resumo.title = "Resumo"
    
    # Título
    ws_resumo['A1'] = "RELATÓRIO DE MEDIÇÃO — RDO"
    ws_resumo['A1'].font = Font(bold=True, size=16, color="1E40AF")
    
    # Informações
    ws_resumo['A3'] = "Obra:"
    ws_resumo['B3'] = report.obra_nome
    ws_resumo['A4'] = "Local:"
    ws_resumo['B4'] = report.obra_local
    ws_resumo['A5'] = "Data:"
    ws_resumo['B5'] = report.data_medicao
    ws_resumo['A6'] = "Responsável:"
    ws_resumo['B6'] = report.responsavel
    
    # Estatísticas
    ws_resumo['A8'] = "ESTATÍSTICAS"
    ws_resumo['A8'].font = Font(bold=True, size=12)
    
    stats = [
        ('Total de Trechos', report.total_trechos),
        ('Extensão Total (m)', report.total_extensao),
        ('Extensão Executada (m)', report.total_executado),
        ('Percentual Geral (%)', report.percentual_geral),
    ]
    
    for i, (label, value) in enumerate(stats, start=9):
        ws_resumo[f'A{i}'] = label
        ws_resumo[f'B{i}'] = round(value, 2) if isinstance(value, float) else value
        ws_resumo[f'A{i}'].font = Font(bold=True)
        ws_resumo[f'A{i}'].border = border
        ws_resumo[f'B{i}'].border = border
    
    # === ABA 2: MEDIÇÃO ===
    ws_medicao = wb.create_sheet("Medição")
    
    # Cabeçalho
    headers = ['Trecho', 'Total (m)', 'Executado (m)', '%', 'Status', 'Início', 'Fim', 'Observações']
    for col, header in enumerate(headers, start=1):
        cell = ws_medicao.cell(row=1, column=col, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_alignment
        cell.border = border
    
    # Dados
    status_labels = {
        'pendente': 'Pendente',
        'em_andamento': 'Em Andamento',
        'concluido': 'Concluído',
        'paralisado': 'Paralisado',
    }
    
    status_colors = {
        'pendente': '9CA3AF',
        'em_andamento': '3B82F6',
        'concluido': '16A34A',
        'paralisado': 'DC2626',
    }
    
    for row, m in enumerate(report.measurements, start=2):
        ws_medicao[f'A{row}'] = m.trecho_nome
        ws_medicao[f'B{row}'] = round(m.extensao_total, 2)
        ws_medicao[f'C{row}'] = round(m.extensao_executada, 2)
        ws_medicao[f'D{row}'] = round(m.percentual_executado, 1)
        
        status_cell = ws_medicao.cell(row=row, column=5, value=status_labels.get(m.status_exec, m.status_exec))
        status_cell.fill = PatternFill(start_color=status_colors.get(m.status_exec, '999999'), end_color=status_colors.get(m.status_exec, '999999'), fill_type="solid")
        status_cell.font = Font(bold=True, color="FFFFFF")
        
        ws_medicao[f'F{row}'] = m.data_inicio or ''
        ws_medicao[f'G{row}'] = m.data_fim or ''
        ws_medicao[f'H{row}'] = m.observacoes
        
        # Aplicar bordas
        for col in range(1, 9):
            ws_medicao.cell(row=row, column=col).border = border
    
    # Ajustar largura das colunas
    ws_medicao.column_dimensions['A'].width = 25
    ws_medicao.column_dimensions['B'].width = 12
    ws_medicao.column_dimensions['C'].width = 12
    ws_medicao.column_dimensions['D'].width = 8
    ws_medicao.column_dimensions['E'].width = 15
    ws_medicao.column_dimensions['F'].width = 12
    ws_medicao.column_dimensions['G'].width = 12
    ws_medicao.column_dimensions['H'].width = 30
    
    # === ABA 3: GRÁFICOS ===
    ws_graficos = wb.create_sheet("Gráficos")
    
    # Dados para gráfico de status
    status_counts = {}
    for m in report.measurements:
        status = status_labels.get(m.status_exec, m.status_exec)
        status_counts[status] = status_counts.get(status, 0) + 1
    
    # Gráfico de pizza
    pie = PieChart()
    pie.title = "Trechos por Status"
    
    labels = Reference(ws_medicao, min_col=5, min_row=2, max_row=len(report.measurements) + 1)
    data = Reference(ws_medicao, min_col=2, min_row=2, max_row=len(report.measurements) + 1)
    
    pie.add_data(data)
    pie.set_categories(labels)
    
    ws_graficos.add_chart(pie, "A1")
    
    # Gráfico de barras (progresso por trecho)
    bar = BarChart()
    bar.title = "Progresso por Trecho (%)"
    
    # Preparar dados
    ws_graficos['A10'] = "Trecho"
    ws_graficos['B10'] = "Progresso %"
    ws_graficos['A10'].font = header_font
    ws_graficos['B10'].font = header_font
    ws_graficos['A10'].fill = header_fill
    ws_graficos['B10'].fill = header_fill
    
    for i, m in enumerate(report.measurements, start=11):
        ws_graficos[f'A{i}'] = m.trecho_nome.split('→')[0].strip()[:15]
        ws_graficos[f'B{i}'] = round(m.percentual_executado, 1)
    
    data = Reference(ws_graficos, min_col=2, min_row=11, max_row=len(report.measurements) + 10)
    cats = Reference(ws_graficos, min_col=1, min_row=11, max_row=len(report.measurements) + 10)
    
    bar.add_data(data)
    bar.set_categories(cats)
    bar.shape = 4
    bar.varyColors = True
    
    ws_graficos.add_chart(bar, "D10")
    
    # Salvar
    wb.save(buffer)
    return buffer.getvalue()


# ── CSV Report Generator ──────────────────────────────────────────────────────


def generate_rdo_csv(report: RDOReport) -> str:
    """
    Gera relatório RDO em CSV (dados brutos).
    
    Formato:
    trecho_id,trecho_nome,total_m,executado_m,percentual,status,data_inicio,data_fim,observacoes
    """
    if not HAS_PANDAS:
        # Fallback sem pandas
        lines = ['trecho_id,trecho_nome,total_m,executado_m,percentual,status,data_inicio,data_fim,observacoes']
        for m in report.measurements:
            lines.append(f'{m.trecho_id},"{m.trecho_nome}",{m.extensao_total:.2f},{m.extensao_executada:.2f},{m.percentual_executado:.1f},{m.status_exec},{m.data_inicio or ""},{m.data_fim or ""},"{m.observacoes}"')
        return '\n'.join(lines)
    
    # Com pandas
    data = {
        'trecho_id': [m.trecho_id for m in report.measurements],
        'trecho_nome': [m.trecho_nome for m in report.measurements],
        'total_m': [m.extensao_total for m in report.measurements],
        'executado_m': [m.extensao_executada for m in report.measurements],
        'percentual': [m.percentual_executado for m in report.measurements],
        'status': [m.status_exec for m in report.measurements],
        'data_inicio': [m.data_inicio or '' for m in report.measurements],
        'data_fim': [m.data_fim or '' for m in report.measurements],
        'observacoes': [m.observacoes for m in report.measurements],
    }
    
    df = pd.DataFrame(data)
    return df.to_csv(index=False, sep=';', decimal=',', encoding='utf-8')


# ── Main Export Function ──────────────────────────────────────────────────────


def exportar_rdo(
    measurements: List[Dict[str, Any]],
    obra_nome: str = "Obra de Esgoto",
    obra_local: str = "São Paulo - SP",
    responsavel: str = "Eng. Responsável",
    observacoes_gerais: str = "",
    formato: str = "pdf",
) -> tuple[bytes, str]:
    """
    Função principal de exportação RDO.
    
    Args:
        measurements: Lista de dicionários com medições
        obra_nome: Nome da obra
        obra_local: Local da obra
        responsavel: Nome do responsável
        observacoes_gerais: Observações gerais
        formato: 'pdf', 'excel', 'csv', ou 'json'
    
    Returns:
        Tuple[bytes, filename]: Conteúdo do arquivo e nome do arquivo
    """
    # Converter measurements para objetos
    measurements_objs = []
    for m in measurements:
        measurements_objs.append(RDOMeasurement(
            trecho_id=m.get('trechoId', ''),
            trecho_nome=m.get('trechoNome', ''),
            extensao_total=float(m.get('extensaoTotal', 0)),
            extensao_executada=float(m.get('extensaoExecutada', 0)),
            percentual_executado=float(m.get('percentualExecutado', 0)),
            status_exec=m.get('statusExec', 'pendente'),
            data_inicio=m.get('dataInicio'),
            data_fim=m.get('dataFim'),
            observacoes=m.get('observacoes', ''),
            fotos=m.get('fotos', []),
        ))
    
    # Calcular totais
    total_trechos = len(measurements_objs)
    total_extensao = sum(m.extensao_total for m in measurements_objs)
    total_executado = sum(m.extensao_executada for m in measurements_objs)
    percentual_geral = (total_executado / total_extensao * 100) if total_extensao > 0 else 0
    
    # Criar relatório
    report = RDOReport(
        data_medicao=datetime.now().strftime('%Y-%m-%d'),
        obra_nome=obra_nome,
        obra_local=obra_local,
        responsavel=responsavel,
        measurements=measurements_objs,
        total_trechos=total_trechos,
        total_extensao=total_extensao,
        total_executado=total_executado,
        percentual_geral=percentual_geral,
        observacoes_gerais=observacoes_gerais,
    )
    
    # Gerar arquivo baseado no formato
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    
    if formato == 'pdf':
        if not HAS_REPORTLAB:
            raise ImportError("reportlab não instalado — pip install reportlab")
        content = generate_rdo_pdf(report)
        filename = f"RDO_{obra_nome.replace(' ', '_')}_{timestamp}.pdf"
    
    elif formato == 'excel' or formato == 'xlsx':
        if not HAS_OPENPYXL:
            raise ImportError("openpyxl não instalado — pip install openpyxl")
        content = generate_rdo_excel(report)
        filename = f"RDO_{obra_nome.replace(' ', '_')}_{timestamp}.xlsx"
    
    elif formato == 'csv':
        content = generate_rdo_csv(report).encode('utf-8')
        filename = f"RDO_{obra_nome.replace(' ', '_')}_{timestamp}.csv"
    
    elif formato == 'json':
        content = json.dumps({
            'data': report.data_medicao,
            'obra': {
                'nome': report.obra_nome,
                'local': report.obra_local,
                'responsavel': report.responsavel,
            },
            'resumo': {
                'total_trechos': report.total_trechos,
                'total_extensao': report.total_extensao,
                'total_executado': report.total_executado,
                'percentual_geral': report.percentual_geral,
            },
            'measurements': [
                {
                    'trecho_id': m.trecho_id,
                    'trecho_nome': m.trecho_nome,
                    'extensao_total': m.extensao_total,
                    'extensao_executada': m.extensao_executada,
                    'percentual_executado': m.percentual_executado,
                    'status_exec': m.status_exec,
                    'data_inicio': m.data_inicio,
                    'data_fim': m.data_fim,
                    'observacoes': m.observacoes,
                }
                for m in report.measurements
            ],
            'observacoes_gerais': report.observacoes_gerais,
        }, ensure_ascii=False, indent=2).encode('utf-8')
        filename = f"RDO_{obra_nome.replace(' ', '_')}_{timestamp}.json"
    
    else:
        raise ValueError(f"Formato não suportado: {formato}")
    
    return content, filename


# ── CLI Test ──────────────────────────────────────────────────────────────────


if __name__ == "__main__":
    # Teste com dados fictícios
    measurements_test = [
        {
            'trechoId': 'T001',
            'trechoNome': 'PV-01 → PV-02',
            'extensaoTotal': 50.0,
            'extensaoExecutada': 25.0,
            'percentualExecutado': 50.0,
            'statusExec': 'em_andamento',
            'dataInicio': '2026-03-01',
            'observacoes': 'Escavação concluída, aguardando tubo',
        },
        {
            'trechoId': 'T002',
            'trechoNome': 'PV-02 → PV-03',
            'extensaoTotal': 75.0,
            'extensaoExecutada': 75.0,
            'percentualExecutado': 100.0,
            'statusExec': 'concluido',
            'dataInicio': '2026-02-15',
            'dataFim': '2026-03-10',
            'observacoes': 'Trecho concluído e liberado',
        },
        {
            'trechoId': 'T003',
            'trechoNome': 'PV-03 → PV-04',
            'extensaoTotal': 60.0,
            'extensaoExecutada': 0.0,
            'percentualExecutado': 0.0,
            'statusExec': 'pendente',
            'observacoes': 'Aguardando liberação da rua',
        },
    ]
    
    print("🧪 Testando exportação RDO...")
    print("=" * 70)
    
    for formato in ['pdf', 'excel', 'csv', 'json']:
        try:
            content, filename = exportar_rdo(
                measurements=measurements_test,
                obra_nome="SABESP Santos",
                obra_local="Santos - SP",
                responsavel="Eng. João Silva",
                formato=formato,
            )
            print(f"✅ {formato.upper()}: {filename} ({len(content)} bytes)")
            
            # Salvar arquivo de teste
            with open(f"test_rdo.{formato if formato != 'excel' else 'xlsx'}", 'wb') as f:
                f.write(content)
            
        except Exception as e:
            print(f"❌ {formato.upper()}: {e}")
    
    print("\n✅ Teste concluído! Arquivos salvos na pasta atual.")
