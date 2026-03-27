"""Rotas REST para custos: quantitativos, BDI, SINAPI, medicao."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from core.config import BDI_PADRAO

router = APIRouter(tags=["cost"])


# ---------------------------------------------------------------------------
# POST /api/cost/quantitativos
# ---------------------------------------------------------------------------
@router.post("/api/cost/quantitativos")
def api_quantitativos(payload: dict):
    """Calcula quantitativos (vala, reaterro, lastro, berco) para trechos informados."""
    trecho_ids = payload.get("trecho_ids", [])
    # Parametros de vala (ProSaneamento defaults)
    largura_vala_cm = payload.get("largura_vala_cm", 60)
    lastro_cm = payload.get("lastro_cm", 15)

    try:
        from motors.motor_custo import calcular_quantitativos
    except ImportError:
        # Fallback: calculo simplificado
        from core.database import get_session
        from core.models import Trecho

        items: list[dict[str, Any]] = []
        with get_session() as session:
            query = session.query(Trecho)
            if trecho_ids:
                query = query.filter(Trecho.id.in_(trecho_ids))
            trechos = query.all()
            for t in trechos:
                comprimento = getattr(t, "comprimento", 0) or 0
                prof_media = (
                    ((getattr(t, "prof_montante", 0) or 0) + (getattr(t, "prof_jusante", 0) or 0)) / 2
                    if getattr(t, "prof_montante", None) and getattr(t, "prof_jusante", None)
                    else 1.0
                )
                largura_m = largura_vala_cm / 100.0
                vol_vala = comprimento * largura_m * prof_media
                items.append({
                    "trecho_id": t.id,
                    "comprimento_m": round(comprimento, 2),
                    "prof_media_m": round(prof_media, 2),
                    "vol_vala_m3": round(vol_vala, 2),
                    "vol_lastro_m3": round(comprimento * largura_m * (lastro_cm / 100.0), 2),
                })

        return {
            "items": items,
            "total_trechos": len(items),
            "motor_disponivel": False,
            "mensagem": "Calculo simplificado (motor_custo nao disponivel)",
        }

    try:
        resultado = calcular_quantitativos(
            trecho_ids=trecho_ids,
            largura_vala_cm=largura_vala_cm,
            lastro_cm=lastro_cm,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no calculo de quantitativos: {exc}")

    return {"items": resultado, "total_trechos": len(resultado), "motor_disponivel": True}


# ---------------------------------------------------------------------------
# POST /api/cost/bdi
# ---------------------------------------------------------------------------
@router.post("/api/cost/bdi")
def api_calcular_bdi(payload: dict):
    """Calcula BDI sobre custo direto."""
    custo_direto = payload.get("custo_direto")
    if custo_direto is None:
        raise HTTPException(status_code=400, detail="Campo 'custo_direto' obrigatorio")

    bdi = payload.get("bdi", BDI_PADRAO)
    custo_total = float(custo_direto) * float(bdi)

    return {
        "custo_direto": round(float(custo_direto), 2),
        "bdi": round(float(bdi), 4),
        "custo_total": round(custo_total, 2),
    }


# ---------------------------------------------------------------------------
# GET /api/cost/sinapi
# ---------------------------------------------------------------------------
@router.get("/api/cost/sinapi")
def api_sinapi(busca: str = Query(default=""), categoria: str = Query(default="")):
    """Retorna tabela de precos SINAPI filtrada."""
    try:
        from motors.motor_custo import consultar_sinapi
    except ImportError:
        # Placeholder com alguns itens comuns de esgoto
        placeholder = [
            {"codigo": "73887/001", "descricao": "Tubo PVC esgoto DN 150mm", "unidade": "m", "preco": 28.50},
            {"codigo": "73887/002", "descricao": "Tubo PVC esgoto DN 200mm", "unidade": "m", "preco": 42.80},
            {"codigo": "73948/001", "descricao": "Poco de visita concreto H=1.50m", "unidade": "un", "preco": 1850.00},
            {"codigo": "73948/002", "descricao": "Poco de visita concreto H=2.00m", "unidade": "un", "preco": 2350.00},
            {"codigo": "96523", "descricao": "Escavacao mecanica vala prof ate 3m", "unidade": "m3", "preco": 8.75},
            {"codigo": "96527", "descricao": "Reaterro compactado de vala", "unidade": "m3", "preco": 12.30},
            {"codigo": "96546", "descricao": "Lastro de brita para vala", "unidade": "m3", "preco": 95.00},
        ]
        items = placeholder
        if busca:
            busca_lower = busca.lower()
            items = [i for i in items if busca_lower in i["descricao"].lower() or busca_lower in i["codigo"]]
        return {
            "items": items,
            "total": len(items),
            "motor_disponivel": False,
            "mensagem": "Dados placeholder (motor_custo nao disponivel)",
        }

    try:
        items = consultar_sinapi(busca=busca, categoria=categoria)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao consultar SINAPI: {exc}")

    return {"items": items, "total": len(items), "motor_disponivel": True}


# ---------------------------------------------------------------------------
# POST /api/cost/medicao
# ---------------------------------------------------------------------------
@router.post("/api/cost/medicao")
def api_medicao(payload: dict):
    """Retorna dados de medicao para periodo informado."""
    periodo = payload.get("periodo")  # ex: "2026-03"
    nucleo = payload.get("nucleo", "")

    try:
        from motors.motor_medicao import obter_medicao
    except ImportError:
        return {
            "periodo": periodo,
            "nucleo": nucleo,
            "itens": [],
            "total_medido": 0.0,
            "motor_disponivel": False,
            "mensagem": "Motor medicao nao disponivel",
        }

    try:
        resultado = obter_medicao(periodo=periodo, nucleo=nucleo if nucleo else None)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no motor de medicao: {exc}")

    if isinstance(resultado, dict):
        resultado["motor_disponivel"] = True
        return resultado

    return {"periodo": periodo, "itens": resultado, "motor_disponivel": True}
