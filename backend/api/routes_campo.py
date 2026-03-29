"""Rotas REST relacionadas ao campo e dashboards."""
from __future__ import annotations

from fastapi import APIRouter, Query, Request

from campo.rdo_engine import RDOEngine
from campo.webhook_server import processar_webhook_whatsapp
from core.database import cronograma_dados, curva_s_dados, dashboard_metricas, listar_fotos_ns

router = APIRouter(tags=["campo"])
engine = RDOEngine()


@router.get("/webhook/whatsapp")
async def api_verify_webhook(request: Request):
    """Verificacao do webhook pelo Meta."""
    from motors.whatsapp_receiver import verify_webhook
    return await verify_webhook(request)


@router.post("/webhook/whatsapp")
async def api_webhook_whatsapp(request: Request):
    """Recebe e processa mensagens do WhatsApp (Meta Cloud API)."""
    # Usamos o simulador ou o processador real dependendo do body
    try:
        from motors.whatsapp_receiver import receive_webhook
        return await receive_webhook(request)
    except Exception as exc:
        return {"error": str(exc)}


@router.get("/api/dashboard")
def api_dashboard(nucleo: str = Query(default="REDE")):
    """Retorna metricas do dashboard integradas ao motor_status_ns."""
    try:
        from motors.motor_status_ns import carregar_status_ns, resumo_status
        from core.config import PROJECT_ROOT
        
        out_root = str(PROJECT_ROOT / "backend" / "SAIDA_HYDRONETWORK")
        status_data = carregar_status_ns(nucleo, out_root)
        
        if status_data:
            return resumo_status(status_data)
    except Exception:
        pass
        
    # Fallback para o database local
    return dashboard_metricas(nucleo=nucleo)


@router.get("/api/fotos/{ns_id}")
def api_fotos_ns(ns_id: int):
    return {"items": listar_fotos_ns(ns_id)}


@router.get("/api/curva-s")
def api_curva_s(nucleo: str = Query(default="")):
    return curva_s_dados(nucleo=nucleo)


@router.get("/api/cronograma")
def api_cronograma(nucleo: str = Query(default="")):
    return cronograma_dados(nucleo=nucleo)
