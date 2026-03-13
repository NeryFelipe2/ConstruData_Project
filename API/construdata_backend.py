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

import csv
import datetime
import io
import json
import logging
import math
import os
import platform
import re
import socket
import sys
import threading
import time
import traceback
import uuid
from copy import copy
from pathlib import Path
from typing import Any, Dict, List, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import openpyxl
import pandas as pd
from flask import Flask, Response, g, jsonify, request, send_file
from openpyxl.chart import BarChart, LineChart, PieChart, Reference
from openpyxl.styles import Alignment, Border, Font, GradientFill, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from werkzeug.exceptions import RequestEntityTooLarge

from construdata_storage import LOGS_DIR, OUTPUT_DIR, UPLOAD_DIR, migrate_legacy_storage

try:
    from hydronetwork.qesg_engine import dimension_sewer_network
    from hydronetwork.qwater_engine import dimension_water_network

    HYDRONETWORK_ENGINES_OK = True
    HYDRONETWORK_IMPORT_ERROR = ""
except Exception as exc:
    dimension_sewer_network = None
    dimension_water_network = None
    HYDRONETWORK_ENGINES_OK = False
    HYDRONETWORK_IMPORT_ERROR = str(exc)

try:
    from backend.cronograma_cpm import compute_cpm
except Exception:
    try:
        from cronograma_cpm import compute_cpm
    except Exception:
        compute_cpm = None

# ─── Configuração Flask ────────────────────────────────────────────────────────
app = Flask(__name__)
MAX_UPLOAD_MB = int(os.getenv("CONSTRUDATA_MAX_UPLOAD_MB", "250"))
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024

BASE_DIR = Path(__file__).parent
SERVICE_LOG_FILE = LOGS_DIR / "service_context.jsonl"
LPS_STATE_FILE = OUTPUT_DIR / "lps_state.json"
CONSTRUPLAN_FILE = PROJECT_ROOT / "construplan_base.html"

# ─── Logger global ─────────────────────────────────────────────────────────────
_mensagens: List[Dict] = []
_lock = threading.Lock()


def log(msg: str, nivel: str = "INFO"):
    print(f"[{nivel}] {msg}")
    with _lock:
        _mensagens.append(
            {
                "ts": datetime.datetime.now().strftime("%H:%M:%S"),
                "nivel": nivel,
                "msg": msg,
            }
        )
        if len(_mensagens) > 2000:
            _mensagens.pop(0)


_migrated_storage = migrate_legacy_storage()
if _migrated_storage:
    log(f"Storage consolidado: {len(_migrated_storage)} arquivo(s) sincronizados")


# ─── CORS manual (sem flask-cors) ──────────────────────────────────────────────
def _truncate_text(value: str, limit: int = 600) -> str:
    if len(value) <= limit:
        return value
    return f"{value[:limit]}... <trimmed {len(value) - limit} chars>"


def _summarize_value(value: Any, depth: int = 0) -> Any:
    if depth >= 3:
        return {
            "type": type(value).__name__,
            "preview": _truncate_text(str(value), 200),
        }

    if value is None or isinstance(value, (bool, int, float)):
        return value

    if isinstance(value, str):
        return _truncate_text(value)

    if isinstance(value, dict):
        items = list(value.items())
        summarized = {str(k): _summarize_value(v, depth + 1) for k, v in items[:25]}
        if len(items) > 25:
            summarized["__truncated_items__"] = len(items) - 25
        return summarized

    if isinstance(value, (list, tuple, set)):
        seq = list(value)
        summarized = [_summarize_value(item, depth + 1) for item in seq[:25]]
        if len(seq) > 25:
            summarized.append({"__truncated_items__": len(seq) - 25})
        return summarized

    return {"type": type(value).__name__, "preview": _truncate_text(str(value), 200)}


def _platform_context() -> Dict[str, Any]:
    return {
        "version": "ConstruData v16",
        "python_version": sys.version,
        "python_executable": sys.executable,
        "platform": platform.platform(),
        "hostname": socket.gethostname(),
        "pid": os.getpid(),
        "cwd": os.getcwd(),
        "base_dir": str(BASE_DIR),
        "upload_dir": str(UPLOAD_DIR),
        "output_dir": str(OUTPUT_DIR),
        "logs_dir": str(LOGS_DIR),
        "max_content_length": app.config.get("MAX_CONTENT_LENGTH"),
    }


def _request_context() -> Dict[str, Any]:
    try:
        json_payload = request.get_json(silent=True)
    except Exception:
        json_payload = None

    files = []
    for key, storage in request.files.items():
        files.append(
            {
                "field": key,
                "filename": storage.filename,
                "content_type": storage.content_type,
                "content_length": storage.content_length,
            }
        )

    return {
        "request_id": getattr(g, "request_id", None),
        "method": request.method,
        "path": request.path,
        "endpoint": request.endpoint,
        "remote_addr": request.headers.get("X-Forwarded-For", request.remote_addr),
        "user_agent": request.headers.get("User-Agent"),
        "content_type": request.content_type,
        "content_length": request.content_length,
        "query_params": _summarize_value(request.args.to_dict(flat=False)),
        "json": _summarize_value(json_payload),
        "form": _summarize_value(request.form.to_dict(flat=False)),
        "files": files,
    }


def _response_context(response: Response) -> Dict[str, Any]:
    content_type = response.content_type or response.mimetype
    body_preview = None
    if not response.is_streamed and response.mimetype in {
        "application/json",
        "text/plain",
        "text/html",
    }:
        try:
            body_preview = _truncate_text(response.get_data(as_text=True))
        except Exception:
            body_preview = "<unavailable>"

    return {
        "status_code": response.status_code,
        "content_type": content_type,
        "content_length": response.calculate_content_length(),
        "is_streamed": response.is_streamed,
        "body_preview": body_preview,
    }


def _write_service_context_log(response: Response):
    started_at = getattr(g, "request_started_at", None)
    duration_ms = (
        round((time.perf_counter() - started_at) * 1000, 2) if started_at else None
    )
    entry = {
        "ts": datetime.datetime.now().isoformat(),
        "service": request.path,
        "context": {
            "platform": _platform_context(),
            "request": _request_context(),
            "response": _response_context(response),
            "duration_ms": duration_ms,
        },
    }
    with _lock:
        with SERVICE_LOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry, ensure_ascii=False) + "\n")


@app.before_request
def start_request_context_log():
    g.request_id = uuid.uuid4().hex
    g.request_started_at = time.perf_counter()


@app.after_request
def add_cors(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type,Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,OPTIONS"
    try:
        _write_service_context_log(response)
    except Exception as exc:
        log(f"service_context_log: {exc}", "ERROR")
    return response


@app.errorhandler(RequestEntityTooLarge)
def handle_request_entity_too_large(_exc):
    max_bytes = int(app.config.get("MAX_CONTENT_LENGTH") or 0)
    max_mb = round(max_bytes / (1024 * 1024), 1) if max_bytes else 0
    log(f"upload rejeitado: arquivo excede limite de {max_mb}MB", "WARN")
    return (
        jsonify(
            {
                "ok": False,
                "erro": f"Arquivo excede o limite de {max_mb}MB",
                "code": "UPLOAD_TOO_LARGE",
                "max_mb": max_mb,
            }
        ),
        413,
    )


@app.route("/<path:path>", methods=["OPTIONS"])
@app.route("/", methods=["OPTIONS"])
def preflight(path=""):
    return "", 204


# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 1 — TABELAS FÍSICAS (portadas do engine.ts)
# ══════════════════════════════════════════════════════════════════════════════

DIE_TABLE = {
    "PVC": {
        75: 0.085,
        100: 0.110,
        150: 0.160,
        200: 0.200,
        250: 0.250,
        300: 0.315,
        400: 0.400,
        500: 0.500,
        600: 0.630,
    },
    "PEAD": {
        75: 0.090,
        100: 0.110,
        150: 0.160,
        200: 0.225,
        250: 0.280,
        300: 0.335,
        400: 0.450,
        500: 0.560,
    },
    "CONCRETO": {
        200: 0.260,
        250: 0.310,
        300: 0.370,
        400: 0.480,
        500: 0.590,
        600: 0.700,
        800: 0.920,
    },
    "CERAMICA": {100: 0.120, 150: 0.170, 200: 0.230},
}
MANNING_N = {"PVC": 0.013, "PEAD": 0.011, "CONCRETO": 0.015, "CERAMICA": 0.014}

# SINAPI SP Jan/2025 — extraído do v14
SINAPI_BASE = [
    {
        "codigo": "74125/003",
        "descricao": "Tubo PVC rígido esgoto DN 200mm",
        "unidade": "m",
        "preco_ref": 64.89,
        "faixa": "0-1m",
    },
    {
        "codigo": "74100/001",
        "descricao": "Escavação vala prof 0-1,5m mec",
        "unidade": "m³",
        "preco_ref": 8.12,
        "faixa": "0-1m",
    },
    {
        "codigo": "74090/002",
        "descricao": "Reaterro compactado manual",
        "unidade": "m³",
        "preco_ref": 14.37,
        "faixa": "—",
    },
    {
        "codigo": "74091/001",
        "descricao": "Areia fina lavada (lastro/envolt.)",
        "unidade": "m³",
        "preco_ref": 118.40,
        "faixa": "—",
    },
    {
        "codigo": "73965/002",
        "descricao": "Poço de visita PV-1200 moldado",
        "unidade": "un",
        "preco_ref": 2840.00,
        "faixa": "—",
    },
    {
        "codigo": "74125/001",
        "descricao": "Tubo PVC rígido esgoto DN 150mm",
        "unidade": "m",
        "preco_ref": 43.20,
        "faixa": "0-1m",
    },
    {
        "codigo": "74125/005",
        "descricao": "Tubo PVC rígido esgoto DN 300mm",
        "unidade": "m",
        "preco_ref": 128.50,
        "faixa": "—",
    },
    {
        "codigo": "74101/003",
        "descricao": "Escavação vala prof 1,5-3m mec",
        "unidade": "m³",
        "preco_ref": 12.86,
        "faixa": "1-2m",
    },
    {
        "codigo": "97645/001",
        "descricao": "CBUQ faixa C camada rolamento",
        "unidade": "m²",
        "preco_ref": 38.74,
        "faixa": "—",
    },
    {
        "codigo": "94494",
        "descricao": "Calçada conc simples e=6cm",
        "unidade": "m²",
        "preco_ref": 42.18,
        "faixa": "—",
    },
    {
        "codigo": "97646/002",
        "descricao": "Base granular BGS e=15cm",
        "unidade": "m²",
        "preco_ref": 21.34,
        "faixa": "—",
    },
    {
        "codigo": "74150/001",
        "descricao": "Brita graduada n°1 dreno",
        "unidade": "m³",
        "preco_ref": 132.60,
        "faixa": "—",
    },
    {
        "codigo": "97300/001",
        "descricao": "Escav. mec. vala prof 3-4m",
        "unidade": "m³",
        "preco_ref": 18.94,
        "faixa": "2-3m",
    },
    {
        "codigo": "74200/002",
        "descricao": "Concreto fck=20MPa para PV",
        "unidade": "m³",
        "preco_ref": 418.00,
        "faixa": "—",
    },
    {
        "codigo": "97648/001",
        "descricao": "Tubo PVC DN 250mm esgoto",
        "unidade": "m",
        "preco_ref": 95.40,
        "faixa": "—",
    },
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
    if dn <= dns[0]:
        return tb[dns[0]]
    if dn >= dns[-1]:
        return tb[dns[-1]]
    for i in range(len(dns) - 1):
        if dns[i] <= dn <= dns[i + 1]:
            t = (dn - dns[i]) / (dns[i + 1] - dns[i])
            return tb[dns[i]] + t * (tb[dns[i + 1]] - tb[dns[i]])
    return dn / 1000 + 0.04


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
                try:
                    return float(t[k])
                except:
                    pass
        return default

    def sv(keys, default=""):
        for k in keys:
            if k in t and t[k] not in (None, ""):
                return str(t[k]).strip()
        return default

    ext = fv(
        ["extensao", "Extensao", "extensão", "Extensão", "length", "comprimento"], 0
    )
    dn = fv(["dn", "DN", "diametro", "Diametro", "Diâmetro", "diameter"], 200)
    mat = sv(["material", "Material", "mat", "Mat"], "PVC")

    # Cotas terreno
    ctm = fv(
        [
            "cotaTerrenoMontante",
            "cota_terreno_montante",
            "Cota_Ter_Montante",
            "cota_ct_mont",
            "ct_montante",
            "CTm",
            "ctm",
        ],
        0,
    )
    ctj = fv(
        [
            "cotaTerrenoJusante",
            "cota_terreno_jusante",
            "Cota_Ter_Jusante",
            "cota_ct_jus",
            "ct_jusante",
            "CTj",
            "ctj",
        ],
        0,
    )
    # Cotas fundo (geratriz inferior)
    gim = fv(
        [
            "cotaFundoMontante",
            "cota_fundo_montante",
            "Cota_Col_Montante",
            "cota_gi_mont",
            "gi_montante",
            "GIm",
            "gim",
            "cota_soleira_mont",
            "soleira_mont",
        ],
        0,
    )
    gij = fv(
        [
            "cotaFundoJusante",
            "cota_fundo_jusante",
            "Cota_Col_Jusante",
            "cota_gi_jus",
            "gi_jusante",
            "GIj",
            "gij",
            "cota_soleira_jus",
            "soleira_jus",
        ],
        0,
    )

    # Profundidade
    profm = fv(
        [
            "profundidade",
            "prof_montante",
            "Prof_Montante",
            "profMont",
            "profundidade_montante",
        ],
        0,
    )
    if profm == 0 and ctm > 0 and gim > 0:
        die_val = get_die(int(dn), mat)
        profm = ctm - gim - die_val
        if profm < 0:
            profm = ctm - gim if ctm > gim else 1.5

    # Declividade (m/m)
    decl = fv(["declividade", "Declividade", "decl", "slope", "i_mm"], 0)
    if decl == 0 and ext > 0 and gim > 0 and gij > 0:
        decl = (gim - gij) / ext
    if decl > 1:  # estava em m/m × 1000 (‰)
        decl = decl / 1000

    return {
        **t,
        "extensao": max(0, ext),
        "dn": dn if dn > 2 else dn * 1000,  # garante mm
        "material": mat,
        "cotaTerrenoMontante": ctm,
        "cotaTerrenoJusante": ctj,
        "cotaFundoMontante": gim,
        "cotaFundoJusante": gij,
        "profundidade": max(0, profm),
        "declividade": abs(decl),
        "montante": sv(
            ["montante", "Montante", "pv_mont", "pvmontante", "from"], "PV-?"
        ),
        "jusante": sv(["jusante", "Jusante", "pv_jus", "pvjusante", "to"], "PV-?"),
        "nomeRua": sv(["nomeRua", "nome_rua", "rua", "Rua", "street"], ""),
        "bacia": sv(["bacia", "Bacia", "basin"], ""),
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
        return {"vel": 0, "yd": 0, "tt": 0, "qP": 0}
    A = math.pi * D * D / 4
    P = math.pi * D
    Rh = A / P
    qP = (1 / n) * A * (Rh ** (2 / 3)) * (I**0.5)
    if Q <= 0:
        return {
            "vel": 0,
            "yd": 0,
            "tt": round(9810 * Rh * I, 3),
            "qP": round(qP * 1000, 3),
        }
    lo, hi = 0.001, 0.999
    for _ in range(80):
        mid = (lo + hi) / 2
        th = 2 * math.acos(max(-1, min(1, 1 - 2 * mid)))
        a = D * D / 4 * (th - math.sin(th)) / 2
        p = D * th / 2
        if p <= 0:
            lo = mid
            continue
        rh = a / p
        qc = (1 / n) * a * (rh ** (2 / 3)) * (I**0.5)
        if qc < Q:
            lo = mid
        else:
            hi = mid
        if abs(hi - lo) < 0.0001:
            break
    yd = (lo + hi) / 2
    th = 2 * math.acos(max(-1, min(1, 1 - 2 * yd)))
    Ae = D * D / 4 * (th - math.sin(th)) / 2
    Pe = D * th / 2
    rhe = Ae / Pe if Pe > 0 else 0
    vel = Q / Ae if Ae > 0 else 0
    tt = 9810 * rhe * I
    return {
        "vel": round(vel, 4),
        "yd": round(yd * 100, 2),
        "tt": round(tt, 2),
        "qP": round(qP * 1000, 3),
    }


# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 3 — VOLUMES (port do engine.ts vols() — fórmula SANEPAR)
# ══════════════════════════════════════════════════════════════════════════════


def vols(B: float, die: float, PGI: float) -> dict:
    L = max(0.70, die + 0.08)
    v0 = B * L * (PGI if PGI < 1 else 1)
    v1 = B * L * (PGI - 1 if 1 < PGI < 2 else (1 if PGI >= 2 else 0))
    v2 = B * L * (PGI - 2 if 2 < PGI < 3 else (1 if PGI >= 3 else 0))
    v3 = B * L * (PGI - 3 if 3 < PGI < 4 else (1 if PGI >= 4 else 0))
    v4 = B * L * (PGI - 4 if PGI > 4 else 0)
    return {
        "v0": round(v0, 3),
        "v1": round(v1, 3),
        "v2": round(v2, 3),
        "v3": round(v3, 3),
        "v4": round(v4, 3),
        "tot": round(v0 + v1 + v2 + v3 + v4, 3),
        "L": round(L, 3),
    }


# ══════════════════════════════════════════════════════════════════════════════
# MÓDULO 4 — CÁLCULO OSE COMPLETO (port do engine.ts calcOSE())
# ══════════════════════════════════════════════════════════════════════════════


def calc_ose(data: dict) -> dict:
    """
    Calcula OS completa — mesmo algoritmo do engine.ts calcOSE()
    Input JSON idêntico ao que o v14 envia.
    """
    mont = data["mont"]
    jus = data["jus"]
    cfg = data["cfg"]

    num_os = cfg.get("numOS", "OS-001")
    extensao = float(cfg.get("extensao", 50))
    espacamento = float(cfg.get("espacamento", 20))
    ar_padrao = float(cfg.get("arPadrao", 0))
    pop = float(cfg.get("pop", 500))
    taxa = float(cfg.get("taxa", 150))
    k1 = float(cfg.get("k1", 1.2))
    k2 = float(cfg.get("k2", 1.5))
    coef = float(cfg.get("coef", 0.8))

    dn = float(mont["dn"])
    mat = mont.get("mat", "PVC")
    die = get_die(int(dn), mat)
    n = get_manning(mat)

    dGI = float(mont["gi"]) - float(jus["gi"])
    decl_mm = (dGI / extensao) * 1000 if extensao > 0 else 0
    q_proj = max(1.5, (pop * taxa * coef * k1 * k2) / 86400)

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
        t = st["dist"] / extensao if extensao > 0 else 0
        dP = round(st["dist"] - prev_d, 3)
        prev_d = st["dist"]
        CT = float(mont["ct"]) + (float(jus["ct"]) - float(mont["ct"])) * t
        GI = float(mont["gi"]) + (float(jus["gi"]) - float(mont["gi"])) * t
        GS = GI + die
        AR = ar_padrao
        CR = CT + AR
        PGI = CR - GI
        HR = CT - GS
        G = CR - GS

        # Declividade local
        if si < len(sts) - 1:
            nt = sts[si + 1]["dist"] / extensao if extensao > 0 else 0
            nGI = float(mont["gi"]) + (float(jus["gi"]) - float(mont["gi"])) * nt
            sd = sts[si + 1]["dist"] - st["dist"]
            Ip = ((GI - nGI) / sd) * 1000 if sd > 0 else decl_mm
        else:
            Ip = decl_mm

        vl = (
            vols(dP, die, PGI)
            if si > 0
            else {
                "v0": 0,
                "v1": 0,
                "v2": 0,
                "v3": 0,
                "v4": 0,
                "tot": 0,
                "L": max(0.7, die + 0.08),
            }
        )
        hy = hydro(dn / 1000, Ip, n, q_proj)

        alertas = []
        if HR < 0.9:
            alertas.append(f"HR={HR:.3f}m < 0.90m (NBR 9649)")
        if 0 < Ip < 0.5:
            alertas.append(f"I={Ip:.2f}‰ < 0.50‰")
        if PGI > 6:
            alertas.append(f"PGI={PGI:.2f}m — escoramento especial")
        if 0 < hy["tt"] < 1:
            alertas.append(f"σ={hy['tt']:.2f}Pa < 1.0Pa")
        if hy["vel"] > 5:
            alertas.append(f"V={hy['vel']:.2f}m/s > 5.0m/s")

        estacoes.append(
            {
                "nome": st["nome"],
                "isPV": st["isPV"],
                "dP": dP,
                "dA": round(st["dist"], 3),
                "CT": round(CT, 3),
                "Ip": round(Ip, 2),
                "GI": round(GI, 3),
                "GS": round(GS, 3),
                "CR": round(CR, 3),
                "G": round(G, 3),
                "die": round(die, 3),
                "dn": dn,
                "PGI": round(PGI, 3),
                "HR": round(HR, 3),
                "AR": round(AR, 2),
                "L": round(vl["L"], 3),
                "v0": vl["v0"],
                "v1": vl["v1"],
                "v2": vl["v2"],
                "v3": vl["v3"],
                "v4": vl["v4"],
                "vT": vl["tot"],
                "q": round(q_proj, 3),
                "vel": round(hy["vel"], 4),
                "yd": round(hy["yd"], 2),
                "tt": round(hy["tt"], 2),
                "qP": round(hy["qP"], 3),
                "al": alertas,
                "ok": not alertas,
            }
        )

    # Resumo volumes
    rv = {"v0": 0, "v1": 0, "v2": 0, "v3": 0, "v4": 0, "tot": 0, "area": 0}
    for e in estacoes:
        for k in ["v0", "v1", "v2", "v3", "v4", "tot"]:
            rv[k] += e[k if k != "tot" else "vT"]
        rv["area"] += e["dP"] * e["L"]

    ev = [e for e in estacoes if e["Ip"] > 0]
    dM = sum(e["Ip"] for e in ev) / len(ev) if ev else 0
    pMax = max(e["PGI"] for e in estacoes)
    pMed = sum(e["PGI"] for e in estacoes) / len(estacoes)
    hrMin = min(e["HR"] for e in estacoes)
    velMax = max(e["vel"] for e in estacoes)
    vv = [e["vel"] for e in estacoes if e["vel"] > 0]
    velMin = min(vv) if vv else 0
    tt2 = [e["tt"] for e in estacoes if e["tt"] > 0]
    ttMin = min(tt2) if tt2 else 0

    for k in rv:
        rv[k] = round(rv[k], 3)

    log(f"OS {num_os}: {mont['nome']}→{jus['nome']} {extensao}m DN{dn} {mat}")
    return {
        "numOS": num_os,
        "pvMont": mont["nome"],
        "pvJus": jus["nome"],
        "dn": dn,
        "extensao": round(extensao, 2),
        "mat": mat,
        "estacoes": estacoes,
        "rv": rv,
        "hidro": {
            "dM": round(dM, 3),
            "pMax": round(pMax, 3),
            "pMed": round(pMed, 3),
            "hrMin": round(hrMin, 3),
            "q": round(q_proj, 3),
            "velMax": round(velMax, 4),
            "velMin": round(velMin, 4),
            "ttMin": round(ttMin, 2),
            "hrOk": hrMin >= 0.9,
            "ttOk": ttMin >= 1 or ttMin == 0,
            "vMinOk": velMin >= 0.6 or velMin == 0,
            "vMaxOk": velMax <= 5,
            "iOk": dM >= 0.5,
        },
        "n": n,
        "die": round(die, 3),
        "data": datetime.date.today().strftime("%d/%m/%Y"),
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
        if (
            lines[i].strip() == "0"
            and i + 1 < len(lines)
            and lines[i + 1].strip() == "INSERT"
        ):
            j = i + 2
            handle = layer = ""
            x = y = 0.0
            datidn = []
            datcnx = []
            cur_app = ""
            rua = ""
            while j < len(lines):
                code = lines[j].strip() if j < len(lines) else ""
                val = lines[j + 1].strip() if j + 1 < len(lines) else ""
                if code == "0":
                    break
                if code == "5":
                    handle = val
                elif code == "8":
                    layer = val
                elif code == "10":
                    try:
                        x = float(val)
                    except:
                        pass
                elif code == "20":
                    try:
                        y = float(val)
                    except:
                        pass
                elif code == "1001":
                    cur_app = val
                elif code == "1000" and cur_app == "PS_DATRUA":
                    rua = val
                elif code == "1040":
                    try:
                        fv = float(val)
                        if cur_app == "PH_DATIDN":
                            datidn.append(fv)
                        elif cur_app == "PH_DATCNX":
                            datcnx.append(fv)
                    except:
                        pass
                j += 2
            if (
                handle
                and ("PONTO" in layer or "Caixa" in layer or "caixa" in layer)
                and len(datidn) >= 3
            ):
                pvs[handle] = {
                    "pi": datidn[0],
                    "ct_off": datidn[1],
                    "cf_off": datidn[2],
                    "pf": datidn[3] if len(datidn) > 3 else 0.6,
                    "x": x,
                    "y": y,
                    "rua": rua,
                }
            i = j
        else:
            i += 1

    log(f"DXF: {len(pvs)} PVs encontrados")

    # ── Parse Tubos ───────────────────────────────────────────────────────────
    tubos = []
    i = 0
    while i < len(lines):
        if (
            lines[i].strip() == "0"
            and i + 1 < len(lines)
            and lines[i + 1].strip() == "LWPOLYLINE"
        ):
            j = i + 2
            handle = layer = ""
            vx = []
            vy = []
            dattub_1040 = []
            dattub_1000 = []
            pv_handles = []
            cur_app = ""
            rua = ""
            while j < len(lines):
                code = lines[j].strip() if j < len(lines) else ""
                val = lines[j + 1].strip() if j + 1 < len(lines) else ""
                if code == "0":
                    break
                if code == "5":
                    handle = val
                elif code == "8":
                    layer = val
                elif code == "10":
                    try:
                        vx.append(float(val))
                    except:
                        pass
                elif code == "20":
                    try:
                        vy.append(float(val))
                    except:
                        pass
                elif code == "1001":
                    cur_app = val
                elif code == "1000":
                    if cur_app == "PH_DATTUB":
                        dattub_1000.append(val)
                    elif cur_app == "PS_DATRUA":
                        rua = val
                elif code == "1040":
                    try:
                        if cur_app == "PH_DATTUB":
                            dattub_1040.append(float(val))
                    except:
                        pass
                elif code == "1005":
                    if cur_app == "PH_DATTUB":
                        pv_handles.append(val)
                j += 2
            if ("TUBO" in layer or "tubo" in layer) and len(vx) >= 2:
                ext = sum(
                    math.sqrt((vx[k] - vx[k - 1]) ** 2 + (vy[k] - vy[k - 1]) ** 2)
                    for k in range(1, len(vx))
                )
                ext = round(ext, 3)
                dn_str = dattub_1000[1] if len(dattub_1000) > 1 else "200"
                decl_pm = dattub_1040[0] if dattub_1040 else 0
                tubos.append(
                    {
                        "handle": handle,
                        "layer": layer,
                        "ext": ext,
                        "dn": dn_str,
                        "decl_pm": decl_pm,
                        "pv_handles": pv_handles,
                        "rua": rua,
                        "x1": vx[0],
                        "y1": vy[0],
                        "x2": vx[-1],
                        "y2": vy[-1],
                    }
                )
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

        nome_mont = pv_nomes.get(hm, f"PV-M{idx + 1}")
        nome_jus = pv_nomes.get(hj, f"PV-J{idx + 1}")

        ctm = ref_z + pvm["ct_off"] if pvm else 0.0
        ctj = ref_z + pvj["ct_off"] if pvj else 0.0
        cfm = ref_z + pvm["cf_off"] if pvm else 0.0
        cfj = ref_z + pvj["cf_off"] if pvj else 0.0
        pf = pvm["pf"] if pvm else 0.6

        dn = int(t["dn"]) if str(t["dn"]).isdigit() else 200
        decl_calc = abs(cfm - cfj) / t["ext"] if t["ext"] > 0 else t["decl_pm"] / 1000

        trechos.append(
            {
                "montante": nome_mont,
                "jusante": nome_jus,
                "extensao": t["ext"],
                "dn": dn,
                "material": "PVC",
                "cotaTerrenoMontante": round(ctm, 3),
                "cotaTerrenoJusante": round(ctj, 3),
                "cotaFundoMontante": round(cfm, 3),
                "cotaFundoJusante": round(cfj, 3),
                "profundidade": round(pf, 3),
                "declividade": round(decl_calc, 6),
                "nomeRua": t["rua"] or t["layer"],
                "coordX": t["x1"],
                "coordY": t["y1"],
                "pctConcluido": 0,
                "statusExec": "nao_iniciado",
                "custoUnit": 450,
                "bdi": 25,
            }
        )

    resumo = {
        "tubos": len(tubos),
        "pvs": len(pvs),
        "extensao_total": round(sum(t["extensao"] for t in trechos), 1),
        "trechos": trechos,
    }
    log(f"DXF: {len(trechos)} trechos montados | ext={resumo['extensao_total']}m")
    return resumo


def parse_dxf_generico(content: str) -> dict:
    """
    Parser DXF genérico - funciona com qualquer DXF que tenha geometria
    (polilinhas, linhas, arcos) sem necessidade de XDATA específico.
    Extrai camadas, coordenadas e tenta inferir diâmetro/declividade.
    """
    lines = content.splitlines()
    log(f"DXF genérico: {len(lines)} linhas")

    entities = []
    i = 0
    while i < len(lines) - 1:
        code = lines[i].strip() if i < len(lines) else ""
        val = lines[i + 1].strip() if i + 1 < len(lines) else ""
        if code == "0" and val in ("LWPOLYLINE", "LINE", "POLYLINE", "ARC", "CIRCLE"):
            ent = {"type": val, "layer": "", "pts": [], "x": 0, "y": 0, "r": 0}
            i += 2
            while i < len(lines) - 1:
                c = lines[i].strip() if i < len(lines) else ""
                v = lines[i + 1].strip() if i + 1 < len(lines) else ""
                if c == "0":
                    break
                if c == "8":
                    ent["layer"] = v
                elif c == "10" and ent["type"] in ("LINE", "ARC", "CIRCLE"):
                    ent["pts"].append(
                        {
                            "x": float(v)
                            if v.replace(".", "").replace("-", "").isdigit()
                            else 0,
                            "y": 0,
                        }
                    )
                elif c == "20" and ent["pts"]:
                    try:
                        ent["pts"][-1]["y"] = float(v)
                    except:
                        pass
                elif c == "10":
                    ent["pts"].append(
                        {
                            "x": float(v)
                            if v.replace(".", "").replace("-", "").isdigit()
                            else 0,
                            "y": 0,
                        }
                    )
                elif c == "40" and ent["type"] == "CIRCLE":
                    try:
                        ent["r"] = float(v)
                    except:
                        pass
                i += 2
            if ent["pts"] or ent["type"] == "CIRCLE":
                entities.append(ent)
            continue
        i += 2

    log(f"DXF genérico: {len(entities)} entidades encontradas")

    trechos = []
    excluded = {"TEXT", "HATCH", "DIM", "MTEXT", "ATTRIB", "INSERT", "BLOCK"}

    for idx, ent in enumerate(entities):
        layer = ent.get("layer", "").upper()
        if any(ex in layer for ex in excluded):
            continue

        pts = ent.get("pts", [])
        if len(pts) < 2 and ent["type"] != "CIRCLE":
            continue

        ext = 0
        if ent["type"] == "CIRCLE":
            ext = 2 * math.pi * ent.get("r", 1)
        elif len(pts) >= 2:
            for k in range(1, len(pts)):
                ext += math.sqrt(
                    (pts[k]["x"] - pts[k - 1]["x"]) ** 2
                    + (pts[k]["y"] - pts[k - 1]["y"]) ** 2
                )

        if ext < 0.5:
            continue

        dn = 200
        dn_match = re.search(r"DN\s*(\d+)", layer, re.IGNORECASE)
        if dn_match:
            dn = int(dn_match.group(1))

        mat = "PVC"
        if "PEAD" in layer or "HDPE" in layer:
            mat = "PEAD"
        elif "CONC" in layer:
            mat = "Concreto"
        elif "FO" in layer or "FERR" in layer:
            mat = "Ferro"
        elif "CER" in layer:
            mat = "Cerâmica"

        x1 = pts[0]["x"] if pts else 0
        y1 = pts[0]["y"] if pts else 0

        trechos.append(
            {
                "montante": f"PV-{idx + 1}M",
                "jusante": f"PV-{idx + 1}J",
                "extensao": round(ext, 3),
                "dn": dn,
                "material": mat,
                "cotaTerrenoMontante": 100.0,
                "cotaTerrenoJusante": 100.0,
                "cotaFundoMontante": 98.5,
                "cotaFundoJusante": 98.5,
                "profundidade": 1.5,
                "declividade": 0.01,
                "nomeRua": layer,
                "coordX": x1,
                "coordY": y1,
                "pctConcluido": 0,
                "statusExec": "nao_iniciado",
                "custoUnit": 450,
                "bdi": 25,
            }
        )

    ext_total = sum(t["extensao"] for t in trechos)
    log(f"DXF genérico: {len(trechos)} trechos | ext={round(ext_total, 1)}m")
    return {
        "tubos": len(trechos),
        "pvs": 0,
        "extensao_total": round(ext_total, 1),
        "trechos": trechos,
    }


def _decode_text_bytes(payload: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            return payload.decode(encoding)
        except UnicodeDecodeError:
            continue
    return payload.decode("latin-1", errors="replace")


def _read_text_file(path: Path) -> str:
    return _decode_text_bytes(path.read_bytes())


def _process_dxf_content(content: str) -> dict:
    result = parse_dxf_prosaneamento(content)
    if result.get("trechos"):
        result["fonte"] = "DXF"
        return result

    log("DXF ProSaneamento: nenhum trecho encontrado, tentando parser genérico...")
    result = parse_dxf_generico(content)
    result["fonte"] = "DXF-GEN" if result.get("trechos") else "DXF-VAZIO"
    return result


@app.route("/api/processar_dxf", methods=["POST"])
def api_processar_dxf():
    """Processa DXF cru por upload ou conteúdo enviado em JSON."""
    try:
        if "file" in request.files:
            content = _decode_text_bytes(request.files["file"].read())
        else:
            content = (request.get_json(silent=True) or {}).get("content", "")

        if not content:
            return jsonify({"ok": False, "erro": "Conteúdo DXF vazio"}), 400

        return jsonify({"ok": True, **_process_dxf_content(content)})
    except Exception as e:
        log(f"processar_dxf: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/construplan")
def api_construplan():
    """Serve o HTML base do ConstruPlan dentro do ecossistema ConstruData."""
    if not CONSTRUPLAN_FILE.exists():
        return (
            jsonify(
                {
                    "ok": False,
                    "erro": f"Arquivo não encontrado: {CONSTRUPLAN_FILE}",
                }
            ),
            404,
        )
    return send_file(str(CONSTRUPLAN_FILE), mimetype="text/html; charset=utf-8")


@app.route("/api/upload", methods=["POST"])
def api_upload():
    """Upload DXF/CSV/XLSX — processa e retorna trechos"""
    if "file" not in request.files:
        return jsonify({"ok": False, "erro": "Sem arquivo"}), 400
    f = request.files["file"]
    filename = f.filename
    if not filename:
        return jsonify({"ok": False, "erro": "Arquivo sem nome"}), 400

    safe_name = Path(filename).name
    if not safe_name:
        return jsonify({"ok": False, "erro": "Nome de arquivo invalido"}), 400

    ext = Path(safe_name).suffix.lower()
    dest = UPLOAD_DIR / safe_name
    f.save(str(dest))
    log(f"Upload: {safe_name} ({dest.stat().st_size // 1024}KB)")

    try:
        if ext in (".dxf",):
            content = _read_text_file(dest)
            return jsonify({"ok": True, **_process_dxf_content(content)})

        elif ext in (".csv",):
            df = pd.read_csv(
                dest,
                sep=None,
                engine="python",
                encoding="utf-8-sig",
                on_bad_lines="skip",
            )
            df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]
            raw = df.to_dict("records")
            trechos = [
                normalizar_trecho(r)
                for r in raw
                if normalizar_trecho(r)["extensao"] > 0
            ]
            return jsonify(
                {"ok": True, "fonte": "CSV", "trechos": trechos, "tubos": len(trechos)}
            )

        elif ext in (".xlsx", ".xls"):
            xl = pd.read_excel(dest, sheet_name=0, header=None)
            # tentar detectar header
            for r_idx in range(min(10, len(xl))):
                row = xl.iloc[r_idx]
                if any(str(v).lower() in ["montante", "pv_mont", "os_id"] for v in row):
                    df = pd.read_excel(
                        dest, sheet_name=0, header=r_idx, engine="openpyxl"
                    )
                    df.columns = [str(c).strip() for c in df.columns]
                    raw = df.to_dict("records")
                    trechos = [
                        normalizar_trecho(r)
                        for r in raw
                        if normalizar_trecho(r)["extensao"] > 0
                    ]
                    return jsonify(
                        {
                            "ok": True,
                            "fonte": "XLSX",
                            "trechos": trechos,
                            "tubos": len(trechos),
                        }
                    )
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


@app.route("/api/logs/servicos")
def api_logs_servicos():
    """Ultimos logs estruturados por servico"""
    if not SERVICE_LOG_FILE.exists():
        return jsonify({"logs": [], "arquivo": str(SERVICE_LOG_FILE)})

    total = max(1, min(int(request.args.get("limit", 20)), 200))
    lines = SERVICE_LOG_FILE.read_text(encoding="utf-8").splitlines()
    payload = []
    for line in lines[-total:]:
        try:
            payload.append(json.loads(line))
        except json.JSONDecodeError:
            payload.append({"raw": _truncate_text(line)})
    return jsonify({"logs": payload, "arquivo": str(SERVICE_LOG_FILE)})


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
        d = request.get_json()
        ac = float(d.get("ac", 8.0))  # administração central
        sg = float(d.get("sg", 0.7))  # seguro/garantias
        ri = float(d.get("ri", 2.0))  # risco
        df_ = float(d.get("df", 1.5))  # despesas financeiras
        l = float(d.get("l", 10.0))  # lucro
        t = float(d.get("t", 3.5))  # tributos
        bdi = (
            (1 + (ac + sg + ri + df_) / 100) * (1 + l / 100) / (1 - t / 100) - 1
        ) * 100
        status = "✓ dentro" if 22 <= bdi <= 32 else "⚠ fora"
        return jsonify(
            {
                "ok": True,
                "bdi": round(bdi, 2),
                "status": status,
                "faixa_tcu": "22% – 32%",
                "formula": "((1+(AC+SG+RI+DF)/100)*(1+L/100)/(1-T/100)-1)*100",
            }
        )
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/exportar_lisp")
def api_exportar_lisp():
    """Exporta scripts AutoLISP v5 corrigidos"""
    p = OUTPUT_DIR / "extrair_prosaneamento_v5.lsp"
    p.write_text(LISP_EXTRAIR, encoding="utf-8")
    log(f"LISP exportado → {p}")
    return send_file(
        str(p),
        as_attachment=True,
        download_name="extrair_prosaneamento_v5.lsp",
        mimetype="text/plain",
    )


@app.route("/api/exportar_gms")
def api_exportar_gms():
    """Exporta script Global Mapper"""
    conteudo = GMS_TEMPLATE.format(
        projeto="ConstruData v16 — NeryFelipe",
        data=datetime.datetime.now().strftime("%d/%m/%Y %H:%M"),
        csv_pvs=str(OUTPUT_DIR / "pvs_projeto.csv").replace("\\", "/"),
        csv_trechos=str(OUTPUT_DIR / "trechos_projeto.csv").replace("\\", "/"),
    )
    p = OUTPUT_DIR / "importar_rede_v5.gms"
    p.write_text(conteudo, encoding="utf-8")
    return send_file(
        str(p),
        as_attachment=True,
        download_name="importar_rede_v5.gms",
        mimetype="text/plain",
    )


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
            w.writeheader()
            w.writerows(trechos)
        p = OUTPUT_DIR / "trechos_export.csv"
        p.write_text(buf.getvalue(), encoding="utf-8-sig")
        return send_file(
            str(p),
            as_attachment=True,
            download_name="trechos_ConstruData_v15.csv",
            mimetype="text/csv",
        )
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 500


@app.route("/api/config", methods=["GET", "POST"])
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
# MAIN
# ══════════════════════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print(
        "\n"
        "============================================================\n"
        " ConstruData v16 - Backend Python\n"
        " NeryFelipe - Engenharia Sanitaria\n"
        " http://localhost:5001/\n"
        "============================================================\n"
    )
    log("ConstruData v16 Backend iniciando...")
    app.run(host="0.0.0.0", port=5001, debug=False, use_reloader=False)
