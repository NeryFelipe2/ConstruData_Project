#!/usr/bin/env python3
"""
MOTOR_PERDAS.PY — Gestão de Perdas de Água
ConstruData - HydroNetwork · FCN Construções e Saneamento

METODOLOGIA IWA (International Water Association):
  1. Balanço Hídrico — componentes de perda
  2. UARL (Unavoidable Annual Real Losses) — mínimo técnico
  3. ILI (Infrastructure Leakage Index) — eficiência da gestão
  4. NRW (Non-Revenue Water) — água sem receita
  5. DMAs (District Metered Areas) — setorização
  6. Curva de degradação por material — risco de ruptura
  7. Análise econômica — custo de perder vs custo de consertar
"""

import json, math, os
from datetime import datetime, timedelta
from collections import defaultdict


# ══════════════════════════════════════════════════════════
# CONSTANTES IWA
# ══════════════════════════════════════════════════════════

# UARL components (L/ligação/dia/m de pressão)
# Fórmula UARL = (18×Lm + 0.8×Nc + 25×Lp) × P
UARL_COEF = {
    "rede_km": 18.0,        # L/km/dia/m.c.a
    "conexao": 0.80,         # L/conexão/dia/m.c.a  
    "ramal_km": 25.0,        # L/km ramal/dia/m.c.a
}

# Vida útil e taxa de falha por material (falhas/km/ano)
TAXA_FALHA = {
    "PVC": {
        "nova": 0.05,        # 0-10 anos
        "madura": 0.12,      # 10-30 anos
        "velha": 0.35,       # 30-50 anos
        "critica": 0.80,     # >50 anos
    },
    "PEAD": {
        "nova": 0.02,
        "madura": 0.05,
        "velha": 0.10,
        "critica": 0.25,
    },
    "Ferro Fundido": {
        "nova": 0.15,
        "madura": 0.40,
        "velha": 1.20,
        "critica": 3.00,
    },
    "Cimento Amianto": {
        "nova": 0.30,
        "madura": 0.80,
        "velha": 2.50,
        "critica": 5.00,
    },
    "CONCRETO": {
        "nova": 0.08,
        "madura": 0.20,
        "velha": 0.50,
        "critica": 1.20,
    },
}

# Custo médio da água (R$/m³) — Santos/SP
CUSTO_AGUA = {
    "producao_m3": 2.80,     # custo de tratar 1m³
    "distribuicao_m3": 1.50,  # custo de bombear/distribuir
    "tarifa_media_m3": 8.50,  # receita perdida
    "energia_kwh_m3": 0.45,  # kWh por m³ bombeado
    "custo_kwh": 0.85,       # R$/kWh
}

# Pressão típica por tipo de terreno
PRESSAO_TIPICA = {
    "planicie": 25.0,    # m.c.a.
    "encosta": 35.0,
    "morro": 45.0,
    "mangue": 15.0,
    "viela": 30.0,
}

# Custo de reparo por tipo
CUSTO_REPARO = {
    "vazamento_rede": 2500.0,     # R$/reparo
    "vazamento_ramal": 800.0,
    "troca_ramal": 3500.0,
    "troca_rede_metro": 910.0,    # R$/m (nosso custo do contrato!)
    "cavalete_hidrom": 490.0,
}


def _idade_categoria(material, anos):
    """Classifica a idade do tubo em categoria de degradação."""
    vida = {"PVC": 50, "PEAD": 100, "Ferro Fundido": 60, "Cimento Amianto": 30, "CONCRETO": 80}
    v = vida.get(material, 50)
    pct = anos / v
    if pct < 0.2: return "nova"
    elif pct < 0.6: return "madura"
    elif pct < 1.0: return "velha"
    else: return "critica"


# ══════════════════════════════════════════════════════════
# BALANÇO HÍDRICO IWA
# ══════════════════════════════════════════════════════════

def balanco_hidrico(vol_produzido_m3, vol_macromedido_m3, vol_micromedido_m3,
                    vol_operacional_m3=0, vol_exportado_m3=0,
                    n_fraudes_est=0, vol_fraude_media_m3=15):
    """
    Calcula balanço hídrico segundo metodologia IWA.
    """
    faturado_medido = vol_micromedido_m3
    faturado_nao_medido = vol_operacional_m3
    agua_faturada = faturado_medido + faturado_nao_medido
    
    submedição = vol_macromedido_m3 * 0.05
    fraude = n_fraudes_est * vol_fraude_media_m3
    perdas_aparentes = submedição + fraude
    
    vol_entrada = vol_produzido_m3 - vol_exportado_m3
    agua_nao_faturada = vol_entrada - agua_faturada
    perdas_reais = agua_nao_faturada - perdas_aparentes - vol_operacional_m3
    if perdas_reais < 0:
        perdas_reais = 0
    
    nrw = agua_nao_faturada
    nrw_pct = (nrw / vol_entrada * 100) if vol_entrada > 0 else 0
    ipl = (perdas_reais / vol_entrada * 100) if vol_entrada > 0 else 0
    ipa = (perdas_aparentes / vol_entrada * 100) if vol_entrada > 0 else 0
    
    return {
        "vol_entrada_m3": round(vol_entrada, 0),
        "agua_faturada_m3": round(agua_faturada, 0),
        "agua_nao_faturada_m3": round(nrw, 0),
        "nrw_pct": round(nrw_pct, 1),
        "perdas_reais_m3": round(perdas_reais, 0),
        "perdas_reais_pct": round(ipl, 1),
        "perdas_aparentes_m3": round(perdas_aparentes, 0),
        "perdas_aparentes_pct": round(ipa, 1),
        "custo_perdas_reais_rs": round(perdas_reais * (CUSTO_AGUA["producao_m3"] + CUSTO_AGUA["distribuicao_m3"]), 0),
        "receita_perdida_rs": round(nrw * CUSTO_AGUA["tarifa_media_m3"], 0),
    }


# ══════════════════════════════════════════════════════════
# UARL + ILI
# ══════════════════════════════════════════════════════════

def calcular_uarl(rede_km, n_conexoes, ramal_km, pressao_media_mca):
    """
    Calcula UARL (Unavoidable Annual Real Losses).
    """
    uarl_dia = (UARL_COEF["rede_km"] * rede_km +
                UARL_COEF["conexao"] * n_conexoes +
                UARL_COEF["ramal_km"] * ramal_km) * pressao_media_mca
    
    uarl_ano_m3 = uarl_dia * 365 / 1000
    uarl_mes_m3 = uarl_dia * 30 / 1000
    
    return {
        "uarl_litros_dia": round(uarl_dia, 0),
        "uarl_m3_mes": round(uarl_mes_m3, 0),
        "uarl_m3_ano": round(uarl_ano_m3, 0),
    }


def calcular_ili(perdas_reais_m3_ano, uarl_m3_ano):
    """
    Calcula ILI (Infrastructure Leakage Index).
    """
    if uarl_m3_ano <= 0:
        return {"ili": 0, "classificacao": "SEM DADOS"}
    
    ili = perdas_reais_m3_ano / uarl_m3_ano
    
    if ili < 2: classif = "EXCELENTE"
    elif ili < 4: classif = "BOM"
    elif ili < 8: classif = "REGULAR"
    elif ili < 16: classif = "RUIM"
    else: classif = "CRÍTICO"
    
    return {
        "ili": round(ili, 2),
        "classificacao": classif,
        "potencial_reducao_pct": round(max(0, (1 - 2/ili) * 100), 0) if ili > 2 else 0,
    }


# ══════════════════════════════════════════════════════════
# RISCO DE RUPTURA
# ══════════════════════════════════════════════════════════

def calcular_risco_trecho(tr, pvs, data_implantacao=None, pressao_mca=None):
    """
    Calcula risco de ruptura de um trecho.
    """
    material = tr.get("material", "PVC")
    dn = tr.get("dn_mm") or 200
    ext = tr.get("ext_m") or 0
    
    if data_implantacao:
        idade_anos = (datetime.now() - datetime.strptime(data_implantacao, "%Y-%m-%d")).days / 365
    else:
        idade_anos = 0
    
    cat = _idade_categoria(material, idade_anos)
    taxa = TAXA_FALHA.get(material, TAXA_FALHA["PVC"]).get(cat, 0.1)
    
    p = pressao_mca or 25
    fator_pressao = p / 25
    
    fator_dn = 1.0
    if dn <= 75: fator_dn = 1.3
    elif dn <= 150: fator_dn = 1.1
    
    prof = tr.get("prof_media", 1.5) or 1.5
    fator_prof = 1.0 + (prof - 1.5) * 0.1
    
    taxa_ajustada = taxa * fator_pressao * fator_dn * fator_prof
    falhas_esperadas = taxa_ajustada * (ext / 1000)
    prob_ruptura = 1 - math.exp(-falhas_esperadas)
    
    custo_esperado = prob_ruptura * CUSTO_REPARO["vazamento_rede"]
    vol_perdido_ruptura = 207  # m3 médio
    custo_total_risco = custo_esperado + prob_ruptura * (vol_perdido_ruptura * CUSTO_AGUA["tarifa_media_m3"])
    
    if prob_ruptura > 0.5: nivel = "CRÍTICO"
    elif prob_ruptura > 0.2: nivel = "ALTO"
    elif prob_ruptura > 0.05: nivel = "MÉDIO"
    else: nivel = "BAIXO"
    
    return {
        "ns": f"{tr.get('pv_ini','?')}→{tr.get('pv_fim','?')}",
        "material": material,
        "dn_mm": dn,
        "ext_m": ext,
        "prob_ruptura_ano": round(prob_ruptura, 4),
        "nivel_risco": nivel,
        "custo_total_risco": round(custo_total_risco, 0),
    }


def gerar_relatorio_perdas(pvs, trechos, nucleo="",
                           vol_produzido=None, vol_micromedido=None,
                           pressao_media=25, data_implantacao=None):
    """
    Gera relatório completo de gestão de perdas.
    """
    ext_total = sum(t.get("ext_m", 0) for t in trechos)
    ext_km = ext_total / 1000
    n_conexoes = len(pvs) * 3
    ramal_km = n_conexoes * 6 / 1000
    
    uarl = calcular_uarl(ext_km, n_conexoes, ramal_km, pressao_media)
    
    riscos = [calcular_risco_trecho(tr, pvs, data_implantacao, pressao_media) for tr in trechos]
    custo_risco_total = sum(r["custo_total_risco"] for r in riscos)
    
    return {
        "meta": {
            "plataforma": "ConstruData - HydroNetwork",
            "modulo": "Gestão de Perdas",
            "nucleo": nucleo,
            "data": datetime.now().isoformat(),
        },
        "extensao_km": round(ext_km, 2),
        "uarl": uarl,
        "risco_total_ano": round(custo_risco_total, 0),
        "top_riscos": sorted(riscos, key=lambda r: -r["custo_total_risco"])[:5],
    }


if __name__ == "__main__":
    print("=== MOTOR_PERDAS — Versão V5 Completa carregada ===")
