#!/usr/bin/env python3
"""
GERAR_CADASTRO_NTS292.PY — Gerador de Cadastro Técnico As-Built
Conforme NTS 292 Rev.3 (2017) — SABESP
Contrato 11481051 — SLNR Santos

Gera DXF georreferenciado com:
- Planta (Model Space) em UTM SIRGAS 2000
- Perfil longitudinal
- Layout A4 com carimbo SABESP (NTS 116)
- Simbologia SIGNOS (Tabela 4 NTS 292)
- Layers padronizados

Autor: ConstruData - HydroNetwork — FCN Construções e Saneamento
"""

import ezdxf
from ezdxf.enums import TextEntityAlignment
import math, json, os
from pathlib import Path
from datetime import datetime
from collections import defaultdict

# ══════════════════════════════════════════════════════════════
# CONSTANTES NTS 292
# ══════════════════════════════════════════════════════════════
ESCALA_H = 500   # Planta/Perfil horizontal 1:500
ESCALA_V = 100   # Perfil vertical 1:100

# Layers padronizados NTS 292 / SIGNOS
LAYERS = {
    "REDE_ESGOTO":       {"color": 3,  "ltype": "CONTINUOUS", "lw": 50},   # verde
    "REDE_AGUA":         {"color": 5,  "ltype": "CONTINUOUS", "lw": 50},   # azul
    "PV_ESGOTO":         {"color": 3,  "ltype": "CONTINUOUS", "lw": 35},
    "PI_ESGOTO":         {"color": 3,  "ltype": "CONTINUOUS", "lw": 25},
    "TXT_REDE":          {"color": 7,  "ltype": "CONTINUOUS", "lw": 18},
    "TXT_PV":            {"color": 7,  "ltype": "CONTINUOUS", "lw": 18},
    "TXT_PERFIL":        {"color": 7,  "ltype": "CONTINUOUS", "lw": 13},
    "CARTOGRAFIA":       {"color": 8,  "ltype": "CONTINUOUS", "lw": 13},
    "PERFIL_TERRENO":    {"color": 8,  "ltype": "DASHED",     "lw": 18},
    "PERFIL_TUBO":       {"color": 3,  "ltype": "CONTINUOUS", "lw": 35},
    "PERFIL_PV":         {"color": 3,  "ltype": "CONTINUOUS", "lw": 25},
    "PERFIL_GRADE":      {"color": 9,  "ltype": "CONTINUOUS", "lw": 9},
    "CARIMBO":           {"color": 7,  "ltype": "CONTINUOUS", "lw": 25},
    "COORD_GRID":        {"color": 9,  "ltype": "CONTINUOUS", "lw": 9},
    "RAMAL":             {"color": 6,  "ltype": "CONTINUOUS", "lw": 18},
    "LIGACAO_PREDIAL":   {"color": 6,  "ltype": "DASHED",     "lw": 13},
}

# Simbologia PV / PI (diâmetros em mm no DXF)
PV_RADIUS = 0.5    # raio PV em metros (Model Space)
PI_RADIUS = 0.3    # raio PI


def _setup_doc():
    """Cria documento DXF com layers NTS 292."""
    doc = ezdxf.new("R2010")
    doc.header["$INSUNITS"] = 6  # metros
    
    for name, props in LAYERS.items():
        doc.layers.add(name, color=props["color"], lineweight=props["lw"])
    
    # Estilos de texto
    doc.styles.add("SABESP_NORMAL", font="Arial")
    doc.styles.add("SABESP_TITULO", font="Arial")
    doc.styles.add("SABESP_PERFIL", font="Arial Narrow")
    
    return doc


def _draw_pv_symbol(msp, x, y, nome, ct, cf, prof, layer_pv="PV_ESGOTO", layer_txt="TXT_PV"):
    """Desenha símbolo de PV/PI conforme simbologia SIGNOS."""
    is_pi = nome.upper().startswith("PI") or nome.upper().startswith("P.I.")
    radius = PI_RADIUS if is_pi else PV_RADIUS
    
    # Círculo do PV
    msp.add_circle((x, y), radius, dxfattribs={"layer": layer_pv})
    
    # Cruz interna (para PV)
    if not is_pi:
        msp.add_line((x - radius*0.7, y), (x + radius*0.7, y), dxfattribs={"layer": layer_pv})
        msp.add_line((x, y - radius*0.7), (x, y + radius*0.7), dxfattribs={"layer": layer_pv})
    
    # Linha de chamada + texto
    lc_dx, lc_dy = 2.0, 2.0
    msp.add_line((x, y), (x + lc_dx, y + lc_dy), dxfattribs={"layer": layer_txt})
    msp.add_line((x + lc_dx, y + lc_dy), (x + lc_dx + 8, y + lc_dy), dxfattribs={"layer": layer_txt})
    
    # Texto do PV
    h = 1.2  # altura texto
    txt_lines = [
        nome,
        f"CT={ct:.3f}" if ct else "CT=—",
        f"CF={cf:.3f}" if cf else "CF=—",
    ]
    if prof:
        txt_lines.append(f"Prof={prof:.2f}m")
    
    for i, line in enumerate(txt_lines):
        msp.add_text(line, height=h, dxfattribs={
            "layer": layer_txt, "style": "SABESP_NORMAL"
        }).set_placement((x + lc_dx + 0.5, y + lc_dy + 1.5 - i * 1.8))


def _draw_tubo(msp, x0, y0, x1, y1, dn_mm, material, decl, ext, layer="REDE_ESGOTO", layer_txt="TXT_REDE"):
    """Desenha tubulação entre dois PVs com anotações."""
    msp.add_line((x0, y0), (x1, y1), dxfattribs={"layer": layer})
    
    # Seta de fluxo no meio
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    ang = math.atan2(y1 - y0, x1 - x0)
    
    # Texto no meio do tubo
    txt = f"DN{dn_mm}" if dn_mm else "DN?"
    if material:
        txt += f" {material}"
    if decl:
        txt += f" i={decl*1000:.2f}‰"
    txt += f" L={ext:.2f}m"
    
    # Rotacionar texto para acompanhar tubo
    ang_deg = math.degrees(ang)
    if ang_deg > 90 or ang_deg < -90:
        ang_deg += 180
    
    msp.add_text(txt, height=1.0, rotation=ang_deg, dxfattribs={
        "layer": layer_txt, "style": "SABESP_NORMAL"
    }).set_placement((mx + 0.5 * math.sin(ang), my - 0.5 * math.cos(ang)))


def _draw_perfil(msp, trechos_seq, pvs, origin_x, origin_y, escala_h=ESCALA_H, escala_v=ESCALA_V):
    """
    Desenha perfil longitudinal abaixo da planta.
    """
    if not trechos_seq:
        return
    
    fx = 1000.0 / escala_h   # mm por metro horizontal
    fy = 1000.0 / escala_v   # mm por metro vertical
    
    dist_acum = 0
    pontos_terreno = []
    pontos_tubo = []
    pvs_perfil = []
    
    for i, tr in enumerate(trechos_seq):
        pv_ini = pvs.get(tr["pv_ini"], {})
        pv_fim = pvs.get(tr["pv_fim"], {})
        
        ct_ini = pv_ini.get("ct", 0) or 0
        cf_ini = pv_ini.get("cf", 0) or 0
        ct_fim = pv_fim.get("ct", 0) or 0
        cf_fim = pv_fim.get("cf", 0) or 0
        ext = tr.get("ext_m", 0)
        
        if i == 0:
            pontos_terreno.append((dist_acum, ct_ini))
            pontos_tubo.append((dist_acum, cf_ini))
            pvs_perfil.append((dist_acum, tr["pv_ini"], ct_ini, cf_ini))
        
        dist_acum += ext
        pontos_terreno.append((dist_acum, ct_fim))
        pontos_tubo.append((dist_acum, cf_fim))
        pvs_perfil.append((dist_acum, tr["pv_fim"], ct_fim, cf_fim))
    
    if not pontos_terreno:
        return
    
    all_cotas = [p[1] for p in pontos_terreno + pontos_tubo if p[1] > 0]
    if not all_cotas:
        return
    cota_min = min(all_cotas) - 2
    cota_max = max(all_cotas) + 2
    dist_max = max(p[0] for p in pontos_terreno)
    
    def to_perfil(d, c):
        px = origin_x + d * fx
        py = origin_y + (c - cota_min) * fy
        return px, py
    
    # Grade do perfil
    layer_g = "PERFIL_GRADE"
    cota_step = 1.0 if (cota_max - cota_min) < 20 else 2.0
    c = math.floor(cota_min)
    while c <= math.ceil(cota_max):
        px0 = origin_x
        px1 = origin_x + dist_max * fx
        py = origin_y + (c - cota_min) * fy
        msp.add_line((px0, py), (px1, py), dxfattribs={"layer": layer_g})
        msp.add_text(f"{c:.2f}", height=0.8, dxfattribs={
            "layer": "TXT_PERFIL", "style": "SABESP_PERFIL"
        }).set_placement((px0 - 5, py - 0.3))
        c += cota_step
    
    for d, nome, ct, cf in pvs_perfil:
        px = origin_x + d * fx
        py_bot = origin_y
        py_top = origin_y + (cota_max - cota_min) * fy + 2
        msp.add_line((px, py_bot), (px, py_top), dxfattribs={"layer": layer_g})
        msp.add_text(nome, height=0.8, rotation=90, dxfattribs={
            "layer": "TXT_PERFIL", "style": "SABESP_PERFIL"
        }).set_placement((px + 0.3, py_bot - 1))
    
    pts_terr = [to_perfil(d, c) for d, c in pontos_terreno if c > 0]
    if len(pts_terr) >= 2:
        msp.add_lwpolyline(pts_terr, dxfattribs={"layer": "PERFIL_TERRENO"})
    
    pts_tubo = [to_perfil(d, c) for d, c in pontos_tubo if c > 0]
    if len(pts_tubo) >= 2:
        msp.add_lwpolyline(pts_tubo, dxfattribs={"layer": "PERFIL_TUBO"})
    
    for d, nome, ct, cf in pvs_perfil:
        if ct > 0 and cf > 0:
            px_ct = origin_x + d * fx
            py_ct = origin_y + (ct - cota_min) * fy
            py_cf = origin_y + (cf - cota_min) * fy
            msp.add_line((px_ct, py_ct), (px_ct, py_cf), dxfattribs={"layer": "PERFIL_PV"})


def _draw_carimbo_sabesp(msp, x, y, info):
    """Desenha carimbo padrão SABESP conforme NTS 116."""
    w, h = 185, 40
    layer = "CARIMBO"
    msp.add_lwpolyline([(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)], close=True, dxfattribs={"layer": layer})
    div_x = x + 90
    msp.add_line((div_x, y), (div_x, y + h), dxfattribs={"layer": layer})
    msp.add_text("SABESP", height=5, dxfattribs={"layer": layer, "style": "SABESP_TITULO"}).set_placement((x + 5, y + h - 10))
    msp.add_text("Companhia de Saneamento Básico", height=2, dxfattribs={"layer": layer, "style": "SABESP_NORMAL"}).set_placement((x + 5, y + h - 18))


def _draw_coord_grid(msp, xmin, ymin, xmax, ymax, step=100):
    """Malha de coordenadas UTM conforme NTS 292."""
    layer = "COORD_GRID"
    x0 = math.floor(xmin / step) * step
    y0 = math.floor(ymin / step) * step
    x = x0
    while x <= xmax + step:
        msp.add_line((x, ymin - 10), (x, ymax + 10), dxfattribs={"layer": layer})
        x += step
    y = y0
    while y <= ymax + step:
        msp.add_line((xmin - 10, y), (xmax + 10, y), dxfattribs={"layer": layer})
        y += step


def gerar_cadastro_nts292(pvs, trechos, nucleo, out_dir, info=None, status_ns=None):
    """
    Gera cadastro técnico as-built conforme NTS 292.
    """
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    if info is None: info = {}

    doc = _setup_doc()
    msp = doc.modelspace()

    xs = [p["x"] for p in pvs.values() if p.get("x")]
    ys = [p["y"] for p in pvs.values() if p.get("x")]
    if not xs: return []

    xmin, xmax = min(xs) - 20, max(xs) + 20
    ymin, ymax = min(ys) - 20, max(ys) + 20
    _draw_coord_grid(msp, xmin, ymin, xmax, ymax, step=50)

    for tr in trechos:
        pv0, pv1 = pvs.get(tr["pv_ini"], {}), pvs.get(tr["pv_fim"], {})
        if pv0.get("x") and pv1.get("x"):
            tipo = "REDE_AGUA" if tr.get("tipo") == "AGUA" else "REDE_ESGOTO"
            _draw_tubo(msp, pv0["x"], pv0["y"], pv1["x"], pv1["y"], tr.get("dn_mm"), tr.get("material"), tr.get("decl_mm"), tr.get("ext_m", 0), layer=tipo)

    for nome, pv in pvs.items():
        if pv.get("x"):
            _draw_pv_symbol(msp, pv["x"], pv["y"], nome, pv.get("ct", 0), pv.get("cf", 0), pv.get("prof", 0))

    perfil_origin_x, perfil_origin_y = xmin, ymin - 80
    _draw_perfil(msp, trechos[:50], pvs, perfil_origin_x, perfil_origin_y)

    # Salvar DXF
    fname = f"CADASTRO_ASBUILT_{nucleo.upper().replace(' ','_')}.dxf"
    fpath = out / fname
    doc.saveas(str(fpath))

    print(f"=== GERADOR NTS292 — Cadastro gerado: {fpath} ===")
    return [str(fpath)]


if __name__ == "__main__":
    import sys
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    print("=== GERAR_CADASTRO_NTS292 V5 ===")
