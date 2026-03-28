"""Rotas REST para verificacao de redes — motor verificar_rede.py."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from importers.verificar_rede import (
    verificar_rede,
    verificar_tubos,
    verificar_dwg,
    verificar_tipo_rede,
    verificar_completo,
)
from core.database import get_rede_como_dicts

router = APIRouter(tags=["verificacao"])


def _get_dados(nucleo: str = ""):
    dados = get_rede_como_dicts(nucleo)
    return dados["pvs"], dados["trechos"], dados.get("metadados", {})


@router.post("/api/verificar/rede")
def api_verificar_rede(nucleo: str = ""):
    """Verifica estrutura geral da rede (PVs, trechos, conectividade)."""
    pvs, trechos, _ = _get_dados(nucleo)
    if not pvs and not trechos:
        raise HTTPException(status_code=404, detail="Nenhuma rede importada")
    return verificar_rede(pvs, trechos)


@router.post("/api/verificar/tubos")
def api_verificar_tubos(nucleo: str = ""):
    """Verifica qualidade dos tubos (DN, material, declividade, velocidade)."""
    pvs, trechos, _ = _get_dados(nucleo)
    if not trechos:
        raise HTTPException(status_code=404, detail="Nenhum trecho importado")
    return verificar_tubos(pvs, trechos)


@router.post("/api/verificar/dwg")
def api_verificar_dwg(nucleo: str = ""):
    """Diagnostico do arquivo DWG/DXF importado."""
    pvs, trechos, metadados = _get_dados(nucleo)
    return verificar_dwg(pvs, trechos, metadados)


@router.post("/api/verificar/tipo-rede")
def api_verificar_tipo_rede(nucleo: str = ""):
    """Classifica automaticamente o tipo de rede (esgoto/agua)."""
    pvs, trechos, _ = _get_dados(nucleo)
    if not trechos:
        raise HTTPException(status_code=404, detail="Nenhum trecho importado")
    return verificar_tipo_rede(pvs, trechos)


@router.post("/api/verificar/completo")
def api_verificar_completo(nucleo: str = ""):
    """Executa todas as verificacoes de uma vez."""
    pvs, trechos, metadados = _get_dados(nucleo)
    if not pvs and not trechos:
        raise HTTPException(status_code=404, detail="Nenhuma rede importada")
    return verificar_completo(pvs, trechos, metadados)
