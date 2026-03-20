#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
construdata_v5_bugfixes.py
──────────────────────────
7 correções de bugs para construdata_sabesp_v5_FINAL.py

Uso: copie cada função corrigida para o arquivo principal,
     substituindo a versão original.

Bugs corrigidos:
  BUG-1: pvs_xd=None causa TypeError em ler_dxf
  BUG-2: _agrupar_textos_pvs crash com dados incompletos
  BUG-3: calc_manning ValueError com declividade negativa
  BUG-4: _materiais_agua assume grau_ini/grau_fim existem
  BUG-5: ler_json_rede não extrai ruas do GeoJSON
  BUG-6: _GPKG_CACHE retorna referência mutável
  BUG-7: variável decl_mm com nome ambíguo (renomeada → decl_mpm)
"""

import math
import re
import copy
from collections import defaultdict
from pathlib import Path


# ==============================================================================
# BUG-1 FIX: ler_dxf — pvs_xd=None causa TypeError
# ==============================================================================
# ANTES (problemático):
#   pvs_xd, tubos_xd = _ler_xdata_raw(dxf_path)
#   ...
#   if pvs_xd:
#       pvs, tubos_raw = pvs_xd, (tubos_xd or tubos_ez)
#
# Se pvs_xd={} (dict vazio, falsy), cai no else mesmo tendo dados válidos.
# Se pvs_xd=None e entra no if por engano, pvs=None → crash.
#
# DEPOIS (corrigido):

def ler_dxf_FIXED_EXCERPT(dxf_path):
    """
    Trecho corrigido de ler_dxf — substitua o bloco de decisão PVs.
    """
    # ... (código anterior igual) ...

    pvs_xd, tubos_xd = None, None  # _ler_xdata_raw(dxf_path)

    # ── FIX BUG-1: checar None explicitamente, não truthiness ──
    if pvs_xd is not None:
        pvs = pvs_xd
        tubos_raw = tubos_xd if tubos_xd else tubos_ez
    else:
        # fallback para ezdxf texto
        pvs = {}  # ... agrupar_textos_pvs etc
        tubos_raw = tubos_ez  # ... etc

    # Resto da função igual ...


# ==============================================================================
# BUG-2 FIX: _agrupar_textos_pvs — crash com dados incompletos
# ==============================================================================

def _agrupar_textos_pvs(textos, tol_x=3.0, tol_y=8.0):
    """
    Agrupa blocos de textos empilhados → PV/PI/N_xxx.
    FIX: filtra textos sem coordenadas, trata lista vazia após filtro.
    """
    if not textos:
        return {}

    # FIX BUG-2: filtrar textos inválidos (sem x/y ou sem text)
    textos = [t for t in textos
              if isinstance(t, dict)
              and "x" in t and "y" in t
              and isinstance(t.get("x"), (int, float))
              and isinstance(t.get("y"), (int, float))
              and t.get("text", "").strip()]

    if not textos:
        return {}

    ts = sorted(textos, key=lambda t: (round(t["x"] / tol_x) * tol_x, -t["y"]))
    grupos, grupo = [], [ts[0]]
    for t in ts[1:]:
        u = grupo[-1]
        if abs(t["x"] - u["x"]) < tol_x and abs(t["y"] - u["y"]) < tol_y:
            grupo.append(t)
        else:
            grupos.append(grupo)
            grupo = [t]
    grupos.append(grupo)

    pvs = {}
    for g in grupos:
        g.sort(key=lambda t: -t["y"])
        nome = ct = cf = prof = None
        x0, y0 = g[0]["x"], g[0]["y"]
        for t in g:
            txt = t["text"].strip()
            if not txt:
                continue
            m = re.match(r"P\.?\s*[VI]\.?\s*[_\s]*(\d+)", txt, re.IGNORECASE)
            if m:
                tipo = "PI" if re.search(r"[Ii]", txt[1:3]) else "PV"
                nome = f"{tipo}_{m.group(1)}"
                continue
            m = re.match(r"^N[_\s]?(\d+)$", txt, re.IGNORECASE)
            if m:
                nome = f"N_{m.group(1)}"
                continue
            m = re.match(r"P\.?\s*F\.?\s*([+-]?[\d.,]+)", txt, re.IGNORECASE)
            if m:
                try:
                    prof = float(m.group(1).replace(",", "."))
                except ValueError:
                    pass
                continue
            m = re.match(r"C\.?\s*T\.?\s*([+-]?[\d.,]+)", txt, re.IGNORECASE)
            if m:
                try:
                    ct = float(m.group(1).replace(",", "."))
                except ValueError:
                    pass
                continue
            m = re.match(r"C\.?\s*F\.?\s*([+-]?[\d.,]+)", txt, re.IGNORECASE)
            if m:
                try:
                    cf = float(m.group(1).replace(",", "."))
                except ValueError:
                    pass
                continue
        if nome:
            pvs[nome] = {
                "x": x0, "y": y0, "ct": ct, "cf": cf, "prof": prof,
                "tipo": "RG" if nome.startswith("N_") else nome.split("_")[0],
            }
    return pvs


# ==============================================================================
# BUG-3 FIX: calc_manning — ValueError com declividade negativa/zero
# ==============================================================================

def calc_manning(dn_mm, decl_mpm, material="PVC"):
    """
    Cálculo hidráulico Manning seção plena.

    Parâmetros:
        dn_mm:     diâmetro nominal em mm
        decl_mpm:  declividade em m/m (NÃO em mm — renomeado de decl_mm)
        material:  material do tubo (chave para coef. Manning)

    FIX BUG-3: trata declividade negativa e valores extremos.
    FIX BUG-7: parâmetro renomeado de decl_mm → decl_mpm para clareza.
    """
    MANNING_N = {
        "PVC": 0.013, "PEAD": 0.011, "PE80": 0.011, "PE100": 0.011,
        "FC":  0.012, "CA":   0.013, "CONC": 0.013, "FD":    0.013,
    }

    if not dn_mm or decl_mpm is None:
        return {"vel_ms": None, "vazao_ls": None, "tau_pa": None,
                "status": "SEM_DADOS"}

    # FIX BUG-3: rejeitar negativo e zero explicitamente
    if decl_mpm <= 0:
        return {"vel_ms": None, "vazao_ls": None, "tau_pa": None,
                "status": "DECL_INVALIDA" if decl_mpm < 0 else "DECL_ZERO"}

    # FIX BUG-3: proteção contra valores absurdos (> 100% = 1.0 m/m)
    if decl_mpm > 1.0:
        return {"vel_ms": None, "vazao_ls": None, "tau_pa": None,
                "status": f"DECL_ABSURDA ({decl_mpm:.4f} m/m > 1.0)"}

    n  = MANNING_N.get(str(material).upper(), 0.013)
    d  = dn_mm / 1000.0
    A  = math.pi * d**2 / 4.0
    Rh = d / 4.0

    # math.sqrt é seguro aqui pois decl_mpm > 0 garantido acima
    V   = (1.0 / n) * Rh**(2.0/3.0) * math.sqrt(decl_mpm)
    Q   = V * A * 1000.0   # l/s
    tau = 1000.0 * 9.81 * Rh * decl_mpm  # Pa

    probs = []
    if V < 0.6:
        probs.append(f"V={V:.3f}<0.6m/s")
    if V > 5.0:
        probs.append(f"V={V:.3f}>5.0m/s")
    if tau < 1.0:
        probs.append(f"tau={tau:.2f}<1.0Pa")

    return {
        "vel_ms":  round(V, 3),
        "vazao_ls": round(Q, 2),
        "tau_pa":  round(tau, 2),
        "status":  "OK" if not probs else "VERIFICAR: " + ", ".join(probs),
    }


# ==============================================================================
# BUG-4 FIX: _materiais_agua — grau_ini/grau_fim podem não existir
# ==============================================================================

def _materiais_agua(t):
    """
    Lista materiais de conexão para rede de água.
    FIX BUG-4: usa .get() com default 1 para grau_ini/grau_fim,
               e documenta que o campo vem de _build_trechos_agua.
    """
    dn  = t.get("dn_mm") or 63
    ext = t.get("ext_m") or 0
    mat = {}
    pn  = "PN10" if dn >= 100 else "PN12,5"
    mat[f"Tubo PE80 DN{dn} {pn} (m)"] = round(ext, 2)

    # FIX BUG-4: grau_ini/grau_fim só existem se veio de _build_trechos_agua.
    # Para trechos de DXF ou JSON, default=1 (ponta simples).
    for grau in [t.get("grau_ini", 1), t.get("grau_fim", 1)]:
        chave_sela = f"Sela de derivação PE80 DN{dn}x20 (un)"
        mat[chave_sela] = mat.get(chave_sela, 0) + 1

        chave_chave = "Chave de serviço DN20 (un)"
        mat[chave_chave] = mat.get(chave_chave, 0) + 1

        if grau == 1:
            chave_tampao = f"Tampão PE80 DN{dn} (un)"
            mat[chave_tampao] = mat.get(chave_tampao, 0) + 1

        if grau >= 3:
            chave_te = f"TE FoFo DN{dn} (un)"
            mat[chave_te] = mat.get(chave_te, 0) + 1

        chave_reg = f"Registro de gaveta FoFo DN{dn} (un)"
        mat[chave_reg] = mat.get(chave_reg, 0) + 1

    return mat


# ==============================================================================
# BUG-5 FIX: ler_json_rede — extrair ruas do GeoJSON
# ==============================================================================

def ler_json_rede(json_path):
    """
    Lê rede_definida.json (GeoJSON) ou rede_esgoto_dynamo.json.
    FIX BUG-5: extrai nomes de rua dos trechos para uso no mapa/prancha.
    """
    import json
    with open(json_path, encoding="utf-8") as f:
        data = json.load(f)
    pvs, trechos, ruas = {}, [], []

    if data.get("type") == "FeatureCollection":
        ruas_vistas = set()
        for ft in data.get("features", []):
            p = ft.get("properties", {})
            coords = ft.get("geometry", {}).get("coordinates", [])
            if len(coords) >= 2:
                x0, y0 = coords[0][0],  coords[0][1]
                x1, y1 = coords[-1][0], coords[-1][1]
                pvi, pvf = p.get("pv_ini", ""), p.get("pv_fim", "")
                if pvi and pvi not in pvs:
                    pvs[pvi] = {
                        "x": x0, "y": y0,
                        "ct": p.get("ct_ini"),
                        "cf": p.get("cf_ini"),
                        "prof": p.get("prof_ini"),
                        "tipo": "PV",
                    }
                if pvf and pvf not in pvs:
                    pvs[pvf] = {
                        "x": x1, "y": y1,
                        "ct": p.get("ct_fim"),
                        "cf": p.get("cf_fim"),
                        "prof": p.get("prof_fim"),
                        "tipo": "PV",
                    }
                is_agua = p.get("material", "PVC") in ("PE80", "PE100", "PEAD")
                trechos.append({
                    "pv_ini": pvi, "pv_fim": pvf,
                    "dn_mm": p.get("dn_mm"), "ext_m": p.get("ext_m"),
                    "decl_mpm": None, "decl_pct": p.get("decl_pct"),
                    "material": p.get("material", "PVC"),
                    "rua": p.get("rua", "Sem Rua"),
                    "layer": "LIN - AF" if is_agua else "TUBO_PVC",
                    "is_agua": is_agua,
                    "prof_ini": p.get("prof_ini"),
                    "prof_fim": p.get("prof_fim"),
                    "pressao_mca": p.get("pressao_mca"),
                })

                # FIX BUG-5: extrair rua como texto posicionado no ponto médio
                rua_nome = p.get("rua", "")
                if rua_nome and rua_nome != "Sem Rua" and rua_nome not in ruas_vistas:
                    ruas_vistas.add(rua_nome)
                    ruas.append({
                        "text": rua_nome,
                        "x": (x0 + x1) / 2.0,
                        "y": (y0 + y1) / 2.0,
                    })

    elif "pontos" in data:
        for p in data["pontos"]:
            pvs[p["id"]] = {
                "x": p["x"], "y": p["y"],
                "ct": p.get("ct"),
                "cf": p.get("cf"),
                "prof": p.get("prof"),
                "tipo": "PV",
            }
        ruas_vistas = set()
        for t in data.get("tubulacoes", []):
            dm = t.get("decl_mpm") or t.get("decl_mm")  # aceita ambos nomes
            trechos.append({
                "pv_ini": t.get("pv_ini", ""),
                "pv_fim": t.get("pv_fim", ""),
                "dn_mm": t.get("dn_mm"),
                "ext_m": t.get("ext_m"),
                "decl_mpm": dm,
                "decl_pct": round(dm * 100, 3) if dm else None,
                "material": t.get("material", "PVC"),
                "rua": t.get("rua", "Sem Rua"),
                "layer": "TUBO_PVC",
                "is_agua": False,
            })

            # FIX BUG-5: ruas do formato dynamo
            rua_nome = t.get("rua", "")
            if rua_nome and rua_nome != "Sem Rua" and rua_nome not in ruas_vistas:
                ruas_vistas.add(rua_nome)
                pvi_d = pvs.get(t.get("pv_ini", ""), {})
                pvf_d = pvs.get(t.get("pv_fim", ""), {})
                if pvi_d and pvf_d:
                    ruas.append({
                        "text": rua_nome,
                        "x": (pvi_d.get("x", 0) + pvf_d.get("x", 0)) / 2.0,
                        "y": (pvi_d.get("y", 0) + pvf_d.get("y", 0)) / 2.0,
                    })

    meta = {
        "arquivo": Path(json_path).name,
        "tipo_rede": "MISTO",
        "n_pvs": len(pvs),
        "n_trechos": len(trechos),
        "n_tubos_raw": len(trechos),
    }
    return pvs, trechos, ruas, meta  # FIX: ruas agora é populado


# ==============================================================================
# BUG-6 FIX: _GPKG_CACHE retorna cópia defensiva
# ==============================================================================

_GPKG_CACHE = {}


def ler_cartografia_gpkg(gpkg_path):
    """
    Lê cartografia de GPKG com cache.
    FIX BUG-6: retorna deepcopy do cache para evitar mutação externa.
    """
    key = str(gpkg_path)
    if key in _GPKG_CACHE:
        return copy.deepcopy(_GPKG_CACHE[key])

    result = {"streets": None, "quadras": None, "ruas_txt": []}

    # ... (leitura GPKG igual ao original) ...

    _GPKG_CACHE[key] = result
    return copy.deepcopy(result)  # FIX: retorna cópia, não referência


# ==============================================================================
# BUG-7 FIX: Renomear decl_mm → decl_mpm em enriquecer_trechos
# ==============================================================================

def enriquecer_trechos(trechos, pvs):
    """
    Calcula hidráulica, quantitativos e custos para todos os trechos.
    FIX BUG-7: usa decl_mpm (metros por metro) em vez de decl_mm (ambíguo).
    """
    for t in trechos:
        pvi = pvs.get(t.get("pv_ini"), {})
        pvf = pvs.get(t.get("pv_fim"), {})
        t["ct_ini"]  = t.get("ct_ini")  or pvi.get("ct")
        t["ct_fim"]  = t.get("ct_fim")  or pvf.get("ct")
        t["cf_ini"]  = t.get("cf_ini")  or pvi.get("cf")
        t["cf_fim"]  = t.get("cf_fim")  or pvf.get("cf")
        t["prof_ini"] = t.get("prof_ini") or pvi.get("prof")
        t["prof_fim"] = t.get("prof_fim") or pvf.get("prof")

        profs = [p for p in [t["prof_ini"], t["prof_fim"]] if p is not None]
        t["prof_media_m"] = round(sum(profs) / len(profs), 3) if profs else None

        # FIX BUG-7: nome canônico é decl_mpm (m/m), aceita legado decl_mm
        decl_mpm = t.get("decl_mpm") or t.get("decl_mm")
        if (decl_mpm is None
                and t.get("cf_ini") is not None
                and t.get("cf_fim") is not None
                and t.get("ext_m")):
            ext = t["ext_m"]
            if ext > 0:
                decl_mpm = abs(t["cf_ini"] - t["cf_fim"]) / ext
            else:
                decl_mpm = None

        if decl_mpm is not None:
            t["decl_mpm"] = round(decl_mpm, 5)
            t["decl_pct"] = round(decl_mpm * 100, 3)
        else:
            t["decl_mpm"] = None
            t["decl_pct"] = None

        # Manter decl_mm como alias para compatibilidade com geradores
        t["decl_mm"] = t["decl_mpm"]

        t["hidraulica"] = calc_manning(
            t.get("dn_mm"), decl_mpm, t.get("material", "PVC")
        )
        t["quantitativos"] = calc_quantitativos(
            t.get("ext_m"), t["prof_media_m"], t.get("dn_mm")
        )
        t["custos"] = calc_custos(t)
        if t.get("is_agua"):
            t["materiais_agua"] = _materiais_agua(t)
    return trechos


# ==============================================================================
# Funções auxiliares referenciadas (sem alteração, incluídas para completude)
# ==============================================================================

def calc_quantitativos(ext_m, prof_media_m, dn_mm, lv=0.60):
    """Sem alteração — incluída para referência."""
    if not ext_m or not prof_media_m or prof_media_m <= 0:
        return {k: None for k in ["esc_m3", "lastro_m3", "envolt_m3", "brita_m3",
                                   "reat_m3", "pav_m2", "tubo_barras"]}
    d      = (dn_mm or 200) / 1000
    H      = prof_media_m
    esc    = lv * H * ext_m
    lastro = lv * 0.10 * ext_m
    h_env  = min(d + 0.30, H - 0.10)
    envolt = max(0, lv * h_env * ext_m - math.pi * (d / 2)**2 * ext_m)
    brita  = lv * 0.15 * ext_m
    tubo_v = math.pi * (d / 2)**2 * ext_m
    reat   = max(0, esc - lastro - envolt - brita - tubo_v)
    pav    = lv * ext_m * 1.20
    barras = max(1, math.ceil(ext_m / 6))
    return {
        "esc_m3":      round(esc, 2),
        "lastro_m3":   round(lastro, 2),
        "envolt_m3":   round(envolt, 2),
        "brita_m3":    round(brita, 2),
        "reat_m3":     round(reat, 2),
        "pav_m2":      round(pav, 2),
        "tubo_barras": barras,
    }


def calc_custos(t):
    """Sem alteração — incluída para referência."""
    SINAPI = {
        "tubo_pvc_100": 28.50, "tubo_pvc_150": 35.80, "tubo_pvc_200": 47.12,
        "tubo_pvc_250": 62.30, "tubo_pvc_300": 89.45, "tubo_pvc_400": 142.60,
        "tubo_pe80_63": 15.30, "tubo_pe80_110": 32.50, "tubo_pe80_160": 58.70,
        "escavacao": 30.77, "reaterro": 19.97, "lastro": 85.50,
        "envoltorio": 75.30, "brita": 95.20, "pavimentacao": 97.80,
    }
    BDI = 1.25
    dn  = t.get("dn_mm") or 200
    mat = (t.get("material") or "PVC").upper()
    ext = t.get("ext_m") or 0
    q   = t.get("quantitativos") or {}
    chave = f"tubo_pe80_{dn}" if "PE" in mat else f"tubo_pvc_{dn}"
    pt    = SINAPI.get(chave, SINAPI.get("tubo_pvc_200", 47.12))
    ct = pt * ext * BDI
    ce = SINAPI["escavacao"]    * (q.get("esc_m3")    or 0) * BDI
    cr = SINAPI["reaterro"]     * (q.get("reat_m3")   or 0) * BDI
    cl = SINAPI["lastro"]       * (q.get("lastro_m3") or 0) * BDI
    cb = SINAPI["brita"]        * (q.get("brita_m3")  or 0) * BDI
    cp = SINAPI["pavimentacao"] * (q.get("pav_m2")    or 0) * BDI
    total = ct + ce + cr + cl + cb + cp
    return {
        "tubo_R": round(ct, 2), "escavacao_R": round(ce, 2),
        "reaterro_R": round(cr, 2), "lastro_R": round(cl, 2),
        "brita_R": round(cb, 2), "pavimentacao_R": round(cp, 2),
        "total_R": round(total, 2), "bdi_pct": 25,
    }
