#!/usr/bin/env python3
# motor_status_ns.py
"""
Motor de estado centralizado por NS (Nota de Serviço) — CONSTRUDATAMAX
Fonte de verdade para o ciclo de vida da obra:
PLANEJADO → EXECUTADO → CADASTRADO → MEDIDO | BLOQUEADO
"""
from __future__ import annotations
import json, os, csv
from datetime import datetime
from pathlib import Path

ESTADOS_VALIDOS = ["PLANEJADO", "EXECUTADO", "CADASTRADO", "MEDIDO", "BLOQUEADO"]

def _agora() -> str:
    return datetime.now().isoformat(timespec="seconds")

def carregar_status_ns(nucleo: str, out_root: str) -> dict:
    """Carrega o arquivo STATUS_NS.json do núcleo."""
    p = Path(out_root) / nucleo.upper() / "PLANEJAMENTO" / "STATUS_NS.json"
    if p.exists():
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    return {}

def salvar_status_ns(status: dict, nucleo: str, out_root: str) -> str:
    """Salva o estado atual no STATUS_NS.json."""
    p = Path(out_root) / nucleo.upper() / "PLANEJAMENTO" / "STATUS_NS.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    status["_atualizado_em"] = _agora()
    with open(p, "w", encoding="utf-8") as f:
        json.dump(status, f, ensure_ascii=False, indent=2)
    return str(p)

def transitar_ns(status: dict, ns_id: str, para: str, responsavel: str = "", obs: str = "") -> dict:
    """Executa a transição de estado de uma NS."""
    ns_key = f"NS{int(ns_id.replace('NS','')):03d}" if "NS" in ns_id.upper() or ns_id.isdigit() else ns_id
    if ns_key not in status.get("notas", {}):
        raise KeyError(f"NS {ns_key} não encontrada.")
    
    nota = status["notas"][ns_key]
    de = nota["status"]
    nota["status"] = para.upper()
    nota["status_historico"].append({
        "de": de, "para": para, "data": _agora(), "resp": responsavel, "obs": obs
    })
    return status

def atualizar_campo_real(status: dict, ns_id: str, **kwargs) -> dict:
    """Atualiza dados técnicos levantados em campo (CT/CF)."""
    ns_key = f"NS{int(ns_id.replace('NS','')):03d}" if "NS" in ns_id.upper() or ns_id.isdigit() else ns_id
    cr = status["notas"][ns_key].setdefault("campo_real", {})
    for k, v in kwargs.items():
        if v is not None:
            cr[f"{k}_real" if not k.endswith("_real") else k] = v
    return status

def resumo_status(status: dict) -> dict:
    """Gera KPIs do status da obra."""
    notas = status.get("notas", {})
    n_total = len(notas)
    executadas = sum(1 for n in notas.values() if n["status"] in ("EXECUTADO", "CADASTRADO", "MEDIDO"))
    return {
        "n_total": n_total,
        "n_executadas": executadas,
        "pct_fisico": round(executadas / n_total * 100, 1) if n_total > 0 else 0
    }
