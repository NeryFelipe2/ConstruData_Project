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

import re, math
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
            pvs[key] = {"x_txt": x0, "y_txt": y0, "ct": ct, "cf": cf, "prof": prof}
    return pvs


def _ler_dxf_generico(gdf, is_esgoto=False, is_agua=False, arquivo_nome="dxf_generico"):
    """
    Fallback para DXF generico (nao ProSaneamento).
    Extrai PVs de textos e tubos de polylines genericas.
    Usado quando o DXF nao tem camadas TUBO_* ou PS_PONTOS.
    """
    _log("  Fallback: DXF generico (extracao basica)", "INFO")

    # Extrair textos como PVs potenciais
    texts = gdf[gdf['Text'].notna() & (gdf.geometry.geom_type == 'Point')]
    pvs = {}
    pv_id = 1

    for _, row in texts.iterrows():
        txt = str(row['Text']).strip()
        x, y = row.geometry.x, row.geometry.y

        # Procurar padroes de PV
        m = re.match(r"(PV|PI|P\.V\.|P\.I\.)\s*[-_]?\s*(\d+)", txt, re.IGNORECASE)
        if m:
            tipo = "PV" if "V" in m.group(1).upper() else "PI"
            nome = f"{tipo}{m.group(2)}"
            pvs[nome] = {"x": round(x, 3), "y": round(y, 3), "ct": 0, "cf": 0, "prof": 0}
        else:
            # Texto sem nome de PV — criar ID automatico
            nome = f"PV{pv_id:03d}"
            pvs[nome] = {"x": round(x, 3), "y": round(y, 3), "ct": 0, "cf": 0, "prof": 0}
            pv_id += 1

    # Extrair linhas como tubos potenciais
    lines = gdf[gdf.geometry.geom_type.isin(['LineString', 'MultiLineString'])]
    trechos = []

    # Se temos PVs nomeados, tentar conectar por proximidade
    if len(pvs) >= 2:
        pv_list = list(pvs.keys())
        pv_xy = np.array([[pvs[n]["x"], pvs[n]["y"]] for n in pv_list])

        for _, row in lines.iterrows():
            coords = list(row.geometry.coords)
            if len(coords) < 2:
                continue

            p0, p1 = np.array(coords[0][:2]), np.array(coords[-1][:2])
            ext = row.geometry.length

            if ext < MIN_EXT_TUBO:
                continue

            # Encontrar PVs mais proximos dos endpoints
            d0 = np.sqrt(((pv_xy - p0) ** 2).sum(axis=1))
            d1 = np.sqrt(((pv_xy - p1) ** 2).sum(axis=1))

            idx0, idx1 = d0.argmin(), d1.argmin()
            if d0[idx0] < 10 and d1[idx1] < 10 and idx0 != idx1:
                pv_ini, pv_fim = pv_list[idx0], pv_list[idx1]
                trechos.append({
                    "pv_ini": pv_ini, "pv_fim": pv_fim,
                    "dn_mm": 200, "ext_m": round(ext, 2),
                    "material": "PVC", "decl_mm": 0,
                    "rua": "Sem Rua", "layer": row.get('Layer', ''),
                    "is_agua": is_agua and not is_esgoto,
                })
    else:
        # Sem PVs nomeados — criar trechos genéricos
        for i, row in enumerate(lines.iterrows()):
            _, row = row
            coords = list(row.geometry.coords)
            if len(coords) < 2:
                continue

            ext = row.geometry.length
            if ext < MIN_EXT_TUBO:
                continue

            p0, p1 = coords[0][:2], coords[-1][:2]
            pv_ini, pv_fim = f"PV{i*2+1:03d}", f"PV{i*2+2:03d}"

            pvs[pv_ini] = {"x": round(p0[0], 3), "y": round(p0[1], 3), "ct": 0, "cf": 0, "prof": 0}
            pvs[pv_fim] = {"x": round(p1[0], 3), "y": round(p1[1], 3), "ct": 0, "cf": 0, "prof": 0}

            trechos.append({
                "pv_ini": pv_ini, "pv_fim": pv_fim,
                "dn_mm": 200, "ext_m": round(ext, 2),
                "material": "PVC", "decl_mm": 0,
                "rua": "Sem Rua", "layer": row.get('Layer', ''),
                "is_agua": is_agua and not is_esgoto,
            })

    # Deduplicar trechos
    por_par = {}
    for t in trechos:
        par = tuple(sorted([t["pv_ini"], t["pv_fim"]]))
        if par not in por_par or (t.get("dn_mm") or 0) > (por_par[par].get("dn_mm") or 0):
            por_par[par] = t
    trechos_ok = list(por_par.values())

    _log(f"  DXF generico: {len(pvs)} PVs, {len(trechos_ok)} trechos", "OK")

    meta = {
        "arquivo": arquivo_nome,
        "tipo_rede": "AGUA" if (is_agua and not is_esgoto) else "ESGOTO",
        "n_pvs": len(pvs),
        "n_trechos": len(trechos_ok),
        "motor": "GDAL/OGR+Generico",
        "obs": "DXF nao ProSaneamento — dados limitados"
    }
    return pvs, trechos_ok, [], meta


def ler_dxf_gdal(dxf_path):
    """
    Lê DXF via GDAL com topologia exata por clustering de endpoints.
    Retorna (pvs, trechos, ruas, meta).
    """
    dxf_path = str(dxf_path)
    _log(f"Lendo DXF via GDAL v2: {Path(dxf_path).name}", "STEP")

    gdf = gpd.read_file(dxf_path, layer="entities")
    _log(f"  GDAL: {len(gdf)} entidades", "OK")

    _dxf_name = Path(dxf_path).stem.upper()
    is_esgoto = "ESGOTO" in _dxf_name or "ESG" in _dxf_name
    is_agua = "AGUA" in _dxf_name or "ÁGUA" in _dxf_name

    # ── 1. TUBOS ─────────────────────────────────────────────────────────────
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
    _log(f"  Tubos: {len(tubos_gdf)} (layers: {layers_tubo})", "OK")

    if len(tubos_gdf) == 0:
        _log("  Sem tubos ProSaneamento — tentando fallback generico", "WARN")
        return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    # ── 2. ENDPOINTS → CLUSTERS = PVs REAIS ──────────────────────────────────
    # Verificar se tem tubos suficientes para clustering
    if len(tubos_gdf) < 1:
        _log("  Sem tubos para extrair endpoints — tentando fallback para DXF generico", "WARN")
        return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    all_endpoints = []
    tubo_data = []
    for _, t in tubos_gdf.iterrows():
        coords = (list(t.geometry.coords) if t.geometry.geom_type == 'LineString'
                  else list(t.geometry.geoms[0].coords))
        p0, p1 = coords[0][:2], coords[-1][:2]
        all_endpoints.append(p0)
        all_endpoints.append(p1)
        tubo_data.append({"p0": np.array(p0), "p1": np.array(p1),
                          "ext": round(float(t['ext_m']), 2),
                          "layer": t.get('Layer', '')})

    ep_arr = np.array(all_endpoints)

    # Proteger clustering: precisa de >= 2 pontos distintos
    if len(ep_arr) < 2:
        _log(f"  Apenas {len(ep_arr)} endpoint — insuficiente para clustering", "WARN")
        return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    # Verificar se todos os endpoints sao identicos (caso raro)
    if len(ep_arr) >= 2:
        unique_pts = np.unique(ep_arr, axis=0)
        if len(unique_pts) < 2:
            _log("  Todos os endpoints sao identicos — DXF invalido", "WARN")
            return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    try:
        clusters = fclusterdata(ep_arr, t=TOL_CLUSTER, criterion='distance')
    except Exception as e:
        _log(f"  Clustering falhou: {e} — usando fallback generico", "WARN")
        return _ler_dxf_generico(gdf, is_esgoto, is_agua, Path(dxf_path).name)

    cluster_centers = {}
    for c in set(clusters):
        mask = clusters == c
        cluster_centers[c] = ep_arr[mask].mean(axis=0)

    _log(f"  Endpoint clusters: {len(cluster_centers)} PVs reais", "OK")

    # ── 3. TEXTOS PS_PONTOS → nomes + CT/CF ──────────────────────────────────
    pv_layer = next((l for l in gdf['Layer'].unique()
                     if 'PS_PONTOS_IDENTIFICACAO_TXT' in l.upper()), None)
    if not pv_layer:
        pv_layer = next((l for l in gdf['Layer'].unique()
                         if 'PS_PONTOS' in l.upper()), None)

    pvs_txt = {}
    if pv_layer:
        pv_mask = ((gdf['Layer'] == pv_layer) & (gdf['Text'].notna()) &
                   (gdf.geometry.geom_type == 'Point'))
        pv_all = gdf[pv_mask]
        pv_data = [(g.x, g.y, t) for g, t in zip(pv_all.geometry, pv_all['Text'])
                   if abs(g.x) > MIN_COORD_UTM]
        pvs_txt = _agrupar_textos_pv(pv_data)
        _log(f"  PV textos: {len(pvs_txt)}", "OK")

    # ── 4. MATCH: cluster → texto PV mais próximo ────────────────────────────
    pvs = {}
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

        # Clusters sem match = ligacoes prediais ou noise → ignorar
        n_sem = len(cluster_centers) - len(pvs)
        _log(f"  Clusters sem PV (ligacoes/noise): {n_sem} -> ignorados", "INFO")

    _log(f"  PVs da rede coletora: {len(pvs)}", "OK")

    cid_to_name = {p["_cluster"]: n for n, p in pvs.items()}

    # ── 5. CONECTIVIDADE TOPOLÓGICA (sem snap) ───────────────────────────────
    dn_pts = gdf[(gdf['Layer'] == 'PS_IND_DIAMETRO') & (gdf['Text'].notna()) &
                 (gdf.geometry.geom_type == 'Point')]
    dn_xy = np.array([[g.x, g.y] for g in dn_pts.geometry]) if len(dn_pts) > 0 else np.empty((0, 2))
    dn_txts = dn_pts['Text'].values if len(dn_pts) > 0 else np.array([])

    incl_pts = gdf[(gdf['Layer'] == 'PS_IND_INCLINACAO') & (gdf['Text'].notna()) &
                   (gdf.geometry.geom_type == 'Point')]
    incl_xy = np.array([[g.x, g.y] for g in incl_pts.geometry]) if len(incl_pts) > 0 else np.empty((0, 2))
    incl_txts = incl_pts['Text'].values if len(incl_pts) > 0 else np.array([])

    _log(f"  Textos: {len(dn_txts)} DN, {len(incl_txts)} inclinacao", "OK")

    rua_layers = {'A_Alerta', 'TXT-LOGRAD', 'TEXTO', 'LT-TEXTO-RUA', 'TXT-PRACA', 'PS_IND_TRECHO'}
    PREF_RUA = ("RUA ", "BECO ", "TRAV", "AV ", "ESTRADA", "VIELA", "ALAMEDA", "ACESSO")
    ruas = []
    for ln in rua_layers:
        mask = (gdf['Layer'] == ln) & (gdf['Text'].notna()) & (gdf.geometry.geom_type == 'Point')
        for _, row in gdf[mask].iterrows():
            txt = row['Text'].strip()
            if len(txt) > 2 and any(txt.upper().startswith(p) for p in PREF_RUA):
                ruas.append({"x": row.geometry.x, "y": row.geometry.y, "text": txt})

    rua_xy = np.array([[r["x"], r["y"]] for r in ruas]) if ruas else np.empty((0, 2))
    rua_txts = np.array([r["text"] for r in ruas]) if ruas else np.array([])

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
            sem_pv += 1; continue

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

    # ── 6. DEDUP BIDIRECIONAL ────────────────────────────────────────────────
    por_par = {}
    for t in trechos:
        par = tuple(sorted([t["pv_ini"], t["pv_fim"]]))
        if par not in por_par or (t.get("dn_mm") or 0) > (por_par[par].get("dn_mm") or 0):
            por_par[par] = t

    trechos_ok = list(por_par.values())
    n_dedup = len(trechos) - len(trechos_ok)
    if n_dedup > 0:
        _log(f"  Dedup: {len(trechos)} -> {len(trechos_ok)} (-{n_dedup})", "INFO")

    for p in pvs.values():
        p.pop("_cluster", None)
        p.pop("x_txt", None)
        p.pop("y_txt", None)

    _log(f"  Rede coletora: {len(trechos_ok)} trechos | "
         f"Ligacoes descartadas: {sem_pv} | "
         f"{'AGUA' if is_agua else 'ESGOTO'}", "OK")

    meta = {
        "arquivo": Path(dxf_path).name,
        "tipo_rede": "AGUA" if (is_agua and not is_esgoto) else "ESGOTO",
        "n_pvs": len(pvs),
        "n_trechos": len(trechos_ok),
        "motor": "GDAL/OGR+Cluster",
    }
    return pvs, trechos_ok, ruas, meta


if __name__ == "__main__":
    import sys
    if len(sys.argv) < 2:
        print("Uso: python ler_dxf_gdal.py <arquivo.dxf>")
        sys.exit(1)

    pvs, trechos, ruas, meta = ler_dxf_gdal(sys.argv[1])
    print(f"\nPVs: {meta['n_pvs']}")
    print(f"Trechos: {meta['n_trechos']}")
    print(f"Extensao: {sum(t['ext_m'] for t in trechos):.0f}m")
    n_dn = sum(1 for t in trechos if t.get('dn_mm'))
    print(f"Com DN: {n_dn}/{len(trechos)}")
    dns = Counter(t['dn_mm'] for t in trechos if t.get('dn_mm'))
    print(f"DNs: {dict(sorted(dns.items()))}")

    mismatches = 0
    for t in trechos:
        p0, p1 = pvs[t['pv_ini']], pvs[t['pv_fim']]
        d = math.hypot(p1['x'] - p0['x'], p1['y'] - p0['y'])
        r = d / max(t['ext_m'], 0.1)
        if r < 0.5 or r > 2.0:
            mismatches += 1
    print(f"Mismatch: {mismatches}/{len(trechos)}")
