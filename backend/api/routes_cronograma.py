"""Rotas REST para cronograma macro — gerar_cronograma_macro.py."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import List, Optional
import tempfile, json
from pathlib import Path

from generators.gerar_cronograma_macro import (
    gerar_cronograma_macro,
    gerar_cronograma_por_ns,
    exportar_project_xml,
    exportar_primavera_xer,
    exportar_openproject_csv,
)

router = APIRouter(tags=["cronograma"])


# ---------------------------------------------------------------------------
# POST /api/cronograma/macro
# ---------------------------------------------------------------------------
class NucleoInput(BaseModel):
    nome: str
    extensao_m: float
    n_trechos: int = 0
    equipes: int = 2

class CronogramaMacroRequest(BaseModel):
    nucleos: List[NucleoInput]
    data_inicio: str = "2026-04-01"

@router.post("/api/cronograma/macro")
def api_cronograma_macro(req: CronogramaMacroRequest):
    """Gera cronograma macro de todos os nucleos."""
    nucleos = [n.model_dump() for n in req.nucleos]
    if not nucleos:
        raise HTTPException(status_code=400, detail="Nenhum nucleo informado")
    return gerar_cronograma_macro(nucleos, req.data_inicio)


# ---------------------------------------------------------------------------
# POST /api/cronograma/por-ns
# ---------------------------------------------------------------------------
class NSSequenciaItem(BaseModel):
    ordem: int
    pv_ini: str = ""
    pv_fim: str = ""
    ext_m: float = 0
    rua: str = ""

class CronogramoNSRequest(BaseModel):
    ns_sequencia: List[NSSequenciaItem]
    data_inicio: str = "2026-04-01"
    equipes: int = 4
    prod_m_dia: float = 6.0
    nucleo: str = "REDE"

@router.post("/api/cronograma/por-ns")
def api_cronograma_por_ns(req: CronogramoNSRequest):
    """Gera cronograma detalhado por NS (sequencia executiva)."""
    seq = [s.model_dump() for s in req.ns_sequencia]
    if not seq:
        raise HTTPException(status_code=400, detail="Sequencia vazia")
    return gerar_cronograma_por_ns(seq, req.data_inicio, req.equipes, req.prod_m_dia, req.nucleo)


# ---------------------------------------------------------------------------
# POST /api/cronograma/macro/export/xml
# ---------------------------------------------------------------------------
@router.post("/api/cronograma/macro/export/xml")
def api_export_xml(req: CronogramaMacroRequest):
    """Exporta cronograma macro para MS Project XML."""
    nucleos = [n.model_dump() for n in req.nucleos]
    wbs = gerar_cronograma_macro(nucleos, req.data_inicio)
    tmp = Path(tempfile.mkdtemp()) / "CRONOGRAMA_MACRO.xml"
    exportar_project_xml(wbs, str(tmp))
    return FileResponse(str(tmp), media_type="application/xml",
                        filename="CRONOGRAMA_MACRO.xml")


# ---------------------------------------------------------------------------
# POST /api/cronograma/macro/export/xer
# ---------------------------------------------------------------------------
@router.post("/api/cronograma/macro/export/xer")
def api_export_xer(req: CronogramaMacroRequest):
    """Exporta cronograma macro para Primavera P6 XER."""
    nucleos = [n.model_dump() for n in req.nucleos]
    wbs = gerar_cronograma_macro(nucleos, req.data_inicio)
    tmp = Path(tempfile.mkdtemp()) / "CRONOGRAMA_MACRO.xer"
    exportar_primavera_xer(wbs, str(tmp))
    return FileResponse(str(tmp), media_type="application/octet-stream",
                        filename="CRONOGRAMA_MACRO.xer")


# ---------------------------------------------------------------------------
# POST /api/cronograma/macro/export/csv
# ---------------------------------------------------------------------------
@router.post("/api/cronograma/macro/export/csv")
def api_export_csv(req: CronogramaMacroRequest):
    """Exporta cronograma macro para OpenProject CSV."""
    nucleos = [n.model_dump() for n in req.nucleos]
    wbs = gerar_cronograma_macro(nucleos, req.data_inicio)
    tmp = Path(tempfile.mkdtemp()) / "CRONOGRAMA_MACRO.csv"
    exportar_openproject_csv(wbs, str(tmp))
    return FileResponse(str(tmp), media_type="text/csv",
                        filename="CRONOGRAMA_MACRO.csv")
# ---------------------------------------------------------------------------
# POST /api/cronograma/medicao
# ---------------------------------------------------------------------------
class MedicaoRequest(BaseModel):
    nucleo: str
    data_inicio: str = "2026-04-01"
    equipes: int = 4
    prod_m_dia: float = 6.0

@router.post("/api/cronograma/medicao")
def api_cronograma_medicao(req: MedicaoRequest):
    """Gera medição mensal, Curva S e Diário de Obras."""
    try:
        from generators.gerar_medicao_curva_s import gerar_medicao_curva_s
        from core.config import PROJECT_ROOT
        
        out_root = PROJECT_ROOT / "backend" / "SAIDA_HYDRONETWORK"
        out_dir = str(out_root / req.nucleo.upper() / "MEDICAO")
        
        # Simulamos dados de trechos para o motor (integrar com DB no futuro)
        # ...
        
        resultado = gerar_medicao_curva_s({}, [], req.nucleo, out_dir,
                                           data_inicio=req.data_inicio,
                                           equipes=req.equipes,
                                           prod_m_dia=req.prod_m_dia)
        return {"ok": True, "resultado": resultado}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro na medicao/Curva S: {exc}")
