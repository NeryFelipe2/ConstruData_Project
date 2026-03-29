"""Rotas REST relacionadas ao RDO."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from campo.rdo_engine import RDOEngine

router = APIRouter(tags=["rdo"])
engine = RDOEngine()


@router.get("/api/rdo")
def api_listar_rdo(nucleo: str = Query(default="")):
    return {"items": engine.listar_rdos(nucleo=nucleo)}


@router.post("/api/rdo")
def api_criar_rdo(payload: dict):
    if not payload.get("data"):
        raise HTTPException(status_code=400, detail="Campo 'data' obrigatorio")
    return engine.criar_rdo_completo(payload)


@router.patch("/api/rdo/{rdo_id}/fechar")
def api_fechar_rdo(rdo_id: int):
    try:
        return engine.fechar_rdo(rdo_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/api/rdo/{rdo_id}/pdf")
def api_rdo_pdf(rdo_id: int):
    rdo = engine.obter_rdo(rdo_id)
    if not rdo:
        raise HTTPException(status_code=404, detail="RDO nao encontrado")
    pdf_path = rdo.get("pdf_path") or engine.gerar_pdf(rdo_id)
    if not pdf_path:
        raise HTTPException(status_code=404, detail="PDF nao disponivel")
    path = Path(pdf_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Arquivo PDF nao encontrado")
    return FileResponse(path, media_type="application/pdf", filename=path.name)


@router.get("/api/rdo/{data_ref}")
def api_rdo_do_dia(data_ref: str, nucleo: str = Query(default="")):
    if not nucleo:
        rows = engine.listar_rdos()
        for row in rows:
            if row.get("data") == data_ref:
                return row
        raise HTTPException(status_code=404, detail="RDO nao encontrado para a data informada")
    row = engine.rdo_do_dia(data_ref, nucleo)
    if row is None:
        raise HTTPException(status_code=404, detail="RDO nao encontrado para a data informada")
    return row

@router.post("/api/rdo/whatsapp-config")
def api_config_whatsapp_encarregado(payload: dict):
    """
    Configura o numero de WhatsApp do Encarregado para determinado Projeto/Nucleo.
    Se a sessao nao existe associada a este nucleo, ela recria com o novo telefone.
    """
    from core.database import get_session
    from core.models import WhatsAppSession
    from sqlalchemy import select
    from datetime import datetime
    
    nucleo = payload.get("nucleo")
    telefone = payload.get("telefone")
    
    if not nucleo or not telefone:
        raise HTTPException(status_code=400, detail="nucleo e telefone obrigatorios")
        
    with get_session() as session:
        # Busca a sessão que já está associada ao nucleo ou o telefone
        wa_session = session.execute(
            select(WhatsAppSession).where(WhatsAppSession.nucleo == nucleo)
        ).scalar_one_or_none()
        
        if wa_session:
            wa_session.telefone = telefone
            wa_session.atualizado_em = datetime.now()
        else:
            nova_sessao = WhatsAppSession(
                telefone=telefone,
                nucleo=nucleo,
                estado="IDLE"
            )
            session.add(nova_sessao)
            
        session.commit()
        return {"status": "success", "message": "WhatsApp do Encarregado configurado!"}

