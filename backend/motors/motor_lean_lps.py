#!/usr/bin/env python3
# motor_lean_lps.py
"""
MOTOR_LEAN_LPS.PY — Lean Construction + Last Planner System + BIM 6D
Evoluído para o ecossistema CONSTRUDATAMAX.
"""
import json, math, os
from datetime import datetime, timedelta
from collections import defaultdict, Counter

# BIM 6D — Dados de Sustentabilidade e Ciclo de Vida
VIDA_UTIL = {
    "PVC":      {"anos": 50,  "manutencao_anual_pct": 0.5,  "co2_kg_m": 3.2},
    "PEAD":     {"anos": 100, "manutencao_anual_pct": 0.3,  "co2_kg_m": 2.8},
    "CONCRETO": {"anos": 80,  "manutencao_anual_pct": 1.0,  "co2_kg_m": 12.5},
}

def calcular_6d_trecho(material: str, ext_m: float, custo_impl: float = 0):
    """Calcula indicadores 6D para um trecho."""
    vida = VIDA_UTIL.get(material.upper(), VIDA_UTIL["PVC"])
    c_impl = custo_impl or (ext_m * 910)
    manut_anual = c_impl * vida["manutencao_anual_pct"] / 100
    
    return {
        "material": material,
        "vida_util_anos": vida["anos"],
        "co2_kg": round(vida["co2_kg_m"] * ext_m, 1),
        "custo_ciclo_vida": round(c_impl + (manut_anual * vida["anos"]), 2),
        "data_substituicao": (datetime.now() + timedelta(days=vida["anos"]*365)).strftime("%Y-%m-%d")
    }

def calcular_lean_kpis(n_trechos: int, ext_total: float, equipes: int = 6):
    """Calcula KPIs de Lean Construction (Takt Time, Cycle Time)."""
    dias_uteis = 22
    meses = 6 # Horizonte de planejamento
    
    return {
        "takt_metros_dia": round(ext_total / (equipes * dias_uteis * meses), 1),
        "cycle_time_estimado_dias": 9.5, # Baseado no fluxo padrao
        "throughput_ns_semana": round(equipes * 5 / 9.5, 1)
    }

def gerar_relatorio_lean_lps(trechos: list, nucleo: str = "OBRA"):
    """Gera o relatório completo para o Dashboard de Gestão."""
    ext_total = sum(t.get("ext_m", 0) for t in trechos)
    n_trechos = len(trechos)
    
    # Simulação de PPC (Percent Plan Complete) para o Dashboard
    # No futuro, o motor_status_ns fornecerá esses dados reais.
    ppc_simulado = 78.5 
    
    return {
        "meta": {
            "plataforma": "CONSTRUDATAMAX",
            "nucleo": nucleo,
            "data": datetime.now().isoformat()
        },
        "lean": calcular_lean_kpis(n_trechos, ext_total),
        "lps": {
            "ppc": ppc_simulado,
            "status": "BOM" if ppc_simulado > 75 else "ALERTA",
            "restricoes_ativas": 3 # Placeholder
        },
        "bim_6d": {
            "co2_total_ton": round((ext_total * 3.2) / 1000, 2),
            "sustentabilidade": "ALTA (PVC/PEAD)"
        }
    }

if __name__ == "__main__":
    rep = gerar_relatorio_lean_lps([{"ext_m": 100, "material": "PVC"}])
    print(json.dumps(rep, indent=2))
