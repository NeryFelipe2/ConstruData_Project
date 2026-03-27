"""Rotas REST para gestao multi-contrato."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from core.config import CONTRATO_PADRAO

router = APIRouter(tags=["contracts"])


# ---------------------------------------------------------------------------
# GET /api/contracts
# ---------------------------------------------------------------------------
@router.get("/api/contracts")
def api_listar_contratos():
    """Lista todos os contratos cadastrados."""
    try:
        from motors.motor_contratos import listar_contratos
    except ImportError:
        # Fallback: retornar contrato padrao
        return {
            "items": [
                {
                    "id": 1,
                    "numero": CONTRATO_PADRAO,
                    "descricao": "SE LIGA NA REDE - Santos/SP",
                    "ativo": True,
                    "nucleos": [],
                }
            ],
            "motor_disponivel": False,
            "mensagem": "Motor contratos nao disponivel — contrato padrao retornado",
        }

    try:
        contratos = listar_contratos()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao listar contratos: {exc}")

    return {"items": contratos, "motor_disponivel": True}


# ---------------------------------------------------------------------------
# POST /api/contracts
# ---------------------------------------------------------------------------
@router.post("/api/contracts")
def api_criar_contrato(payload: dict):
    """Cria novo contrato."""
    numero = payload.get("numero")
    descricao = payload.get("descricao", "")
    if not numero:
        raise HTTPException(status_code=400, detail="Campo 'numero' obrigatorio")

    try:
        from motors.motor_contratos import criar_contrato
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Motor contratos nao disponivel (dependencias faltando)",
        )

    try:
        contrato = criar_contrato(numero=numero, descricao=descricao)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao criar contrato: {exc}")

    return {"ok": True, "contrato": contrato}


# ---------------------------------------------------------------------------
# PATCH /api/contracts/{contrato_id}/activate
# ---------------------------------------------------------------------------
@router.patch("/api/contracts/{contrato_id}/activate")
def api_ativar_contrato(contrato_id: int):
    """Define contrato como ativo (desativa os demais)."""
    try:
        from motors.motor_contratos import ativar_contrato
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Motor contratos nao disponivel (dependencias faltando)",
        )

    try:
        resultado = ativar_contrato(contrato_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao ativar contrato: {exc}")

    if resultado is None:
        raise HTTPException(status_code=404, detail=f"Contrato {contrato_id} nao encontrado")

    return {"ok": True, "contrato": resultado}


# ---------------------------------------------------------------------------
# GET /api/contracts/{contrato_id}/nucleos
# ---------------------------------------------------------------------------
@router.get("/api/contracts/{contrato_id}/nucleos")
def api_nucleos_contrato(contrato_id: int):
    """Lista nucleos associados a um contrato."""
    try:
        from motors.motor_contratos import listar_nucleos
    except ImportError:
        # Fallback: consultar NS no banco agrupando por nucleo
        from core.database import get_session
        from core.models import NS
        from sqlalchemy import func

        with get_session() as session:
            rows = (
                session.query(NS.nucleo, func.count(NS.id))
                .group_by(NS.nucleo)
                .all()
            )
            nucleos = [
                {"nucleo": nucleo or "sem_nucleo", "ns_count": count}
                for nucleo, count in rows
            ]

        return {
            "contrato_id": contrato_id,
            "nucleos": nucleos,
            "motor_disponivel": False,
            "mensagem": "Motor contratos nao disponivel — nucleos do banco retornados",
        }

    try:
        nucleos = listar_nucleos(contrato_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao listar nucleos: {exc}")

    return {"contrato_id": contrato_id, "nucleos": nucleos, "motor_disponivel": True}
