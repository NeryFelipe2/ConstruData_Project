#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  ConstruData v16 — Backend Python                                           ║
║  Integração: nery/sistema_sabesp_v5.py + service-note-creator/engine.ts    ║
║              + main.py (Maestro HydroNetwork) + ConstruData_v14.html       ║
║                                                                              ║
║  Módulos:                                                                    ║
║    /api/calcular_os     — OSE SANEPAR (port do engine.ts)                  ║
║    /api/processar_dxf   — Parser DXF PH_DATTUB/PH_DATIDN (v14 parser)     ║
║    /api/gerar_excel     — Excel 10 abas (sistema_sabesp_v5.py)             ║
║    /api/hidraulica      — Manning + tensão trativa (NBR 9649)              ║
║    /api/quantitativos   — Volumes vala/berço/PV por trecho                 ║
║    /api/orcamento       — BDI + SINAPI/SABESP preços                       ║
║    /api/cronograma      — Sequencial dias úteis + equipes                  ║
║    /api/validar         — Validações ABNT + engenharia                     ║
║    /api/trechos         — CRUD trechos (sync com localStorage do v14)      ║
║    /api/upload          — Upload DXF/CSV/XLSX                              ║
║    /api/logs            — Stream de logs em tempo real                     ║
║    /api/sinapi          — Tabela SINAPI SP 2025                            ║
║    /api/bdi             — Cálculo BDI TCU Acórdão 2622/2013               ║
║    /api/exportar_lisp   — Scripts AutoLISP v5 corrigidos                   ║
║    /api/exportar_gms    — Scripts Global Mapper                            ║
║                                                                              ║
║  Autor: NeryFelipe · 2026                                                   ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import os, sys, json, csv, math, logging, traceback, threading, datetime, re, io, uuid
from pathlib import Path
from copy import copy
from typing import List, Dict, Any, Optional

from flask import Flask, request, jsonify, send_file, Response
import pandas as pd
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, GradientFill
from openpyxl.utils import get_column_letter
from openpyxl.chart import BarChart, LineChart, PieChart, Reference
from openpyxl.worksheet.datavalidation import DataValidation

# ─── Configuração Flask ────────────────────────────────────────────────────────
# Servir frontend estático (React build) quando disponível
_FRONTEND_DIST = Path(__file__).parent.parent.parent / "frontend" / "dist"
if _FRONTEND_DIST.exists():
    app = Flask(__name__, static_folder=str(_FRONTEND_DIST), static_url_path="")
else:
    app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 300 * 1024 * 1024  # 300MB (Teteu=248MB)

BASE_DIR    = Path(__file__).parent
UPLOAD_DIR  = BASE_DIR / "data" / "uploads"
OUTPUT_DIR  = BASE_DIR / "data" / "output"
LOGS_DIR    = BASE_DIR / "logs"

for d in [UPLOAD_DIR, OUTPUT_DIR, LOGS_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# ─── Importar NOVA NS v5 como módulo ─────────────────────────────────────────
_V5_DIR = Path(r"C:\Users\felip\Downloads\NOVA NS Versao 5")
if str(_V5_DIR) not in sys.path:
    sys.path.insert(0, str(_V5_DIR))
try:
    import construdata_sabesp_v5_FINAL as v5
    _V5_OK = True
    print("[OK] NOVA NS v5 importado com sucesso")
except ImportError as e:
    _V5_OK = False
    print(f"[WARN] NOVA NS v5 nao encontrado: {e}")

# ─── Jobs (processamento async) ──────────────────────────────────────────────
JOBS: Dict[str, Dict] = {}
_job_lock = threading.Lock()
_process_lock = threading.Lock()  # matplotlib nao e thread-safe
_MAX_JOBS = 50  # limpar jobs antigos quando ultrapassar

# ─── Logger global ─────────────────────────────────────────────────────────────
_mensagens: List[Dict] = []
_lock = threading.Lock()

def log(msg: str, nivel: str = "INFO"):
    print(f"[{nivel}] {msg}")
    with _lock:
        _mensagens.append({
            "ts": datetime.datetime.now().strftime("%H:%M:%S"),
            "nivel": nivel,
            "msg": msg
        })
        if len(_mensagens) > 2000:
            _mensagens.pop(0)

# ─── CORS manual (sem flask-cors) ──────────────────────────────────────────────
@app.after_request
def add_cors(response):
    response.headers["Access-Control-Allow-Origin"]  = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type,Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,OPTIONS"
    return response

@app.route("/<path:path>", methods=["OPTIONS"])
@app.route("/", methods=["OPTIONS"])
def preflight(path=""):
    return "", 204

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 1 — TABELAS FÍSICAS (portadas do engine.ts)
# ══════════════════════════════════════════════════════════════════════════════

DIE_TABLE = {
    "PVC":      {75:0.085, 100:0.110, 150:0.160, 200:0.200, 250:0.250, 300:0.315, 400:0.400, 500:0.500, 600:0.630},
    "PEAD":     {75:0.090, 100:0.110, 150:0.160, 200:0.225, 250:0.280, 300:0.335, 400:0.450, 500:0.560},
    "CONCRETO": {200:0.260, 250:0.310, 300:0.370, 400:0.480, 500:0.590, 600:0.700, 800:0.920},
    "CERAMICA": {100:0.120, 150:0.170, 200:0.230},
}
MANNING_N = {"PVC":0.013, "PEAD":0.011, "CONCRETO":0.015, "CERAMICA":0.014}

# SINAPI SP Jan/2025 — extraído do v14
SINAPI_BASE = [
    {"codigo":"74125/003","descricao":"Tubo PVC rígido esgoto DN 200mm","unidade":"m","preco_ref":64.89,"faixa":"0-1m"},
    {"codigo":"74100/001","descricao":"Escavação vala prof 0-1,5m mec","unidade":"m³","preco_ref":8.12,"faixa":"0-1m"},
    {"codigo":"74090/002","descricao":"Reaterro compactado manual","unidade":"m³","preco_ref":14.37,"faixa":"—"},
    {"codigo":"74091/001","descricao":"Areia fina lavada (lastro/envolt.)","unidade":"m³","preco_ref":118.40,"faixa":"—"},
    {"codigo":"73965/002","descricao":"Poço de visita PV-1200 moldado","unidade":"un","preco_ref":2840.00,"faixa":"—"},
    {"codigo":"74125/001","descricao":"Tubo PVC rígido esgoto DN 150mm","unidade":"m","preco_ref":43.20,"faixa":"0-1m"},
    {"codigo":"74125/005","descricao":"Tubo PVC rígido esgoto DN 300mm","unidade":"m","preco_ref":128.50,"faixa":"—"},
    {"codigo":"74101/003","descricao":"Escavação vala prof 1,5-3m mec","unidade":"m³","preco_ref":12.86,"faixa":"1-2m"},
    {"codigo":"97645/001","descricao":"CBUQ faixa C camada rolamento","unidade":"m²","preco_ref":38.74,"faixa":"—"},
    {"codigo":"94494",    "descricao":"Calçada conc simples e=6cm","unidade":"m²","preco_ref":42.18,"faixa":"—"},
    {"codigo":"97646/002","descricao":"Base granular BGS e=15cm","unidade":"m²","preco_ref":21.34,"faixa":"—"},
    {"codigo":"74150/001","descricao":"Brita graduada n°1 dreno","unidade":"m³","preco_ref":132.60,"faixa":"—"},
    {"codigo":"97300/001","descricao":"Escav. mec. vala prof 3-4m","unidade":"m³","preco_ref":18.94,"faixa":"2-3m"},
    {"codigo":"74200/002","descricao":"Concreto fck=20MPa para PV","unidade":"m³","preco_ref":418.00,"faixa":"—"},
    {"codigo":"97648/001","descricao":"Tubo PVC DN 250mm esgoto","unidade":"m","preco_ref":95.40,"faixa":"—"},
]

def get_die(dn: int, mat: str) -> float:
    mat_up = mat.upper()
    key = "PVC"
    for k in DIE_TABLE:
        if k in mat_up:
            key = k
            break
    tb = DIE_TABLE[key]
    if dn in tb:
        return tb[dn]
    dns = sorted(tb.keys())
    if dn <= dns[0]:  return tb[dns[0]]
    if dn >= dns[-1]: return tb[dns[-1]]
    for i in range(len(dns)-1):
        if dns[i] <= dn <= dns[i+1]:
            t = (dn - dns[i]) / (dns[i+1] - dns[i])
            return tb[dns[i]] + t * (tb[dns[i+1]] - tb[dns[i]])
    return dn/1000 + 0.04

def get_manning(mat: str) -> float:
    mat_up = mat.upper()
    for k, v in MANNING_N.items():
        if k in mat_up:
            return v
    return 0.013

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 1b — NORMALIZAÇÃO DE CAMPOS (suporte ProSaneamento + v14 + XLSX)
# ══════════════════════════════════════════════════════════════════════════════

def normalizar_trecho(t: dict) -> dict:
    """
    Normaliza campos independente de onde veio (CSV ProSaneamento, v14, XLSX).
    Suporte a: Cota_Col_Montante / cotaFundoMontante / cota_fundo_montante
    """
    def fv(keys, default=0.0):
        for k in keys:
            if k in t and t[k] not in (None, ""):
                try: return float(t[k])
                except: pass
        return default

    def sv(keys, default=""):
        for k in keys:
            if k in t and t[k] not in (None, ""):
                return str(t[k]).strip()
        return default

    ext  = fv(["extensao", "Extensao", "extensão", "Extensão", "length", "comprimento"], 0)
    dn   = fv(["dn", "DN", "diametro", "Diametro", "Diâmetro", "diameter"], 200)
    mat  = sv(["material", "Material", "mat", "Mat"], "PVC")

    # Cotas terreno
    ctm  = fv(["cotaTerrenoMontante", "cota_terreno_montante", "Cota_Ter_Montante",
                "cota_ct_mont", "ct_montante", "CTm", "ctm"], 0)
    ctj  = fv(["cotaTerrenoJusante",  "cota_terreno_jusante",  "Cota_Ter_Jusante",
                "cota_ct_jus",  "ct_jusante",  "CTj", "ctj"], 0)
    # Cotas fundo (geratriz inferior)
    gim  = fv(["cotaFundoMontante", "cota_fundo_montante", "Cota_Col_Montante",
                "cota_gi_mont", "gi_montante", "GIm", "gim",
                "cota_soleira_mont", "soleira_mont"], 0)
    gij  = fv(["cotaFundoJusante",  "cota_fundo_jusante",  "Cota_Col_Jusante",
                "cota_gi_jus",  "gi_jusante",  "GIj", "gij",
                "cota_soleira_jus",  "soleira_jus"], 0)

    # Profundidade
    profm = fv(["profundidade", "prof_montante", "Prof_Montante", "profMont",
                 "profundidade_montante"], 0)
    if profm == 0 and ctm > 0 and gim > 0:
        die_val = get_die(int(dn), mat)
        profm = ctm - gim - die_val
        if profm < 0: profm = ctm - gim if ctm > gim else 1.5

    # Declividade (m/m)
    decl = fv(["declividade", "Declividade", "decl", "slope", "i_mm"], 0)
    if decl == 0 and ext > 0 and gim > 0 and gij > 0:
        decl = (gim - gij) / ext
    if decl > 1:   # estava em m/m × 1000 (‰)
        decl = decl / 1000

    return {
        **t,
        "extensao":             max(0, ext),
        "dn":                   dn if dn > 2 else dn * 1000,  # garante mm
        "material":             mat,
        "cotaTerrenoMontante":  ctm,
        "cotaTerrenoJusante":   ctj,
        "cotaFundoMontante":    gim,
        "cotaFundoJusante":     gij,
        "profundidade":         max(0, profm),
        "declividade":          abs(decl),
        "montante":  sv(["montante", "Montante", "pv_mont", "pvmontante", "from"], "PV-?"),
        "jusante":   sv(["jusante",  "Jusante",  "pv_jus",  "pvjusante",  "to"],   "PV-?"),
        "nomeRua":   sv(["nomeRua",  "nome_rua", "rua", "Rua", "street"], ""),
        "bacia":     sv(["bacia",    "Bacia",    "basin"], ""),
    }


# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 2 — HIDRÁULICA (port exato do engine.ts hydro())
# ══════════════════════════════════════════════════════════════════════════════

def hydro(dn_m: float, decl_mm: float, n: float, q_ls: float) -> dict:
    """Manning + lâmina parcial + tensão trativa — ABNT NBR 9649:1986"""
    I = decl_mm / 1000.0
    Q = q_ls / 1000.0
    D = dn_m
    if I <= 0 or D <= 0:
        return {"vel":0, "yd":0, "tt":0, "qP":0}
    A  = math.pi * D * D / 4
    P  = math.pi * D
    Rh = A / P
    qP = (1/n) * A * (Rh**(2/3)) * (I**0.5)
    if Q <= 0:
        return {"vel":0, "yd":0, "tt": round(9810*Rh*I, 3), "qP": round(qP*1000, 3)}
    lo, hi = 0.001, 0.999
    for _ in range(80):
        mid = (lo + hi) / 2
        th  = 2 * math.acos(max(-1, min(1, 1 - 2*mid)))
        a   = D*D/4 * (th - math.sin(th)) / 2
        p   = D * th / 2
        if p <= 0:
            lo = mid; continue
        rh = a / p
        qc = (1/n) * a * (rh**(2/3)) * (I**0.5)
        if qc < Q: lo = mid
        else:       hi = mid
        if abs(hi - lo) < 0.0001: break
    yd  = (lo + hi) / 2
    th  = 2 * math.acos(max(-1, min(1, 1 - 2*yd)))
    Ae  = D*D/4 * (th - math.sin(th)) / 2
    Pe  = D * th / 2
    rhe = Ae / Pe if Pe > 0 else 0
    vel = Q / Ae  if Ae > 0 else 0
    tt  = 9810 * rhe * I
    return {"vel": round(vel,4), "yd": round(yd*100,2), "tt": round(tt,2), "qP": round(qP*1000,3)}

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 3 — VOLUMES (port do engine.ts vols() — fórmula SANEPAR)
# ══════════════════════════════════════════════════════════════════════════════

def vols(B: float, die: float, PGI: float) -> dict:
    L  = max(0.70, die + 0.08)
    v0 = B * L * (PGI         if PGI < 1 else 1)
    v1 = B * L * (PGI - 1     if 1 < PGI < 2 else (1 if PGI >= 2 else 0))
    v2 = B * L * (PGI - 2     if 2 < PGI < 3 else (1 if PGI >= 3 else 0))
    v3 = B * L * (PGI - 3     if 3 < PGI < 4 else (1 if PGI >= 4 else 0))
    v4 = B * L * (PGI - 4     if PGI > 4 else 0)
    return {"v0":round(v0,3),"v1":round(v1,3),"v2":round(v2,3),
            "v3":round(v3,3),"v4":round(v4,3),"tot":round(v0+v1+v2+v3+v4,3),"L":round(L,3)}

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 4 — CÁLCULO OSE COMPLETO (port do engine.ts calcOSE())
# ══════════════════════════════════════════════════════════════════════════════

def calc_ose(data: dict) -> dict:
    """
    Calcula OS completa — mesmo algoritmo do engine.ts calcOSE()
    Input JSON idêntico ao que o v14 envia.
    """
    mont  = data["mont"]
    jus   = data["jus"]
    cfg   = data["cfg"]

    num_os    = cfg.get("numOS", "OS-001")
    extensao  = float(cfg.get("extensao", 50))
    espacamento = float(cfg.get("espacamento", 20))
    ar_padrao   = float(cfg.get("arPadrao", 0))
    pop  = float(cfg.get("pop", 500))
    taxa = float(cfg.get("taxa", 150))
    k1   = float(cfg.get("k1", 1.2))
    k2   = float(cfg.get("k2", 1.5))
    coef = float(cfg.get("coef", 0.8))

    dn  = float(mont["dn"])
    mat = mont.get("mat", "PVC")
    die = get_die(int(dn), mat)
    n   = get_manning(mat)

    dGI      = float(mont["gi"]) - float(jus["gi"])
    decl_mm  = (dGI / extensao) * 1000 if extensao > 0 else 0
    q_proj   = max(1.5, (pop * taxa * coef * k1 * k2) / 86400)

    # Estações
    sts = [{"nome": mont["nome"], "isPV": True, "dist": 0.0}]
    esp = espacamento if espacamento > 0 else 20
    d = esp
    while d < extensao - 1:
        sts.append({"nome": f"E+{round(d)}", "isPV": False, "dist": d})
        d += esp
    sts.append({"nome": jus["nome"], "isPV": True, "dist": extensao})

    estacoes = []
    prev_d = 0.0
    for si, st in enumerate(sts):
        t   = st["dist"] / extensao if extensao > 0 else 0
        dP  = round(st["dist"] - prev_d, 3)
        prev_d = st["dist"]
        CT  = float(mont["ct"]) + (float(jus["ct"]) - float(mont["ct"])) * t
        GI  = float(mont["gi"]) + (float(jus["gi"]) - float(mont["gi"])) * t
        GS  = GI + die
        AR  = ar_padrao
        CR  = CT + AR
        PGI = CR - GI
        HR  = CT - GS
        G   = CR - GS

        # Declividade local
        if si < len(sts) - 1:
            nt   = sts[si+1]["dist"] / extensao if extensao > 0 else 0
            nGI  = float(mont["gi"]) + (float(jus["gi"]) - float(mont["gi"])) * nt
            sd   = sts[si+1]["dist"] - st["dist"]
            Ip   = ((GI - nGI) / sd) * 1000 if sd > 0 else decl_mm
        else:
            Ip = decl_mm

        vl  = vols(dP, die, PGI) if si > 0 else {"v0":0,"v1":0,"v2":0,"v3":0,"v4":0,"tot":0,"L":max(0.7,die+0.08)}
        hy  = hydro(dn/1000, Ip, n, q_proj)

        alertas = []
        if HR < 0.9:          alertas.append(f"HR={HR:.3f}m < 0.90m (NBR 9649)")
        if 0 < Ip < 0.5:      alertas.append(f"I={Ip:.2f}‰ < 0.50‰")
        if PGI > 6:           alertas.append(f"PGI={PGI:.2f}m — escoramento especial")
        if 0 < hy["tt"] < 1:  alertas.append(f"σ={hy['tt']:.2f}Pa < 1.0Pa")
        if hy["vel"] > 5:     alertas.append(f"V={hy['vel']:.2f}m/s > 5.0m/s")

        estacoes.append({
            "nome":st["nome"], "isPV":st["isPV"], "dP":dP, "dA":round(st["dist"],3),
            "CT":round(CT,3), "Ip":round(Ip,2), "GI":round(GI,3), "GS":round(GS,3),
            "CR":round(CR,3), "G":round(G,3), "die":round(die,3), "dn":dn,
            "PGI":round(PGI,3), "HR":round(HR,3), "AR":round(AR,2), "L":round(vl["L"],3),
            "v0":vl["v0"],"v1":vl["v1"],"v2":vl["v2"],"v3":vl["v3"],"v4":vl["v4"],
            "vT":vl["tot"],
            "q":round(q_proj,3),"vel":round(hy["vel"],4),"yd":round(hy["yd"],2),
            "tt":round(hy["tt"],2),"qP":round(hy["qP"],3),
            "al":alertas, "ok": not alertas
        })

    # Resumo volumes
    rv = {"v0":0,"v1":0,"v2":0,"v3":0,"v4":0,"tot":0,"area":0}
    for e in estacoes:
        for k in ["v0","v1","v2","v3","v4","tot"]:
            rv[k] += e[k if k!="tot" else "vT"]
        rv["area"] += e["dP"] * e["L"]

    ev   = [e for e in estacoes if e["Ip"] > 0]
    dM   = sum(e["Ip"] for e in ev) / len(ev) if ev else 0
    pMax = max(e["PGI"] for e in estacoes)
    pMed = sum(e["PGI"] for e in estacoes) / len(estacoes)
    hrMin= min(e["HR"]  for e in estacoes)
    velMax = max(e["vel"] for e in estacoes)
    vv   = [e["vel"] for e in estacoes if e["vel"] > 0]
    velMin = min(vv) if vv else 0
    tt2  = [e["tt"]  for e in estacoes if e["tt"] > 0]
    ttMin= min(tt2) if tt2 else 0

    for k in rv:
        rv[k] = round(rv[k], 3)

    log(f"OS {num_os}: {mont['nome']}→{jus['nome']} {extensao}m DN{dn} {mat}")
    return {
        "numOS":num_os,"pvMont":mont["nome"],"pvJus":jus["nome"],
        "dn":dn,"extensao":round(extensao,2),"mat":mat,
        "estacoes":estacoes,"rv":rv,
        "hidro":{
            "dM":round(dM,3),"pMax":round(pMax,3),"pMed":round(pMed,3),"hrMin":round(hrMin,3),
            "q":round(q_proj,3),"velMax":round(velMax,4),"velMin":round(velMin,4),"ttMin":round(ttMin,2),
            "hrOk":hrMin>=0.9,"ttOk":ttMin>=1 or ttMin==0,"vMinOk":velMin>=0.6 or velMin==0,
            "vMaxOk":velMax<=5,"iOk":dM>=0.5
        },
        "n":n,"die":round(die,3),"data":datetime.date.today().strftime("%d/%m/%Y")
    }

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 5 — PARSER DXF (ProSaneamento PH_DATTUB + PH_DATIDN)
# ══════════════════════════════════════════════════════════════════════════════

def parse_dxf_prosaneamento(content: str) -> dict:
    """
    Parser DXF ProSaneamento/AutoCAD extraindo:
    - LWPOLYLINE layer TUBO_PVC com XDATA PH_DATTUB
    - INSERT layer PONTOS-Caixas com XDATA PH_DATIDN
    Retorna trechos no formato do v14.
    """
    lines = content.splitlines()
    log(f"DXF: {len(lines)} linhas")

    # ── Parse PVs ─────────────────────────────────────────────────────────────
    pvs = {}  # handle → {pi, x, y, ct_off, cf_off, pf, rua}
    i = 0
    while i < len(lines):
        if lines[i].strip() == "0" and i+1 < len(lines) and lines[i+1].strip() == "INSERT":
            j = i+2
            handle = layer = ""; x = y = 0.0
            datidn = []; datcnx = []; cur_app = ""; rua = ""
            while j < len(lines):
                code = lines[j].strip() if j < len(lines) else ""
                val  = lines[j+1].strip() if j+1 < len(lines) else ""
                if code == "0": break
                if   code == "5":  handle = val
                elif code == "8":  layer  = val
                elif code == "10":
                    try: x = float(val)
                    except: pass
                elif code == "20":
                    try: y = float(val)
                    except: pass
                elif code == "1001": cur_app = val
                elif code == "1000" and cur_app == "PS_DATRUA": rua = val
                elif code == "1040":
                    try:
                        fv = float(val)
                        if   cur_app == "PH_DATIDN": datidn.append(fv)
                        elif cur_app == "PH_DATCNX": datcnx.append(fv)
                    except: pass
                j += 2
            if handle and ("PONTO" in layer or "Caixa" in layer or "caixa" in layer) and len(datidn) >= 3:
                pvs[handle] = {
                    "pi":    datidn[0],
                    "ct_off":datidn[1],
                    "cf_off":datidn[2],
                    "pf":    datidn[3] if len(datidn) > 3 else 0.6,
                    "x": x, "y": y, "rua": rua
                }
            i = j
        else:
            i += 1

    log(f"DXF: {len(pvs)} PVs encontrados")

    # ── Parse Tubos ───────────────────────────────────────────────────────────
    tubos = []
    i = 0
    while i < len(lines):
        if lines[i].strip() == "0" and i+1 < len(lines) and lines[i+1].strip() == "LWPOLYLINE":
            j = i+2
            handle = layer = ""; vx = []; vy = []
            dattub_1040 = []; dattub_1000 = []; pv_handles = []; cur_app = ""; rua = ""
            while j < len(lines):
                code = lines[j].strip() if j < len(lines) else ""
                val  = lines[j+1].strip() if j+1 < len(lines) else ""
                if code == "0": break
                if   code == "5":  handle = val
                elif code == "8":  layer  = val
                elif code == "10":
                    try: vx.append(float(val))
                    except: pass
                elif code == "20":
                    try: vy.append(float(val))
                    except: pass
                elif code == "1001": cur_app = val
                elif code == "1000":
                    if cur_app == "PH_DATTUB": dattub_1000.append(val)
                    elif cur_app == "PS_DATRUA": rua = val
                elif code == "1040":
                    try:
                        if cur_app == "PH_DATTUB": dattub_1040.append(float(val))
                    except: pass
                elif code == "1005":
                    if cur_app == "PH_DATTUB": pv_handles.append(val)
                j += 2
            if ("TUBO" in layer or "tubo" in layer) and len(vx) >= 2:
                ext = sum(
                    math.sqrt((vx[k]-vx[k-1])**2 + (vy[k]-vy[k-1])**2)
                    for k in range(1, len(vx))
                )
                ext = round(ext, 3)
                dn_str  = dattub_1000[1] if len(dattub_1000) > 1 else "200"
                decl_pm = dattub_1040[0] if dattub_1040 else 0
                tubos.append({
                    "handle": handle, "layer": layer, "ext": ext, "dn": dn_str,
                    "decl_pm": decl_pm, "pv_handles": pv_handles, "rua": rua,
                    "x1": vx[0], "y1": vy[0], "x2": vx[-1], "y2": vy[-1]
                })
            i = j
        else:
            i += 1

    log(f"DXF: {len(tubos)} tubos encontrados")

    # ── Construir nomes PV ────────────────────────────────────────────────────
    pv_nomes = {}
    for h, pv in sorted(pvs.items(), key=lambda x: x[1]["pi"]):
        pv_nomes[h] = f"PV-{int(pv['pi']):02d}"

    # ── Montar trechos no formato v14 ─────────────────────────────────────────
    trechos = []
    ref_z = 0.0  # offset cota — usuário pode ajustar em /api/config

    for idx, t in enumerate(tubos):
        hm = t["pv_handles"][0] if t["pv_handles"] else ""
        hj = t["pv_handles"][1] if len(t["pv_handles"]) > 1 else ""
        pvm = pvs.get(hm)
        pvj = pvs.get(hj)

        nome_mont = pv_nomes.get(hm, f"PV-M{idx+1}")
        nome_jus  = pv_nomes.get(hj, f"PV-J{idx+1}")

        ctm = ref_z + pvm["ct_off"] if pvm else 0.0
        ctj = ref_z + pvj["ct_off"] if pvj else 0.0
        cfm = ref_z + pvm["cf_off"] if pvm else 0.0
        cfj = ref_z + pvj["cf_off"] if pvj else 0.0
        pf  = pvm["pf"] if pvm else 0.6

        dn = int(t["dn"]) if str(t["dn"]).isdigit() else 200
        decl_calc = abs(cfm - cfj) / t["ext"] if t["ext"] > 0 else t["decl_pm"]/1000

        trechos.append({
            "montante": nome_mont, "jusante": nome_jus,
            "extensao": t["ext"], "dn": dn, "material": "PVC",
            "cotaTerrenoMontante":  round(ctm, 3),
            "cotaTerrenoJusante":   round(ctj, 3),
            "cotaFundoMontante":    round(cfm, 3),
            "cotaFundoJusante":     round(cfj, 3),
            "profundidade": round(pf, 3),
            "declividade":  round(decl_calc, 6),
            "nomeRua":      t["rua"] or t["layer"],
            "coordX": t["x1"], "coordY": t["y1"],
            "pctConcluido": 0, "statusExec": "nao_iniciado",
            "custoUnit": 450, "bdi": 25
        })

    resumo = {
        "tubos": len(tubos),
        "pvs":   len(pvs),
        "extensao_total": round(sum(t["extensao"] for t in trechos), 1),
        "trechos": trechos
    }
    log(f"DXF: {len(trechos)} trechos montados | ext={resumo['extensao_total']}m")
    return resumo

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 6 — QUANTITATIVOS POR TRECHO (sistema_sabesp_v5.py)
# ══════════════════════════════════════════════════════════════════════════════

CFG_OBRA = {
    "largura_minima_m":      0.80,
    "folga_lateral_m":       0.15,
    "talude_hv":             0.00,
    "lastro_areia_m":        0.10,
    "envoltorio_areia_m":    0.30,
    "dreno_ativo":           True,
    "dreno_brita_m":         0.20,
    "fator_empolamento":     1.30,
    "pv_diam_int_m":         1.20,
    "pv_espessura_parede_m": 0.12,
    "pv_folga_exc_m":        0.30,
    "perc_asfalto":          0.55,
    "perc_passeio":          0.30,
    "bgs_espessura_m":       0.15,
    "cbuq_espessura_m":      0.05,
    "prod_escavacao_m3d":    80.0,
    "prod_assentamento_md":  80.0,
    "n_equipes_assentamento": 1,
    "eficiencia_campo":      0.85,
    "data_inicio_obra":      "2025-03-01",
    "data_fim_contratual":   "2026-06-30",
    "custo_escavacao_m3":    50.00,
    "custo_reaterro_m3":     35.00,
    "custo_asfalto_m2":      85.00,
    "custo_passeio_m2":      45.00,
    "custo_pv_un":         3000.00,
    "custo_tubo_150_m":    1648.38,
    "custo_tubo_200_m":    1888.49,
    "custo_tubo_250_m":    2100.00,
    "custo_tubo_300_m":    2350.00,
    "bdi_percentual":        25.00,
    "coef_manning":          0.013,
    "v_min_ms":              0.60,
    "tau_min_pa":            1.00,
    "decl_min":              0.005,
    "prof_min_m":            0.60,
    "prof_max_m":            6.00,
}

def calc_quant_trecho(t: dict, cfg: dict = None) -> dict:
    """Calcula quantitativos completos de um trecho — suporte todos os formatos."""
    t = normalizar_trecho(t)
    c = cfg or CFG_OBRA
    ext    = float(t["extensao"]) or 1
    dn_mm  = float(t["dn"])
    dn_m   = dn_mm / 1000.0
    ct_m   = float(t["cotaTerrenoMontante"])
    ct_j   = float(t["cotaTerrenoJusante"])
    gi_m   = float(t["cotaFundoMontante"])
    gi_j   = float(t["cotaFundoJusante"])
    mat    = t["material"]
    die    = get_die(int(dn_mm), mat)

    die_val = get_die(int(dn_mm), mat)
    prof_m = (ct_m - gi_m - die_val) if (ct_m > gi_m) else float(t.get("profundidade", 1.5))
    prof_j = (ct_j - gi_j - die_val) if (ct_j > gi_j) else prof_m
    if prof_m <= 0: prof_m = float(t.get("profundidade", 1.5))
    if prof_j <= 0: prof_j = prof_m
    prof_med = (prof_m + prof_j) / 2.0

    # Vala
    larg = max(c["largura_minima_m"], dn_m + 2 * c["folga_lateral_m"])
    esc  = larg * prof_med * ext

    # Berço
    lastro     = larg * c["lastro_areia_m"]     * ext
    envoltorio = larg * c["envoltorio_areia_m"]  * ext
    brita      = larg * c["dreno_brita_m"] * ext if c["dreno_ativo"] else 0

    # Reaterro
    vol_tubo = math.pi * (dn_m/2)**2 * ext
    reat = max(0, (esc - vol_tubo - lastro - envoltorio - brita) * c["fator_empolamento"])

    # Pavimentação
    asf  = ext * larg * c["perc_asfalto"]
    pas  = ext * larg * c["perc_passeio"]
    bgs  = asf * c["bgs_espessura_m"]
    cbuq = asf * c["cbuq_espessura_m"]

    # PV
    d_ext   = c["pv_diam_int_m"] + 2*c["pv_espessura_parede_m"] + 2*c["pv_folga_exc_m"]
    esc_pv  = math.pi * (d_ext/2)**2 * prof_med
    vol_int = math.pi * (c["pv_diam_int_m"]/2)**2 * prof_med
    conc_pv = esc_pv - vol_int

    # Custo
    def custo_tubo(dn_mm_v):
        m = {150:c["custo_tubo_150_m"],200:c["custo_tubo_200_m"],
             250:c["custo_tubo_250_m"],300:c["custo_tubo_300_m"]}
        return m.get(int(dn_mm_v), c["custo_tubo_200_m"]) * ext

    bdi = 1 + c["bdi_percentual"] / 100
    sub = (esc*c["custo_escavacao_m3"] + reat*c["custo_reaterro_m3"] +
           asf*c["custo_asfalto_m2"]   + pas*c["custo_passeio_m2"]   +
           custo_tubo(dn_mm) + c["custo_pv_un"])

    # Declividade real
    decl  = float(t["declividade"]) if t["declividade"] > 0 else (abs(gi_m - gi_j) / ext if ext > 0 else 0)
    n_man = get_manning(mat)
    hidro = hydro(dn_m, decl*1000, n_man, 0)

    # Validações
    alertas = []
    if prof_med < c["prof_min_m"]: alertas.append(f"Prof. {prof_med:.2f}m < {c['prof_min_m']}m")
    if prof_med > c["prof_max_m"]: alertas.append(f"Prof. {prof_med:.2f}m > {c['prof_max_m']}m")
    if decl > 0 and decl < c["decl_min"]: alertas.append(f"Decl. {decl:.4f} < {c['decl_min']} (ABNT)")
    if hidro["tt"] > 0 and hidro["tt"] < c["tau_min_pa"]: alertas.append(f"τ={hidro['tt']:.2f}Pa < {c['tau_min_pa']}Pa")
    if hidro["vel"] > 5: alertas.append(f"V={hidro['vel']:.2f}m/s > 5.0m/s")

    return {
        "profMont": round(prof_m, 3), "profJus": round(prof_j, 3), "profMed": round(prof_med, 3),
        "largVala": round(larg, 3), "die": round(die, 3),
        "escavacao": round(esc, 2), "lastro": round(lastro, 2),
        "envoltorio": round(envoltorio, 2), "brita": round(brita, 2),
        "reaterro": round(reat, 2), "asfalto": round(asf, 2),
        "passeio": round(pas, 2), "bgs": round(bgs, 2), "cbuq": round(cbuq, 2),
        "escPV": round(esc_pv, 3), "concPV": round(conc_pv, 3),
        "custoSub": round(sub, 2), "custoBDI": round(sub*bdi, 2),
        "velManning": round(hidro["vel"], 3), "tauPa": round(hidro["tt"], 3),
        "okHidro": len(alertas) == 0, "alertas": alertas,
        "declividade": round(decl, 6)
    }

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 7 — CRONOGRAMA (sistema_sabesp_v5.py calcular_cronograma)
# ══════════════════════════════════════════════════════════════════════════════

def dias_uteis(dt: datetime.date, n: int) -> datetime.date:
    atual = dt; d = 0
    while d < n:
        atual += datetime.timedelta(days=1)
        if atual.weekday() < 5: d += 1
    return atual

def calc_cronograma(trechos: list, cfg: dict = None) -> dict:
    c = cfg or CFG_OBRA
    inicio = datetime.datetime.strptime(c["data_inicio_obra"], "%Y-%m-%d").date()
    fim_contratual = datetime.datetime.strptime(c["data_fim_contratual"], "%Y-%m-%d").date()

    prod = c["prod_assentamento_md"] * c["n_equipes_assentamento"] * c["eficiencia_campo"]
    dt_atual = inicio
    resultado = []
    for t in trechos:
        ext = float(t.get("extensao", 0)) or 1
        dur = max(1, math.ceil(ext / prod))
        dt_fim = dias_uteis(dt_atual, dur)
        resultado.append({
            "montante":  t.get("montante", ""),
            "jusante":   t.get("jusante", ""),
            "dataInicio": dt_atual.strftime("%d/%m/%Y"),
            "dataFim":    dt_fim.strftime("%d/%m/%Y"),
            "durDias":    dur,
        })
        dt_atual = dt_fim

    prazo_calc = 0
    d = inicio
    while d < dt_atual:
        d += datetime.timedelta(days=1)
        if d.weekday() < 5: prazo_calc += 1

    prazo_contratual = 0
    d = inicio
    while d < fim_contratual:
        d += datetime.timedelta(days=1)
        if d.weekday() < 5: prazo_contratual += 1

    n_eq_nec = math.ceil(prazo_calc / prazo_contratual) if prazo_contratual > 0 else 1
    log(f"Cronograma: {prazo_calc}DU calculado | {prazo_contratual}DU contratual | {'ATRASADO' if prazo_calc > prazo_contratual else 'NO PRAZO'}")

    return {
        "trechos":    resultado,
        "prazoCalc":  prazo_calc,
        "prazoContratual": prazo_contratual,
        "dataFimCalc": dt_atual.strftime("%d/%m/%Y"),
        "atraso":     prazo_calc > prazo_contratual,
        "nEquipesNecessarias": n_eq_nec
    }

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 8 — EXCEL 10 ABAS (sistema_sabesp_v5.py gerar_excel_v5)
# ══════════════════════════════════════════════════════════════════════════════

def _fill(hex_s: str):
    return PatternFill(fill_type="solid", start_color=hex_s.lstrip("#"), end_color=hex_s.lstrip("#"))
def _font(bold=False, size=11, color="000000", italic=False):
    return Font(bold=bold, size=size, color=color.lstrip("#"), italic=italic)
def _border(s="thin"):
    sd = Side(style=s)
    return Border(left=sd, right=sd, top=sd, bottom=sd)
def _align(h="left", v="center", wrap=False):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap)

AZUL  = "1B3A6B"; AZUL_LT = "D6E4F0"; AZUL_MED = "2E75B6"
CIZA  = "F2F2F2"; LARANJA = "D94F00"; VERDE    = "00695C"
AMAR  = "FFFF00"; VERMELHO= "C0392B"; BRANCO   = "FFFFFF"

def gerar_excel(trechos_raw: list, cfg_in: dict = None) -> str:
    c = {**CFG_OBRA, **(cfg_in or {})}

    # Enriquecer trechos com quantitativos
    rows = []
    for idx, t in enumerate(trechos_raw):
        q = calc_quant_trecho(t, c)
        rows.append({**t, **q, "idx": idx+1})

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # ── ABA 1 RESUMO ──────────────────────────────────────────────────────────
    ws = wb.create_sheet("RESUMO")
    ws.sheet_view.showGridLines = False
    ws.merge_cells("A1:L1")
    ws["A1"] = f"ConstruData v16 — NeryFelipe — Rede de Esgoto Sanitário"
    ws["A1"].font  = _font(bold=True, size=14, color=BRANCO)
    ws["A1"].fill  = _fill(AZUL)
    ws["A1"].alignment = _align("center","center")
    ws.row_dimensions[1].height = 28

    kpis = [
        ("TRECHOS",    len(rows),                                     "A3"),
        ("EXTENSÃO(m)",round(sum(r["extensao"] for r in rows),1),     "C3"),
        ("ESC. (m³)",  round(sum(r["escavacao"] for r in rows),1),    "E3"),
        ("REAT.(m³)",  round(sum(r["reaterro"]  for r in rows),1),    "G3"),
        ("ASFALTO(m²)",round(sum(r["asfalto"]   for r in rows),1),    "I3"),
        ("CUSTO BDI",  round(sum(r["custoBDI"]  for r in rows),2),    "K3"),
    ]
    for label, val, cell in kpis:
        col = cell[0]; row_n = int(cell[1:])
        ws[f"{col}{row_n}"]   = label
        ws[f"{col}{row_n}"].font = _font(bold=True, color=BRANCO, size=9)
        ws[f"{col}{row_n}"].fill = _fill(AZUL_MED)
        ws[f"{col}{row_n}"].alignment = _align("center","center")
        ws[f"{col}{row_n+1}"] = val
        ws[f"{col}{row_n+1}"].font = _font(bold=True, size=14, color=AZUL)
        ws[f"{col}{row_n+1}"].alignment = _align("center","center")

    # ── ABA 2 DETALHAMENTO ─────────────────────────────────────────────────────
    ws2 = wb.create_sheet("DETALHAMENTO")
    ws2.sheet_view.showGridLines = False
    ws2.merge_cells("A1:AH1")
    ws2["A1"] = "DETALHAMENTO POR TRECHO — ConstruData v16"
    ws2["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws2["A1"].fill = _fill(AZUL)
    ws2["A1"].alignment = _align("center","center")

    hdrs = ["N°","Montante","Jusante","Rua","DN(mm)","Ext.(m)","Prof.Méd(m)",
            "Larg.Vala","Esc.(m³)","Lastro","Envolt.","Brita","Reat.(m³)",
            "Asf.(m²)","Pass.(m²)","BGS(m³)","CBUQ(m³)","Esc.PV","Conc.PV",
            "CT Mont.","CT Jus.","GI Mont.","GI Jus.","V.Manning","τ(Pa)","OK?",
            "Custo Sub","Custo BDI","Alertas"]
    for col, h in enumerate(hdrs, 1):
        c_cell = ws2.cell(row=2, column=col, value=h)
        c_cell.font = _font(bold=True, size=8, color=BRANCO)
        c_cell.fill = _fill(AZUL)
        c_cell.alignment = _align("center","center",wrap=True)
        c_cell.border = _border()
    ws2.row_dimensions[2].height = 28

    fill_ok  = _fill("CCFFCC"); fill_nok = _fill("FFCCCC")
    for i, r in enumerate(rows):
        dr = 3 + i
        vals = [
            r["idx"], r.get("montante",""), r.get("jusante",""), r.get("nomeRua",""),
            r.get("dn",200), r["extensao"], r["profMed"],
            r["largVala"], r["escavacao"], r["lastro"], r["envoltorio"], r["brita"], r["reaterro"],
            r["asfalto"], r["passeio"], r["bgs"], r["cbuq"], r["escPV"], r["concPV"],
            r.get("cotaTerrenoMontante",0), r.get("cotaTerrenoJusante",0),
            r.get("cotaFundoMontante",0),   r.get("cotaFundoJusante",0),
            r["velManning"], r["tauPa"],
            "✓" if r["okHidro"] else "✗",
            r["custoSub"], r["custoBDI"],
            " | ".join(r["alertas"]) if r["alertas"] else ""
        ]
        for col, val in enumerate(vals, 1):
            cell = ws2.cell(row=dr, column=col, value=val)
            cell.font   = _font(size=8)
            cell.border = _border("hair")
            if col == 26:
                cell.fill = fill_ok if val=="✓" else fill_nok
                cell.font = _font(size=9, bold=True, color=VERDE if val=="✓" else VERMELHO)
            elif i % 2 == 0: cell.fill = _fill("EEF2FF")
            else:             cell.fill = _fill(CIZA)
        ws2.row_dimensions[dr].height = 13

    ws2.freeze_panes = "A3"
    ws2.auto_filter.ref = f"A2:{get_column_letter(len(hdrs))}{ 2+len(rows) }"

    # ── ABA 3 HIDRÁULICA ───────────────────────────────────────────────────────
    ws3 = wb.create_sheet("HIDRAULICA")
    ws3.sheet_view.showGridLines = False
    ws3.merge_cells("A1:M1")
    ws3["A1"] = "VERIFICAÇÃO HIDRÁULICA — ABNT NBR 9649:1986"
    ws3["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws3["A1"].fill = _fill(AZUL)
    ws3["A1"].alignment = _align("center","center")

    h3 = ["N°","Mont.","Jus.","DN(mm)","Ext.(m)","Decl.(m/m)","V-Manning(m/s)","Vmin","OK Vel","τ(Pa)","τmin","OK τ","OK GERAL"]
    for col, h in enumerate(h3, 1):
        c_cell = ws3.cell(row=2, column=col, value=h)
        c_cell.font = _font(bold=True, size=9, color=BRANCO); c_cell.fill = _fill(AZUL)
        c_cell.alignment = _align("center","center"); c_cell.border = _border()
    for i, r in enumerate(rows):
        dr = 3 + i
        ok_vel = "✓" if r["velManning"] >= 0.6 or r["velManning"] == 0 else "✗"
        ok_tau = "✓" if r["tauPa"] >= 1.0 or r["tauPa"] == 0 else "✗"
        ok_g   = "✓" if r["okHidro"] else "✗"
        vals   = [r["idx"],r.get("montante",""),r.get("jusante",""),r.get("dn",200),
                  r["extensao"],round(r["declividade"],5),r["velManning"],
                  CFG_OBRA["v_min_ms"],ok_vel,r["tauPa"],CFG_OBRA["tau_min_pa"],ok_tau,ok_g]
        for col, val in enumerate(vals, 1):
            cell = ws3.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8); cell.border = _border("hair")
            if col in [9,12,13]:
                cell.fill = fill_ok if val=="✓" else fill_nok
                cell.font = _font(size=9, bold=True, color=VERDE if val=="✓" else VERMELHO)
            elif i%2==0: cell.fill = _fill("EEF2FF")
            else:        cell.fill = _fill(CIZA)
        ws3.row_dimensions[dr].height = 13

    ok_c = sum(1 for r in rows if r["okHidro"])
    ws3.merge_cells(f"A{3+len(rows)}:M{3+len(rows)}")
    ws3[f"A{3+len(rows)}"] = f"RESULTADO: {ok_c}/{len(rows)} ({100*ok_c/max(len(rows),1):.1f}%) conforme"
    ws3[f"A{3+len(rows)}"].font = _font(bold=True, size=10, color=BRANCO)
    ws3[f"A{3+len(rows)}"].fill = _fill(VERDE if ok_c==len(rows) else LARANJA)
    ws3.freeze_panes = "A3"

    # ── ABA 4 ORÇAMENTO ────────────────────────────────────────────────────────
    ws4 = wb.create_sheet("ORCAMENTO")
    ws4.sheet_view.showGridLines = False
    ws4.merge_cells("A1:J1")
    ws4["A1"] = f"ORÇAMENTO — BDI {CFG_OBRA['bdi_percentual']:.1f}% — SINAPI/SABESP SP 2025"
    ws4["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws4["A1"].fill = _fill(AZUL); ws4["A1"].alignment = _align("center","center")

    h4 = ["N°","Trecho","DN","Ext.(m)","Esc.R$","Reat.R$","Asf.R$","Tubo R$","PV R$","Sub R$","BDI R$","% do Total"]
    for col, h in enumerate(h4, 1):
        cell = ws4.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO); cell.fill = _fill(AZUL)
        cell.alignment = _align("center","center"); cell.border = _border()

    total_bdi = sum(r["custoBDI"] for r in rows)
    for i, r in enumerate(rows):
        dr = 3 + i
        vals = [r["idx"], f"{r.get('montante','')}→{r.get('jusante','')}",
                r.get("dn",200), r["extensao"],
                round(r["escavacao"]*CFG_OBRA["custo_escavacao_m3"],2),
                round(r["reaterro"]*CFG_OBRA["custo_reaterro_m3"],2),
                round(r["asfalto"]*CFG_OBRA["custo_asfalto_m2"],2),
                round(r["extensao"]*CFG_OBRA["custo_tubo_200_m"],2),
                round(CFG_OBRA["custo_pv_un"],2),
                r["custoSub"], r["custoBDI"],
                round(r["custoBDI"]/total_bdi*100,2) if total_bdi else 0]
        fmts = {5:"R$ #,##0.00",6:"R$ #,##0.00",7:"R$ #,##0.00",
                8:"R$ #,##0.00",9:"R$ #,##0.00",10:"R$ #,##0.00",11:"R$ #,##0.00",12:"0.0"}
        for col, val in enumerate(vals, 1):
            cell = ws4.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8); cell.border = _border("hair")
            if col in fmts: cell.number_format = fmts[col]
            if i%2==0: cell.fill = _fill("EEF2FF")
            else:      cell.fill = _fill(CIZA)
        ws4.row_dimensions[dr].height = 13

    # Total
    tr = 3 + len(rows)
    ws4.cell(row=tr, column=1, value="TOTAL").font = _font(bold=True, color=BRANCO)
    ws4.cell(row=tr, column=1).fill = _fill(AZUL)
    ws4.cell(row=tr, column=11, value=round(total_bdi,2))
    ws4.cell(row=tr, column=11).font = _font(bold=True, color=BRANCO)
    ws4.cell(row=tr, column=11).fill = _fill(AZUL)
    ws4.cell(row=tr, column=11).number_format = "R$ #,##0.00"
    ws4.freeze_panes = "A3"

    # ── ABA 5 SINAPI ────────────────────────────────────────────────────────────
    ws5 = wb.create_sheet("SINAPI_SP_2025")
    ws5.sheet_view.showGridLines = False
    ws5.merge_cells("A1:E1")
    ws5["A1"] = "TABELA SINAPI — SP — Jan/2025"
    ws5["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws5["A1"].fill = _fill(AZUL); ws5["A1"].alignment = _align("center","center")
    for col, h in enumerate(["Código","Descrição","Unidade","Preço Ref. (R$)","Faixa"], 1):
        cell = ws5.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO); cell.fill = _fill(AZUL_MED)
        cell.alignment = _align("center","center")
    for i, s in enumerate(SINAPI_BASE):
        dr = 3 + i
        vals = [s["codigo"], s["descricao"], s["unidade"], s["preco_ref"], s["faixa"]]
        for col, val in enumerate(vals, 1):
            cell = ws5.cell(row=dr, column=col, value=val)
            cell.font = _font(size=9); cell.border = _border("hair")
            if col == 4: cell.number_format = "R$ #,##0.00"
            if i%2==0: cell.fill = _fill("EEF2FF")
            else:      cell.fill = _fill(CIZA)

    # ── ABA 6 BDI ────────────────────────────────────────────────────────────
    ws6 = wb.create_sheet("BDI_TCU")
    ws6.sheet_view.showGridLines = False
    ws6.merge_cells("A1:D1")
    ws6["A1"] = "BDI — Acórdão TCU 2622/2013"
    ws6["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws6["A1"].fill = _fill(AZUL); ws6["A1"].alignment = _align("center","center")
    bdi_items = [
        ("Administração Central", "AC", 8.0), ("Seguro e Garantias", "SG", 0.7),
        ("Risco e Imprevistos", "RI", 2.0), ("Despesas Financeiras", "DF", 1.5),
        ("Lucro", "L", 10.0), ("Tributos (ISS+PIS+COFINS)", "T", 3.5),
    ]
    for col, h in enumerate(["Componente","Sigla","% (editável)","Obs."], 1):
        cell = ws6.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO); cell.fill = _fill(AZUL_MED)
    for i, (nome, sig, val) in enumerate(bdi_items):
        dr = 3 + i
        for col, v in enumerate([nome, sig, val, "Editável — altere e rode o Python"], 1):
            cell = ws6.cell(row=dr, column=col, value=v)
            cell.font = _font(size=9); cell.border = _border("hair")
            if col == 3:
                cell.fill = _fill(AMAR)
                cell.font = _font(size=10, bold=True, color="0000FF")
                cell.number_format = "0.00"
    ac, sg, ri, df_, l, t = [x[2] for x in bdi_items]
    bdi_calc = ((1 + (ac+sg+ri+df_)/100) * (1 + l/100) / (1 - t/100) - 1) * 100
    ws6.cell(row=10, column=1, value="BDI CALCULADO (%) =")
    ws6.cell(row=10, column=1).font = _font(bold=True, size=11, color=AZUL)
    ws6.cell(row=10, column=3, value=round(bdi_calc, 2))
    ws6.cell(row=10, column=3).font = _font(bold=True, size=13, color=LARANJA)
    ws6.cell(row=10, column=3).number_format = "0.00"
    ws6.cell(row=11, column=1, value="Faixa TCU obras saneamento: 22% – 32%")
    ws6.cell(row=11, column=1).font = _font(size=9, italic=True, color=AZUL_MED)

    # ── ABA 7 CRONOGRAMA ────────────────────────────────────────────────────────
    ws7 = wb.create_sheet("CRONOGRAMA")
    ws7.sheet_view.showGridLines = False
    ws7.merge_cells("A1:L1")
    ws7["A1"] = "CRONOGRAMA FÍSICO — SEQUENCIAL"
    ws7["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws7["A1"].fill = _fill(AZUL); ws7["A1"].alignment = _align("center","center")

    cron = calc_cronograma(trechos_raw, c)
    for col, h in enumerate(["N°","Montante","Jusante","Ext.(m)","Dur.(dias)","Início","Fim"], 1):
        cell = ws7.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO); cell.fill = _fill(AZUL_MED)
        cell.alignment = _align("center","center")
    for i, (t_raw, cron_t) in enumerate(zip(trechos_raw, cron["trechos"])):
        dr = 3 + i
        vals = [i+1, t_raw.get("montante",""), t_raw.get("jusante",""),
                t_raw.get("extensao",0), cron_t["durDias"],
                cron_t["dataInicio"], cron_t["dataFim"]]
        for col, val in enumerate(vals, 1):
            cell = ws7.cell(row=dr, column=col, value=val)
            cell.font = _font(size=9); cell.border = _border("hair")
            if i%2==0: cell.fill = _fill("EEF2FF")
            else:      cell.fill = _fill(CIZA)

    status_row = 3 + len(trechos_raw) + 1
    ws7.cell(row=status_row, column=1,
             value=f"{'⚠ ATRASADO' if cron['atraso'] else '✓ NO PRAZO'} | Término: {cron['dataFimCalc']} | {cron['prazoCalc']} DU calc. / {cron['prazoContratual']} DU contratual")
    ws7.cell(row=status_row, column=1).fill = _fill(LARANJA if cron["atraso"] else VERDE)
    ws7.cell(row=status_row, column=1).font = _font(bold=True, color=BRANCO)
    ws7.freeze_panes = "A3"

    # ── ABA 8 MATERIAIS ──────────────────────────────────────────────────────
    ws8 = wb.create_sheet("MATERIAIS")
    ws8.sheet_view.showGridLines = False
    ws8.merge_cells("A1:F1")
    ws8["A1"] = "LISTA DE MATERIAIS CONSOLIDADA"
    ws8["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws8["A1"].fill = _fill(AZUL); ws8["A1"].alignment = _align("center","center")
    mat_data = [
        ("Tubo PVC DN 200mm",              "m",  round(sum(r["extensao"] for r in rows),1),         CFG_OBRA["custo_tubo_200_m"]),
        ("Areia fina lavada (lastro)",      "m³", round(sum(r["lastro"]   for r in rows),2),         85.0),
        ("Areia fina lavada (envoltório)",  "m³", round(sum(r["envoltorio"] for r in rows),2),       85.0),
        ("Brita n°1 (dreno)",              "m³", round(sum(r["brita"]    for r in rows),2),         120.0),
        ("Concreto fck=20MPa (PVs)",       "m³", round(sum(r["concPV"]   for r in rows),2),         418.0),
        ("CBUQ usinado",                   "m³", round(sum(r["cbuq"]     for r in rows),2),         380.0),
        ("Base granular BGS",              "m³", round(sum(r["bgs"]      for r in rows)*0.15,2),    95.0),
        ("Anel PV pré-moldado",            "un", len(rows)*4,                                       350.0),
        ("Tampa ferro fundido",            "un", len(rows),                                         420.0),
    ]
    for col, h in enumerate(["Material","Un.","Qtd.","Custo Unit.","Total S/BDI","Total C/BDI"], 1):
        cell = ws8.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO); cell.fill = _fill(AZUL_MED)
    bdi_f = 1 + CFG_OBRA["bdi_percentual"]/100
    for i, (mat, un, qtd, cu) in enumerate(mat_data):
        dr = 3 + i
        sub = qtd * cu
        for col, val in enumerate([mat, un, qtd, cu, round(sub,2), round(sub*bdi_f,2)], 1):
            cell = ws8.cell(row=dr, column=col, value=val)
            cell.font = _font(size=9); cell.border = _border("hair")
            if col in [4,5,6]: cell.number_format = "R$ #,##0.00"
            if i%2==0: cell.fill = _fill("EEF2FF")
            else:      cell.fill = _fill(CIZA)

    # ── ABA 9 OS ──────────────────────────────────────────────────────────────
    ws9 = wb.create_sheet("ORDENS_SERVICO")
    ws9.sheet_view.showGridLines = False
    ws9.merge_cells("A1:J1")
    ws9["A1"] = "ORDENS DE SERVIÇO — PV a PV"
    ws9["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws9["A1"].fill = _fill(AZUL); ws9["A1"].alignment = _align("center","center")
    for col, h in enumerate(["OS","Montante","Jusante","Rua","DN","Ext.","Prof.Méd","Vol.Esc.","Custo BDI","Status"], 1):
        cell = ws9.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO); cell.fill = _fill(AZUL)
        cell.alignment = _align("center","center")
    for i, r in enumerate(rows):
        dr = 3 + i
        vals = [f"OS-{i+1:03d}", r.get("montante",""), r.get("jusante",""),
                r.get("nomeRua",""), r.get("dn",200), r["extensao"], r["profMed"],
                r["escavacao"], r["custoBDI"], "Planejado"]
        for col, val in enumerate(vals, 1):
            cell = ws9.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8); cell.border = _border("hair")
            if col == 9: cell.number_format = "R$ #,##0.00"
            if i%2==0: cell.fill = _fill("EEF2FF")
            else:      cell.fill = _fill(CIZA)
        ws9.row_dimensions[dr].height = 13

    # ── ABA 10 LOG ────────────────────────────────────────────────────────────
    ws10 = wb.create_sheet("LOG")
    ws10.sheet_view.showGridLines = False
    ws10.merge_cells("A1:A1")
    ws10["A1"] = f"LOG — ConstruData v16 — {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}"
    ws10["A1"].font = _font(bold=True, size=11, color=BRANCO); ws10["A1"].fill = _fill(AZUL)
    with _lock:
        for i, lg in enumerate(_mensagens[-200:]):
            row_n = 2 + i
            ws10.cell(row=row_n, column=1,
                      value=f"[{lg['nivel']}] [{lg['ts']}] {lg['msg']}")
            ws10.cell(row=row_n, column=1).font = Font(
                size=8, name="Courier New",
                color=(VERMELHO if lg["nivel"]=="ERROR" else
                       LARANJA  if lg["nivel"]=="WARN"  else "000000"))
    ws10.column_dimensions["A"].width = 120

    # Ajuste geral de colunas
    for ws_ref in [ws, ws2, ws3, ws4, ws5, ws6, ws7, ws8, ws9, ws10]:
        for col in range(1, 35):
            letra = get_column_letter(col)
            if ws_ref.column_dimensions[letra].width < 4:
                ws_ref.column_dimensions[letra].width = 11

    caminho = str(OUTPUT_DIR / f"ConstruData_v15_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx")
    wb.save(caminho)
    log(f"Excel salvo → {caminho} (10 abas)")
    return caminho

# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 9 — SCRIPTS AutoLISP (sistema_sabesp_v5.py gerar_scripts_lisp)
# ══════════════════════════════════════════════════════════════════════════════

LISP_EXTRAIR = r""";;; extrair_prosaneamento_v5.lsp — ConstruData v16
;;; Extrai dados XDATA PH_DATTUB/PH_DATIDN para CSV
;;; [CORR] psa_atr sem namespace (: proibido em AutoLISP)
;;; [CORR] (if (listp pts)) antes de car/cdr
(defun psa_atr (ent attr / val)
  (setq val (vl-catch-all-apply 'cdr (list (assoc attr (entget ent)))))
  (if (vl-catch-all-error-p val) "" (if val val ""))
)
(defun psa_str (s)
  (if (= (type s) 'STR) s (if s (rtos s 2 4) "0"))
)
(defun c:EXTRAI_REDE ( / ss ent i arq caminho pts)
  (vl-load-com)
  (setq caminho (getstring T "\nCSV de saída (ex: C:/TEMP/rede.csv): "))
  (if (= caminho "") (setq caminho "C:/PROJETOS/rede_extraida.csv"))
  (setq arq (open caminho "w"))
  (if (null arq) (progn (alert "Erro ao criar arquivo!") (exit)))
  (write-line "Montante;Jusante;Extensao_m;DN_mm;Declividade;CT_Mont;CT_Jus;GI_Mont;GI_Jus;Prof_M;Prof_J;X;Y" arq)
  (setq ss (ssget "X" '((0 . "INSERT"))) i 0)
  (if ss
    (while (< i (sslength ss))
      (setq ent (ssname ss i) i (1+ i))
      (vl-catch-all-apply '(lambda ()
        (setq pts (mapcar 'cdr (vl-remove-if-not '(lambda (x)(= (car x) 10)) (entget ent))))
        (if (listp pts)
          (progn
            (setq linha (strcat
              (psa_str (psa_atr ent 2)) ";"  (psa_str (psa_atr ent 4)) ";"
              (psa_str (psa_atr ent 41)) ";" (psa_str (psa_atr ent 40)) ";"
              (psa_str (psa_atr ent 38)) ";" (psa_str (psa_atr ent 1)) ";"
              (psa_str (psa_atr ent 3)) ";"  (psa_str (psa_atr ent 50)) ";"
              (psa_str (psa_atr ent 51)) ";" (psa_str (psa_atr ent 48)) ";"
              (psa_str (psa_atr ent 49)) ";"
              (if pts (rtos (caar pts) 2 4) "0") ";"
              (if pts (rtos (cadar pts) 2 4) "0")))
            (write-line linha arq)
          )
        )
      ) nil)
    )
  )
  (close arq)
  (alert (strcat "Exportação OK!\nArquivo: " caminho))
  (princ)
)
(princ "\n[ConstruData v16] EXTRAI_REDE carregado.")
"""

GMS_TEMPLATE = """// ConstruData v16 — Global Mapper Script
// Projeto: {projeto}
// Gerado:  {data}
SET_PROJ EPSG:31983
IMPORT FILENAME="{csv_pvs}" TYPE=ASCII LABEL_FIELD="PV_ID" COORD_FIELD_X="X" COORD_FIELD_Y="Y"
IMPORT FILENAME="{csv_trechos}" TYPE=ASCII
SHOW_MESSAGE MSG="ConstruData v16 — dados importados!"
"""

# ══════════════════════════════════════════════════════════════════════════════
# ROTAS DA API
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/api/hello")
def api_hello():
    return jsonify({"status":"ok","versao":"ConstruData v16","endpoints":[
        "/api/calcular_os","/api/processar_dxf","/api/gerar_excel","/api/hidraulica",
        "/api/quantitativos","/api/cronograma","/api/validar","/api/trechos",
        "/api/upload","/api/logs","/api/sinapi","/api/bdi",
        "/api/exportar_lisp","/api/exportar_gms",
        "/api/v5/upload_dxf","/api/v5/processar","/api/v5/nucleos"
    ]})

@app.route("/api/calcular_os", methods=["POST"])
def api_calcular_os():
    """Calcula OS SANEPAR completa — port do engine.ts calcOSE()"""
    try:
        data = request.get_json()
        result = calc_ose(data)
        return jsonify({"ok": True, "result": result})
    except Exception as e:
        log(f"calcular_os: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/processar_dxf", methods=["POST"])
def api_processar_dxf():
    """Parser DXF ProSaneamento XDATA PH_DATTUB/PH_DATIDN"""
    try:
        if "file" in request.files:
            f = request.files["file"]
            content = f.read().decode("latin-1", errors="replace")
        else:
            content = request.get_json().get("content", "")
        result = parse_dxf_prosaneamento(content)
        return jsonify({"ok": True, **result})
    except Exception as e:
        log(f"processar_dxf: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/gerar_excel", methods=["POST"])
def api_gerar_excel():
    """Gera Excel 10 abas com todos os quantitativos e cronograma"""
    try:
        data = request.get_json()
        trechos = data.get("trechos", [])
        cfg_in  = data.get("cfg", {})
        if not trechos:
            return jsonify({"ok": False, "erro": "Sem trechos"}), 400
        path = gerar_excel(trechos, cfg_in)
        return send_file(path, as_attachment=True,
                         download_name=Path(path).name,
                         mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    except Exception as e:
        log(f"gerar_excel: {e}\n{traceback.format_exc()}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500

@app.route("/api/hidraulica", methods=["POST"])
def api_hidraulica():
    """Manning + lâmina parcial + tensão trativa — ABNT NBR 9649"""
    try:
        d = request.get_json()
        dn_m    = float(d.get("dn", 200)) / 1000
        decl_mm = float(d.get("declividade", 5))
        n       = float(d.get("n", 0.013))
        q_ls    = float(d.get("q", 0))
        result  = hydro(dn_m, decl_mm, n, q_ls)
        result["ok_vel"] = result["vel"] >= 0.6 or result["vel"] == 0
        result["ok_tau"] = result["tt"]  >= 1.0 or result["tt"]  == 0
        return jsonify({"ok": True, **result})
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/quantitativos", methods=["POST"])
def api_quantitativos():
    """Quantitativos completos de um ou múltiplos trechos"""
    try:
        d = request.get_json()
        trechos = d.get("trechos") or [d]
        cfg_in  = d.get("cfg", {})
        results = [calc_quant_trecho(t, {**CFG_OBRA, **cfg_in}) for t in trechos]
        return jsonify({"ok": True, "results": results})
    except Exception as e:
        log(f"quantitativos: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/cronograma", methods=["POST"])
def api_cronograma():
    """Cronograma sequencial com dias úteis"""
    try:
        d = request.get_json()
        trechos = d.get("trechos", [])
        cfg_in  = d.get("cfg", {})
        result  = calc_cronograma(trechos, {**CFG_OBRA, **cfg_in})
        return jsonify({"ok": True, **result})
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/validar", methods=["POST"])
def api_validar():
    """Validações ABNT NBR 9649 + engenharia por trecho"""
    try:
        d = request.get_json()
        trechos = d.get("trechos") or [d]
        resultados = []
        for t in trechos:
            erros   = []
            avisos  = []
            ext     = float(t.get("extensao", 0))
            prof    = float(t.get("profundidade", 0))
            dn      = float(t.get("dn", 200))
            decl    = float(t.get("declividade", 0))
            if ext <= 0:              erros.append("Extensão inválida")
            if ext > 0 and ext < 5:   avisos.append(f"Extensão {ext}m muito curta (< 5m)")
            if ext > 200:             avisos.append(f"Extensão {ext}m muito longa (> 200m)")
            if prof < 0.6:            avisos.append(f"Prof. {prof}m abaixo do mínimo (0.60m NBR 9649)")
            if prof > 6.0:            avisos.append(f"Prof. {prof}m muito alta — escoramento especial (> 6m)")
            if 0 < decl < 0.005:      avisos.append(f"Declividade {decl:.4f} < 0.005 m/m (ABNT)")
            if decl > 0.10:           avisos.append(f"Declividade {decl:.4f} > 0.10 m/m — erosão")
            if dn not in [75,100,150,200,250,300,400,500,600]:
                avisos.append(f"DN {dn}mm não é nominal padrão")
            resultados.append({
                "montante": t.get("montante",""), "jusante": t.get("jusante",""),
                "erros": erros, "avisos": avisos, "ok": not erros
            })
        n_erros = sum(1 for r in resultados if not r["ok"])
        return jsonify({"ok": True, "resultados": resultados,
                        "nErros": n_erros, "nAvisos": sum(len(r["avisos"]) for r in resultados)})
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/trechos", methods=["GET","POST","PUT","DELETE"])
def api_trechos():
    """CRUD simples de trechos em JSON (sincroniza com localStorage do v14)"""
    arq = OUTPUT_DIR / "trechos_projeto.json"
    if request.method == "GET":
        if arq.exists():
            return jsonify(json.loads(arq.read_text("utf-8")))
        return jsonify([])
    if request.method == "POST":
        trechos = request.get_json()
        arq.write_text(json.dumps(trechos, ensure_ascii=False, indent=2), "utf-8")
        log(f"Trechos salvos: {len(trechos)}")
        return jsonify({"ok": True, "n": len(trechos)})
    if request.method == "DELETE":
        arq.write_text("[]", "utf-8")
        return jsonify({"ok": True})
    return jsonify({"ok": False, "erro": "Método não suportado"}), 405

@app.route("/api/upload", methods=["POST"])
def api_upload():
    """Upload DXF/CSV/XLSX — processa e retorna trechos"""
    if "file" not in request.files:
        return jsonify({"ok": False, "erro": "Sem arquivo"}), 400
    f    = request.files["file"]
    ext  = Path(f.filename).suffix.lower()
    dest = UPLOAD_DIR / f.filename
    f.save(str(dest))
    log(f"Upload: {f.filename} ({dest.stat().st_size//1024}KB)")

    try:
        if ext in (".dxf",):
            content = dest.read_text(encoding="latin-1", errors="replace")
            result  = parse_dxf_prosaneamento(content)
            return jsonify({"ok": True, "fonte": "DXF", **result})

        elif ext in (".csv",):
            df = pd.read_csv(dest, sep=None, engine="python", encoding="utf-8-sig",
                             on_bad_lines="skip")
            df.columns = [c.strip().lower().replace(" ","_") for c in df.columns]
            raw = df.to_dict("records")
            trechos = [normalizar_trecho(r) for r in raw if normalizar_trecho(r)["extensao"] > 0]
            return jsonify({"ok": True, "fonte": "CSV", "trechos": trechos, "tubos": len(trechos)})

        elif ext in (".xlsx", ".xls"):
            xl = pd.read_excel(dest, sheet_name=0, header=None)
            # tentar detectar header
            for r_idx in range(min(10, len(xl))):
                row = xl.iloc[r_idx]
                if any(str(v).lower() in ["montante","pv_mont","os_id"] for v in row):
                    df = pd.read_excel(dest, sheet_name=0, header=r_idx, engine="openpyxl")
                    df.columns = [str(c).strip() for c in df.columns]
                    raw = df.to_dict("records")
                    trechos = [normalizar_trecho(r) for r in raw if normalizar_trecho(r)["extensao"] > 0]
                    return jsonify({"ok": True, "fonte": "XLSX", "trechos": trechos, "tubos": len(trechos)})
            return jsonify({"ok": False, "erro": "Header não encontrado no XLSX"}), 400
        else:
            return jsonify({"ok": False, "erro": f"Extensão {ext} não suportada"}), 400

    except Exception as e:
        log(f"upload: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500

@app.route("/api/logs")
def api_logs():
    """Stream de logs para o frontend"""
    with _lock:
        return jsonify({"logs": _mensagens[-100:]})

@app.route("/api/sinapi")
def api_sinapi():
    """Tabela SINAPI SP 2025"""
    q = request.args.get("q", "").lower()
    data = SINAPI_BASE
    if q:
        data = [s for s in data if q in s["descricao"].lower() or q in s["codigo"]]
    return jsonify(data)

@app.route("/api/bdi", methods=["POST"])
def api_bdi():
    """Cálculo BDI fórmula TCU Acórdão 2622/2013"""
    try:
        d   = request.get_json()
        ac  = float(d.get("ac",  8.0))   # administração central
        sg  = float(d.get("sg",  0.7))   # seguro/garantias
        ri  = float(d.get("ri",  2.0))   # risco
        df_ = float(d.get("df",  1.5))   # despesas financeiras
        l   = float(d.get("l",  10.0))   # lucro
        t   = float(d.get("t",   3.5))   # tributos
        bdi = ((1 + (ac+sg+ri+df_)/100) * (1 + l/100) / (1 - t/100) - 1) * 100
        status = "✓ dentro" if 22 <= bdi <= 32 else "⚠ fora"
        return jsonify({"ok": True, "bdi": round(bdi,2), "status": status,
                        "faixa_tcu": "22% – 32%", "formula": "((1+(AC+SG+RI+DF)/100)*(1+L/100)/(1-T/100)-1)*100"})
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400

@app.route("/api/exportar_lisp")
def api_exportar_lisp():
    """Exporta scripts AutoLISP v5 corrigidos"""
    p = OUTPUT_DIR / "extrair_prosaneamento_v5.lsp"
    p.write_text(LISP_EXTRAIR, encoding="utf-8")
    log(f"LISP exportado → {p}")
    return send_file(str(p), as_attachment=True,
                     download_name="extrair_prosaneamento_v5.lsp",
                     mimetype="text/plain")

@app.route("/api/exportar_gms")
def api_exportar_gms():
    """Exporta script Global Mapper"""
    conteudo = GMS_TEMPLATE.format(
        projeto="ConstruData v16 — NeryFelipe",
        data=datetime.datetime.now().strftime("%d/%m/%Y %H:%M"),
        csv_pvs=str(OUTPUT_DIR/"pvs_projeto.csv").replace("\\","/"),
        csv_trechos=str(OUTPUT_DIR/"trechos_projeto.csv").replace("\\","/"),
    )
    p = OUTPUT_DIR / "importar_rede_v5.gms"
    p.write_text(conteudo, encoding="utf-8")
    return send_file(str(p), as_attachment=True,
                     download_name="importar_rede_v5.gms",
                     mimetype="text/plain")

@app.route("/api/exportar_csv", methods=["POST"])
def api_exportar_csv():
    """Exporta trechos como CSV"""
    try:
        trechos = request.get_json()
        if not trechos:
            return jsonify({"ok": False, "erro": "Sem dados"}), 400
        buf = io.StringIO()
        if trechos:
            w = csv.DictWriter(buf, fieldnames=list(trechos[0].keys()), delimiter=";")
            w.writeheader(); w.writerows(trechos)
        p = OUTPUT_DIR / "trechos_export.csv"
        p.write_text(buf.getvalue(), encoding="utf-8-sig")
        return send_file(str(p), as_attachment=True,
                         download_name="trechos_ConstruData_v15.csv",
                         mimetype="text/csv")
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 500

@app.route("/api/config", methods=["GET","POST"])
def api_config():
    """Lê/salva configuração global da obra"""
    arq = OUTPUT_DIR / "config_obra.json"
    if request.method == "GET":
        if arq.exists():
            return jsonify(json.loads(arq.read_text("utf-8")))
        return jsonify(CFG_OBRA)
    else:
        novo = {**CFG_OBRA, **request.get_json()}
        arq.write_text(json.dumps(novo, ensure_ascii=False, indent=2), "utf-8")
        CFG_OBRA.update(novo)
        log("Config da obra salva")
        return jsonify({"ok": True})

# ══════════════════════════════════════════════════════════════════════════════
# NOVA NS v5 — ENDPOINTS DE INTEGRACAO
# ══════════════════════════════════════════════════════════════════════════════

def _mapear_trecho_v5_para_frontend(t):
    """Converte nomes de campos do v5 para o frontend React."""
    return {
        "id": f"{t.get('pv_ini','?')}__{t.get('pv_fim','?')}",
        "pvInicio": t.get("pv_ini", ""),
        "pvFim": t.get("pv_fim", ""),
        "comprimento_m": t.get("ext_m", 0),
        "dn_mm": t.get("dn_mm"),
        "material": t.get("material", "PVC"),
        "decliv_m_m": t.get("decl_mm"),
        "decliv_pct": t.get("decl_pct"),
        "rua": t.get("rua", ""),
        "ct_ini": t.get("ct_ini"),
        "ct_fim": t.get("ct_fim"),
        "cf_ini": t.get("cf_ini"),
        "cf_fim": t.get("cf_fim"),
        "prof_ini": t.get("prof_ini"),
        "prof_fim": t.get("prof_fim"),
        "vel_ms": t.get("vel_ms"),
        "vazao_ls": t.get("vazao_ls"),
        "tau_pa": t.get("tau_pa"),
        "status_hid": t.get("status_hid", ""),
        "custo_total": t.get("custo_total"),
        "layer": t.get("layer", ""),
        "is_agua": t.get("is_agua", False),
    }

def _mapear_pv_v5_para_frontend(nome, pv):
    """Converte PV do v5 para o frontend."""
    return {
        "id": nome,
        "x": pv.get("x"),
        "y": pv.get("y"),
        "ct": pv.get("ct"),
        "cf": pv.get("cf"),
        "prof": pv.get("prof"),
        "tipo": pv.get("tipo", "PV"),
        "sintetico": pv.get("sintetico", False),
    }


@app.route("/api/v5/upload_dxf", methods=["POST"])
def api_v5_upload_dxf():
    """Upload DXF e processa com NOVA NS v5 (ezdxf + XDATA + snap adaptativo)."""
    if not _V5_OK:
        return jsonify({"ok": False, "erro": "NOVA NS v5 nao disponivel"}), 503
    if "file" not in request.files:
        return jsonify({"ok": False, "erro": "Sem arquivo"}), 400

    f = request.files["file"]
    # UUID no nome para evitar colisão
    safe_name = f"{uuid.uuid4().hex[:8]}_{f.filename}"
    dest = UPLOAD_DIR / safe_name
    f.save(str(dest))
    log(f"v5 Upload: {f.filename} -> {safe_name} ({dest.stat().st_size // 1024}KB)")

    try:
        pvs, trechos, ruas, meta = v5.ler_dxf(str(dest))
        trechos = v5.enriquecer_trechos(trechos, pvs)

        # Mapear para formato frontend
        trechos_fe = [_mapear_trecho_v5_para_frontend(t) for t in trechos]
        pvs_fe = [_mapear_pv_v5_para_frontend(n, p) for n, p in pvs.items()]

        # Guardar para processamento posterior
        upload_id = uuid.uuid4().hex[:12]
        JOBS[f"upload_{upload_id}"] = {
            "dxf_path": str(dest),
            "pvs": pvs,
            "trechos": trechos,
            "meta": meta,
        }

        return jsonify({
            "ok": True,
            "upload_id": upload_id,
            "fonte": "DXF_V5",
            "pvs": pvs_fe,
            "trechos": trechos_fe,
            "meta": {
                "n_pvs": len(pvs),
                "n_pvs_reais": sum(1 for p in pvs.values() if not p.get("sintetico")),
                "n_trechos": len(trechos),
                "tipo": "agua" if any(t.get("is_agua") for t in trechos) else "esgoto",
                "layers_tubo": meta.get("layers_tubo", []),
            },
            "ruas": len(ruas),
        })
    except Exception as e:
        log(f"v5 upload_dxf: {e}", "ERROR")
        traceback.print_exc()
        return jsonify({"ok": False, "erro": str(e)}), 500


@app.route("/api/v5/processar", methods=["POST"])
def api_v5_processar():
    """Inicia geracao completa de NS (PDF, Excel, HTML, IFC) em background."""
    if not _V5_OK:
        return jsonify({"ok": False, "erro": "NOVA NS v5 nao disponivel"}), 503

    data = request.get_json() or {}
    upload_id = data.get("upload_id")
    nucleo = data.get("nucleo", "Nucleo")
    max_ns = data.get("max_ns")

    upload_key = f"upload_{upload_id}"
    if upload_key not in JOBS:
        return jsonify({"ok": False, "erro": "upload_id nao encontrado"}), 404

    dxf_path = JOBS[upload_key]["dxf_path"]
    job_id = uuid.uuid4().hex[:12]
    pasta_saida = OUTPUT_DIR / f"job_{job_id}"
    pasta_saida.mkdir(parents=True, exist_ok=True)

    def _run():
        with _process_lock:  # matplotlib nao e thread-safe
            try:
                with _job_lock:
                    JOBS[job_id]["status"] = "processing"
                v5.processar(
                    dxf_path=dxf_path,
                    json_path=None,
                    pasta_saida=str(pasta_saida),
                    nucleo=nucleo,
                    gpkg_path=None,
                    cfg_extra={},
                    max_ns=max_ns,
                )
                with _job_lock:
                    JOBS[job_id]["status"] = "done"
                    JOBS[job_id]["pasta"] = str(pasta_saida)
                log(f"Job {job_id} concluido: {pasta_saida}")
            except Exception as e:
                with _job_lock:
                    JOBS[job_id]["status"] = "error"
                    JOBS[job_id]["erro"] = str(e)
                log(f"Job {job_id} erro: {e}", "ERROR")

    with _job_lock:
        JOBS[job_id] = {"status": "queued", "nucleo": nucleo, "pasta": str(pasta_saida)}
        # Cleanup jobs antigos
        if len(JOBS) > _MAX_JOBS:
            old_keys = [k for k, v in JOBS.items()
                        if v.get("status") in ("done", "error")][:len(JOBS) - _MAX_JOBS]
            for k in old_keys:
                del JOBS[k]

    t = threading.Thread(target=_run, daemon=True)
    t.start()

    return jsonify({"ok": True, "job_id": job_id, "status": "queued"})


@app.route("/api/v5/job/<job_id>")
def api_v5_job_status(job_id):
    """Consulta status de um job de processamento."""
    with _job_lock:
        job = JOBS.get(job_id)
    if not job:
        return jsonify({"ok": False, "erro": "Job nao encontrado"}), 404

    result = {"ok": True, "status": job["status"], "nucleo": job.get("nucleo", "")}
    if job["status"] == "done":
        pasta = Path(job["pasta"])
        # Listar arquivos gerados
        arquivos = []
        for f in pasta.rglob("*"):
            if f.is_file():
                rel = f.relative_to(pasta)
                arquivos.append({
                    "nome": f.name,
                    "caminho": str(rel),
                    "tipo": f.suffix.lower(),
                    "tamanho_kb": f.stat().st_size // 1024,
                })
        result["arquivos"] = arquivos
        result["total_arquivos"] = len(arquivos)
    elif job["status"] == "error":
        result["erro"] = job.get("erro", "Erro desconhecido")

    return jsonify(result)


@app.route("/api/v5/download/<job_id>/<path:filepath>")
def api_v5_download(job_id, filepath):
    """Download de arquivo gerado por um job."""
    with _job_lock:
        job = JOBS.get(job_id)
    if not job or job["status"] != "done":
        return jsonify({"ok": False, "erro": "Job nao encontrado ou nao concluido"}), 404

    full_path = Path(job["pasta"]) / filepath
    if not full_path.exists():
        return jsonify({"ok": False, "erro": f"Arquivo nao encontrado: {filepath}"}), 404

    return send_file(str(full_path), as_attachment=True, download_name=full_path.name)


@app.route("/api/v5/batch", methods=["POST"])
def api_v5_batch():
    """Processa todos os nucleos em batch."""
    if not _V5_OK:
        return jsonify({"ok": False, "erro": "NOVA NS v5 nao disponivel"}), 503

    data = request.get_json() or {}
    max_ns = data.get("max_ns", 3)

    job_id = uuid.uuid4().hex[:12]
    pasta_saida = OUTPUT_DIR / f"batch_{job_id}"
    pasta_saida.mkdir(parents=True, exist_ok=True)

    def _run():
        with _process_lock:
            try:
                with _job_lock:
                    JOBS[job_id]["status"] = "processing"
                v5.processar_batch_com_validacao(str(pasta_saida), max_ns)
                with _job_lock:
                    JOBS[job_id]["status"] = "done"
                    JOBS[job_id]["pasta"] = str(pasta_saida)
                log(f"Batch {job_id} concluido")
            except Exception as e:
                with _job_lock:
                    JOBS[job_id]["status"] = "error"
                    JOBS[job_id]["erro"] = str(e)
                log(f"Batch {job_id} erro: {e}", "ERROR")

    with _job_lock:
        JOBS[job_id] = {"status": "queued", "nucleo": "BATCH", "pasta": str(pasta_saida)}

    t = threading.Thread(target=_run, daemon=True)
    t.start()

    return jsonify({"ok": True, "job_id": job_id, "status": "queued"})


@app.route("/api/v5/nucleos")
def api_v5_nucleos():
    """Lista nucleos configurados no batch."""
    if not _V5_OK:
        return jsonify({"ok": False, "erro": "NOVA NS v5 nao disponivel"}), 503
    nucleos = []
    for n in v5.NUCLEOS_BATCH:
        nucleos.append({
            "nucleo": n["nucleo"],
            "dxf": n["dxf"],
            "dxf_existe": Path(n["dxf"]).exists(),
        })
    return jsonify({"ok": True, "nucleos": nucleos})


# ══════════════════════════════════════════════════════════════════════════════
# FRONTEND — Servir React build como SPA (catch-all)
# ══════════════════════════════════════════════════════════════════════════════

@app.route("/")
def serve_index():
    if _FRONTEND_DIST.exists():
        return send_file(str(_FRONTEND_DIST / "index.html"))
    return "<h1>ConstruData API</h1><p>Frontend nao encontrado. Rode npm run build.</p>"

@app.errorhandler(404)
def catch_all(e):
    # SPA: rotas do React que nao sao /api/* devem retornar index.html
    if not request.path.startswith("/api/"):
        idx = _FRONTEND_DIST / "index.html"
        if idx.exists():
            return send_file(str(idx))
    return jsonify({"ok": False, "erro": "Endpoint nao encontrado"}), 404


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# ══════════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print("""
╔══════════════════════════════════════════════════════════════════════╗
║   ConstruData v16 — Backend Python                                  ║
║   NeryFelipe · Engenharia Sanitária                                 ║
║                                                                      ║
║   Integra:                                                           ║
║     · nery/sistema_sabesp_v5.py  (Excel 10 abas, cronograma)       ║
║     · service-note-creator/engine.ts  (OSE SANEPAR, hidráulica)    ║
║     · main.py (Maestro HydroNetwork, DXF parser)                   ║
║     · ConstruData_v14.html  (frontend)                             ║
║                                                                      ║
║   http://localhost:5001/api/                                        ║
╚══════════════════════════════════════════════════════════════════════╝
""")
    log("ConstruData v16 Backend iniciando...")
    app.run(host="0.0.0.0", port=5001, debug=False, use_reloader=False)
