"""Rotas REST relacionadas a Notas de Servico."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, UploadFile, File, BackgroundTasks
import shutil
import tempfile
import os
from pathlib import Path

from core.database import detalhe_ns, listar_ns, atualizar_status_ns, detalhe_ns_completo

router = APIRouter(tags=["ns"])


@router.get("/api/ns")
def api_listar_ns(nucleo: str = Query(default=""), status: str = Query(default="")):
    return {"items": listar_ns(nucleo=nucleo, status=status)}


@router.get("/api/ns/{ns_id}")
def api_detalhe_ns(ns_id: int, completo: bool = Query(default=True)):
    """
    Retorna detalhe da NS.
    
    Se completo=True (padrão): retorna NS com RDOs, WhatsApp, BIM, KPIs, Cronograma
    Se completo=False: retorna apenas dados básicos da NS
    """
    if completo:
        data = detalhe_ns_completo(ns_id)
    else:
        data = detalhe_ns(ns_id)
    
    if data is None:
        raise HTTPException(status_code=404, detail="NS nao encontrada")
    return data


@router.get("/api/ns/{ns_id}/rdos")
def api_rdos_da_ns(ns_id: int):
    """Retorna todos os RDOs vinculados a esta NS."""
    from core.database import get_session
    from core.models import NS, RDO
    from sqlalchemy import select
    
    with get_session() as session:
        ns_obj = session.get(NS, ns_id)
        if not ns_obj:
            raise HTTPException(status_code=404, detail="NS nao encontrada")
        
        rdos = session.execute(
            select(RDO).where(RDO.nucleo == ns_obj.nucleo).order_by(RDO.data.desc())
        ).scalars().all()
        
        rdos_vinculados = []
        for rdo in rdos:
            apontamentos = [ap.to_dict() for ap in rdo.apontamentos if ap.ns_id == ns_id]
            if apontamentos:
                rdo_data = rdo.to_dict()
                rdo_data["apontamentos_ns"] = apontamentos
                rdos_vinculados.append(rdo_data)
        
        return {"ns_id": ns_id, "rdos": rdos_vinculados, "count": len(rdos_vinculados)}


@router.get("/api/ns/{ns_id}/whatsapp")
def api_whatsapp_da_ns(ns_id: int):
    """Retorna sessão do WhatsApp vinculada a esta NS."""
    from core.database import get_session
    from core.models import WhatsAppSession
    from sqlalchemy import select
    
    with get_session() as session:
        wa_session = session.execute(
            select(WhatsAppSession).where(WhatsAppSession.ns_id == ns_id)
        ).scalar_one_or_none()
        
        return {"ns_id": ns_id, "whatsapp": wa_session.to_dict() if wa_session else None}


@router.patch("/api/ns/{ns_id}/status")
def api_atualizar_status_ns(ns_id: int, payload: dict):
    status = payload.get("status")
    if not status:
        raise HTTPException(status_code=400, detail="Campo 'status' obrigatorio")
    data = atualizar_status_ns(ns_id, status, payload.get("data_referencia"))
    if data is None:
        raise HTTPException(status_code=404, detail="NS nao encontrada")
    return data

@router.post("/api/ns/importar")
async def api_importar_projeto(file: UploadFile = File(...)):
    """
    Recebe arquivo de projeto (DXF, DWG, XML), processa atraves do Super Motor unificado 
    e gera as Notas de Servico, Cronogramas, e modelos BIM automaticamente.
    """
    # Cria diretorio temporario para receber o upload
    temp_dir = Path(tempfile.mkdtemp())
    file_path = temp_dir / file.filename
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    try:
        # Import dynamic
        import sys
        
        script_dir = Path(__file__).parent.parent / "importers"
        if str(script_dir) not in sys.path:
            sys.path.insert(0, str(script_dir))
            
        gen_dir = Path(__file__).parent.parent / "generators"
        if str(gen_dir) not in sys.path:
            sys.path.insert(0, str(gen_dir))
            
        from importers.construdata_pipeline import run_pipeline
        
        # O Motor unificado já orquestra leitura (AEC / GDAL) e gera de acordo com a NOVA NS Versao 5 e ConstruData_Project
        saida_dir = temp_dir / "SAIDA_IMPORTACAO"
        resultado = run_pipeline(input_path=str(file_path), out_dir=str(saida_dir))
        
        return {
            "status": "success",
            "message": "Projeto importado e Notas de Serviço geradas com sucesso",
            "resultado": resultado
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro no processamento do motor: {str(e)}")

