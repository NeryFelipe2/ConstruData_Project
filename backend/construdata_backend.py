#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
â•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—
â•‘  ConstruData v16 â€” Backend Python                                           â•‘
â•‘  IntegraÃ§Ã£o: nery/sistema_sabesp_v5.py + service-note-creator/engine.ts    â•‘
â•‘              + main.py (Maestro HydroNetwork) + ConstruData_v14.html       â•‘
â•‘                                                                              â•‘
â•‘  MÃ³dulos:                                                                    â•‘
â•‘    /api/calcular_os     â€” OSE SANEPAR (port do engine.ts)                  â•‘
â•‘    /api/processar_dxf   â€” Parser DXF PH_DATTUB/PH_DATIDN (v14 parser)     â•‘
â•‘    /api/gerar_excel     â€” Excel 10 abas (sistema_sabesp_v5.py)             â•‘
â•‘    /api/hidraulica      â€” Manning + tensÃ£o trativa (NBR 9649)              â•‘
â•‘    /api/quantitativos   â€” Volumes vala/berÃ§o/PV por trecho                 â•‘
â•‘    /api/orcamento       â€” BDI + SINAPI/SABESP preÃ§os                       â•‘
â•‘    /api/cronograma      â€” Sequencial dias Ãºteis + equipes                  â•‘
â•‘    /api/validar         â€” ValidaÃ§Ãµes ABNT + engenharia                     â•‘
â•‘    /api/trechos         â€” CRUD trechos (sync com localStorage do v14)      â•‘
â•‘    /api/upload          â€” Upload DXF/CSV/XLSX                              â•‘
â•‘    /api/logs            â€” Stream de logs em tempo real                     â•‘
â•‘    /api/sinapi          â€” Tabela SINAPI SP 2025                            â•‘
â•‘    /api/bdi             â€” CÃ¡lculo BDI TCU AcÃ³rdÃ£o 2622/2013               â•‘
â•‘    /api/exportar_lisp   â€” Scripts AutoLISP v5 corrigidos                   â•‘
â•‘    /api/exportar_gms    â€” Scripts Global Mapper                            â•‘
â•‘                                                                              â•‘
â•‘  Autor: NeryFelipe Â· 2026                                                   â•‘
â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
"""

import csv
import datetime
import io
import json
import logging
import math
import os
import re
import sys
import threading
import time
import traceback
from copy import copy
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import openpyxl
import pandas as pd
from flask import Flask, Response, jsonify, request, send_file
from openpyxl.chart import BarChart, LineChart, PieChart, Reference
from openpyxl.styles import Alignment, Border, Font, GradientFill, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from construdata_storage import LOGS_DIR, OUTPUT_DIR, UPLOAD_DIR, migrate_legacy_storage

try:
    from backend.cronograma_cpm import compute_cpm
except Exception:
    from cronograma_cpm import compute_cpm

# â”€â”€â”€ ConfiguraÃ§Ã£o Flask â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024  # 50MB

# garantir porta correta
PORT = 5001

CONSTRUPLAN_FILE = PROJECT_ROOT / "construplan_base.html"

# â”€â”€â”€ Logger global â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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


# â”€â”€â”€ CORS manual (sem flask-cors) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
@app.after_request
def add_cors(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type,Authorization"
    response.headers["Access-Control-Allow-Methods"] = "GET,POST,PUT,DELETE,OPTIONS"
    return response


# â”€â”€â”€ simples endpoint de saÃºde â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
@app.route("/api/hello", methods=["GET", "POST"])
def hello():
    # responde para que o frontend detecte o backend online
    return jsonify(message="ok")


def _safe_float(value: Any, default: float = 0.0) -> float:
    try:
        parsed = float(value)
        if math.isfinite(parsed):
            return parsed
    except (TypeError, ValueError):
        pass
    return default


def _safe_int(value: Any, default: int = 0) -> int:
    return int(round(_safe_float(value, float(default))))


def _safe_text(value: Any, default: str = "") -> str:
    if value is None:
        return default
    text = str(value).strip()
    return text or default


def _load_json_file(path: Path, fallback: Any) -> Any:
    if not path.exists():
        return copy(fallback)
    try:
        return json.loads(path.read_text("utf-8"))
    except Exception as exc:
        log(f"Falha ao ler JSON {path.name}: {exc}", "ERROR")
        return copy(fallback)


# MÃ“DULO 1 â€” TABELAS FÃSICAS (portadas do engine.ts)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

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

# SINAPI SP Jan/2025 â€” extraÃ­do do v14
SINAPI_BASE = [
    {
        "codigo": "74125/003",
        "descricao": "Tubo PVC rÃ­gido esgoto DN 200mm",
        "unidade": "m",
        "preco_ref": 64.89,
        "faixa": "0-1m",
    },
    {
        "codigo": "74100/001",
        "descricao": "EscavaÃ§Ã£o vala prof 0-1,5m mec",
        "unidade": "mÂ³",
        "preco_ref": 8.12,
        "faixa": "0-1m",
    },
    {
        "codigo": "74090/002",
        "descricao": "Reaterro compactado manual",
        "unidade": "mÂ³",
        "preco_ref": 14.37,
        "faixa": "â€”",
    },
    {
        "codigo": "74091/001",
        "descricao": "Areia fina lavada (lastro/envolt.)",
        "unidade": "mÂ³",
        "preco_ref": 118.40,
        "faixa": "â€”",
    },
    {
        "codigo": "73965/002",
        "descricao": "PoÃ§o de visita PV-1200 moldado",
        "unidade": "un",
        "preco_ref": 2840.00,
        "faixa": "â€”",
    },
    {
        "codigo": "74125/001",
        "descricao": "Tubo PVC rÃ­gido esgoto DN 150mm",
        "unidade": "m",
        "preco_ref": 43.20,
        "faixa": "0-1m",
    },
    {
        "codigo": "74125/005",
        "descricao": "Tubo PVC rÃ­gido esgoto DN 300mm",
        "unidade": "m",
        "preco_ref": 128.50,
        "faixa": "â€”",
    },
    {
        "codigo": "74101/003",
        "descricao": "EscavaÃ§Ã£o vala prof 1,5-3m mec",
        "unidade": "mÂ³",
        "preco_ref": 12.86,
        "faixa": "1-2m",
    },
    {
        "codigo": "97645/001",
        "descricao": "CBUQ faixa C camada rolamento",
        "unidade": "mÂ²",
        "preco_ref": 38.74,
        "faixa": "â€”",
    },
    {
        "codigo": "94494",
        "descricao": "CalÃ§ada conc simples e=6cm",
        "unidade": "mÂ²",
        "preco_ref": 42.18,
        "faixa": "â€”",
    },
    {
        "codigo": "97646/002",
        "descricao": "Base granular BGS e=15cm",
        "unidade": "mÂ²",
        "preco_ref": 21.34,
        "faixa": "â€”",
    },
    {
        "codigo": "74150/001",
        "descricao": "Brita graduada nÂ°1 dreno",
        "unidade": "mÂ³",
        "preco_ref": 132.60,
        "faixa": "â€”",
    },
    {
        "codigo": "97300/001",
        "descricao": "Escav. mec. vala prof 3-4m",
        "unidade": "mÂ³",
        "preco_ref": 18.94,
        "faixa": "2-3m",
    },
    {
        "codigo": "74200/002",
        "descricao": "Concreto fck=20MPa para PV",
        "unidade": "mÂ³",
        "preco_ref": 418.00,
        "faixa": "â€”",
    },
    {
        "codigo": "97648/001",
        "descricao": "Tubo PVC DN 250mm esgoto",
        "unidade": "m",
        "preco_ref": 95.40,
        "faixa": "â€”",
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


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 1b â€” NORMALIZAÃ‡ÃƒO DE CAMPOS (suporte ProSaneamento + v14 + XLSX)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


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
        ["extensao", "Extensao", "extensÃ£o", "ExtensÃ£o", "length", "comprimento"], 0
    )
    dn = fv(["dn", "DN", "diametro", "Diametro", "DiÃ¢metro", "diameter"], 200)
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
    if decl > 1:  # estava em m/m Ã— 1000 (â€°)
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


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 2 â€” HIDRÃULICA (port exato do engine.ts hydro())
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


def hydro(dn_m: float, decl_mm: float, n: float, q_ls: float) -> dict:
    """Manning + lÃ¢mina parcial + tensÃ£o trativa â€” ABNT NBR 9649:1986"""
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


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 3 â€” VOLUMES (port do engine.ts vols() â€” fÃ³rmula SANEPAR)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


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


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 4 â€” CÃLCULO OSE COMPLETO (port do engine.ts calcOSE())
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


def _normalize_ose_payload(data: Any) -> dict:
    payload = data if isinstance(data, dict) else {}
    mont_in = payload.get("mont") if isinstance(payload.get("mont"), dict) else {}
    jus_in = payload.get("jus") if isinstance(payload.get("jus"), dict) else {}
    cfg_in = payload.get("cfg") if isinstance(payload.get("cfg"), dict) else {}

    legacy_shape = any(
        key in mont_in or key in jus_in for key in ("qv", "di", "na", "i", "cc")
    )
    canonical_shape = any(
        key in mont_in or key in jus_in for key in ("dn", "mat", "ct", "gi")
    )

    if legacy_shape and not canonical_shape:
        extensao = max(
            1.0,
            _safe_float(cfg_in.get("extensao", payload.get("extensao", 50)), 50.0),
        )
        dn = _safe_float(
            mont_in.get(
                "di", jus_in.get("di", payload.get("dn", payload.get("diametro", 200)))
            ),
            200,
        )
        mat = _safe_text(
            mont_in.get("cc", jus_in.get("cc", payload.get("material"))),
            "PVC",
        )
        rua = _safe_text(payload.get("rua"), "SEM RUA")
        slope_per_mille = _safe_float(
            mont_in.get("i", jus_in.get("i", payload.get("declividade", 0.5))),
            0.5,
        )
        cover = max(0.5, _safe_float(cfg_in.get("y", payload.get("y", 1.8)), 1.8))

        ct_mont = _safe_float(mont_in.get("ct", payload.get("ct_mont")), 100.0)
        gi_mont = _safe_float(
            mont_in.get("gi", payload.get("gi_mont")), ct_mont - cover
        )
        gi_jus_default = gi_mont - ((slope_per_mille / 1000.0) * extensao)
        gi_jus = _safe_float(jus_in.get("gi", payload.get("gi_jus")), gi_jus_default)
        ct_jus = _safe_float(jus_in.get("ct", payload.get("ct_jus")), gi_jus + cover)

        taxa = max(1.0, _safe_float(cfg_in.get("taxa"), 180.0))
        k1 = max(0.01, _safe_float(cfg_in.get("k1"), 1.2))
        k2 = max(0.01, _safe_float(cfg_in.get("k2"), 1.5))
        coef = max(0.01, _safe_float(cfg_in.get("coef"), 0.8))
        q_proj = max(
            1.5,
            _safe_float(
                jus_in.get("qv", mont_in.get("qv", payload.get("qv", 1.5))), 1.5
            ),
            _safe_float(mont_in.get("qv", 0), 0.0),
        )
        pop = max(1.0, (q_proj * 86400.0) / (taxa * coef * k1 * k2))

        mont = {
            "nome": _safe_text(mont_in.get("nome"), "PV-M"),
            "ct": ct_mont,
            "gi": gi_mont,
            "dn": dn,
            "mat": mat,
            "rua": _safe_text(mont_in.get("rua"), rua),
        }
        jus = {
            "nome": _safe_text(jus_in.get("nome"), "PV-J"),
            "ct": ct_jus,
            "gi": gi_jus,
            "dn": _safe_float(jus_in.get("di"), dn),
            "mat": _safe_text(jus_in.get("cc"), mat),
            "rua": _safe_text(jus_in.get("rua"), rua),
        }
        cfg = {
            "numOS": _safe_text(cfg_in.get("numOS"), "OS-0001"),
            "extensao": extensao,
            "espacamento": _safe_float(cfg_in.get("espacamento"), 20.0),
            "arPadrao": _safe_float(cfg_in.get("arPadrao"), 0.2),
            "pop": pop,
            "taxa": taxa,
            "k1": k1,
            "k2": k2,
            "coef": coef,
        }
        return {"mont": mont, "jus": jus, "cfg": cfg}

    dn = _safe_float(
        mont_in.get("dn", jus_in.get("dn", payload.get("dn", 200))),
        200,
    )
    mat = _safe_text(
        mont_in.get("mat", jus_in.get("mat", payload.get("material"))), "PVC"
    )
    extensao = _safe_float(cfg_in.get("extensao", payload.get("extensao", 50)), 50)
    rua = _safe_text(
        mont_in.get("rua", jus_in.get("rua", payload.get("rua"))), "SEM RUA"
    )

    mont = {
        "nome": _safe_text(mont_in.get("nome"), "PV-M"),
        "ct": _safe_float(mont_in.get("ct"), 100.0),
        "gi": _safe_float(mont_in.get("gi"), 98.0),
        "dn": dn,
        "mat": mat,
        "rua": rua,
    }
    jus = {
        "nome": _safe_text(jus_in.get("nome"), "PV-J"),
        "ct": _safe_float(jus_in.get("ct"), 99.5),
        "gi": _safe_float(jus_in.get("gi"), 97.5),
        "dn": dn,
        "mat": _safe_text(jus_in.get("mat"), mat),
        "rua": _safe_text(jus_in.get("rua"), rua),
    }
    cfg = {
        "numOS": _safe_text(cfg_in.get("numOS"), "OS-0001"),
        "extensao": max(1.0, extensao),
        "espacamento": _safe_float(cfg_in.get("espacamento"), 20.0),
        "arPadrao": _safe_float(cfg_in.get("arPadrao"), 0.2),
        "pop": _safe_float(cfg_in.get("pop"), 2000.0),
        "taxa": _safe_float(cfg_in.get("taxa"), 180.0),
        "k1": _safe_float(cfg_in.get("k1"), 1.2),
        "k2": _safe_float(cfg_in.get("k2"), 1.5),
        "coef": _safe_float(cfg_in.get("coef"), 0.8),
    }
    return {"mont": mont, "jus": jus, "cfg": cfg}


def calc_ose(data: dict) -> dict:
    """
    Calcula OS completa â€” mesmo algoritmo do engine.ts calcOSE()
    Input JSON idÃªntico ao que o v14 envia.
    """
    data = _normalize_ose_payload(data)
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

    # EstaÃ§Ãµes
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
            alertas.append(f"I={Ip:.2f}â€° < 0.50â€°")
        if PGI > 6:
            alertas.append(f"PGI={PGI:.2f}m â€” escoramento especial")
        if 0 < hy["tt"] < 1:
            alertas.append(f"Ïƒ={hy['tt']:.2f}Pa < 1.0Pa")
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

    log(f"OS {num_os}: {mont['nome']}â†’{jus['nome']} {extensao}m DN{dn} {mat}")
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


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 5 â€” PARSER DXF (ProSaneamento PH_DATTUB + PH_DATIDN)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


def parse_dxf_prosaneamento(content: str) -> dict:
    """
    Parser DXF ProSaneamento/AutoCAD extraindo:
    - LWPOLYLINE layer TUBO_PVC com XDATA PH_DATTUB
    - INSERT layer PONTOS-Caixas com XDATA PH_DATIDN
    Retorna trechos no formato do v14.
    """
    lines = content.splitlines()
    log(f"DXF: {len(lines)} linhas")

    # â”€â”€ Parse PVs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    pvs = {}  # handle â†’ {pi, x, y, ct_off, cf_off, pf, rua}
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

    # â”€â”€ Parse Tubos â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

    # â”€â”€ Construir nomes PV â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    pv_nomes = {}
    for h, pv in sorted(pvs.items(), key=lambda x: x[1]["pi"]):
        pv_nomes[h] = f"PV-{int(pv['pi']):02d}"

    # â”€â”€ Montar trechos no formato v14 â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    trechos = []
    ref_z = 0.0  # offset cota â€” usuÃ¡rio pode ajustar em /api/config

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
                "coordX": round(pvm["x"], 3) if pvm else round(t["x1"], 3),
                "coordY": round(pvm["y"], 3) if pvm else round(t["y1"], 3),
                "coordXMontante": round(pvm["x"], 3) if pvm else round(t["x1"], 3),
                "coordYMontante": round(pvm["y"], 3) if pvm else round(t["y1"], 3),
                "coordXJusante": round(pvj["x"], 3) if pvj else round(t["x2"], 3),
                "coordYJusante": round(pvj["y"], 3) if pvj else round(t["y2"], 3),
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
    """Parser DXF genérico para arquivos sem XDATA ProSaneamento válido."""
    lines = content.splitlines()
    log(f"DXF genérico: {len(lines)} linhas")

    entities = []
    i = 0
    while i < len(lines) - 1:
        code = lines[i].strip() if i < len(lines) else ""
        val = lines[i + 1].strip() if i + 1 < len(lines) else ""
        if code == "0" and val in ("LWPOLYLINE", "LINE", "POLYLINE", "ARC", "CIRCLE"):
            ent = {"type": val, "layer": "", "pts": [], "r": 0.0}
            i += 2
            while i < len(lines) - 1:
                c = lines[i].strip() if i < len(lines) else ""
                v = lines[i + 1].strip() if i + 1 < len(lines) else ""
                if c == "0":
                    break
                if c == "8":
                    ent["layer"] = v
                elif c == "10":
                    try:
                        ent["pts"].append({"x": float(v), "y": 0.0})
                    except ValueError:
                        pass
                elif c == "20" and ent["pts"]:
                    try:
                        ent["pts"][-1]["y"] = float(v)
                    except ValueError:
                        pass
                elif c == "40" and ent["type"] == "CIRCLE":
                    try:
                        ent["r"] = float(v)
                    except ValueError:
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

        ext = 0.0
        if ent["type"] == "CIRCLE":
            ext = 2 * math.pi * ent.get("r", 1.0)
        else:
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
        elif "CER" in layer:
            mat = "Cerâmica"

        x1 = pts[0]["x"] if pts else 0.0
        y1 = pts[0]["y"] if pts else 0.0
        x2 = pts[-1]["x"] if pts else x1
        y2 = pts[-1]["y"] if pts else y1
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
                "coordX": round(x1, 3),
                "coordY": round(y1, 3),
                "coordXMontante": round(x1, 3),
                "coordYMontante": round(y1, 3),
                "coordXJusante": round(x2, 3),
                "coordYJusante": round(y2, 3),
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

    log("DXF: parser ProSaneamento não encontrou trechos, tentando genérico...")
    result = parse_dxf_generico(content)
    result["fonte"] = "DXF-GEN" if result.get("trechos") else "DXF-VAZIO"
    return result


def _persist_imported_trechos(
    trechos: List[Dict[str, Any]], fonte: str, arquivo: str
) -> List[Dict[str, Any]]:
    persisted: List[Dict[str, Any]] = []
    for trecho in trechos:
        normalized = normalizar_trecho(trecho)
        if normalized["extensao"] > 0:
            persisted.append(normalized)

    arq = OUTPUT_DIR / "trechos_projeto.json"
    arq.write_text(json.dumps(persisted, ensure_ascii=False, indent=2), "utf-8")

    meta = {
        "arquivo": arquivo,
        "fonte": fonte,
        "total_trechos": len(persisted),
        "extensao_total": round(
            sum(float(t.get("extensao", 0) or 0) for t in persisted), 3
        ),
        "atualizado_em": datetime.datetime.now().isoformat(),
    }
    (OUTPUT_DIR / "integracao_ultima_importacao.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2),
        "utf-8",
    )
    log(f"Importação integrada: {len(persisted)} trechos persistidos ({fonte})")
    return persisted


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 6 â€” QUANTITATIVOS POR TRECHO (sistema_sabesp_v5.py)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

CFG_OBRA = {
    "largura_minima_m": 0.80,
    "folga_lateral_m": 0.15,
    "talude_hv": 0.00,
    "lastro_areia_m": 0.10,
    "envoltorio_areia_m": 0.30,
    "dreno_ativo": True,
    "dreno_brita_m": 0.20,
    "fator_empolamento": 1.30,
    "pv_diam_int_m": 1.20,
    "pv_espessura_parede_m": 0.12,
    "pv_folga_exc_m": 0.30,
    "perc_asfalto": 0.55,
    "perc_passeio": 0.30,
    "bgs_espessura_m": 0.15,
    "cbuq_espessura_m": 0.05,
    "prod_escavacao_m3d": 80.0,
    "prod_assentamento_md": 80.0,
    "n_equipes_assentamento": 1,
    "eficiencia_campo": 0.85,
    "data_inicio_obra": "2025-03-01",
    "data_fim_contratual": "2026-06-30",
    "custo_escavacao_m3": 50.00,
    "custo_reaterro_m3": 35.00,
    "custo_asfalto_m2": 85.00,
    "custo_passeio_m2": 45.00,
    "custo_pv_un": 3000.00,
    "custo_tubo_150_m": 1648.38,
    "custo_tubo_200_m": 1888.49,
    "custo_tubo_250_m": 2100.00,
    "custo_tubo_300_m": 2350.00,
    "bdi_percentual": 25.00,
    "coef_manning": 0.013,
    "v_min_ms": 0.60,
    "tau_min_pa": 1.00,
    "decl_min": 0.005,
    "prof_min_m": 0.60,
    "prof_max_m": 6.00,
}


def calc_quant_trecho(
    t: Dict[str, Any], cfg: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """Calcula quantitativos completos de um trecho â€” suporte todos os formatos."""
    t = normalizar_trecho(t)
    c = cfg or CFG_OBRA
    ext = float(t["extensao"]) or 1
    dn_mm = float(t["dn"])
    dn_m = dn_mm / 1000.0
    ct_m = float(t["cotaTerrenoMontante"])
    ct_j = float(t["cotaTerrenoJusante"])
    gi_m = float(t["cotaFundoMontante"])
    gi_j = float(t["cotaFundoJusante"])
    mat = t["material"]
    die = get_die(int(dn_mm), mat)

    die_val = get_die(int(dn_mm), mat)
    prof_m = (
        (ct_m - gi_m - die_val) if (ct_m > gi_m) else float(t.get("profundidade", 1.5))
    )
    prof_j = (ct_j - gi_j - die_val) if (ct_j > gi_j) else prof_m
    if prof_m <= 0:
        prof_m = float(t.get("profundidade", 1.5))
    if prof_j <= 0:
        prof_j = prof_m
    prof_med = (prof_m + prof_j) / 2.0

    # Vala
    larg = max(c["largura_minima_m"], dn_m + 2 * c["folga_lateral_m"])
    esc = larg * prof_med * ext

    # BerÃ§o
    lastro = larg * c["lastro_areia_m"] * ext
    envoltorio = larg * c["envoltorio_areia_m"] * ext
    brita = larg * c["dreno_brita_m"] * ext if c["dreno_ativo"] else 0

    # Reaterro
    vol_tubo = math.pi * (dn_m / 2) ** 2 * ext
    reat = max(
        0, (esc - vol_tubo - lastro - envoltorio - brita) * c["fator_empolamento"]
    )

    # PavimentaÃ§Ã£o
    asf = ext * larg * c["perc_asfalto"]
    pas = ext * larg * c["perc_passeio"]
    bgs = asf * c["bgs_espessura_m"]
    cbuq = asf * c["cbuq_espessura_m"]

    # PV
    d_ext = (
        c["pv_diam_int_m"] + 2 * c["pv_espessura_parede_m"] + 2 * c["pv_folga_exc_m"]
    )
    esc_pv = math.pi * (d_ext / 2) ** 2 * prof_med
    vol_int = math.pi * (c["pv_diam_int_m"] / 2) ** 2 * prof_med
    conc_pv = esc_pv - vol_int

    # Custo
    def custo_tubo(dn_mm_v):
        m = {
            150: c["custo_tubo_150_m"],
            200: c["custo_tubo_200_m"],
            250: c["custo_tubo_250_m"],
            300: c["custo_tubo_300_m"],
        }
        return m.get(int(dn_mm_v), c["custo_tubo_200_m"]) * ext

    bdi = 1 + c["bdi_percentual"] / 100
    sub = (
        esc * c["custo_escavacao_m3"]
        + reat * c["custo_reaterro_m3"]
        + asf * c["custo_asfalto_m2"]
        + pas * c["custo_passeio_m2"]
        + custo_tubo(dn_mm)
        + c["custo_pv_un"]
    )

    # Declividade real
    decl = (
        float(t["declividade"])
        if t["declividade"] > 0
        else (abs(gi_m - gi_j) / ext if ext > 0 else 0)
    )
    n_man = get_manning(mat)
    hidro = hydro(dn_m, decl * 1000, n_man, 0)

    # ValidaÃ§Ãµes
    alertas = []
    if prof_med < c["prof_min_m"]:
        alertas.append(f"Prof. {prof_med:.2f}m < {c['prof_min_m']}m")
    if prof_med > c["prof_max_m"]:
        alertas.append(f"Prof. {prof_med:.2f}m > {c['prof_max_m']}m")
    if decl > 0 and decl < c["decl_min"]:
        alertas.append(f"Decl. {decl:.4f} < {c['decl_min']} (ABNT)")
    if hidro["tt"] > 0 and hidro["tt"] < c["tau_min_pa"]:
        alertas.append(f"Ï„={hidro['tt']:.2f}Pa < {c['tau_min_pa']}Pa")
    if hidro["vel"] > 5:
        alertas.append(f"V={hidro['vel']:.2f}m/s > 5.0m/s")

    return {
        "profMont": round(prof_m, 3),
        "profJus": round(prof_j, 3),
        "profMed": round(prof_med, 3),
        "largVala": round(larg, 3),
        "die": round(die, 3),
        "escavacao": round(esc, 2),
        "lastro": round(lastro, 2),
        "envoltorio": round(envoltorio, 2),
        "brita": round(brita, 2),
        "reaterro": round(reat, 2),
        "asfalto": round(asf, 2),
        "passeio": round(pas, 2),
        "bgs": round(bgs, 2),
        "cbuq": round(cbuq, 2),
        "escPV": round(esc_pv, 3),
        "concPV": round(conc_pv, 3),
        "custoSub": round(sub, 2),
        "custoBDI": round(sub * bdi, 2),
        "velManning": round(hidro["vel"], 3),
        "tauPa": round(hidro["tt"], 3),
        "okHidro": len(alertas) == 0,
        "alertas": alertas,
        "declividade": round(decl, 6),
    }


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 7 â€” CRONOGRAMA (sistema_sabesp_v5.py calcular_cronograma)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


def dias_uteis(dt: datetime.date, n: int) -> datetime.date:
    atual = dt
    d = 0
    while d < n:
        atual += datetime.timedelta(days=1)
        if atual.weekday() < 5:
            d += 1
    return atual


def calc_cronograma(
    trechos: List[Dict[str, Any]], cfg: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    c = cfg or CFG_OBRA
    inicio = datetime.datetime.strptime(c["data_inicio_obra"], "%Y-%m-%d").date()
    fim_contratual = datetime.datetime.strptime(
        c["data_fim_contratual"], "%Y-%m-%d"
    ).date()

    prod = (
        c["prod_assentamento_md"] * c["n_equipes_assentamento"] * c["eficiencia_campo"]
    )
    dt_atual = inicio
    resultado = []
    for t in trechos:
        ext = float(t.get("extensao", 0)) or 1
        dur = max(1, math.ceil(ext / prod))
        dt_fim = dias_uteis(dt_atual, dur)
        resultado.append(
            {
                "montante": t.get("montante", ""),
                "jusante": t.get("jusante", ""),
                "dataInicio": dt_atual.strftime("%d/%m/%Y"),
                "dataFim": dt_fim.strftime("%d/%m/%Y"),
                "durDias": dur,
            }
        )
        dt_atual = dt_fim

    prazo_calc = 0
    d = inicio
    while d < dt_atual:
        d += datetime.timedelta(days=1)
        if d.weekday() < 5:
            prazo_calc += 1

    prazo_contratual = 0
    d = inicio
    while d < fim_contratual:
        d += datetime.timedelta(days=1)
        if d.weekday() < 5:
            prazo_contratual += 1

    n_eq_nec = math.ceil(prazo_calc / prazo_contratual) if prazo_contratual > 0 else 1
    log(
        f"Cronograma: {prazo_calc}DU calculado | {prazo_contratual}DU contratual | {'ATRASADO' if prazo_calc > prazo_contratual else 'NO PRAZO'}"
    )

    return {
        "trechos": resultado,
        "prazoCalc": prazo_calc,
        "prazoContratual": prazo_contratual,
        "dataFimCalc": dt_atual.strftime("%d/%m/%Y"),
        "atraso": prazo_calc > prazo_contratual,
        "nEquipesNecessarias": n_eq_nec,
    }


def _parse_snapshot_date(value: Any) -> Optional[datetime.date]:
    text = _safe_text(value)
    if not text:
        return None
    try:
        return datetime.date.fromisoformat(text[:10])
    except ValueError:
        pass
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.datetime.strptime(text[:10], fmt).date()
        except ValueError:
            pass
    return None


def _load_saved_trechos() -> List[Dict[str, Any]]:
    raw = _load_json_file(OUTPUT_DIR / "trechos_projeto.json", [])
    if not isinstance(raw, list):
        return []
    trechos: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw):
        if not isinstance(item, dict):
            continue
        trecho = {**item, **normalizar_trecho(item)}
        trecho["_idx"] = idx
        trechos.append(trecho)
    return trechos


def _load_saved_config() -> Dict[str, Any]:
    raw = _load_json_file(OUTPUT_DIR / "config_obra.json", {})
    if not isinstance(raw, dict):
        raw = {}
    return {**CFG_OBRA, **raw}


def _pick_nucleo_name(trecho: Dict[str, Any], index: int) -> str:
    for key in ("bacia", "nomeRua"):
        value = _safe_text(trecho.get(key)).upper()
        if value and value not in {"TUBO_PVC", "SEM RUA"}:
            return value
    fallback = _safe_text(trecho.get("nomeRua")).upper()
    if fallback and fallback not in {"SEM RUA"}:
        return fallback
    return f"SETOR {((index % 6) + 1)}"


def _build_construplan_snapshot() -> Dict[str, Any]:
    trechos = _load_saved_trechos()
    cfg = _load_saved_config()
    rdos = _load_json_file(OUTPUT_DIR / "rdos_hydro.json", [])
    if not isinstance(rdos, list):
        rdos = []

    start_date = (
        _parse_snapshot_date(cfg.get("data_inicio_obra")) or datetime.date.today()
    )
    obra_nome = _safe_text(cfg.get("nome_obra"), "ConstruData Integrado")
    prod_rede = max(
        1.0,
        _safe_float(cfg.get("prod_assentamento_md"), 80.0)
        * max(1.0, _safe_float(cfg.get("n_equipes_assentamento"), 1.0))
        * max(0.1, _safe_float(cfg.get("eficiencia_campo"), 0.85)),
    )

    scope_by_nucleo: Dict[str, Dict[str, Any]] = {}
    segment_to_nucleo: Dict[tuple[str, str], str] = {}
    segment_name_to_nucleo: Dict[str, str] = {}
    total_rede = 0.0
    total_lig = 0.0

    for trecho in trechos:
        idx = _safe_int(trecho.get("_idx"), len(scope_by_nucleo))
        nucleo = _pick_nucleo_name(trecho, idx)
        montante = _safe_text(trecho.get("montante"), f"PV-{idx + 1}M")
        jusante = _safe_text(trecho.get("jusante"), f"PV-{idx + 1}J")
        extensao = max(0.0, _safe_float(trecho.get("extensao"), 0.0))

        bucket = scope_by_nucleo.setdefault(
            nucleo,
            {
                "nome": nucleo,
                "planned_lig": 0.0,
                "planned_rede": 0.0,
                "pvs": set(),
                "ruas": set(),
            },
        )
        bucket["planned_lig"] += 1.0
        bucket["planned_rede"] += extensao
        bucket["pvs"].add(montante)
        bucket["pvs"].add(jusante)
        rua = _safe_text(trecho.get("nomeRua"))
        if rua:
            bucket["ruas"].add(rua)

        total_lig += 1.0
        total_rede += extensao

        segment_to_nucleo[(montante, jusante)] = nucleo
        segment_to_nucleo[(jusante, montante)] = nucleo
        segment_name_to_nucleo[f"{montante} -> {jusante}"] = nucleo
        segment_name_to_nucleo[f"{montante}-{jusante}"] = nucleo

    if not scope_by_nucleo:
        scope_by_nucleo["SEM DADOS"] = {
            "nome": "SEM DADOS",
            "planned_lig": 0.0,
            "planned_rede": 0.0,
            "pvs": set(),
            "ruas": set(),
        }

    largest_scope_nucleo = max(
        scope_by_nucleo,
        key=lambda name: scope_by_nucleo[name]["planned_rede"],
    )

    daily_rows: Dict[str, Dict[str, float]] = {}
    actual_by_nucleo: Dict[str, Dict[str, float]] = {}
    dates_by_nucleo: Dict[str, set[str]] = {}

    def ensure_actual_bucket(nucleo: str) -> Dict[str, float]:
        if nucleo not in actual_by_nucleo:
            actual_by_nucleo[nucleo] = {"lig": 0.0, "rede": 0.0}
        if nucleo not in dates_by_nucleo:
            dates_by_nucleo[nucleo] = set()
        return actual_by_nucleo[nucleo]

    for nucleo in scope_by_nucleo:
        ensure_actual_bucket(nucleo)

    for rdo in rdos:
        if not isinstance(rdo, dict):
            continue
        rdo_date = (
            _parse_snapshot_date(rdo.get("date"))
            or _parse_snapshot_date(rdo.get("createdAt"))
            or _parse_snapshot_date(rdo.get("updatedAt"))
        )
        if not rdo_date:
            continue

        dkey = rdo_date.isoformat()
        day = daily_rows.setdefault(dkey, {"d": dkey, "lig": 0.0, "rede": 0.0})
        segment_nucleos: List[str] = []

        for segment in rdo.get("segments", []):
            if not isinstance(segment, dict):
                continue
            executed = max(0.0, _safe_float(segment.get("executedToday"), 0.0))
            if executed <= 0:
                continue

            nucleo = segment_to_nucleo.get(
                (
                    _safe_text(segment.get("startNode")),
                    _safe_text(segment.get("endNode")),
                )
            )
            if not nucleo:
                nucleo = segment_name_to_nucleo.get(
                    _safe_text(segment.get("segmentName"))
                )
            nucleo = nucleo or largest_scope_nucleo

            day["rede"] += executed
            ensure_actual_bucket(nucleo)["rede"] += executed
            dates_by_nucleo[nucleo].add(dkey)
            segment_nucleos.append(nucleo)

        lig_today = 0.0
        for service in rdo.get("services", []):
            if not isinstance(service, dict):
                continue
            quantity = max(0.0, _safe_float(service.get("quantity"), 0.0))
            if quantity <= 0:
                continue
            service_name = _safe_text(service.get("serviceName")).lower()
            unit = _safe_text(service.get("unit")).lower()
            if unit == "un" or "lig" in service_name:
                lig_today += quantity

        if lig_today > 0:
            day["lig"] += lig_today
            targets = sorted(set(segment_nucleos)) or [largest_scope_nucleo]
            for index, nucleo in enumerate(targets):
                share = lig_today / len(targets)
                if index == len(targets) - 1:
                    share = lig_today - (share * index)
                ensure_actual_bucket(nucleo)["lig"] += share
                dates_by_nucleo[nucleo].add(dkey)

    prod_diaria = [
        {
            "d": row["d"],
            "lig": round(row["lig"], 1),
            "rede": round(row["rede"], 1),
        }
        for _, row in sorted(daily_rows.items())
    ]
    if not prod_diaria:
        prod_diaria = [{"d": start_date.isoformat(), "lig": 0.0, "rede": 0.0}]

    curva_real: List[Dict[str, Any]] = []
    lig_acum = 0.0
    rede_acum = 0.0
    for row in prod_diaria:
        lig_acum += row["lig"]
        rede_acum += row["rede"]
        curva_real.append(
            {
                "d": row["d"],
                "lig": round(lig_acum, 1),
                "rede": round(rede_acum, 1),
            }
        )

    planned_days = max(1, math.ceil(total_rede / prod_rede)) if total_rede > 0 else 1
    lig_meta_dia = total_lig / planned_days if planned_days else 0.0
    rede_meta_dia = total_rede / planned_days if planned_days else 0.0
    curva_prev: List[Dict[str, Any]] = []
    prev_lig = 0.0
    prev_rede = 0.0
    current = start_date
    worked_days = 0
    while True:
        util = current.weekday() < 5
        if util and worked_days < planned_days:
            worked_days += 1
            prev_lig = min(total_lig, lig_meta_dia * worked_days)
            prev_rede = min(total_rede, rede_meta_dia * worked_days)
        curva_prev.append(
            {
                "d": current.isoformat(),
                "lig": round(prev_lig, 1),
                "rede": round(prev_rede, 1),
                "util": util,
            }
        )
        if util and worked_days >= planned_days:
            break
        current += datetime.timedelta(days=1)

    nucleos: List[Dict[str, Any]] = []
    equipes: List[Dict[str, Any]] = []
    for nucleo, scope in scope_by_nucleo.items():
        actual = ensure_actual_bucket(nucleo)
        planned_lig = scope["planned_lig"]
        planned_rede = scope["planned_rede"]
        dias_registro = max(1, len(dates_by_nucleo.get(nucleo, set())))
        lig = round(actual["lig"], 1)
        rede = round(actual["rede"], 1)
        ratios = []
        if planned_lig > 0:
            ratios.append(lig / planned_lig)
        if planned_rede > 0:
            ratios.append(rede / planned_rede)
        spi = round(sum(ratios) / len(ratios), 3) if ratios else 0.0
        ruas_total = max(1, len(scope["ruas"])) if scope["ruas"] else 1
        team_count = max(
            1, min(4, math.ceil(max(planned_rede, 1.0) / max(prod_rede * 8, 1.0)))
        )

        nucleos.append(
            {
                "nome": nucleo,
                "LA": 0.0,
                "LE": lig,
                "PRA": 0.0,
                "PRE": rede,
                "PVs": float(len(scope["pvs"])),
                "dias": dias_registro,
                "equipes": team_count,
                "lig": lig,
                "rede": rede,
                "lig_dia": round(lig / dias_registro, 2),
                "rede_dia": round(rede / dias_registro, 2),
                "spi": spi,
                "meta_lig": round(planned_lig, 1),
                "meta_rede": round(planned_rede, 1),
            }
        )

        for team_index in range(team_count):
            lig_share = lig / team_count
            rede_share = rede / team_count
            score = (lig_share + (rede_share / 10.0)) / dias_registro
            equipes.append(
                {
                    "nome": f"EQUIPE {team_index + 1}",
                    "nucleo": nucleo,
                    "LA": 0.0,
                    "LE": round(lig_share, 1),
                    "PRA": 0.0,
                    "PRE": round(rede_share, 1),
                    "PVs": 0.0,
                    "IHM": 0.0,
                    "dias": dias_registro,
                    "lig": round(lig_share, 1),
                    "rede": round(rede_share, 1),
                    "lig_dia": round(lig_share / dias_registro, 2),
                    "rede_dia": round(rede_share / dias_registro, 2),
                    "score": round(score, 2),
                    "ruas": max(1, math.ceil(ruas_total / team_count)),
                    "spi": spi,
                }
            )

    nucleos.sort(
        key=lambda item: (
            item["rede"],
            item["lig"],
            item.get("meta_rede", 0.0),
        ),
        reverse=True,
    )
    equipes.sort(
        key=lambda item: (item["score"], item["rede"], item["lig"]), reverse=True
    )

    end_date = curva_prev[-1]["d"] if curva_prev else start_date.isoformat()
    return {
        "gerado": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "obra": obra_nome,
        "origem": f"{len(trechos)} trechos canonicamente importados",
        "periodoInicio": start_date.isoformat(),
        "periodoFim": end_date,
        "trechosImportados": len(trechos),
        "metas": {
            "LA": 0,
            "LE": _safe_int(total_lig, 0),
            "PRA": 0,
            "PRE": round(total_rede, 1),
            "LIG": _safe_int(total_lig, 0),
            "REDE": round(total_rede, 1),
            "DIAS": planned_days,
            "LIG_DIA": max(1, _safe_int(math.ceil(lig_meta_dia), 1))
            if total_lig
            else 0,
            "REDE_DIA": round(rede_meta_dia, 1),
        },
        "curva_real": curva_real,
        "curva_prev": curva_prev,
        "prod_diaria": prod_diaria,
        "equipes": equipes,
        "nucleos": nucleos,
    }


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 8 â€” EXCEL 10 ABAS (sistema_sabesp_v5.py gerar_excel_v5)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


def _fill(hex_s: str):
    return PatternFill(
        fill_type="solid", start_color=hex_s.lstrip("#"), end_color=hex_s.lstrip("#")
    )


def _font(bold=False, size=11, color="000000", italic=False):
    return Font(bold=bold, size=size, color=color.lstrip("#"), italic=italic)


def _border(s="thin"):
    sd = Side(style=s)
    return Border(left=sd, right=sd, top=sd, bottom=sd)


def _align(h="left", v="center", wrap=False):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap)


AZUL = "1B3A6B"
AZUL_LT = "D6E4F0"
AZUL_MED = "2E75B6"
CIZA = "F2F2F2"
LARANJA = "D94F00"
VERDE = "00695C"
AMAR = "FFFF00"
VERMELHO = "C0392B"
BRANCO = "FFFFFF"


def gerar_excel(
    trechos_raw: List[Dict[str, Any]], cfg_in: Optional[Dict[str, Any]] = None
) -> str:
    c = {**CFG_OBRA, **(cfg_in or {})}

    # Enriquecer trechos com quantitativos
    rows = []
    for idx, t in enumerate(trechos_raw):
        q = calc_quant_trecho(t, c)
        rows.append({**t, **q, "idx": idx + 1})

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # â”€â”€ ABA 1 RESUMO â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws = wb.create_sheet("RESUMO")
    ws.sheet_view.showGridLines = False
    ws.merge_cells("A1:L1")
    ws["A1"] = f"ConstruData v16 â€” NeryFelipe â€” Rede de Esgoto SanitÃ¡rio"
    ws["A1"].font = _font(bold=True, size=14, color=BRANCO)
    ws["A1"].fill = _fill(AZUL)
    ws["A1"].alignment = _align("center", "center")
    ws.row_dimensions[1].height = 28

    kpis = [
        ("TRECHOS", len(rows), "A3"),
        ("EXTENSÃƒO(m)", round(sum(r["extensao"] for r in rows), 1), "C3"),
        ("ESC. (mÂ³)", round(sum(r["escavacao"] for r in rows), 1), "E3"),
        ("REAT.(mÂ³)", round(sum(r["reaterro"] for r in rows), 1), "G3"),
        ("ASFALTO(mÂ²)", round(sum(r["asfalto"] for r in rows), 1), "I3"),
        ("CUSTO BDI", round(sum(r["custoBDI"] for r in rows), 2), "K3"),
    ]
    for label, val, cell in kpis:
        col = cell[0]
        row_n = int(cell[1:])
        ws[f"{col}{row_n}"] = label
        ws[f"{col}{row_n}"].font = _font(bold=True, color=BRANCO, size=9)
        ws[f"{col}{row_n}"].fill = _fill(AZUL_MED)
        ws[f"{col}{row_n}"].alignment = _align("center", "center")
        ws[f"{col}{row_n + 1}"] = val
        ws[f"{col}{row_n + 1}"].font = _font(bold=True, size=14, color=AZUL)
        ws[f"{col}{row_n + 1}"].alignment = _align("center", "center")

    # â”€â”€ ABA 2 DETALHAMENTO â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws2 = wb.create_sheet("DETALHAMENTO")
    ws2.sheet_view.showGridLines = False
    ws2.merge_cells("A1:AH1")
    ws2["A1"] = "DETALHAMENTO POR TRECHO â€” ConstruData v16"
    ws2["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws2["A1"].fill = _fill(AZUL)
    ws2["A1"].alignment = _align("center", "center")

    hdrs = [
        "NÂ°",
        "Montante",
        "Jusante",
        "Rua",
        "DN(mm)",
        "Ext.(m)",
        "Prof.MÃ©d(m)",
        "Larg.Vala",
        "Esc.(mÂ³)",
        "Lastro",
        "Envolt.",
        "Brita",
        "Reat.(mÂ³)",
        "Asf.(mÂ²)",
        "Pass.(mÂ²)",
        "BGS(mÂ³)",
        "CBUQ(mÂ³)",
        "Esc.PV",
        "Conc.PV",
        "CT Mont.",
        "CT Jus.",
        "GI Mont.",
        "GI Jus.",
        "V.Manning",
        "Ï„(Pa)",
        "OK?",
        "Custo Sub",
        "Custo BDI",
        "Alertas",
    ]
    for col, h in enumerate(hdrs, 1):
        c_cell = ws2.cell(row=2, column=col, value=h)
        c_cell.font = _font(bold=True, size=8, color=BRANCO)
        c_cell.fill = _fill(AZUL)
        c_cell.alignment = _align("center", "center", wrap=True)
        c_cell.border = _border()
    ws2.row_dimensions[2].height = 28

    fill_ok = _fill("CCFFCC")
    fill_nok = _fill("FFCCCC")
    for i, r in enumerate(rows):
        dr = 3 + i
        vals = [
            r["idx"],
            r.get("montante", ""),
            r.get("jusante", ""),
            r.get("nomeRua", ""),
            r.get("dn", 200),
            r["extensao"],
            r["profMed"],
            r["largVala"],
            r["escavacao"],
            r["lastro"],
            r["envoltorio"],
            r["brita"],
            r["reaterro"],
            r["asfalto"],
            r["passeio"],
            r["bgs"],
            r["cbuq"],
            r["escPV"],
            r["concPV"],
            r.get("cotaTerrenoMontante", 0),
            r.get("cotaTerrenoJusante", 0),
            r.get("cotaFundoMontante", 0),
            r.get("cotaFundoJusante", 0),
            r["velManning"],
            r["tauPa"],
            "âœ“" if r["okHidro"] else "âœ—",
            r["custoSub"],
            r["custoBDI"],
            " | ".join(r["alertas"]) if r["alertas"] else "",
        ]
        for col, val in enumerate(vals, 1):
            cell = ws2.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8)
            cell.border = _border("hair")
            if col == 26:
                cell.fill = fill_ok if val == "âœ“" else fill_nok
                cell.font = _font(
                    size=9, bold=True, color=VERDE if val == "âœ“" else VERMELHO
                )
            elif i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)
        ws2.row_dimensions[dr].height = 13

    ws2.freeze_panes = "A3"
    ws2.auto_filter.ref = f"A2:{get_column_letter(len(hdrs))}{2 + len(rows)}"

    # â”€â”€ ABA 3 HIDRÃULICA â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws3 = wb.create_sheet("HIDRAULICA")
    ws3.sheet_view.showGridLines = False
    ws3.merge_cells("A1:M1")
    ws3["A1"] = "VERIFICAÃ‡ÃƒO HIDRÃULICA â€” ABNT NBR 9649:1986"
    ws3["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws3["A1"].fill = _fill(AZUL)
    ws3["A1"].alignment = _align("center", "center")

    h3 = [
        "NÂ°",
        "Mont.",
        "Jus.",
        "DN(mm)",
        "Ext.(m)",
        "Decl.(m/m)",
        "V-Manning(m/s)",
        "Vmin",
        "OK Vel",
        "Ï„(Pa)",
        "Ï„min",
        "OK Ï„",
        "OK GERAL",
    ]
    for col, h in enumerate(h3, 1):
        c_cell = ws3.cell(row=2, column=col, value=h)
        c_cell.font = _font(bold=True, size=9, color=BRANCO)
        c_cell.fill = _fill(AZUL)
        c_cell.alignment = _align("center", "center")
        c_cell.border = _border()
    for i, r in enumerate(rows):
        dr = 3 + i
        ok_vel = "âœ“" if r["velManning"] >= 0.6 or r["velManning"] == 0 else "âœ—"
        ok_tau = "âœ“" if r["tauPa"] >= 1.0 or r["tauPa"] == 0 else "âœ—"
        ok_g = "âœ“" if r["okHidro"] else "âœ—"
        vals = [
            r["idx"],
            r.get("montante", ""),
            r.get("jusante", ""),
            r.get("dn", 200),
            r["extensao"],
            round(r["declividade"], 5),
            r["velManning"],
            CFG_OBRA["v_min_ms"],
            ok_vel,
            r["tauPa"],
            CFG_OBRA["tau_min_pa"],
            ok_tau,
            ok_g,
        ]
        for col, val in enumerate(vals, 1):
            cell = ws3.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8)
            cell.border = _border("hair")
            if col in [9, 12, 13]:
                cell.fill = fill_ok if val == "âœ“" else fill_nok
                cell.font = _font(
                    size=9, bold=True, color=VERDE if val == "âœ“" else VERMELHO
                )
            elif i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)
        ws3.row_dimensions[dr].height = 13

    ok_c = sum(1 for r in rows if r["okHidro"])
    ws3.merge_cells(f"A{3 + len(rows)}:M{3 + len(rows)}")
    ws3[f"A{3 + len(rows)}"] = (
        f"RESULTADO: {ok_c}/{len(rows)} ({100 * ok_c / max(len(rows), 1):.1f}%) conforme"
    )
    ws3[f"A{3 + len(rows)}"].font = _font(bold=True, size=10, color=BRANCO)
    ws3[f"A{3 + len(rows)}"].fill = _fill(VERDE if ok_c == len(rows) else LARANJA)
    ws3.freeze_panes = "A3"

    # â”€â”€ ABA 4 ORÃ‡AMENTO â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws4 = wb.create_sheet("ORCAMENTO")
    ws4.sheet_view.showGridLines = False
    ws4.merge_cells("A1:J1")
    ws4["A1"] = (
        f"ORÃ‡AMENTO â€” BDI {CFG_OBRA['bdi_percentual']:.1f}% â€” SINAPI/SABESP SP 2025"
    )
    ws4["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws4["A1"].fill = _fill(AZUL)
    ws4["A1"].alignment = _align("center", "center")

    h4 = [
        "NÂ°",
        "Trecho",
        "DN",
        "Ext.(m)",
        "Esc.R$",
        "Reat.R$",
        "Asf.R$",
        "Tubo R$",
        "PV R$",
        "Sub R$",
        "BDI R$",
        "% do Total",
    ]
    for col, h in enumerate(h4, 1):
        cell = ws4.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO)
        cell.fill = _fill(AZUL)
        cell.alignment = _align("center", "center")
        cell.border = _border()

    total_bdi = sum(r["custoBDI"] for r in rows)
    for i, r in enumerate(rows):
        dr = 3 + i
        vals = [
            r["idx"],
            f"{r.get('montante', '')}â†’{r.get('jusante', '')}",
            r.get("dn", 200),
            r["extensao"],
            round(r["escavacao"] * CFG_OBRA["custo_escavacao_m3"], 2),
            round(r["reaterro"] * CFG_OBRA["custo_reaterro_m3"], 2),
            round(r["asfalto"] * CFG_OBRA["custo_asfalto_m2"], 2),
            round(r["extensao"] * CFG_OBRA["custo_tubo_200_m"], 2),
            round(CFG_OBRA["custo_pv_un"], 2),
            r["custoSub"],
            r["custoBDI"],
            round(r["custoBDI"] / total_bdi * 100, 2) if total_bdi else 0,
        ]
        fmts = {
            5: "R$ #,##0.00",
            6: "R$ #,##0.00",
            7: "R$ #,##0.00",
            8: "R$ #,##0.00",
            9: "R$ #,##0.00",
            10: "R$ #,##0.00",
            11: "R$ #,##0.00",
            12: "0.0",
        }
        for col, val in enumerate(vals, 1):
            cell = ws4.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8)
            cell.border = _border("hair")
            if col in fmts:
                cell.number_format = fmts[col]
            if i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)
        ws4.row_dimensions[dr].height = 13

    # Total
    tr = 3 + len(rows)
    ws4.cell(row=tr, column=1, value="TOTAL").font = _font(bold=True, color=BRANCO)
    ws4.cell(row=tr, column=1).fill = _fill(AZUL)
    ws4.cell(row=tr, column=11, value=round(total_bdi, 2))
    ws4.cell(row=tr, column=11).font = _font(bold=True, color=BRANCO)
    ws4.cell(row=tr, column=11).fill = _fill(AZUL)
    ws4.cell(row=tr, column=11).number_format = "R$ #,##0.00"
    ws4.freeze_panes = "A3"

    # â”€â”€ ABA 5 SINAPI â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws5 = wb.create_sheet("SINAPI_SP_2025")
    ws5.sheet_view.showGridLines = False
    ws5.merge_cells("A1:E1")
    ws5["A1"] = "TABELA SINAPI â€” SP â€” Jan/2025"
    ws5["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws5["A1"].fill = _fill(AZUL)
    ws5["A1"].alignment = _align("center", "center")
    for col, h in enumerate(
        ["CÃ³digo", "DescriÃ§Ã£o", "Unidade", "PreÃ§o Ref. (R$)", "Faixa"], 1
    ):
        cell = ws5.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO)
        cell.fill = _fill(AZUL_MED)
        cell.alignment = _align("center", "center")
    for i, s in enumerate(SINAPI_BASE):
        dr = 3 + i
        vals = [s["codigo"], s["descricao"], s["unidade"], s["preco_ref"], s["faixa"]]
        for col, val in enumerate(vals, 1):
            cell = ws5.cell(row=dr, column=col, value=val)
            cell.font = _font(size=9)
            cell.border = _border("hair")
            if col == 4:
                cell.number_format = "R$ #,##0.00"
            if i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)

    # â”€â”€ ABA 6 BDI â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws6 = wb.create_sheet("BDI_TCU")
    ws6.sheet_view.showGridLines = False
    ws6.merge_cells("A1:D1")
    ws6["A1"] = "BDI â€” AcÃ³rdÃ£o TCU 2622/2013"
    ws6["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws6["A1"].fill = _fill(AZUL)
    ws6["A1"].alignment = _align("center", "center")
    bdi_items = [
        ("AdministraÃ§Ã£o Central", "AC", 8.0),
        ("Seguro e Garantias", "SG", 0.7),
        ("Risco e Imprevistos", "RI", 2.0),
        ("Despesas Financeiras", "DF", 1.5),
        ("Lucro", "L", 10.0),
        ("Tributos (ISS+PIS+COFINS)", "T", 3.5),
    ]
    for col, h in enumerate(["Componente", "Sigla", "% (editÃ¡vel)", "Obs."], 1):
        cell = ws6.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO)
        cell.fill = _fill(AZUL_MED)
    for i, (nome, sig, val) in enumerate(bdi_items):
        dr = 3 + i
        for col, v in enumerate(
            [nome, sig, val, "EditÃ¡vel â€” altere e rode o Python"], 1
        ):
            cell = ws6.cell(row=dr, column=col, value=v)
            cell.font = _font(size=9)
            cell.border = _border("hair")
            if col == 3:
                cell.fill = _fill(AMAR)
                cell.font = _font(size=10, bold=True, color="0000FF")
                cell.number_format = "0.00"
    ac, sg, ri, df_, l, t = [x[2] for x in bdi_items]
    bdi_calc = (
        (1 + (ac + sg + ri + df_) / 100) * (1 + l / 100) / (1 - t / 100) - 1
    ) * 100
    ws6.cell(row=10, column=1, value="BDI CALCULADO (%) =")
    ws6.cell(row=10, column=1).font = _font(bold=True, size=11, color=AZUL)
    ws6.cell(row=10, column=3, value=round(bdi_calc, 2))
    ws6.cell(row=10, column=3).font = _font(bold=True, size=13, color=LARANJA)
    ws6.cell(row=10, column=3).number_format = "0.00"
    ws6.cell(row=11, column=1, value="Faixa TCU obras saneamento: 22% â€“ 32%")
    ws6.cell(row=11, column=1).font = _font(size=9, italic=True, color=AZUL_MED)

    # â”€â”€ ABA 7 CRONOGRAMA â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws7 = wb.create_sheet("CRONOGRAMA")
    ws7.sheet_view.showGridLines = False
    ws7.merge_cells("A1:L1")
    ws7["A1"] = "CRONOGRAMA FÃSICO â€” SEQUENCIAL"
    ws7["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws7["A1"].fill = _fill(AZUL)
    ws7["A1"].alignment = _align("center", "center")

    cron = calc_cronograma(trechos_raw, c)
    for col, h in enumerate(
        ["NÂ°", "Montante", "Jusante", "Ext.(m)", "Dur.(dias)", "InÃ­cio", "Fim"], 1
    ):
        cell = ws7.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO)
        cell.fill = _fill(AZUL_MED)
        cell.alignment = _align("center", "center")
    for i, (t_raw, cron_t) in enumerate(zip(trechos_raw, cron["trechos"])):
        dr = 3 + i
        vals = [
            i + 1,
            t_raw.get("montante", ""),
            t_raw.get("jusante", ""),
            t_raw.get("extensao", 0),
            cron_t["durDias"],
            cron_t["dataInicio"],
            cron_t["dataFim"],
        ]
        for col, val in enumerate(vals, 1):
            cell = ws7.cell(row=dr, column=col, value=val)
            cell.font = _font(size=9)
            cell.border = _border("hair")
            if i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)

    status_row = 3 + len(trechos_raw) + 1
    ws7.cell(
        row=status_row,
        column=1,
        value=f"{'âš  ATRASADO' if cron['atraso'] else 'âœ“ NO PRAZO'} | TÃ©rmino: {cron['dataFimCalc']} | {cron['prazoCalc']} DU calc. / {cron['prazoContratual']} DU contratual",
    )
    ws7.cell(row=status_row, column=1).fill = _fill(
        LARANJA if cron["atraso"] else VERDE
    )
    ws7.cell(row=status_row, column=1).font = _font(bold=True, color=BRANCO)
    ws7.freeze_panes = "A3"

    # â”€â”€ ABA 8 MATERIAIS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws8 = wb.create_sheet("MATERIAIS")
    ws8.sheet_view.showGridLines = False
    ws8.merge_cells("A1:F1")
    ws8["A1"] = "LISTA DE MATERIAIS CONSOLIDADA"
    ws8["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws8["A1"].fill = _fill(AZUL)
    ws8["A1"].alignment = _align("center", "center")
    mat_data = [
        (
            "Tubo PVC DN 200mm",
            "m",
            round(sum(r["extensao"] for r in rows), 1),
            CFG_OBRA["custo_tubo_200_m"],
        ),
        (
            "Areia fina lavada (lastro)",
            "mÂ³",
            round(sum(r["lastro"] for r in rows), 2),
            85.0,
        ),
        (
            "Areia fina lavada (envoltÃ³rio)",
            "mÂ³",
            round(sum(r["envoltorio"] for r in rows), 2),
            85.0,
        ),
        ("Brita nÂ°1 (dreno)", "mÂ³", round(sum(r["brita"] for r in rows), 2), 120.0),
        (
            "Concreto fck=20MPa (PVs)",
            "mÂ³",
            round(sum(r["concPV"] for r in rows), 2),
            418.0,
        ),
        ("CBUQ usinado", "mÂ³", round(sum(r["cbuq"] for r in rows), 2), 380.0),
        (
            "Base granular BGS",
            "mÂ³",
            round(sum(r["bgs"] for r in rows) * 0.15, 2),
            95.0,
        ),
        ("Anel PV prÃ©-moldado", "un", len(rows) * 4, 350.0),
        ("Tampa ferro fundido", "un", len(rows), 420.0),
    ]
    for col, h in enumerate(
        ["Material", "Un.", "Qtd.", "Custo Unit.", "Total S/BDI", "Total C/BDI"], 1
    ):
        cell = ws8.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO)
        cell.fill = _fill(AZUL_MED)
    bdi_f = 1 + CFG_OBRA["bdi_percentual"] / 100
    for i, (mat, un, qtd, cu) in enumerate(mat_data):
        dr = 3 + i
        sub = qtd * cu
        for col, val in enumerate(
            [mat, un, qtd, cu, round(sub, 2), round(sub * bdi_f, 2)], 1
        ):
            cell = ws8.cell(row=dr, column=col, value=val)
            cell.font = _font(size=9)
            cell.border = _border("hair")
            if col in [4, 5, 6]:
                cell.number_format = "R$ #,##0.00"
            if i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)

    # â”€â”€ ABA 9 OS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws9 = wb.create_sheet("ORDENS_SERVICO")
    ws9.sheet_view.showGridLines = False
    ws9.merge_cells("A1:J1")
    ws9["A1"] = "ORDENS DE SERVIÃ‡O â€” PV a PV"
    ws9["A1"].font = _font(bold=True, size=12, color=BRANCO)
    ws9["A1"].fill = _fill(AZUL)
    ws9["A1"].alignment = _align("center", "center")
    for col, h in enumerate(
        [
            "OS",
            "Montante",
            "Jusante",
            "Rua",
            "DN",
            "Ext.",
            "Prof.MÃ©d",
            "Vol.Esc.",
            "Custo BDI",
            "Status",
        ],
        1,
    ):
        cell = ws9.cell(row=2, column=col, value=h)
        cell.font = _font(bold=True, size=9, color=BRANCO)
        cell.fill = _fill(AZUL)
        cell.alignment = _align("center", "center")
    for i, r in enumerate(rows):
        dr = 3 + i
        vals = [
            f"OS-{i + 1:03d}",
            r.get("montante", ""),
            r.get("jusante", ""),
            r.get("nomeRua", ""),
            r.get("dn", 200),
            r["extensao"],
            r["profMed"],
            r["escavacao"],
            r["custoBDI"],
            "Planejado",
        ]
        for col, val in enumerate(vals, 1):
            cell = ws9.cell(row=dr, column=col, value=val)
            cell.font = _font(size=8)
            cell.border = _border("hair")
            if col == 9:
                cell.number_format = "R$ #,##0.00"
            if i % 2 == 0:
                cell.fill = _fill("EEF2FF")
            else:
                cell.fill = _fill(CIZA)
        ws9.row_dimensions[dr].height = 13

    # â”€â”€ ABA 10 LOG â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    ws10 = wb.create_sheet("LOG")
    ws10.sheet_view.showGridLines = False
    ws10.merge_cells("A1:A1")
    ws10["A1"] = (
        f"LOG â€” ConstruData v16 â€” {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}"
    )
    ws10["A1"].font = _font(bold=True, size=11, color=BRANCO)
    ws10["A1"].fill = _fill(AZUL)
    with _lock:
        for i, lg in enumerate(_mensagens[-200:]):
            row_n = 2 + i
            ws10.cell(
                row=row_n, column=1, value=f"[{lg['nivel']}] [{lg['ts']}] {lg['msg']}"
            )
            ws10.cell(row=row_n, column=1).font = Font(
                size=8,
                name="Courier New",
                color=(
                    VERMELHO
                    if lg["nivel"] == "ERROR"
                    else LARANJA
                    if lg["nivel"] == "WARN"
                    else "000000"
                ),
            )
    ws10.column_dimensions["A"].width = 120

    # Ajuste geral de colunas
    for ws_ref in [ws, ws2, ws3, ws4, ws5, ws6, ws7, ws8, ws9, ws10]:
        for col in range(1, 35):
            letra = get_column_letter(col)
            if ws_ref.column_dimensions[letra].width < 4:
                ws_ref.column_dimensions[letra].width = 11

    caminho = str(
        OUTPUT_DIR
        / f"ConstruData_v15_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
    )
    wb.save(caminho)
    log(f"Excel salvo â†’ {caminho} (10 abas)")
    return caminho


# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# MÃ“DULO 9 â€” SCRIPTS AutoLISP (sistema_sabesp_v5.py gerar_scripts_lisp)
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

LISP_EXTRAIR = r""";;; extrair_prosaneamento_v5.lsp â€” ConstruData v16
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
  (setq caminho (getstring T "\nCSV de saÃ­da (ex: C:/TEMP/rede.csv): "))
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
  (alert (strcat "ExportaÃ§Ã£o OK!\nArquivo: " caminho))
  (princ)
)
(princ "\n[ConstruData v16] EXTRAI_REDE carregado.")
"""

GMS_TEMPLATE = """// ConstruData v16 â€” Global Mapper Script
// Projeto: {projeto}
// Gerado:  {data}
SET_PROJ EPSG:31983
IMPORT FILENAME="{csv_pvs}" TYPE=ASCII LABEL_FIELD="PV_ID" COORD_FIELD_X="X" COORD_FIELD_Y="Y"
IMPORT FILENAME="{csv_trechos}" TYPE=ASCII
SHOW_MESSAGE MSG="ConstruData v16 â€” dados importados!"
"""

# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
# ROTAS DA API
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•


@app.route("/")
def root():
    return jsonify(
        {
            "status": "ok",
            "versao": "ConstruData v17",
            "endpoints": [
                "/api/calcular_os",
                "/api/processar_dxf",
                "/api/processar_dxf_stream",
                "/api/gerar_excel",
                "/api/hidraulica",
                "/api/quantitativos",
                "/api/cronograma",
                "/api/cronograma_cpm",
                "/api/cronograma_trechos",
                "/api/validar",
                "/api/trechos",
                "/api/rdos",
                "/api/upload",
                "/api/logs",
                "/api/sinapi",
                "/api/bdi",
                "/api/construplan",
                "/api/construplan_snapshot",
                "/api/construplan_rdos",
                "/api/integracao_construplan",
                "/api/hidronetwork_notas",
                "/api/os_from_construplan",
                "/api/exportar_lisp",
                "/api/exportar_gms",
            ],
        }
    )


@app.route("/api/calcular_os", methods=["POST"])
def api_calcular_os():
    """Calcula OS SANEPAR completa â€” port do engine.ts calcOSE()"""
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
            content = _decode_text_bytes(request.files["file"].read())
        else:
            content = (request.get_json(silent=True) or {}).get("content", "")
        if not content:
            return jsonify({"ok": False, "erro": "Conteúdo DXF vazio"}), 400
        result = _process_dxf_content(content)
        return jsonify({"ok": True, **result})
    except Exception as e:
        log(f"processar_dxf: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/processar_dxf_stream", methods=["POST"])
def api_processar_dxf_stream():
    """
    Parser DXF com streaming e progresso em tempo real (SSE).
    Para arquivos grandes (>10MB, 27km+ de rede).

    Retorna Server-Sent Events com progresso:
    event: progress
    data: {"percent": 25.5, "pvs": 150, "tubos": 200, "message": "Processando..."}

    event: complete
    data: {"ok": true, "trechos": [...], "pvs": {...}, "layers": [...]}
    """
    try:
        from engines.dxf_stream_parser import parse_dxf_stream, ParseProgress

        if "file" not in request.files:
            return jsonify({"ok": False, "erro": "Arquivo não fornecido"}), 400

        file = request.files["file"]
        temp_path = UPLOAD_DIR / f"dxf_temp_{int(time.time())}.dxf"

        # Salvar arquivo temporário
        file.save(str(temp_path))


@app.route("/api/importar_cad_gis", methods=["POST"])
def api_importar_cad_gis():
    """
    Importação universal CAD/GIS.
    
    Formatos suportados:
    - DXF (AutoCAD, Civil 3D)
    - DWG (via ezdxf)
    - LandXML (Civil 3D, Topografia)
    - Shapefile, GeoPackage (QGIS, ArcGIS)
    - KML/KMZ (Google Earth, Global Mapper)
    
    Retorna trechos, PVs, layers e metadata.
    """
    try:
        from engines.cad_gis_import import importar_arquivo_cad_gis
        
        if "file" not in request.files:
            return jsonify({"ok": False, "erro": "Arquivo não fornecido"}), 400
        
        file = request.files["file"]
        formato = request.form.get('format', '').lower()
        
        # Salvar arquivo temporário
        temp_path = UPLOAD_DIR / f"cad_gis_{int(time.time())}_{file.filename}"
        file.save(str(temp_path))
        
        # Importar
        result = importar_arquivo_cad_gis(str(temp_path), formato if formato else None)
        
        # Limpar arquivo temporário
        try:
            temp_path.unlink()
        except:
            pass
        
        return jsonify({
            "ok": True,
            "trechos": result.trechos,
            "pvs": result.pvs,
            "layers": result.layers,
            "errors": result.errors,
            "warnings": result.warnings,
            "metadata": result.metadata,
        }), 200
        
    except Exception as e:
        log(f"importar_cad_gis: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500
        file_size = temp_path.stat().st_size

        log(f"processar_dxf_stream: arquivo {file_size / 1024 / 1024:.2f}MB")

        def generate():
            try:
                for progress, result in parse_dxf_stream(
                    file_path=str(temp_path),
                    use_parallel=True,
                ):
                    # Enviar evento de progresso
                    yield f"event: progress\ndata: {json.dumps({
                        'percent': progress.percent,
                        'pvs': progress.pvs_found,
                        'tubos': progress.tubos_found,
                        'message': progress.message,
                        'elapsed': progress.elapsed_seconds,
                    })}\n\n"

                    if result:
                        # Construir trechos
                        pv_nomes = {}
                        for h, pv in sorted(result.pvs.items(), key=lambda x: x[1].pi):
                            pv_nomes[h] = f"PV-{int(pv.pi):02d}"

                        trechos = []
                        ref_z = 0.0

                        for idx, t in enumerate(result.tubos):
                            hm = t.pv_handles[0] if t.pv_handles else ""
                            hj = t.pv_handles[1] if len(t.pv_handles) > 1 else ""
                            pvm = result.pvs.get(hm)
                            pvj = result.pvs.get(hj)

                            nome_mont = pv_nomes.get(hm, f"PV-M{idx + 1}")
                            nome_jus = pv_nomes.get(hj, f"PV-J{idx + 1}")

                            ctm = ref_z + pvm.ct_off if pvm else 0.0
                            ctj = ref_z + pvj.ct_off if pvj else 0.0
                            cfm = ref_z + pvm.cf_off if pvm else 0.0
                            cfj = ref_z + pvj.cf_off if pvj else 0.0
                            pf = pvm.pf if pvm else 0.6

                            try:
                                dn = int(t.dn) if str(t.dn).isdigit() else 200
                            except ValueError:
                                dn = 200

                            decl_calc = abs(cfm - cfj) / t.ext if t.ext > 0 else t.decl_pm / 1000

                            trechos.append({
                                "montante": nome_mont,
                                "jusante": nome_jus,
                                "extensao": t.ext,
                                "dn": dn,
                                "material": "PVC",
                                "cotaTerrenoMontante": round(ctm, 3),
                                "cotaTerrenoJusante": round(ctj, 3),
                                "cotaFundoMontante": round(cfm, 3),
                                "cotaFundoJusante": round(cfj, 3),
                                "profundidade": round(pf, 2),
                                "declividade": round(decl_calc, 6),
                                "nomeRua": t.rua or "",
                                "coordX": t.vertices[0][0] if t.vertices else 0.0,
                                "coordY": t.vertices[0][1] if t.vertices else 0.0,
                                "coordXJusante": t.vertices[-1][0] if t.vertices else 0.0,
                                "coordYJusante": t.vertices[-1][1] if t.vertices else 0.0,
                                "vertices": [{"x": v[0], "y": v[1]} for v in t.vertices],
                                "vinculado": bool(hm and hj and hm in result.pvs and hj in result.pvs),
                                "tipoAcessorio": "PV",
                            })

                        # Enviar resultado final
                        yield f"event: complete\ndata: {json.dumps({
                            'ok': True,
                            'trechos': trechos,
                            'pvs': {h: {'x': pv.x, 'y': pv.y, 'pi': pv.pi} for h, pv in result.pvs.items()},
                            'layers': list(result.layers),
                            'pv_count': len(result.pvs),
                            'tubo_count': len(result.tubos),
                            'errors': result.errors,
                        })}\n\n"

                        # Limpar arquivo temporário
                        try:
                            temp_path.unlink()
                        except:
                            pass

            except Exception as e:
                yield f"event: error\ndata: {json.dumps({'erro': str(e)})}\n\n"
                log(f"processar_dxf_stream error: {e}", "ERROR")

        return Response(
            generate(),
            mimetype="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            }
        )

    except Exception as e:
        log(f"processar_dxf_stream: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500


@app.route("/api/construplan")
def api_construplan():
    """Serve o HTML base do ConstruPlan dentro do ConstruData."""
    if not CONSTRUPLAN_FILE.exists():
        return jsonify(
            {"ok": False, "erro": f"Arquivo não encontrado: {CONSTRUPLAN_FILE}"}
        ), 404
    return send_file(str(CONSTRUPLAN_FILE), mimetype="text/html; charset=utf-8")


@app.route("/api/construplan_snapshot")
def api_construplan_snapshot():
    """Entrega snapshot real do ConstruPlan a partir do storage canônico."""
    try:
        return jsonify(_build_construplan_snapshot())
    except Exception as exc:
        log(f"construplan_snapshot: {exc}\n{traceback.format_exc()}", "ERROR")
        return jsonify({"ok": False, "erro": str(exc)}), 500


@app.route("/api/construplan_rdos", methods=["GET", "POST", "PUT", "DELETE"])
def api_construplan_rdos():
    """Storage dos RDOs manuais digitados diretamente no ConstruPlan."""
    arq = OUTPUT_DIR / "rdos_construplan.json"
    if request.method == "GET":
        return jsonify(_load_json_file(arq, []))
    if request.method in ("POST", "PUT"):
        rdos = request.get_json(silent=True)
        if not isinstance(rdos, list):
            return jsonify({"ok": False, "erro": "Payload deve ser lista"}), 400
        arq.write_text(json.dumps(rdos, ensure_ascii=False, indent=2), "utf-8")
        log(f"RDOs do ConstruPlan salvos: {len(rdos)}")
        return jsonify({"ok": True, "n": len(rdos)})
    if request.method == "DELETE":
        arq.write_text("[]", "utf-8")
        log("RDOs do ConstruPlan limpos")
        return jsonify({"ok": True})
    return jsonify({"ok": False, "erro": "Método não suportado"}), 405


@app.route("/api/integracao_construplan", methods=["GET", "POST"])
def api_integracao_construplan():
    """
    Integração completa ConstruPlan ↔ ConstruData.

    GET: Retorna projeto completo (trechos + config + rdos + snapshot)
    POST: Salva projeto completo vindo do ConstruPlan
    """
    arq_projeto = OUTPUT_DIR / "projeto_construplan.json"

    if request.method == "GET":
        try:
            projeto = _load_json_file(arq_projeto, None)
            if projeto is None:
                # Carrega do storage canônico se não existir projeto salvo
                projeto = {
                    "trechos": _load_saved_trechos(),
                    "config": _load_saved_config(),
                    "rdos": _load_json_file(OUTPUT_DIR / "rdos_construplan.json", []),
                    "snapshot": _build_construplan_snapshot(),
                }
            return jsonify({"ok": True, "projeto": projeto})
        except Exception as exc:
            log(f"integracao_construplan GET: {exc}", "ERROR")
            return jsonify({"ok": False, "erro": str(exc)}), 500

    if request.method == "POST":
        try:
            data = request.get_json(silent=True) or {}

            # Salvar trechos
            if "trechos" in data and isinstance(data["trechos"], list):
                trechos_file = OUTPUT_DIR / "trechos_projeto.json"
                trechos_file.write_text(
                    json.dumps(data["trechos"], ensure_ascii=False, indent=2), "utf-8"
                )
                log(f"Trechos salvos: {len(data['trechos'])}")

            # Salvar config
            if "config" in data and isinstance(data["config"], dict):
                config_file = OUTPUT_DIR / "config_obra.json"
                config_file.write_text(
                    json.dumps(data["config"], ensure_ascii=False, indent=2), "utf-8"
                )
                log("Configuração da obra salva")

            # Salvar RDOs
            if "rdos" in data and isinstance(data["rdos"], list):
                rdos_file = OUTPUT_DIR / "rdos_construplan.json"
                rdos_file.write_text(
                    json.dumps(data["rdos"], ensure_ascii=False, indent=2), "utf-8"
                )
                log(f"RDOs salvos: {len(data['rdos'])}")

            # Salvar projeto completo
            arq_projeto.write_text(
                json.dumps(data, ensure_ascii=False, indent=2), "utf-8"
            )

            log("Projeto ConstruPlan salvo com sucesso")
            return jsonify({"ok": True, "mensagem": "Projeto salvo"})

        except Exception as exc:
            log(f"integracao_construplan POST: {exc}", "ERROR")
            return jsonify({"ok": False, "erro": str(exc)}), 500

    return jsonify({"ok": False, "erro": "Método não suportado"}), 405


@app.route("/api/hidronetwork_notas", methods=["POST"])
def api_hidronetwork_notas():
    """
    Gera Notas de Serviço HydroNetwork a partir dos dados do ConstruPlan.
    Retorna array de notas no formato HydroNetwork.
    """
    try:
        data = request.get_json(silent=True) or {}
        trechos = data.get("trechos", [])
        config = data.get("config", {})

        if not trechos:
            return jsonify({"ok": False, "erro": "Sem trechos para gerar notas"}), 400

        # Gerar notas de serviço no formato HydroNetwork
        notas = []
        for i, trecho in enumerate(trechos):
            nota = {
                "id": f"NS-{i + 1:04d}",
                "trecho": trecho.get("nome", f"Trecho {i + 1}"),
                "montante": trecho.get("montante", ""),
                "jusante": trecho.get("jusante", ""),
                "extensao": float(trecho.get("extensao", 0)),
                "diametro": float(trecho.get("diametro", trecho.get("dn", 200))),
                "material": trecho.get("material", "PVC"),
                "declividade": float(trecho.get("declividade", 0.5)),
                "profundidade_media": float(trecho.get("profundidade", 1.5)),
                "tipo_vala": trecho.get("tipo_vala", "tradicional"),
                "pavimento": trecho.get("pavimento", "não pavimentado"),
                "status": "pending",
                "observacoes": [],
            }

            # Adicionar observações de validação
            if float(trecho.get("tensao_trativa", 0)) < 1.0:
                nota["observacoes"].append(
                    {
                        "tipo": "warning",
                        "msg": "Tensão trativa abaixo do mínimo (NBR 9649)",
                    }
                )

            if float(trecho.get("velocidade", 0)) < 0.6:
                nota["observacoes"].append(
                    {"tipo": "warning", "msg": "Velocidade abaixo da recomendada"}
                )

            notas.append(nota)

        log(f"Notas de Serviço geradas: {len(notas)}")
        return jsonify({"ok": True, "notas": notas})

    except Exception as exc:
        log(f"hidronetwork_notas: {exc}", "ERROR")
        return jsonify({"ok": False, "erro": str(exc)}), 500


@app.route("/api/os_from_construplan", methods=["POST"])
def api_os_from_construplan():
    """
    Calcula OS SANEPAR a partir de um trecho selecionado do ConstruPlan.
    Recebe dados do trecho e retorna cálculo completo da OS.
    """
    try:
        data = request.get_json(silent=True) or {}

        # Extrair dados do trecho para formato da OS
        trecho = data.get("trecho", {})
        dn_base = float(
            trecho.get(
                "dn",
                trecho.get(
                    "diametro",
                    trecho.get("diametro_mont", trecho.get("diametro_jus", 200)),
                ),
            )
        )
        material = trecho.get("material", "PVC")
        rua = trecho.get("nomeRua", trecho.get("rua", "SEM RUA"))

        mont = {
            "nome": _safe_text(trecho.get("montante"), "PV-M"),
            "ct": _safe_float(
                trecho.get("cotaTerrenoMontante", trecho.get("ct_mont")),
                100.0,
            ),
            "gi": _safe_float(
                trecho.get("cotaFundoMontante", trecho.get("gi_mont")),
                98.0,
            ),
            "dn": _safe_float(
                trecho.get("diametro_mont", trecho.get("dn_mont", dn_base)),
                dn_base,
            ),
            "mat": _safe_text(trecho.get("material_mont"), material),
            "rua": _safe_text(trecho.get("rua_mont"), rua),
        }

        jus = {
            "nome": _safe_text(trecho.get("jusante"), "PV-J"),
            "ct": _safe_float(
                trecho.get("cotaTerrenoJusante", trecho.get("ct_jus")),
                99.5,
            ),
            "gi": _safe_float(
                trecho.get("cotaFundoJusante", trecho.get("gi_jus")),
                97.5,
            ),
            "dn": _safe_float(
                trecho.get("diametro_jus", trecho.get("dn_jus", dn_base)),
                dn_base,
            ),
            "mat": _safe_text(trecho.get("material_jus"), material),
            "rua": _safe_text(trecho.get("rua_jus"), rua),
        }

        cfg = {
            "numOS": _safe_text(
                trecho.get("numOS"),
                f"OS-{_safe_text(trecho.get('montante'), '0001')}",
            ),
            "extensao": _safe_float(trecho.get("extensao"), 50.0),
            "espacamento": _safe_float(trecho.get("espacamento"), 20.0),
            "arPadrao": _safe_float(trecho.get("arPadrao"), 0.2),
            "pop": _safe_float(trecho.get("pop"), 2000.0),
            "taxa": _safe_float(trecho.get("taxa"), 180.0),
            "k1": _safe_float(trecho.get("k1"), 1.2),
            "k2": _safe_float(trecho.get("k2"), 1.5),
            "coef": _safe_float(trecho.get("coef"), 0.8),
        }

        # Chamar cálculo da OS
        os_data = {"mont": mont, "jus": jus, "cfg": cfg}
        result = calc_ose(os_data)

        log(f"OS calculada para trecho: {trecho.get('nome', 'N/A')}")
        return jsonify({"ok": True, "os": result, "input": os_data})

    except Exception as exc:
        log(f"os_from_construplan: {exc}", "ERROR")
        return jsonify({"ok": False, "erro": str(exc)}), 500


@app.route("/api/gerar_excel", methods=["POST"])
def api_gerar_excel():
    """Gera Excel 10 abas com todos os quantitativos e cronograma"""
    try:
        data = request.get_json()
        trechos = data.get("trechos", [])
        cfg_in = data.get("cfg", {})
        if not trechos:
            return jsonify({"ok": False, "erro": "Sem trechos"}), 400
        path = gerar_excel(trechos, cfg_in)
        return send_file(
            path,
            as_attachment=True,
            download_name=Path(path).name,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    except Exception as e:
        log(f"gerar_excel: {e}\n{traceback.format_exc()}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500


@app.route("/api/hidraulica", methods=["POST"])
def api_hidraulica():
    """Manning + lÃ¢mina parcial + tensÃ£o trativa â€” ABNT NBR 9649"""
    try:
        d = request.get_json()
        dn_m = float(d.get("dn", 200)) / 1000
        decl_mm = float(d.get("declividade", 5))
        n = float(d.get("n", 0.013))
        q_ls = float(d.get("q", 0))
        result = hydro(dn_m, decl_mm, n, q_ls)
        result["ok_vel"] = result["vel"] >= 0.6 or result["vel"] == 0
        result["ok_tau"] = result["tt"] >= 1.0 or result["tt"] == 0
        return jsonify({"ok": True, **result})
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/quantitativos", methods=["POST"])
def api_quantitativos():
    """Quantitativos completos de um ou mÃºltiplos trechos"""
    try:
        d = request.get_json()
        trechos = d.get("trechos") or [d]
        cfg_in = d.get("cfg", {})
        results = [calc_quant_trecho(t, {**CFG_OBRA, **cfg_in}) for t in trechos]
        return jsonify({"ok": True, "results": results})
    except Exception as e:
        log(f"quantitativos: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/cronograma_cpm", methods=["POST"])
def api_cronograma_cpm():
    body = request.get_json(silent=True) or {}
    tasks = body.get("tasks", [])
    try:
        result = compute_cpm(tasks)
        return jsonify(result), 200
    except Exception as e:
        log(f"cronograma_cpm: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/cronograma_trechos", methods=["POST"])
def api_cronograma_trechos():
    """
    Calcula cronograma CPM vinculado a trechos reais da obra.
    
    Gera automaticamente tarefas de:
    - Escavação
    - Assentamento de tubo
    - Reaterro
    - Pavimentação
    
    Com dependências baseadas em sequência hidráulica.
    """
    try:
        body = request.get_json(silent=True) or {}
        trechos = body.get("trechos", [])
        incluir_pvs = body.get("incluir_pvs", True)
        data_inicio = body.get("data_inicio", None)
        
        if not trechos:
            return jsonify({"ok": False, "erro": "Nenhum trecho fornecido"}), 400
        
        from engines.cronograma_trechos import calcular_cronograma_trechos
        
        result = calcular_cronograma_trechos(
            trechos_raw=trechos,
            incluir_pvs=incluir_pvs,
            data_inicio=data_inicio,
        )
        
        return jsonify(result), 200
        
    except Exception as e:
        log(f"cronograma_trechos: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500


@app.route("/api/validar", methods=["POST"])
def api_validar():
    """ValidaÃ§Ãµes ABNT NBR 9649 + engenharia por trecho"""
    try:
        d = request.get_json()
        trechos = d.get("trechos") or [d]
        resultados = []
        for t in trechos:
            erros = []
            avisos = []
            ext = float(t.get("extensao", 0))
            prof = float(t.get("profundidade", 0))
            dn = float(t.get("dn", 200))
            decl = float(t.get("declividade", 0))
            if ext <= 0:
                erros.append("ExtensÃ£o invÃ¡lida")
            if ext > 0 and ext < 5:
                avisos.append(f"ExtensÃ£o {ext}m muito curta (< 5m)")
            if ext > 200:
                avisos.append(f"ExtensÃ£o {ext}m muito longa (> 200m)")
            if prof < 0.6:
                avisos.append(f"Prof. {prof}m abaixo do mÃ­nimo (0.60m NBR 9649)")
            if prof > 6.0:
                avisos.append(
                    f"Prof. {prof}m muito alta â€” escoramento especial (> 6m)"
                )
            if 0 < decl < 0.005:
                avisos.append(f"Declividade {decl:.4f} < 0.005 m/m (ABNT)")
            if decl > 0.10:
                avisos.append(f"Declividade {decl:.4f} > 0.10 m/m â€” erosÃ£o")
            if dn not in [75, 100, 150, 200, 250, 300, 400, 500, 600]:
                avisos.append(f"DN {dn}mm nÃ£o Ã© nominal padrÃ£o")
            resultados.append(
                {
                    "montante": t.get("montante", ""),
                    "jusante": t.get("jusante", ""),
                    "erros": erros,
                    "avisos": avisos,
                    "ok": not erros,
                }
            )
        n_erros = sum(1 for r in resultados if not r["ok"])
        return jsonify(
            {
                "ok": True,
                "resultados": resultados,
                "nErros": n_erros,
                "nAvisos": sum(len(r["avisos"]) for r in resultados),
            }
        )
    except Exception as e:
        return jsonify({"ok": False, "erro": str(e)}), 400


@app.route("/api/trechos", methods=["GET", "POST", "PUT", "DELETE"])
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
    return jsonify({"ok": False, "erro": "MÃ©todo nÃ£o suportado"}), 405


@app.route("/api/rdos", methods=["GET", "POST", "PUT", "DELETE"])
def api_rdos():
    """Storage canônico dos RDOs do HydroNetwork."""
    arq = OUTPUT_DIR / "rdos_hydro.json"
    if request.method == "GET":
        if arq.exists():
            return jsonify(json.loads(arq.read_text("utf-8")))
        return jsonify([])
    if request.method in ("POST", "PUT"):
        rdos = request.get_json(silent=True)
        if not isinstance(rdos, list):
            return jsonify(
                {"ok": False, "erro": "Payload de RDO deve ser uma lista"}
            ), 400
        arq.write_text(json.dumps(rdos, ensure_ascii=False, indent=2), "utf-8")
        log(f"RDOs canônicos salvos: {len(rdos)}")
        return jsonify({"ok": True, "n": len(rdos)})
    if request.method == "DELETE":
        arq.write_text("[]", "utf-8")
        log("RDOs canônicos limpos")
        return jsonify({"ok": True})
    return jsonify({"ok": False, "erro": "MÃ©todo nÃ£o suportado"}), 405


@app.route("/api/exportar_rdo", methods=["POST"])
def api_exportar_rdo():
    """
    Exporta relatório RDO em PDF, Excel, CSV ou JSON.
    
    Request:
    {
        "measurements": [...],
        "obra_nome": "Obra de Esgoto",
        "obra_local": "São Paulo - SP",
        "responsavel": "Eng. Responsável",
        "observacoes_gerais": "...",
        "formato": "pdf"  // pdf, excel, csv, json
    }
    
    Retorna arquivo para download.
    """
    try:
        from engines.rdo_report_generator import exportar_rdo
        
        body = request.get_json(silent=True) or {}
        measurements = body.get("measurements", [])
        obra_nome = body.get("obra_nome", "Obra")
        obra_local = body.get("obra_local", "")
        responsavel = body.get("responsavel", "")
        observacoes_gerais = body.get("observacoes_gerais", "")
        formato = body.get("formato", "pdf").lower()
        
        if not measurements:
            return jsonify({"ok": False, "erro": "Nenhuma medição fornecida"}), 400
        
        # Gerar relatório
        content, filename = exportar_rdo(
            measurements=measurements,
            obra_nome=obra_nome,
            obra_local=obra_local,
            responsavel=responsavel,
            observacoes_gerais=observacoes_gerais,
            formato=formato,
        )
        
        # Determinar MIME type
        mime_types = {
            'pdf': 'application/pdf',
            'excel': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'csv': 'text/csv',
            'json': 'application/json',
        }
        mime_type = mime_types.get(formato, 'application/octet-stream')
        
        return Response(
            content,
            mimetype=mime_type,
            headers={
                'Content-Disposition': f'attachment; filename="{filename}"',
                'Content-Length': str(len(content)),
            }
        )
        
    except ImportError as e:
        log(f"exportar_rdo (import error): {e}", "ERROR")
        return jsonify({
            "ok": False,
            "erro": f"Biblioteca não instalada: {str(e)}. Execute: pip install reportlab openpyxl"
        }), 500
        
    except Exception as e:
        log(f"exportar_rdo: {e}", "ERROR")
        return jsonify({"ok": False, "erro": str(e)}), 500


@app.route("/api/upload", methods=["POST"])
def api_upload():
    """Upload DXF/CSV/XLSX â€” processa e retorna trechos"""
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
            result = _process_dxf_content(content)
            result["trechos"] = _persist_imported_trechos(
                result.get("trechos", []), str(result.get("fonte", "DXF")), safe_name
            )
            return jsonify({"ok": True, **result})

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
            trechos = _persist_imported_trechos(trechos, "CSV", safe_name)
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
                    trechos = _persist_imported_trechos(trechos, "XLSX", safe_name)
                    return jsonify(
                        {
                            "ok": True,
                            "fonte": "XLSX",
                            "trechos": trechos,
                            "tubos": len(trechos),
                        }
                    )
            return jsonify({"ok": False, "erro": "Header nÃ£o encontrado no XLSX"}), 400
        else:
            return jsonify(
                {"ok": False, "erro": f"ExtensÃ£o {ext} nÃ£o suportada"}
            ), 400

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
    """CÃ¡lculo BDI fÃ³rmula TCU AcÃ³rdÃ£o 2622/2013"""
    try:
        d = request.get_json()
        ac = float(d.get("ac", 8.0))  # administraÃ§Ã£o central
        sg = float(d.get("sg", 0.7))  # seguro/garantias
        ri = float(d.get("ri", 2.0))  # risco
        df_ = float(d.get("df", 1.5))  # despesas financeiras
        l = float(d.get("l", 10.0))  # lucro
        t = float(d.get("t", 3.5))  # tributos
        bdi = (
            (1 + (ac + sg + ri + df_) / 100) * (1 + l / 100) / (1 - t / 100) - 1
        ) * 100
        status = "âœ“ dentro" if 22 <= bdi <= 32 else "âš  fora"
        return jsonify(
            {
                "ok": True,
                "bdi": round(bdi, 2),
                "status": status,
                "faixa_tcu": "22% â€“ 32%",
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
    log(f"LISP exportado â†’ {p}")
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
        projeto="ConstruData v16 â€” NeryFelipe",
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
# ORDENS DE SERVIÇO (OS) — OSE-SANEPAR
# ══════════════════════════════════════════════════════════════════════════════


@app.route("/api/gerar_os", methods=["POST"])
def api_gerar_os():
    """
    Gera Ordens de Serviço no formato OSE-SANEPAR

    Entrada: JSON com trechos + dados da obra
    Saída: Excel com abas RESUMO, QUANTITATIVOS, CRONOGRAMA, MEMORIAL, OSE-SANEPAR
    """
    try:
        from construdata_os import processar_os_api

        dados = request.get_json()
        if not dados:
            return jsonify({"success": False, "error": "Sem dados"}), 400

        trechos = dados.get("trechos", [])
        if not trechos:
            return jsonify({"success": False, "error": "Sem trechos"}), 400

        dados_obra = dados.get(
            "obra",
            {
                "nome": "SABESP — Rede de Esgoto",
                "contrato": "CT-XXXX/2025",
                "engenheiro": "Felipe Nery",
            },
        )

        modelo = dados.get("modelo", "OSE-SANEPAR")

        log(f"Geração de OS: {len(trechos)} trechos, modelo {modelo}")

        resultado = processar_os_api(
            trechos_json={"trechos": trechos},
            dados_obra=dados_obra,
            output_dir=OUTPUT_DIR,
            modelo=modelo,
        )

        log(f"OS gerada com sucesso: {resultado['excel_filename']}")

        return jsonify(resultado)

    except ImportError as e:
        log(f"Erro de importação: {e}", "ERROR")
        return jsonify(
            {"success": False, "error": f"Módulo construdata_os não encontrado: {e}"}
        ), 500
    except Exception as e:
        log(f"Erro ao gerar OS: {e}", "ERROR")
        traceback.print_exc()
        return jsonify(
            {"success": False, "error": str(e), "details": traceback.format_exc()}
        ), 500


@app.route("/api/download_os/<filename>", methods=["GET"])
def api_download_os(filename: str):
    """Download de arquivo Excel de OS"""
    try:
        file_path = OUTPUT_DIR / filename
        if not file_path.exists():
            return jsonify({"success": False, "error": "Arquivo não encontrado"}), 404

        return send_file(
            str(file_path),
            as_attachment=True,
            download_name=filename,
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    except Exception as e:
        log(f"Erro ao baixar OS: {e}", "ERROR")
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/api/importar_csv_os", methods=["POST"])
def api_importar_csv_os():
    """Importa CSV de trechos (formato extrair_prosaneamento) e converte para OS"""
    try:
        from construdata_os import trechos_from_csv

        if "file" not in request.files:
            return jsonify({"success": False, "error": "Sem arquivo"}), 400

        file = request.files["file"]
        if not file.filename:
            return jsonify({"success": False, "error": "Nome de arquivo vazio"}), 400

        # Salvar arquivo temporário
        temp_path = UPLOAD_DIR / f"temp_os_{file.filename}"
        file.save(str(temp_path))

        # Processar CSV
        trechos = trechos_from_csv(temp_path)

        # Limpar arquivo temporário
        temp_path.unlink(missing_ok=True)

        log(f"CSV importado: {len(trechos)} trechos")

        return jsonify(
            {
                "success": True,
                "total": len(trechos),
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
                    for t in trechos
                ],
            }
        )

    except Exception as e:
        log(f"Erro ao importar CSV OS: {e}", "ERROR")
        return jsonify({"success": False, "error": str(e)}), 500


# ══════════════════════════════════════════════════════════════════════════════
# MAIN
# â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

if __name__ == "__main__":
    print("""
â•”â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•—
â•‘   ConstruData v16 â€” Backend Python                                  â•‘
â•‘   NeryFelipe Â· Engenharia SanitÃ¡ria                                 â•‘
â•‘                                                                      â•‘
â•‘   Integra:                                                           â•‘
â•‘     Â· nery/sistema_sabesp_v5.py  (Excel 10 abas, cronograma)       â•‘
â•‘     Â· service-note-creator/engine.ts  (OSE SANEPAR, hidrÃ¡ulica)    â•‘
â•‘     Â· main.py (Maestro HydroNetwork, DXF parser)                   â•‘
â•‘     Â· ConstruData_v14.html  (frontend)                             â•‘
â•‘                                                                      â•‘
â•‘   http://localhost:5001/api/                                        â•‘
â•šâ•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
""")
    log("ConstruData v16 Backend iniciando...")
    app.run(host="0.0.0.0", port=5001, debug=False, use_reloader=False)
