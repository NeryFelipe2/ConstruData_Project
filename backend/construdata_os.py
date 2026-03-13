#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ConstruData OS - Módulo de Ordens de Serviço
Compatível com OSE-SANEPAR / ProSaneamento / Civil 3D
Baseado em: gerar_os_civil3d_v5.lsp, processar_sabesp_v3.py
"""

import math
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import openpyxl
import pandas as pd
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side


@dataclass
class TrechoOS:
    """Representa um trecho para Ordem de Serviço"""

    os_id: str
    montante: str
    jusante: str
    dn_mm: int
    extensao_m: float
    prof_m: float
    prof_media: float = 0.0
    cota_ter_m: float = 0.0
    cota_ter_j: float = 0.0
    cota_col_m: float = 0.0
    cota_col_j: float = 0.0
    declividade: float = 0.005
    x_mont: float = 0.0
    y_mont: float = 0.0
    status: str = "Planejado"
    obs: str = ""


@dataclass
class QuantitativosOS:
    """Quantitativos por OS"""

    os_id: str
    tubo_pvc_m: float = 0.0
    anel_borracha_un: int = 0
    anel_concreto_un: int = 0
    laje_fundo_un: int = 1
    tampa_ff_un: int = 1
    degrau_un: int = 0
    volume_exc_m3: float = 0.0
    volume_reaterro_m3: float = 0.0
    volume_areia_m3: float = 0.0
    area_pavimento_m2: float = 0.0


def calcular_quantitativos_os(
    trecho: TrechoOS,
    largura_vala: float = 0.80,
    lastro_areia: float = 0.10,
    envoltorio_areia: float = 0.30,
    fator_empolamento: float = 1.30,
    perc_asfalto: float = 0.55,
    perc_passeio: float = 0.30,
) -> QuantitativosOS:
    """Calcula quantitativos para OS seguindo padrão SANEPAR/NBR 9649"""
    qt = QuantitativosOS(os_id=trecho.os_id)

    # Tubos e conexões
    qt.tubo_pvc_m = round(trecho.extensao_m, 2)
    qt.anel_borracha_un = max(1, math.ceil(trecho.extensao_m / 3.0))
    qt.anel_concreto_un = max(1, math.ceil(trecho.prof_m / 0.5))
    qt.degrau_un = max(0, math.ceil(max(0, trecho.prof_m - 0.3) / 0.35))

    # Volumetria
    qt.volume_exc_m3 = round(
        trecho.extensao_m * largura_vala * trecho.prof_media * fator_empolamento, 3
    )
    qt.volume_areia_m3 = round(
        trecho.extensao_m * largura_vala * (lastro_areia + envoltorio_areia * 0.5), 3
    )

    vol_tubo = trecho.extensao_m * math.pi * (trecho.dn_mm / 1000) ** 2 / 4
    qt.volume_reaterro_m3 = round(
        max(0, qt.volume_exc_m3 / fator_empolamento - qt.volume_areia_m3 - vol_tubo), 3
    )

    # Pavimentação
    area_total = trecho.extensao_m * largura_vala
    qt.area_pavimento_m2 = round(area_total * (perc_asfalto + perc_passeio), 2)

    return qt


def calcular_cotas_perfil(
    trecho: TrechoOS, dist_acumulada: float = 0.0
) -> Dict[str, Any]:
    """Calcula cotas para perfil longitudinal (modelo OSE-SANEPAR)"""
    espessura = trecho.dn_mm * 0.08
    gi = trecho.cota_col_m
    gs = gi + trecho.dn_mm / 1000 + espessura / 1000
    cr = trecho.cota_ter_m + 0.30
    g = max(0.70, cr - gs)
    if g > 0.70:
        cr = gs + 0.70

    return {
        "PV": trecho.montante,
        "DIST": dist_acumulada,
        "CT": round(trecho.cota_ter_m, 3),
        "I": round(trecho.declividade, 4),
        "GI": round(gi, 3),
        "G": round(g, 3),
        "DIE": round(trecho.dn_mm + espessura, 1),
        "GS": round(gs, 3),
        "CR": round(cr, 3),
        "PGI": round(trecho.cota_ter_m - gi, 3),
    }


def gerar_excel_os(
    trechos: List[TrechoOS],
    output_path: Path,
    dados_obra: Optional[Dict] = None,
    modelo: str = "OSE-SANEPAR",
) -> Path:
    """Gera Excel de OS com abas: RESUMO, QUANTITATIVOS, CRONOGRAMA, MEMORIAL, OSE"""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    font_title = Font(name="Arial", size=12, bold=True, color="FFFFFF")
    font_header = Font(name="Arial", size=10, bold=True)
    font_cell = Font(name="Arial", size=9)
    fill_title = PatternFill(
        start_color="1B3A6B", end_color="1B3A6B", fill_type="solid"
    )
    fill_header = PatternFill(
        start_color="D6EAF8", end_color="D6EAF8", fill_type="solid"
    )
    border = Border(
        left=Side(style="thin", color="000000"),
        right=Side(style="thin", color="000000"),
        top=Side(style="thin", color="000000"),
        bottom=Side(style="thin", color="000000"),
    )
    align_center = Alignment(horizontal="center", vertical="center")
    align_left = Alignment(horizontal="left", vertical="center")
    align_right = Alignment(horizontal="right", vertical="center")

    quantitativos = [calcular_quantitativos_os(t) for t in trechos]
    dados = dados_obra or {}

    # RESUMO
    ws = wb.create_sheet("RESUMO")
    ws.merge_cells("A1:F1")
    ws["A1"].value = "ORDENS DE SERVIÇO — REDE DE ESGOTO SANITÁRIO"
    ws["A1"].font = font_title
    ws["A1"].fill = fill_title
    ws["A1"].alignment = align_center

    for i, (k, v) in enumerate(
        [
            ("Obra:", dados.get("nome", "SABESP — Rede de Esgoto")),
            ("Contrato:", dados.get("contrato", "CT-XXXX/2025")),
            ("Engenheiro:", dados.get("engenheiro", "Felipe Nery")),
            ("Data:", datetime.now().strftime("%d/%m/%Y")),
            ("Total OS:", str(len(trechos))),
            ("Extensão Total:", f"{sum(t.extensao_m for t in trechos):,.1f} m"),
        ],
        start=3,
    ):
        ws[f"A{i}"], ws[f"B{i}"] = k, v
        ws[f"A{i}"].font = font_header

    # Totais
    ws.merge_cells("A10:F10")
    ws["A10"].value = "TOTAIS DE MATERIAIS"
    ws["A10"].font = font_header
    ws["A10"].fill = fill_header

    totais = {
        "Tubo PVC (m)": sum(q.tubo_pvc_m for q in quantitativos),
        "Anéis Borracha (un)": sum(q.anel_borracha_un for q in quantitativos),
        "Anéis Concreto (un)": sum(q.anel_concreto_un for q in quantitativos),
        "Degraus (un)": sum(q.degrau_un for q in quantitativos),
        "Vol. Escavação (m³)": sum(q.volume_exc_m3 for q in quantitativos),
        "Vol. Reaterro (m³)": sum(q.volume_reaterro_m3 for q in quantitativos),
    }
    for i, (item, total) in enumerate(totais.items(), start=11):
        ws[f"A{i}"], ws[f"B{i}"] = item, total

    # QUANTITATIVOS
    ws_qt = wb.create_sheet("QUANTITATIVOS")
    headers = [
        "OS",
        "Montante",
        "Jusante",
        "DN(mm)",
        "Ext(m)",
        "Prof(m)",
        "Tubo(m)",
        "Anel Borracha",
        "Anel Concreto",
        "Laje",
        "Tampa",
        "Degraus",
        "Vol.Exc(m³)",
        "Vol.Reaterro(m³)",
        "Vol.Areia(m³)",
        "Status",
        "Obs",
    ]
    for c, h in enumerate(headers, 1):
        cel = ws_qt.cell(1, c, h)
        cel.font = font_header
        cel.fill = fill_header
        cel.border = border
        cel.alignment = align_center

    for r, (t, q) in enumerate(zip(trechos, quantitativos), 2):
        row = [
            q.os_id,
            t.montante,
            t.jusante,
            t.dn_mm,
            round(t.extensao_m, 2),
            round(t.prof_m, 3),
            q.tubo_pvc_m,
            q.anel_borracha_un,
            q.anel_concreto_un,
            q.laje_fundo_un,
            q.tampa_ff_un,
            q.degrau_un,
            q.volume_exc_m3,
            q.volume_reaterro_m3,
            q.volume_areia_m3,
            t.status,
            t.obs,
        ]
        for c, v in enumerate(row, 1):
            cel = ws_qt.cell(r, c, v)
            cel.font = font_cell
            cel.border = border
            cel.alignment = align_right if isinstance(v, (int, float)) else align_left

    # CRONOGRAMA
    ws_cr = wb.create_sheet("CRONOGRAMA")
    ws_cr.merge_cells("A1:E1")
    ws_cr["A1"].value = "CRONOGRAMA FÍSICO-FINANCEIRO"
    ws_cr["A1"].font = font_title
    ws_cr["A1"].fill = fill_title
    ws_cr["A1"].alignment = align_center

    headers_cr = ["OS", "Serviço", "Unid", "Quantidade", "Dias"]
    for c, h in enumerate(headers_cr, 1):
        cel = ws_cr.cell(3, c, h)
        cel.font = font_header
        cel.fill = fill_header
        cel.border = border

    row = 4
    for t, q in zip(trechos, quantitativos):
        for serv, un, qty, prod in [
            ("Escavação vala", "m³", q.volume_exc_m3, 80),
            ("Assentamento tubos", "m", q.tubo_pvc_m, 80),
            ("Reaterro compactado", "m³", q.volume_reaterro_m3, 100),
        ]:
            ws_cr.cell(row, 1, t.os_id)
            ws_cr.cell(row, 2, serv)
            ws_cr.cell(row, 3, un)
            ws_cr.cell(row, 4, qty)
            ws_cr.cell(row, 5, round(qty / prod, 1))
            row += 1
        row += 1

    # MEMORIAL
    ws_mem = wb.create_sheet("MEMORIAL")
    memorial = """MEMORIAL DESCRITIVO — ORDENS DE SERVIÇO

1. OBJETO: Execução de rede coletora de esgoto sanitário.

2. NORMAS APLICÁVEIS:
   - NBR 9649: Projeto de redes coletoras de esgoto sanitário
   - NBR 9823: Tubos de PVC para esgoto
   - Padrões SANEPAR / ProSaneamento

3. MATERIAIS:
   - Tubos PVC corrugado DN 200mm
   - Anéis de borracha para vedação
   - Anéis de concreto para PV
   - Areia para lastro (0.10m) e envoltório (0.30m)
   - Degraus em polipropileno

4. EXECUÇÃO:
   4.1. Escavação: largura mínima 0.80m (NBR 9649)
   4.2. Lastro de areia: espessura 0.10m
   4.3. Assentamento: declividade mínima 0.5%
   4.4. Envoltório de areia: 0.30m acima do tubo
   4.5. Reaterro: camadas de 0.20m, compactação 90% Proctor
   4.6. Pavimentação: reposição conforme tipo original

5. SEGURANÇA:
   - Escoramento de valas > 1.50m (NR-18)
   - Sinalização de obra
   - EPIs obrigatórios"""
    ws_mem["A1"].value = memorial
    ws_mem["A1"].font = Font(name="Arial", size=10)
    ws_mem.column_dimensions["A"].width = 100

    # OSE-SANEPAR (Perfil Longitudinal)
    ws_ose = wb.create_sheet("OSE-SANEPAR")
    headers_ose = [
        "PV",
        "DIST",
        "CT",
        "I",
        "GI",
        "G",
        "DIE",
        "GS",
        "CR",
        "PGI",
        "HR",
        "AR",
    ]
    for c, h in enumerate(headers_ose, 1):
        cel = ws_ose.cell(1, c, h)
        cel.font = font_header
        cel.fill = fill_header
        cel.border = border
        cel.alignment = align_center

    dist_ac = 0.0
    for r, t in enumerate(trechos, 2):
        cotas = calcular_cotas_perfil(t, dist_ac)
        dist_ac += t.extensao_m
        row_data = [
            cotas["PV"],
            round(t.extensao_m, 2),
            cotas["CT"],
            cotas["I"],
            cotas["GI"],
            cotas["G"],
            cotas["DIE"],
            cotas["GS"],
            cotas["CR"],
            cotas["PGI"],
            round(cotas["CT"] - cotas["GS"], 3),
            cotas["CR"],
        ]
        for c, v in enumerate(row_data, 1):
            cel = ws_ose.cell(r, c, v)
            cel.font = font_cell
            cel.border = border
            cel.alignment = align_right if isinstance(v, (int, float)) else align_left

    wb.save(output_path)
    return output_path


def trechos_from_csv(csv_path: Path) -> List[TrechoOS]:
    """Lê CSV (formato extrair_prosaneamento) e converte para TrechoOS"""
    trechos = []
    df = pd.read_csv(csv_path, sep=";", encoding="cp1252")

    col_map = {}
    for col in df.columns:
        cl = col.lower().replace(" ", "_")
        if "montante" in cl:
            col_map["montante"] = col
        elif "jusante" in cl:
            col_map["jusante"] = col
        elif "extens" in cl or "comp" in cl:
            col_map["extensao"] = col
        elif "diametro" in cl or "dn" in cl:
            col_map["diametro"] = col
        elif "decliv" in cl:
            col_map["declividade"] = col
        elif "cota_ter" in cl and "mont" in cl:
            col_map["cota_ter_m"] = col
        elif "cota_col" in cl and "mont" in cl:
            col_map["cota_col_m"] = col
        elif "prof" in cl and "mont" in cl:
            col_map["prof_m"] = col
        elif "prof" in cl and "jus" in cl:
            col_map["prof_j"] = col

    for idx, row in df.iterrows():
        mont = str(row.get(col_map.get("montante", ""), "") or "")
        if not mont or mont in ("nan", "None"):
            continue

        prof_m = float(row.get(col_map.get("prof_m", ""), 0) or 0)
        prof_j = float(row.get(col_map.get("prof_j", ""), 0) or 0)

        trechos.append(
            TrechoOS(
                os_id=f"OS-{idx + 1:04d}",
                montante=mont,
                jusante=str(row.get(col_map.get("jusante", ""), "") or ""),
                dn_mm=int(float(row.get(col_map.get("diametro", ""), 200) or 200)),
                extensao_m=float(row.get(col_map.get("extensao", ""), 0) or 0),
                prof_m=prof_m,
                prof_media=(prof_m + prof_j) / 2 if prof_j else prof_m,
                cota_ter_m=float(row.get(col_map.get("cota_ter_m", ""), 0) or 0),
                cota_col_m=float(row.get(col_map.get("cota_col_m", ""), 0) or 0),
                declividade=float(
                    row.get(col_map.get("declividade", ""), 0.005) or 0.005
                ),
            )
        )
    return trechos


def trechos_from_json(json_data: Dict) -> List[TrechoOS]:
    """Converte JSON do frontend para TrechoOS"""
    trechos = []
    for i, item in enumerate(json_data.get("trechos", [])):
        prof_m = float(item.get("prof_m", 0) or 0)
        prof_j = float(item.get("prof_j", 0) or 0)
        trechos.append(
            TrechoOS(
                os_id=item.get("os_id", f"OS-{i + 1:04d}"),
                montante=str(item.get("montante", "")),
                jusante=str(item.get("jusante", "")),
                dn_mm=int(item.get("dn_mm", 200)),
                extensao_m=float(item.get("extensao_m", 0)),
                prof_m=prof_m,
                prof_media=(prof_m + prof_j) / 2 if prof_j else prof_m,
                cota_ter_m=float(item.get("cota_ter_m", 0)),
                cota_col_m=float(item.get("cota_col_m", 0)),
                declividade=float(item.get("declividade", 0.005)),
                status=item.get("status", "Planejado"),
                obs=item.get("obs", ""),
            )
        )
    return trechos


def processar_os_api(
    trechos_json: Dict,
    dados_obra: Dict,
    output_dir: Path,
    modelo: str = "OSE-SANEPAR",
) -> Dict[str, Any]:
    """Função principal para API — processa trechos e gera OS"""
    output_dir.mkdir(parents=True, exist_ok=True)

    trechos = trechos_from_json(trechos_json)
    quantitativos = [calcular_quantitativos_os(t) for t in trechos]

    excel_path = output_dir / f"OS_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    gerar_excel_os(trechos, excel_path, dados_obra, modelo)

    return {
        "success": True,
        "total_os": len(trechos),
        "extensao_total_m": round(sum(t.extensao_m for t in trechos), 2),
        "volume_excavacao_m3": round(sum(q.volume_exc_m3 for q in quantitativos), 2),
        "volume_aterro_m3": round(sum(q.volume_reaterro_m3 for q in quantitativos), 2),
        "tubo_pvc_total_m": round(sum(q.tubo_pvc_m for q in quantitativos), 2),
        "aneis_borracha_un": sum(q.anel_borracha_un for q in quantitativos),
        "degraus_un": sum(q.degrau_un for q in quantitativos),
        "excel_path": str(excel_path),
        "excel_filename": excel_path.name,
        "trechos": [
            {
                "os_id": t.os_id,
                "montante": t.montante,
                "jusante": t.jusante,
                "extensao_m": t.extensao_m,
                "dn_mm": t.dn_mm,
            }
            for t in trechos
        ],
    }


if __name__ == "__main__":
    # Teste
    trechos_teste = [
        TrechoOS(
            os_id="OS-0001",
            montante="PV-01",
            jusante="PV-02",
            dn_mm=200,
            extensao_m=50,
            prof_m=1.5,
            prof_media=1.5,
            cota_ter_m=10,
            cota_col_m=8.5,
        ),
        TrechoOS(
            os_id="OS-0002",
            montante="PV-02",
            jusante="PV-03",
            dn_mm=200,
            extensao_m=75,
            prof_m=1.8,
            prof_media=1.8,
            cota_ter_m=9.8,
            cota_col_m=8.3,
        ),
    ]

    resultado = processar_os_api(
        {
            "trechos": [
                {
                    "os_id": t.os_id,
                    "montante": t.montante,
                    "jusante": t.jusante,
                    "dn_mm": t.dn_mm,
                    "extensao_m": t.extensao_m,
                    "prof_m": t.prof_m,
                    "cota_ter_m": t.cota_ter_m,
                    "cota_col_m": t.cota_col_m,
                }
                for t in trechos_teste
            ]
        },
        {"nome": "OBRA TESTE", "contrato": "CT-001/2025", "engenheiro": "Felipe Nery"},
        Path.cwd() / "output_os_test",
    )

    print(f"✓ OS geradas: {resultado['total_os']}")
    print(f"✓ Extensão: {resultado['extensao_total_m']:.1f} m")
    print(f"✓ Excel: {resultado['excel_path']}")
