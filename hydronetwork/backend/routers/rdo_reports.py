"""
RDO (Relatório Diário de Obra) report generation endpoints.
Generates PDF, XLSX, and CSV reports for construction site daily measurements.
"""

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from typing import List
from pydantic import BaseModel
from datetime import datetime
import csv
import io

router = APIRouter(prefix="/api/rdo", tags=["RDO"])


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

class MedicaoEntry(BaseModel):
    trechoIdx: int
    montante: str = ""
    jusante: str = ""
    nomeRua: str = ""
    extensao: float = 0
    data: str  # ISO date
    servico: str  # escavacao, assentamento, reaterro, pavimentacao, teste
    metrosExecutados: float
    equipe: str = ""
    observacao: str = ""


class RDOReport(BaseModel):
    projeto: str = "Obra de Esgoto"
    contrato: str = ""
    contratante: str = "SABESP"
    executor: str = ""
    dataInicio: str = ""
    dataFim: str = ""
    medicoes: List[MedicaoEntry]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

_SERVICO_LABELS = {
    "escavacao": "Escavacao",
    "assentamento": "Assentamento",
    "reaterro": "Reaterro",
    "pavimentacao": "Pavimentacao",
    "teste": "Teste",
}

_HEADER_COLS = [
    "Data",
    "Trecho",
    "Rua",
    "Servico",
    "Metros Exec.",
    "Equipe",
    "Observacao",
]


def _trecho_label(m: MedicaoEntry) -> str:
    if m.montante and m.jusante:
        return f"{m.montante} -> {m.jusante}"
    return str(m.trechoIdx)


def _format_date(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso).strftime("%d/%m/%Y")
    except Exception:
        return iso


def _build_summaries(medicoes: List[MedicaoEntry]):
    """Return dicts: by_servico, by_equipe, by_dia."""
    by_servico: dict[str, float] = {}
    by_equipe: dict[str, float] = {}
    by_dia: dict[str, float] = {}

    for m in medicoes:
        label = _SERVICO_LABELS.get(m.servico, m.servico)
        by_servico[label] = by_servico.get(label, 0) + m.metrosExecutados
        if m.equipe:
            by_equipe[m.equipe] = by_equipe.get(m.equipe, 0) + m.metrosExecutados
        day = _format_date(m.data)
        by_dia[day] = by_dia.get(day, 0) + m.metrosExecutados

    return by_servico, by_equipe, by_dia


# ---------------------------------------------------------------------------
# PDF generation (reportlab)
# ---------------------------------------------------------------------------

def _generate_pdf(report: RDOReport) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer,
    )
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT

    buf = io.BytesIO()
    page_w, page_h = landscape(A4)
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=15 * mm,
        bottomMargin=20 * mm,
        title=f"RDO - {report.projeto}",
    )

    styles = getSampleStyleSheet()
    style_title = ParagraphStyle(
        "RDOTitle", parent=styles["Title"], fontSize=16, alignment=TA_CENTER,
        spaceAfter=4 * mm, textColor=colors.HexColor("#1a3c6e"),
    )
    style_subtitle = ParagraphStyle(
        "RDOSub", parent=styles["Normal"], fontSize=10, alignment=TA_CENTER,
        spaceAfter=2 * mm, textColor=colors.HexColor("#333333"),
    )
    style_section = ParagraphStyle(
        "RDOSection", parent=styles["Heading2"], fontSize=12,
        spaceBefore=6 * mm, spaceAfter=3 * mm,
        textColor=colors.HexColor("#1a3c6e"),
    )
    style_body = ParagraphStyle(
        "RDOBody", parent=styles["Normal"], fontSize=8, leading=10,
    )
    style_sig = ParagraphStyle(
        "RDOSig", parent=styles["Normal"], fontSize=9, alignment=TA_CENTER,
        spaceBefore=2 * mm,
    )

    elements = []

    # -- Title / Header --
    elements.append(Paragraph("RELATORIO DIARIO DE OBRA (RDO)", style_title))

    periodo = ""
    if report.dataInicio and report.dataFim:
        periodo = f"Periodo: {_format_date(report.dataInicio)} a {_format_date(report.dataFim)}"
    elif report.dataInicio:
        periodo = f"Inicio: {_format_date(report.dataInicio)}"

    header_data = [
        ["Projeto:", report.projeto, "Contrato:", report.contrato],
        ["Contratante:", report.contratante, "Executor:", report.executor],
        ["Periodo:", periodo, "", ""],
    ]
    header_table = Table(header_data, colWidths=[80, 200, 80, 200])
    header_table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#1a3c6e")),
        ("TEXTCOLOR", (2, 0), (2, -1), colors.HexColor("#1a3c6e")),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#1a3c6e")),
        ("LINEBELOW", (0, 0), (-1, -2), 0.25, colors.HexColor("#cccccc")),
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f0f4fa")),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 6 * mm))

    # -- Measurements table --
    elements.append(Paragraph("Medicoes", style_section))

    table_data = [_HEADER_COLS]
    for m in report.medicoes:
        table_data.append([
            _format_date(m.data),
            _trecho_label(m),
            m.nomeRua,
            _SERVICO_LABELS.get(m.servico, m.servico),
            f"{m.metrosExecutados:.1f}",
            m.equipe,
            m.observacao,
        ])

    col_widths = [70, 100, 110, 85, 65, 80, 180]
    data_table = Table(table_data, colWidths=col_widths, repeatRows=1)

    table_style_cmds = [
        # Header
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a3c6e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, 0), 9),
        ("FONTSIZE", (0, 1), (-1, -1), 8),
        ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
        ("ALIGN", (4, 0), (4, -1), "RIGHT"),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#999999")),
    ]
    # Zebra striping
    for i in range(1, len(table_data)):
        if i % 2 == 0:
            table_style_cmds.append(
                ("BACKGROUND", (0, i), (-1, i), colors.HexColor("#f5f7fb"))
            )

    data_table.setStyle(TableStyle(table_style_cmds))
    elements.append(data_table)
    elements.append(Spacer(1, 6 * mm))

    # -- Summary --
    by_servico, by_equipe, by_dia = _build_summaries(report.medicoes)

    elements.append(Paragraph("Resumo por Servico", style_section))
    sum_data = [["Servico", "Total (m)"]]
    total_geral = 0.0
    for s, v in sorted(by_servico.items()):
        sum_data.append([s, f"{v:.1f}"])
        total_geral += v
    sum_data.append(["TOTAL GERAL", f"{total_geral:.1f}"])
    sum_table = Table(sum_data, colWidths=[200, 100])
    sum_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a3c6e")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (1, 0), (1, -1), "RIGHT"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#999999")),
        ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#e8ecf4")),
    ]))
    elements.append(sum_table)
    elements.append(Spacer(1, 4 * mm))

    if by_equipe:
        elements.append(Paragraph("Resumo por Equipe", style_section))
        eq_data = [["Equipe", "Total (m)"]]
        for e, v in sorted(by_equipe.items()):
            eq_data.append([e, f"{v:.1f}"])
        eq_table = Table(eq_data, colWidths=[200, 100])
        eq_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1a3c6e")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("ALIGN", (1, 0), (1, -1), "RIGHT"),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#999999")),
        ]))
        elements.append(eq_table)
        elements.append(Spacer(1, 4 * mm))

    # -- Signatures --
    elements.append(Spacer(1, 12 * mm))
    sig_data = [
        ["_" * 35, "_" * 35, "_" * 35],
        ["Eng. Responsavel", "Fiscal", "Contratada"],
    ]
    sig_table = Table(sig_data, colWidths=[220, 220, 220])
    sig_table.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, 0), 10),
        ("FONTSIZE", (0, 1), (-1, 1), 9),
        ("TOPPADDING", (0, 1), (-1, 1), 4),
        ("TEXTCOLOR", (0, 1), (-1, 1), colors.HexColor("#555555")),
    ]))
    elements.append(sig_table)

    # -- Footer with generation timestamp --
    elements.append(Spacer(1, 6 * mm))
    now = datetime.now().strftime("%d/%m/%Y %H:%M")
    elements.append(Paragraph(
        f"Gerado em {now} - ConstruData / HydroNetwork",
        ParagraphStyle("footer", parent=styles["Normal"], fontSize=7,
                        alignment=TA_RIGHT, textColor=colors.HexColor("#999999")),
    ))

    doc.build(elements)
    buf.seek(0)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# XLSX generation (openpyxl)
# ---------------------------------------------------------------------------

def _generate_xlsx(report: RDOReport) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import (
        Font, PatternFill, Alignment, Border, Side, numbers,
    )
    from openpyxl.utils import get_column_letter

    wb = Workbook()

    # ---------- Sheet 1: RDO ----------
    ws = wb.active
    ws.title = "RDO"

    header_font = Font(bold=True, color="FFFFFF", size=10)
    header_fill = PatternFill(start_color="1A3C6E", end_color="1A3C6E", fill_type="solid")
    zebra_fill = PatternFill(start_color="F5F7FB", end_color="F5F7FB", fill_type="solid")
    red_font = Font(color="CC0000")
    green_font = Font(color="006600")
    thin_border = Border(
        left=Side(style="thin"), right=Side(style="thin"),
        top=Side(style="thin"), bottom=Side(style="thin"),
    )

    # Project info rows
    info_rows = [
        ("Projeto:", report.projeto),
        ("Contrato:", report.contrato),
        ("Contratante:", report.contratante),
        ("Executor:", report.executor),
    ]
    if report.dataInicio:
        info_rows.append(("Periodo:", f"{_format_date(report.dataInicio)} a {_format_date(report.dataFim)}"))

    for r, (label, value) in enumerate(info_rows, start=1):
        ws.cell(row=r, column=1, value=label).font = Font(bold=True)
        ws.cell(row=r, column=2, value=value)

    data_start = len(info_rows) + 2
    headers = _HEADER_COLS
    for c, h in enumerate(headers, start=1):
        cell = ws.cell(row=data_start, column=c, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center")
        cell.border = thin_border

    for i, m in enumerate(report.medicoes):
        row = data_start + 1 + i
        values = [
            _format_date(m.data),
            _trecho_label(m),
            m.nomeRua,
            _SERVICO_LABELS.get(m.servico, m.servico),
            m.metrosExecutados,
            m.equipe,
            m.observacao,
        ]
        for c, v in enumerate(values, start=1):
            cell = ws.cell(row=row, column=c, value=v)
            cell.border = thin_border
            if c == 5:  # metros
                cell.number_format = "0.0"
                if v == 0:
                    cell.font = red_font
                elif m.extensao > 0 and m.metrosExecutados >= m.extensao:
                    cell.font = green_font
            if i % 2 == 1:
                cell.fill = zebra_fill

    # Auto-width
    for c in range(1, len(headers) + 1):
        max_len = len(str(headers[c - 1]))
        for row in ws.iter_rows(min_row=data_start + 1, max_row=ws.max_row, min_col=c, max_col=c):
            for cell in row:
                if cell.value:
                    max_len = max(max_len, len(str(cell.value)))
        ws.column_dimensions[get_column_letter(c)].width = min(max_len + 3, 40)

    # ---------- Sheet 2: Resumo ----------
    ws2 = wb.create_sheet("Resumo")
    by_servico, by_equipe, by_dia = _build_summaries(report.medicoes)

    def _write_summary_block(ws_target, start_row, title, data_dict):
        ws_target.cell(row=start_row, column=1, value=title).font = Font(bold=True, size=12)
        r = start_row + 1
        ws_target.cell(row=r, column=1, value="Item").font = Font(bold=True)
        ws_target.cell(row=r, column=2, value="Total (m)").font = Font(bold=True)
        for item, val in sorted(data_dict.items()):
            r += 1
            ws_target.cell(row=r, column=1, value=item)
            cell = ws_target.cell(row=r, column=2, value=val)
            cell.number_format = "0.0"
        r += 1
        ws_target.cell(row=r, column=1, value="TOTAL").font = Font(bold=True)
        total_cell = ws_target.cell(row=r, column=2, value=sum(data_dict.values()))
        total_cell.font = Font(bold=True)
        total_cell.number_format = "0.0"
        return r + 2

    row_cursor = 1
    row_cursor = _write_summary_block(ws2, row_cursor, "Resumo por Servico", by_servico)
    if by_equipe:
        row_cursor = _write_summary_block(ws2, row_cursor, "Resumo por Equipe", by_equipe)
    _write_summary_block(ws2, row_cursor, "Resumo por Dia", by_dia)

    ws2.column_dimensions["A"].width = 25
    ws2.column_dimensions["B"].width = 15

    # ---------- Sheet 3: Producao ----------
    ws3 = wb.create_sheet("Producao")
    ws3.cell(row=1, column=1, value="Data").font = Font(bold=True)
    ws3.cell(row=1, column=2, value="Metros Executados").font = Font(bold=True)
    for i, (day, val) in enumerate(sorted(by_dia.items()), start=2):
        ws3.cell(row=i, column=1, value=day)
        cell = ws3.cell(row=i, column=2, value=val)
        cell.number_format = "0.0"

    ws3.column_dimensions["A"].width = 15
    ws3.column_dimensions["B"].width = 20

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf.getvalue()


# ---------------------------------------------------------------------------
# CSV generation
# ---------------------------------------------------------------------------

def _generate_csv(report: RDOReport) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(_HEADER_COLS)
    for m in report.medicoes:
        writer.writerow([
            _format_date(m.data),
            _trecho_label(m),
            m.nomeRua,
            _SERVICO_LABELS.get(m.servico, m.servico),
            f"{m.metrosExecutados:.1f}",
            m.equipe,
            m.observacao,
        ])
    return output.getvalue()


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/relatorio/pdf")
async def gerar_relatorio_pdf(report: RDOReport):
    """Generate RDO PDF report with header, measurement table, summary,
    and signature lines. A4 landscape via reportlab."""
    pdf_bytes = _generate_pdf(report)
    filename = f"RDO_{report.projeto.replace(' ', '_')}_{datetime.now().strftime('%Y%m%d')}.pdf"
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/relatorio/xlsx")
async def gerar_relatorio_xlsx(report: RDOReport):
    """Generate RDO Excel report with RDO, Resumo, and Producao sheets."""
    xlsx_bytes = _generate_xlsx(report)
    filename = f"RDO_{report.projeto.replace(' ', '_')}_{datetime.now().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        io.BytesIO(xlsx_bytes),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/relatorio/csv")
async def gerar_relatorio_csv(report: RDOReport):
    """Simple CSV export of all measurements."""
    csv_text = _generate_csv(report)
    filename = f"RDO_{report.projeto.replace(' ', '_')}_{datetime.now().strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        io.BytesIO(csv_text.encode("utf-8-sig")),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
