"""
Router NS — Notas de Serviço SABESP
POST /api/ns/gerar  → retorna JSON formatado da NS
"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
import math

router = APIRouter(prefix="/api/ns", tags=["NS"])


class NSInput(BaseModel):
    ns_numero: str
    pv_inicial: str
    pv_final: str
    extensao_m: float
    diametro_mm: int = 200
    material: str = "PVC"
    cota_terreno_ini: float = 5.0
    cota_terreno_fin: float = 3.5
    profundidade_ini: float = 1.2
    profundidade_fin: float = 1.5
    projeto: Optional[str] = None
    contrato: Optional[str] = None


@router.post("/gerar")
def gerar_ns(data: NSInput):
    """Gera Nota de Serviço formatada padrão SABESP."""
    cota_pv_ini = data.cota_terreno_ini - data.profundidade_ini
    cota_pv_fin = data.cota_terreno_fin - data.profundidade_fin
    declividade = abs(cota_pv_ini - cota_pv_fin) / data.extensao_m * 100 if data.extensao_m > 0 else 0

    # Manning check (n=0.013, lam=75%)
    D = data.diametro_mm / 1000
    I = declividade / 100
    theta = 2 * math.acos(1 - 2 * 0.75)
    A = ((theta - math.sin(theta)) / 8) * D * D
    P = theta / 2 * D
    Rh = A / P if P > 0 else 0
    n_val = 0.011 if data.material == "PVC" else 0.013
    V = (1 / n_val) * (Rh ** (2 / 3)) * (I ** 0.5) if I > 0 else 0
    Q = V * A * 1000
    tau = 9810 * Rh * I

    return {
        "ns_numero": data.ns_numero,
        "trecho": f"{data.pv_inicial} → {data.pv_final}",
        "extensao_m": data.extensao_m,
        "diametro_mm": data.diametro_mm,
        "material": data.material,
        "perfil": {
            "cota_terreno_ini": data.cota_terreno_ini,
            "cota_terreno_fin": data.cota_terreno_fin,
            "cota_pv_ini": round(cota_pv_ini, 3),
            "cota_pv_fin": round(cota_pv_fin, 3),
            "declividade_pct": round(declividade, 4),
        },
        "hidraulica": {
            "velocidade_ms": round(V, 3),
            "vazao_ls": round(Q, 2),
            "tensao_trativa_pa": round(tau, 2),
            "nbr9649_ok": V >= 0.65 and V <= 5.0 and tau >= 1.0,
        },
        "projeto": data.projeto,
        "contrato": data.contrato,
    }
