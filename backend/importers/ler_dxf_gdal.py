#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ler_dxf_gdal.py v2 — Leitor de DXF via GDAL/OGR

MUDANÇA PRINCIPAL vs v1:
  Posição dos PVs vem dos ENDPOINTS DOS TUBOS (clusterizados),
  não dos textos PS_PONTOS (que são labels offset 5-15m).
  Conectividade vem da topologia real (qual endpoint pertence a qual cluster),
  não de snap por proximidade (que errava 33%).

Fluxo:
  1. GDAL lê TUBO_PVC → polylines com endpoints reais
  2. Endpoints clusterizados (t=2m) → posições reais dos PVs
  3. Textos PS_PONTOS matcheados aos clusters → nomes + CT/CF
  4. Cada tubo liga cluster_ini → cluster_fim (topologia exata)
  5. DN/inclinação do texto mais próximo do meio do tubo
"""

import re, math, os, sys
import numpy as np
from pathlib import Path
from datetime import datetime
from collections import Counter, defaultdict

import geopandas as gpd
from scipy.cluster.hierarchy import fclusterdata

# ─── CONFIG ──────────────────────────────────────────────────────────────────
MIN_EXT_TUBO    = 2.0
MIN_COORD_UTM   = 100000
TOL_CLUSTER     = 2.0    # metros — endpoints dentro de 2m = mesmo PV
TOL_LABEL_PV    = 20.0   # max dist do label texto ao centro real do PV
TOL_TEXTO_TUBO  = 40.0   # max dist do midpoint ao texto DN/incl
TOL_GRUPO_X     = 3.0
TOL_GRUPO_Y     = 8.0
TOL_SNAP_GENERICO = 10.0
TOL_SNAP_PROSANE = 15.0
TOL_SCORE_DUP_PV = 20.0
TOL_LIDER_PONTO_TXT = 6.0
TOL_LIDER_PONTO_EP = 5.0


def _log(msg, nivel="INFO"):
    ts = datetime.now().strftime("%H:%M:%S")
    prefix = {"OK": "[OK]  ", "WARN": "[!]   ", "STEP": ">>> ", "INFO": "      "}.get(nivel, "      ")
    print(f"[{ts}] {prefix}{msg}")


def _parse_dn(txt):
    m = re.search(r"(\d+)\s*mm|D\s*=?\s*(\d+)|DN\s*(\d+)", txt or "", re.IGNORECASE)
    if m:
        v = int(next(g for g in m.groups() if g))
        return v if 50 <= v <= 1200 else None
    return None


def _parse_incl(txt):
    m = re.search(r"([\d.,]+)\s*m/m", txt or "", re.IGNORECASE)
    if m: return float(m.group(1).replace(",", "."))
    m = re.search(r"([\d.,]+)\s*%", txt or "")
    if m: return float(m.group(1).replace(",", ".")) / 100
    return None


def _nearest_text(mx, my, xy_arr, txt_arr, max_d=40.0):
    if len(xy_arr) == 0: return None
    d = np.sqrt(((xy_arr - [mx, my]) ** 2).sum(axis=1))
    i = d.argmin()
    return txt_arr[i] if d[i] <= max_d else None


def _coords_geom(geom):
    if geom is None:
        return []
    if geom.geom_type == 'LineString':
        return list(geom.coords)
    if geom.geom_type == 'MultiLineString':
        coords = []
        for part in geom.geoms:
            coords.extend(list(part.coords))
        return coords
    return []


def _dist_min(arr, xy):
    if len(arr) == 0:
        return float("inf")
    d = np.sqrt(((arr - xy) ** 2).sum(axis=1))
    return float(d.min())


def _layers_info(gdf):
    layers = []
    seen = set()
    for raw in gdf.get("Layer", []):
        layer = str(raw or "").strip()
        if layer and layer not in seen:
            seen.add(layer)
            layers.append(layer)
    upper = [layer.upper() for layer in layers]
    return {
        "layers": layers,
        "upper": upper,
        "has_ps_pontos": any("PS_PONTOS_IDENTIFICACAO_TXT" in u or "PS_PONTOS" in u for u in upper),
        "tubo_layers": [layers[i] for i, u in enumerate(upper) if "TUBO" in u or "PROLONG" in u],
    }


def _erro_importacao_nao_confiavel(dxf_path, motivo, layers_info=None):
    nome = Path(dxf_path).name
    detalhes = []
    if layers_info:
        if layers_info.get("tubo_layers"):
            detalhes.append("layers_tubo=" + ", ".join(layers_info["tubo_layers"][:5]))
        elif layers_info.get("layers"):
            detalhes.append("layers=" + ", ".join(layers_info["layers"][:8]))
    sufixo = f" ({'; '.join(detalhes)})" if detalhes else ""
    raise ValueError(
        f"DXF '{nome}' sem importacao confiavel: {motivo}{sufixo}. "
        "Importacao cancelada para evitar tubos/PVs inventados. "
        "Se a origem for BIM/Civil 3D, use DWG semantico ou LandXML."
    )


def _agrupar_textos_pv(pv_data):
    """Agrupa textos (PV, PF, CT, CF) em PVs."""
    if not pv_data: return {}
    data = sorted(pv_data, key=lambda r: (round(r[0] / TOL_GRUPO_X) * TOL_GRUPO_X, -r[1]))
    grupos, grupo = [], [data[0]]
    for r in data[1:]:
        last = grupo[-1]
        if abs(r[0] - last[0]) < TOL_GRUPO_X and abs(r[1] - last[1]) < TOL_GRUPO_Y:
            grupo.append(r)
        else:
            grupos.append(grupo); grupo = [r]
    grupos.append(grupo)

    pvs = {}
    for g in grupos:
        nome = ct = cf = prof = None
        x0, y0 = g[0][0], g[0][1]
        for (rx, ry, txt) in sorted(g, key=lambda r: -r[1]):
            txt = txt.strip()
            m = re.match(r"P\.?\s*[VI]\.?\s*[_\s]*(\d+)", txt, re.IGNORECASE)
            if m:
                tipo = "PI" if re.search(r"[Ii]", txt[1:3]) else "PV"
                nome = f"{tipo}_{m.group(1)}"; continue
            m = re.match(r"P\.?\s*F\.?\s*([+-]?[\d.,]+)", txt, re.IGNORECASE)
            if m:
                try: prof = float(m.group(1).replace(",", "."))
                except: pass; continue
            m = re.match(r"C\.?\s*T\.?\s*([+-]?[\d.,]+)", txt, re.IGNORECASE)
            if m:
                try: ct = float(m.group(1).replace(",", "."))
                except: pass; continue
            m = re.match(r"C\.?\s*F\.?\s*([+-]?[\d.,]+)", txt, re.IGNORECASE)
            if m:
                try: cf = float(m.group(1).replace(",", "."))
                except: pass
        # Fallback para nos de rede de agua (TE, C90, C45, CURVA 22 etc.)
        if nome is None:
            for (_, _, txw) in sorted(g, key=lambda r: -r[1]):
                if re.match(r"(TE|C\s*\d{2}|CURVA\s*\d*)\s+DN\s*\d+", txw.strip(), re.IGNORECASE):
                    slug = re.sub(r"[\s./]+", "_", txw.strip().upper())[:20]
                    nome = slug; break
        if nome:
            if ct is not None and cf is not None and cf > ct: ct, cf = cf, ct
            if ct is not None and cf is not None and prof is None: prof = round(ct - cf, 4)
            key, suffix = nome, 2
            while key in pvs:
                key = f"{nome}_{suffix}"; suffix += 1
            pvs[key] = {
                "x_txt": x0, "y_txt": y0,
                "ct": ct, "cf": cf, "prof": prof,
                "text_points": [(float(rx), float(ry)) for (rx, ry, _) in g],
            }
    return pvs


def _base_pv_name(nome):
    """Remove apenas o sufixo artificial _2/_3 criado por dedupe local."""
    if not nome:
        return nome
    if nome.count("_") >= 2 and re.search(r"_\d+$", nome):
        return re.sub(r"_\d+$", "", nome)
    return nome


def _extrair_ancoras_ps_pontos(gdf, pvs_txt, ep_arr):
    """
    Usa PS_PONTOS_IDENTIFICACAO_LIN como ancora entre o bloco de texto e o no real.

    A ancora so e aceita quando uma ponta da linha encosta no grupo de textos e a
    outra ponta encosta na malha real de tubos. Isso evita reaproveitar linha de
    legenda ou detalhe como se fosse no de rede.
    """
    if not pvs_txt:
        return {}

    line_layer = next((l for l in gdf['Layer'].unique()
                       if 'PS_PONTOS_IDENTIFICACAO_LIN' in str(l).upper()), None)
    if not line_layer:
        return {}

    line_mask = (gdf['Layer'] == line_layer) & (
        gdf.geometry.geom_type.isin(['LineString', 'MultiLineString'])
    )
    line_gdf = gdf[line_mask]
    if len(line_gdf) == 0:
        return {}

    txt_arrays = {
        nome: np.array(pv.get("text_points") or [(pv["x_txt"], pv["y_txt"])], dtype=float)
        for nome, pv in pvs_txt.items()
    }

    candidatos = defaultdict(list)
    for idx, row in line_gdf.iterrows():
        coords = _coords_geom(row.geometry)
        if len(coords) < 2:
            continue
        p0 = np.array(coords[0][:2], dtype=float)
        p1 = np.array(coords[-1][:2], dtype=float)
        ext = float(row.geometry.length)
        if ext <= 0:
            continue

        for nome, txt_xy in txt_arrays.items():
            d0 = _dist_min(txt_xy, p0)
            d1 = _dist_min(txt_xy, p1)
            if d0 <= d1:
                d_txt = d0
                anchor_xy = p1
            else:
                d_txt = d1
                anchor_xy = p0
            d_ep = _dist_min(ep_arr, anchor_xy)
            if d_txt <= TOL_LIDER_PONTO_TXT and d_ep <= TOL_LIDER_PONTO_EP:
                candidatos[nome].append({
                    "line_id": int(idx),
                    "line_len": ext,
                    "text_dist": d_txt,
                    "endpoint_dist": d_ep,
                    "x_anchor": float(anchor_xy[0]),
                    "y_anchor": float(anchor_xy[1]),
                })

    anchors = {}
    for nome, itens in candidatos.items():
        anchors[nome] = sorted(
            itens,
            key=lambda item: (
                item["text_dist"],
                item["endpoint_dist"],
                item["line_len"],
                item["line_id"],
            ),
        )[0]
    return anchors


def _selecionar_pvs_por_nome_base(pvs_txt, ep_arr, anchors_by_name=None, score_tol=TOL_SCORE_DUP_PV):
    """
    Resolve labels duplicados do mesmo nome-base usando aderencia aos endpoints.

    Mantem um unico candidato por nome-base (ex.: PI_53), escolhendo o label
    com melhor suporte espacial na malha real de tubos.
    """
    if not pvs_txt:
        return {}

    por_base = defaultdict(list)
    score_tight = min(10.0, score_tol)
    for nome, pv in pvs_txt.items():
        base = _base_pv_name(nome)
        anchor = (anchors_by_name or {}).get(nome)
        if anchor:
            xy = np.array([anchor["x_anchor"], anchor["y_anchor"]], dtype=float)
            anchor_ord = (
                0,
                float(anchor["text_dist"]),
                float(anchor["endpoint_dist"]),
            )
        else:
            xy = np.array([pv["x_txt"], pv["y_txt"]], dtype=float)
            anchor_ord = (1, float("inf"), float("inf"))
        if len(ep_arr) > 0:
            d = np.sqrt(((ep_arr - xy) ** 2).sum(axis=1))
            score = int((d <= score_tol).sum())
            score10 = int((d <= score_tight).sum())
            min_d = float(d.min())
        else:
            score = score10 = 0
            min_d = float("inf")
        por_base[base].append((nome, pv, score, score10, min_d, anchor, anchor_ord))

    escolhidos = {}
    for base, candidatos in por_base.items():
        nome, pv, _, _, _, anchor, _ = sorted(
            candidatos,
            key=lambda item: (-item[2], -item[3], item[6], item[4], item[0]),
        )[0]
        item = pv.copy()
        item["_source_name"] = nome
        if anchor:
            item["x_anchor"] = float(anchor["x_anchor"])
            item["y_anchor"] = float(anchor["y_anchor"])
            item["_anchor_text_dist"] = float(anchor["text_dist"])
            item["_anchor_endpoint_dist"] = float(anchor["endpoint_dist"])
        escolhidos[base] = item
    return escolhidos


def _dedup_trechos(trechos):
    por_par = {}
    for t in trechos:
        par = tuple(sorted([t["pv_ini"], t["pv_fim"]]))
        if par not in por_par or (t.get("dn_mm") or 0) > (por_par[par].get("dn_mm") or 0):
            por_par[par] = t
    return list(por_par.values())


def _montar_rede_por_cluster(cluster_centers, clusters, tubo_data, pvs_txt,
                             dn_xy, dn_txts, incl_xy, incl_txts, rua_xy, rua_txts,
                             is_agua=False, is_esgoto=False):
    """Match 1: cluster de endpoints -> label mais proximo."""
    pvs = {}
    matched_raw = 0
    if pvs_txt:
        txt_names = list(pvs_txt.keys())
        txt_xy = np.array([[pvs_txt[n]["x_txt"], pvs_txt[n]["y_txt"]] for n in txt_names])
        used_names = set()

        for cid, center in sorted(cluster_centers.items()):
            d = np.sqrt(((txt_xy - center) ** 2).sum(axis=1))
            for idx in np.argsort(d):
                if d[idx] > TOL_LABEL_PV:
                    break
                nome = txt_names[idx]
                if nome not in used_names:
                    used_names.add(nome)
                    p = pvs_txt[nome].copy()
                    p["x"] = float(center[0])
                    p["y"] = float(center[1])
                    p["_cluster"] = cid
                    pvs[nome] = p
                    break

    cid_to_name = {p["_cluster"]: n for n, p in pvs.items()}
    trechos = []
    sem_pv = 0
    for i, td in enumerate(tubo_data):
        c0 = int(clusters[2 * i])
        c1 = int(clusters[2 * i + 1])
        if c0 == c1:
            continue

        pvi = cid_to_name.get(c0)
        pvf = cid_to_name.get(c1)
        if not pvi or not pvf:
            sem_pv += 1
            continue

        matched_raw += 1
        mid = (td["p0"] + td["p1"]) / 2
        dn = _parse_dn(_nearest_text(mid[0], mid[1], dn_xy, dn_txts, TOL_TEXTO_TUBO))
        decl = _parse_incl(_nearest_text(mid[0], mid[1], incl_xy, incl_txts, TOL_TEXTO_TUBO))
        rua_txt = _nearest_text(mid[0], mid[1], rua_xy, rua_txts, 300.0)

        pvi_d, pvf_d = pvs.get(pvi, {}), pvs.get(pvf, {})
        trechos.append({
            "pv_ini": pvi, "pv_fim": pvf,
            "dn_mm": dn, "ext_m": td["ext"],
            "decl_mm": decl,
            "decl_pct": round(decl * 100, 3) if decl else None,
            "material": "PVC",
            "rua": rua_txt or "Sem Rua",
            "layer": td["layer"],
            "is_agua": is_agua and not is_esgoto,
            "ct_ini": pvi_d.get("ct"), "ct_fim": pvf_d.get("ct"),
            "cf_ini": pvi_d.get("cf"), "cf_fim": pvf_d.get("cf"),
            "prof_ini": pvi_d.get("prof"), "prof_fim": pvf_d.get("prof"),
        })

    trechos_ok = _dedup_trechos(trechos)
    for p in pvs.values():
        p.pop("_cluster", None)
        p.pop("x_txt", None)
        p.pop("y_txt", None)
        p.pop("text_points", None)

    return {
        "modo": "cluster",
        "pvs": pvs,
        "trechos": trechos_ok,
        "matched_raw": matched_raw,
        "sem_pv": sem_pv,
    }


def _montar_rede_por_snap_nomeado(ep_arr, tubo_data, pvs_txt, anchors_by_name,
                                  dn_xy, dn_txts, incl_xy, incl_txts, rua_xy, rua_txts,
                                  is_agua=False, is_esgoto=False):
    """
    Match 2: dedupe por nome-base + snap conservador endpoint -> label.

    Continua 100% baseado em entidades reais do DXF e nao cria nos sinteticos.
    """
    escolhidos = _selecionar_pvs_por_nome_base(pvs_txt, ep_arr, anchors_by_name=anchors_by_name)
    if len(escolhidos) < 2:
        return {
            "modo": "snap_nomeado",
            "pvs": {},
            "trechos": [],
            "matched_raw": 0,
            "sem_pv": len(tubo_data),
        }

    node_names = list(escolhidos.keys())
    node_xy = np.array([[
        escolhidos[n].get("x_anchor", escolhidos[n]["x_txt"]),
        escolhidos[n].get("y_anchor", escolhidos[n]["y_txt"]),
    ] for n in node_names])
    endpoint_hits = defaultdict(list)
    trechos = []
    sem_pv = 0
    matched_raw = 0

    for td in tubo_data:
        d0 = np.sqrt(((node_xy - td["p0"]) ** 2).sum(axis=1))
        d1 = np.sqrt(((node_xy - td["p1"]) ** 2).sum(axis=1))
        i0 = int(d0.argmin())
        i1 = int(d1.argmin())

        if d0[i0] > TOL_SNAP_PROSANE or d1[i1] > TOL_SNAP_PROSANE or i0 == i1:
            sem_pv += 1
            continue

        matched_raw += 1
        pvi = node_names[i0]
        pvf = node_names[i1]
        endpoint_hits[pvi].append(td["p0"])
        endpoint_hits[pvf].append(td["p1"])

        mid = (td["p0"] + td["p1"]) / 2
        dn = _parse_dn(_nearest_text(mid[0], mid[1], dn_xy, dn_txts, TOL_TEXTO_TUBO))
        decl = _parse_incl(_nearest_text(mid[0], mid[1], incl_xy, incl_txts, TOL_TEXTO_TUBO))
        rua_txt = _nearest_text(mid[0], mid[1], rua_xy, rua_txts, 300.0)

        pvi_d, pvf_d = escolhidos[pvi], escolhidos[pvf]
        trechos.append({
            "pv_ini": pvi, "pv_fim": pvf,
            "dn_mm": dn, "ext_m": td["ext"],
            "decl_mm": decl,
            "decl_pct": round(decl * 100, 3) if decl else None,
            "material": "PVC",
            "rua": rua_txt or "Sem Rua",
            "layer": td["layer"],
            "is_agua": is_agua and not is_esgoto,
            "ct_ini": pvi_d.get("ct"), "ct_fim": pvf_d.get("ct"),
            "cf_ini": pvi_d.get("cf"), "cf_fim": pvf_d.get("cf"),
            "prof_ini": pvi_d.get("prof"), "prof_fim": pvf_d.get("prof"),
        })

    trechos_ok = _dedup_trechos(trechos)
    pvs = {}
    for nome in {t["pv_ini"] for t in trechos_ok} | {t["pv_fim"] for t in trechos_ok}:
        pv = escolhidos[nome].copy()
        hits = endpoint_hits.get(nome)
        if hits:
            xy = np.array(hits, dtype=float)
            pv["x"] = float(xy[:, 0].mean())
            pv["y"] = float(xy[:, 1].mean())
        else:
            pv["x"] = float(pv.get("x_anchor", pv["x_txt"]))
            pv["y"] = float(pv.get("y_anchor", pv["y_txt"]))
        pv.pop("_source_name", None)
        pv.pop("_anchor_text_dist", None)
        pv.pop("_anchor_endpoint_dist", None)
        pv.pop("x_anchor", None)
        pv.pop("y_anchor", None)
        pv.pop("x_txt", None)
        pv.pop("y_txt", None)
        pv.pop("text_points", None)
        pvs[nome] = pv

    return {
        "modo": "snap_nomeado",
        "pvs": pvs,
        "trechos": trechos_ok,
        "matched_raw": matched_raw,
        "sem_pv": sem_pv,
    }


def _ler_dxf_generico(gdf, is_esgoto=False, is_agua=False, arquivo_nome="dxf_generico"):
    """
    Fallback para DXF generico (nao ProSaneamento).
    Suporta: Civil 3D, QGIS, AutoCAD MEP, genéricos.
    
    Estrategia:
    1. Extrair textos como PVs potenciais (multiplos padroes)
    2. Extrair linhas/polilinhas como tubos
    3. Snap endpoints -> PVs mais próximos
    4. Extrair DN/inclinacao de textos próximos
    """
    _log("  DXF generico: iniciando extracao multi-software", "INFO")

    # ── 1. DETECTAR SOFTWARE DE ORIGEM ───────────────────────────────────────
    layers = [str(l or "").upper().strip() for l in gdf.get("Layer", []) if str(l or "").strip()]
    layers_upper = set(layers)
    
    software = "GENERICO"
    if any("AECC" in l for l in layers_upper):
        software = "CIVIL3D"
        _log("  Civil 3D detectado (camadas AECC)", "INFO")
    elif any("PS_PONTOS" in l for l in layers_upper):
        software = "PROSANEAMENTO"
        _log("  ProSaneamento detectado", "INFO")
    elif any(l in ["TUBOS", "POCOS", "PVS"] for l in layers_upper):
        software = "QGIS"
        _log("  QGIS detectado", "INFO")
    
    # ── 2. EXTRAIR PVs DE TEXTOS ─────────────────────────────────────────────
    texts = gdf[gdf['Text'].notna() & (gdf.geometry.geom_type == 'Point')].copy()
    _log(f"  Textos encontrados: {len(texts)}", "INFO")
    
    pvs = {}
    padroes_pv = [
        # Padrao ProSaneamento: P.V. 1, PV_01, PI-1
        (r"(PV|PI|P\.?\s*V\.?|P\.?\s*I\.?)\s*[-_]?\s*(\d+)", lambda m: f"{'PV' if 'V' in m.group(1).upper() else 'PI'}_{m.group(2)}"),
        # Padrao Civil 3D: STRUCT_1, STRUCTURE-1
        (r"(STRUCT|STRUCTURE)\s*[-_]?\s*(\d+)", lambda m: f"PV_{m.group(2)}"),
        # Padrao Poco: POCO_1, POÇO-1
        (r"PO[CC]O\s*[-_]?\s*(\d+)", lambda m: f"PV_{m.group(1)}"),
    ]
    
    for _, row in texts.iterrows():
        txt = str(row['Text']).strip()
        x, y = row.geometry.x, row.geometry.y
        
        for padrao, formatter in padroes_pv:
            m = re.match(padrao, txt, re.IGNORECASE)
            if m:
                nome = formatter(m)
                # Extrair CT/CF se presente
                ct = cf = prof = None
                
                # Procurar CT/CF próximo (mesma camada ou camadas adjacentes)
                camada = row.get('Layer', '')
                textos_prox = texts[
                    (texts['Layer'] == camada) & 
                    (texts['Text'].str.contains(r'C\.?\s*[TF]\.?\s*[\d.,]+', case=False, na=False))
                ]
                
                if len(textos_prox) > 0:
                    for tp_txt in textos_prox['Text'].iloc[:2]:
                        m_ct = re.match(r"C\.?\s*T\.?\s*([+-]?[\d.,]+)", str(tp_txt), re.IGNORECASE)
                        m_cf = re.match(r"C\.?\s*F\.?\s*([+-]?[\d.,]+)", str(tp_txt), re.IGNORECASE)
                        if m_ct:
                            try: ct = float(m_ct.group(1).replace(",", "."))
                            except: pass
                        if m_cf:
                            try: cf = float(m_cf.group(1).replace(",", "."))
                            except: pass
                
                if ct is not None and cf is not None and prof is None:
                    prof = round(ct - cf, 4)
                
                pvs[nome] = {"x": round(x, 3), "y": round(y, 3), "ct": ct, "cf": cf, "prof": prof}
                break
    
    _log(f"  PVs identificados: {len(pvs)}", "INFO")
    
    # ── 3. EXTRAIR TUBOS ─────────────────────────────────────────────────────
    if software == "CIVIL3D":
        layers_tubo = [l for l in layers if "AECC_PIPE" in l or "PIPE" in l]
    elif software == "QGIS":
        layers_tubo = [l for l in layers if "TUBO" in l or "CONDUTO" in l]
    else:
        layers_tubo = [l for l in layers
                       if any(p in l for p in ["TUBO", "CONDUTO", "PIPE", "PROLONG", "PVC", "PEAD"])
                       and not any(p in l for p in ["PERFIL", "DETALHE", "CORTE", "BIFILAR", "TXT", "TEXTO"])]
    
    if not layers_tubo:
        raise ValueError(
            f"O Arquivo DXF '{arquivo_nome}' não possui camadas (layers) com os nomes: "
            f"'TUBO', 'REDE', 'ESGOTO', 'AGUA' ou 'PIPE'. "
            f"A plataforma se recusou a ler todas as linhas do desenho para impedir a invenção de dados."
        )
    
    lines = gdf[
        (gdf['Layer'].isin(layers_tubo)) &
        (gdf.geometry.geom_type.isin(['LineString', 'MultiLineString']))
    ].copy()
    
    _log(f"  Tubos encontrados: {len(lines)}", "INFO")
    
    trechos = []
    
    if len(pvs) >= 2:
        pv_list = list(pvs.keys())
        pv_xy = np.array([[pvs[n]["x"], pvs[n]["y"]] for n in pv_list])
        
        for _, row in lines.iterrows():
            coords = _coords_geom(row.geometry)
            if len(coords) < 2: continue
            
            p0, p1 = np.array(coords[0][:2]), np.array(coords[-1][:2])
            ext = row.geometry.length
            
            if ext < MIN_EXT_TUBO: continue
            
            d0 = np.sqrt(((pv_xy - p0) ** 2).sum(axis=1))
            d1 = np.sqrt(((pv_xy - p1) ** 2).sum(axis=1))
            
            idx0, idx1 = d0.argmin(), d1.argmin()
            tol = TOL_SNAP_GENERICO * 2
            
            if d0[idx0] < tol and d1[idx1] < tol and idx0 != idx1:
                pv_ini, pv_fim = pv_list[idx0], pv_list[idx1]
                mid = (p0 + p1) / 2
                from shapely.geometry import Point
                pt_mid = Point(mid[0], mid[1])
                textos_prox = texts[(texts.geometry.distance(pt_mid) < 50)]
                
                dn = decl = None
                for txt in textos_prox['Text']:
                    if dn is None: dn = _parse_dn(str(txt))
                    if decl is None: decl = _parse_incl(str(txt))
                
                trechos.append({
                    "pv_ini": pv_ini, "pv_fim": pv_fim,
                    "dn_mm": dn, "ext_m": round(ext, 2),
                    "material": None, "decl_mm": decl,
                    "rua": "Sem Rua", "layer": row.get('Layer', ''),
                    "is_agua": is_agua and not is_esgoto,
                })
    else:
        raise ValueError(f"DXF generico '{arquivo_nome}': apenas {len(pvs)} PV(s) reconhecido(s). Importacao cancelada.")
    
    por_par = {}
    for t in trechos:
        par = tuple(sorted([t["pv_ini"], t["pv_fim"]]))
        if par not in por_par or (t.get("dn_mm") or 0) > (por_par[par].get("dn_mm") or 0):
            por_par[par] = t
    trechos_ok = list(por_par.values())
    
    meta = {
        "arquivo": arquivo_nome,
        "tipo_rede": "AGUA" if (is_agua and not is_esgoto) else "ESGOTO",
        "n_pvs": len(pvs),
        "n_trechos": len(trechos_ok),
        "motor": f"GDAL/OGR+Generico ({software})",
        "obs": f"DXF nao-ProSaneamento — software detectado: {software}"
    }
    return pvs, trechos_ok, [], meta


def ler_dxf_gdal(dxf_path):
    """Lê DXF via GDAL com topologia exata por clustering de endpoints."""
    dxf_path = str(dxf_path)
    if not Path(dxf_path).exists():
        raise FileNotFoundError(f"DXF nao encontrado: {dxf_path}")
    _log(f"Lendo DXF via GDAL v2: {Path(dxf_path).name}", "STEP")

    gdf = gpd.read_file(dxf_path, layer="entities")
    layers_info = _layers_info(gdf)

    _dxf_name = Path(dxf_path).stem.upper()
    is_esgoto = "ESGOTO" in _dxf_name or "ESG" in _dxf_name
    is_agua = "AGUA" in _dxf_name or "ÁGUA" in _dxf_name

    if not layers_info["has_ps_pontos"]:
        return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    layers_tubo = [l for l in gdf['Layer'].unique()
                   if ("TUBO" in l.upper() or "PROLONG" in l.upper())
                   and not l.upper().startswith("PS_")
                   and "DETALHE" not in l.upper()
                   and "PERFIL" not in l.upper()
                   and "BIFILAR" not in l.upper()]

    tubos_gdf = gdf[(gdf['Layer'].isin(layers_tubo)) &
                     (gdf.geometry.geom_type.isin(['LineString', 'MultiLineString']))].copy()
    tubos_gdf['ext_m'] = tubos_gdf.geometry.length
    tubos_gdf = tubos_gdf[tubos_gdf['ext_m'] > MIN_EXT_TUBO].copy()

    if len(tubos_gdf) == 0:
        return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    all_endpoints = []
    tubo_data = []
    for _, t in tubos_gdf.iterrows():
        coords = _coords_geom(t.geometry)
        p0, p1 = coords[0][:2], coords[-1][:2]
        all_endpoints.append(p0)
        all_endpoints.append(p1)
        tubo_data.append({"p0": np.array(p0), "p1": np.array(p1),
                          "ext": round(float(t['ext_m']), 2),
                          "layer": t.get('Layer', '')})

    ep_arr = np.array(all_endpoints)
    clusters = fclusterdata(ep_arr, t=TOL_CLUSTER, criterion='distance')

    cluster_centers = {}
    for c in set(clusters):
        mask = clusters == c
        cluster_centers[c] = ep_arr[mask].mean(axis=0)

    texts_gdf = gdf[gdf['Text'].notna() & (gdf.geometry.geom_type == 'Point')]
    dn_xy, dn_txts = [], []
    incl_xy, incl_txts = [], []
    rua_xy, rua_txts = [], []
    pv_data = []

    for _, row in texts_gdf.iterrows():
        txt = str(row['Text']).strip()
        x, y = row.geometry.x, row.geometry.y
        if "DN" in txt.upper() or "mm" in txt.lower():
            dn_xy.append([x, y]); dn_txts.append(txt)
        elif "%" in txt or "m/m" in txt.lower():
            incl_xy.append([x, y]); incl_txts.append(txt)
        elif any(k in txt.upper() for k in ["PV", "PI", "P.V", "P.I", "CT", "CF", "PF"]):
            pv_data.append((x, y, txt))
        else:
            rua_xy.append([x, y]); rua_txts.append(txt)

    pvs_txt = _agrupar_textos_pv(pv_data)
    anchors = _extrair_ancoras_ps_pontos(gdf, pvs_txt, ep_arr)
    
    res = _montar_rede_por_cluster(cluster_centers, clusters, tubo_data, pvs_txt,
                                    np.array(dn_xy), dn_txts, np.array(incl_xy), incl_txts,
                                    np.array(rua_xy), rua_txts, is_agua, is_esgoto)
    
    if res["matched_raw"] < 2:
        res = _montar_rede_por_snap_nomeado(ep_arr, tubo_data, pvs_txt, anchors,
                                            np.array(dn_xy), dn_txts, np.array(incl_xy), incl_txts,
                                            np.array(rua_xy), rua_txts, is_agua, is_esgoto)

    meta = {
        "arquivo": Path(dxf_path).name,
        "n_pvs": len(res["pvs"]),
        "n_trechos": len(res["trechos"]),
        "motor": f"GDAL/OGR+Cluster (v2)",
        "modo": res["modo"]
    }
    return res["pvs"], res["trechos"], [], meta
