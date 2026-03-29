"""Rotas REST para rede parametrica — motor_parametrico.py."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from motors.motor_parametrico import PipeNetwork
from core.database import get_rede_como_dicts

router = APIRouter(tags=["parametrico"])


def _get_network(nucleo: str = "") -> PipeNetwork:
    """Carrega rede parametrica do DB."""
    dados = get_rede_como_dicts(nucleo)
    pvs = dados["pvs"]
    trechos = dados["trechos"]
    if not pvs and not trechos:
        raise HTTPException(status_code=404, detail="Nenhuma rede importada")
    return PipeNetwork(pvs, trechos)


# ---------------------------------------------------------------------------
# GET /api/parametrico/resumo
# ---------------------------------------------------------------------------
@router.get("/api/parametrico/resumo")
def api_resumo():
    """Resumo da rede parametrica."""
    net = _get_network()
    return net.resumo()


# ---------------------------------------------------------------------------
# GET /api/parametrico/alertas
# ---------------------------------------------------------------------------
@router.get("/api/parametrico/alertas")
def api_alertas():
    """Trechos com alertas hidraulicos."""
    net = _get_network()
    alertas = net.trechos_com_alerta()
    return [{"trecho_idx": i, **t} for i, t in alertas]


# ---------------------------------------------------------------------------
# POST /api/parametrico/mover-pv
# ---------------------------------------------------------------------------
class MoverPVRequest(BaseModel):
    nome: str
    novo_x: float
    novo_y: float

@router.post("/api/parametrico/mover-pv")
def api_mover_pv(req: MoverPVRequest):
    """Move PV e recalcula trechos conectados em cascata."""
    net = _get_network()
    result = net.mover_pv(req.nome, req.novo_x, req.novo_y)
    return result


# ---------------------------------------------------------------------------
# POST /api/parametrico/alterar-cota
# ---------------------------------------------------------------------------
class AlterarCotaRequest(BaseModel):
    nome: str
    ct: Optional[float] = None
    cf: Optional[float] = None

@router.post("/api/parametrico/alterar-cota")
def api_alterar_cota(req: AlterarCotaRequest):
    """Altera cota do PV e recalcula em cascata."""
    net = _get_network()
    result = net.alterar_cota(req.nome, req.ct, req.cf)
    return result


# ---------------------------------------------------------------------------
# POST /api/parametrico/alterar-dn
# ---------------------------------------------------------------------------
class AlterarDNRequest(BaseModel):
    trecho_idx: int
    novo_dn: int

@router.post("/api/parametrico/alterar-dn")
def api_alterar_dn(req: AlterarDNRequest):
    """Altera DN de um trecho e recalcula Manning/custo."""
    net = _get_network()
    result = net.alterar_dn(req.trecho_idx, req.novo_dn)
    return result


# ---------------------------------------------------------------------------
# POST /api/parametrico/alterar-material
# ---------------------------------------------------------------------------
class AlterarMaterialRequest(BaseModel):
    trecho_idx: int
    novo_material: str

@router.post("/api/parametrico/alterar-material")
def api_alterar_material(req: AlterarMaterialRequest):
    """Altera material de um trecho e recalcula."""
    net = _get_network()
    result = net.alterar_material(req.trecho_idx, req.novo_material)
    return result


# ---------------------------------------------------------------------------
# GET /api/parametrico/exportar
# ---------------------------------------------------------------------------
@router.get("/api/parametrico/exportar")
def api_exportar():
    """Exporta rede completa (pvs + trechos + meta)."""
    net = _get_network()
    return net.exportar()


# ---------------------------------------------------------------------------
# GET /api/parametrico/vizinhos/{pv_nome}
# ---------------------------------------------------------------------------
@router.get("/api/parametrico/vizinhos/{pv_nome}")
def api_vizinhos(pv_nome: str):
    """Retorna PVs vizinhos conectados por tubo."""
    net = _get_network()
    return {"pv": pv_nome, "vizinhos": net.vizinhos(pv_nome)}


# ---------------------------------------------------------------------------
# GET /api/gis/center  — Ponto 1: Sincronização GIS Real
# ---------------------------------------------------------------------------
@router.get("/api/gis/center")
def api_gis_center():
    """Retorna centróide geográfico da rede importada (lat/lng WGS84).
    Usa lat/lon reais se disponíveis; cai para x/y local caso contrário.
    """
    from core.database import get_session
    from core.models import PV

    try:
        with get_session() as session:
            pvs = session.query(PV).all()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Banco indisponível: {exc}")

    if not pvs:
        raise HTTPException(status_code=404, detail="Nenhuma rede importada")

    lats = [p.lat for p in pvs if p.lat is not None]
    lons = [p.lon for p in pvs if p.lon is not None]

    if lats and lons:
        return {
            "lat": round(sum(lats) / len(lats), 6),
            "lng": round(sum(lons) / len(lons), 6),
            "pv_count": len(pvs),
            "source": "geographic",
        }

    xs = [p.x for p in pvs if p.x is not None]
    ys = [p.y for p in pvs if p.y is not None]
    if xs and ys:
        return {
            "lat": round(sum(ys) / len(ys), 6),
            "lng": round(sum(xs) / len(xs), 6),
            "pv_count": len(pvs),
            "source": "local_xy",
        }

    raise HTTPException(status_code=404, detail="PVs sem coordenadas válidas")
