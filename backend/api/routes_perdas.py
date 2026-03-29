"""Rotas REST para gestao de perdas de agua — motor_perdas.py."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
import io

from motors.motor_perdas import (
    balanco_hidrico,
    calcular_uarl,
    calcular_ili,
    calcular_risco_trecho,
    mapa_risco_nucleo,
    analise_troca_vs_perda,
    criar_dma,
    gerar_relatorio_perdas,
)
from core.database import get_rede_como_dicts

router = APIRouter(tags=["perdas"])


# ---------------------------------------------------------------------------
# POST /api/perdas/balanco-hidrico
# ---------------------------------------------------------------------------
class BalancoRequest(BaseModel):
    vol_produzido_m3: float
    vol_macromedido_m3: float
    vol_micromedido_m3: float
    vol_operacional_m3: float = 0
    vol_exportado_m3: float = 0
    n_fraudes_est: int = 0

@router.post("/api/perdas/balanco-hidrico")
def api_balanco(req: BalancoRequest):
    """Calcula balanco hidrico IWA."""
    return balanco_hidrico(
        req.vol_produzido_m3, req.vol_macromedido_m3, req.vol_micromedido_m3,
        req.vol_operacional_m3, req.vol_exportado_m3, req.n_fraudes_est)


# ---------------------------------------------------------------------------
# POST /api/perdas/uarl
# ---------------------------------------------------------------------------
class UALRRequest(BaseModel):
    rede_km: float
    n_conexoes: int
    ramal_km: float
    pressao_media_mca: float

@router.post("/api/perdas/uarl")
def api_uarl(req: UALRRequest):
    """Calcula UARL (perdas reais inevitaveis)."""
    return calcular_uarl(req.rede_km, req.n_conexoes, req.ramal_km, req.pressao_media_mca)


# ---------------------------------------------------------------------------
# POST /api/perdas/ili
# ---------------------------------------------------------------------------
class ILIRequest(BaseModel):
    perdas_reais_m3_ano: float
    uarl_m3_ano: float

@router.post("/api/perdas/ili")
def api_ili(req: ILIRequest):
    """Calcula ILI (Infrastructure Leakage Index)."""
    return calcular_ili(req.perdas_reais_m3_ano, req.uarl_m3_ano)


# ---------------------------------------------------------------------------
# GET /api/perdas/mapa-risco
# ---------------------------------------------------------------------------
@router.get("/api/perdas/mapa-risco")
def api_mapa_risco(nucleo: str = "", pressao: float = 25):
    """Gera mapa de risco de ruptura de todo o nucleo."""
    dados = get_rede_como_dicts(nucleo)
    pvs = dados["pvs"]
    trechos = dados["trechos"]
    if not trechos:
        raise HTTPException(status_code=404, detail="Nenhum trecho importado")
    return mapa_risco_nucleo(pvs, trechos, nucleo, pressao=pressao)


# ---------------------------------------------------------------------------
# POST /api/perdas/analise-troca
# ---------------------------------------------------------------------------
class TrocaRequest(BaseModel):
    ext_m: float
    material_atual: str
    idade_anos: float
    pressao_mca: float = 25
    material_novo: str = "PEAD"
    custo_troca_metro: float = 910

@router.post("/api/perdas/analise-troca")
def api_analise_troca(req: TrocaRequest):
    """Analise economica: trocar tubo agora vs continuar perdendo."""
    return analise_troca_vs_perda(
        req.ext_m, req.material_atual, req.idade_anos,
        req.pressao_mca, req.material_novo, req.custo_troca_metro)


# ---------------------------------------------------------------------------
# GET /api/perdas/dmas
# ---------------------------------------------------------------------------
@router.get("/api/perdas/dmas")
def api_dmas(nucleo: str = "", n_setores: int = 4):
    """Divide a rede em DMAs."""
    dados = get_rede_como_dicts(nucleo)
    pvs = dados["pvs"]
    trechos = dados["trechos"]
    if not pvs:
        raise HTTPException(status_code=404, detail="Nenhuma rede importada")
    return criar_dma(pvs, trechos, n_setores)


# ---------------------------------------------------------------------------
# GET /api/perdas/relatorio
# ---------------------------------------------------------------------------
@router.get("/api/perdas/relatorio")
def api_relatorio(nucleo: str = "", pressao: float = 25,
                  vol_produzido: Optional[float] = None,
                  vol_micromedido: Optional[float] = None):
    """Gera relatorio completo de gestao de perdas."""
    dados = get_rede_como_dicts(nucleo)
    pvs = dados["pvs"]
    trechos = dados["trechos"]
    if not trechos:
        raise HTTPException(status_code=404, detail="Nenhum trecho importado")
    return gerar_relatorio_perdas(pvs, trechos, nucleo,
                                  vol_produzido, vol_micromedido, pressao)


# ---------------------------------------------------------------------------
# GET /api/perdas/relatorio/pdf
# ---------------------------------------------------------------------------
@router.get("/api/perdas/relatorio/pdf")
def api_relatorio_pdf(nucleo: str = "", pressao: float = 25,
                      vol_produzido: Optional[float] = None,
                      vol_micromedido: Optional[float] = None):
    """Gera PDF do relatorio de perdas."""
    try:
        from generators.gerar_pdf_perdas import gerar_pdf_perdas
    except ImportError:
        raise HTTPException(status_code=500, detail="reportlab nao instalado")

    dados = get_rede_como_dicts(nucleo)
    pvs = dados["pvs"]
    trechos = dados["trechos"]
    if not trechos:
        raise HTTPException(status_code=404, detail="Nenhum trecho importado")

    relatorio = gerar_relatorio_perdas(pvs, trechos, nucleo,
                                        vol_produzido, vol_micromedido, pressao)
    pdf_bytes = gerar_pdf_perdas(relatorio, nucleo=nucleo)

    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=RELATORIO_PERDAS_{nucleo or 'GERAL'}.pdf"},
    )
