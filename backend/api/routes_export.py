"""Rotas REST para exportacao: PDF, Excel, IFC, LandXML, MS Project."""
from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from core.config import PROJECT_ROOT, SAIDA_ROOT

router = APIRouter(tags=["export"])

_EXPORT_DIR = SAIDA_ROOT / "exports"


def _ensure_export_dir() -> Path:
    _EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    return _EXPORT_DIR


# ---------------------------------------------------------------------------
# GET /api/export/bim-segments  — Ponto 3: BIM LOD 500 (Fiação do Viewer)
# ---------------------------------------------------------------------------
@router.get("/api/export/bim-segments")
def api_bim_segments(nucleo: str = ""):
    """Retorna segmentos BIM como JSON (vertices 3D + atributos).
    Alimenta o bimStore do frontend sem necessidade de parsear IFC no browser.
    """
    from core.database import get_session
    from core.models import NS, PV, Trecho

    try:
        with get_session() as session:
            q = session.query(Trecho, NS).outerjoin(NS, Trecho.ns_id == NS.id)
            if nucleo:
                q = q.filter(NS.nucleo == nucleo)
            trechos = q.all()
            pvs_by_name = {p.nome: p for p in session.query(PV).all()}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Banco indisponível: {exc}")

    if not trechos:
        return {"segments": [], "motor_disponivel": True, "count": 0,
                "mensagem": "Nenhum trecho importado — faça upload de um DXF primeiro"}

    segments = []
    for i, (t, ns) in enumerate(trechos):
        pv_i = pvs_by_name.get(t.pv_ini)
        pv_f = pvs_by_name.get(t.pv_fim)

        xi = float(pv_i.x or 0) if pv_i else 0.0
        yi = float(pv_i.y or 0) if pv_i else 0.0
        zi = -abs(float(pv_i.cf or pv_i.ct or 0)) if pv_i else 0.0

        xf = float(pv_f.x or xi + (t.ext_m or 10)) if pv_f else xi + float(t.ext_m or 10)
        yf = float(pv_f.y or yi) if pv_f else yi
        zf = -abs(float(pv_f.cf or pv_f.ct or 0)) if pv_f else 0.0

        ext = float(t.ext_m or 10)
        dn = int(t.dn_mm or 200)
        mat = str(t.material or "PVC")
        depth = (abs(zi) + abs(zf)) / 2
        total_cost = float(getattr(ns, "custo_previsto", 0.0) or 0.0)
        unit_cost = round(total_cost / ext, 2) if ext > 0 and total_cost > 0 else 910.0
        seq = getattr(ns, "seq", None)
        trecho_code = f"NS_{int(seq):03d}" if seq else f"{t.pv_ini}-{t.pv_fim}"
        phase = getattr(getattr(ns, "status", None), "value", "PLANEJADA")
        construction_date = str(ns.data_inicio) if ns and getattr(ns, "data_inicio", None) else None

        segments.append({
            "id": f"seg-{t.id or i}",
            "vertices": [[xi, yi, zi], [xf, yf, zf]],
            "trechoCode": trecho_code,
            "lengthM": round(ext, 2),
            "avgDepthM": round(depth, 2),
            "diameter": dn,
            "material": mat,
            "unitCostBRL": unit_cost,
            "totalCostBRL": round(total_cost if total_cost > 0 else ext * unit_cost, 2),
            "constructionDate": construction_date,
            "phase": phase,
            "attributes": {
                "PINI": t.pv_ini,
                "PFIM": t.pv_fim,
                "DN": dn,
                "NUCLEO": getattr(ns, "nucleo", "") if ns else "",
                "STATUS": phase,
            },
        })

    return {"segments": segments, "motor_disponivel": True, "count": len(segments)}


# ---------------------------------------------------------------------------
# POST /api/export/pdf/{tipo}
# ---------------------------------------------------------------------------
@router.post("/api/export/pdf/{tipo}")
def api_export_pdf(tipo: str, payload: dict = {}):
    """Gera PDF do tipo solicitado (ns, rdo, ose, cronograma)."""
    ns_ids = payload.get("ns_ids", [])
    nucleo = payload.get("nucleo", "")

    valid_types = {"ns", "rdo", "ose", "cronograma", "medicao"}
    if tipo not in valid_types:
        raise HTTPException(
            status_code=400,
            detail=f"Tipo '{tipo}' invalido. Aceitos: {sorted(valid_types)}",
        )

    try:
        from generators.gerar_ns import gerar_pdf_ns
    except ImportError:
        gerar_pdf_ns = None

    if tipo == "ns" and gerar_pdf_ns is not None:
        try:
            export_dir = _ensure_export_dir()
            caminho = gerar_pdf_ns(ns_ids=ns_ids, output_dir=str(export_dir))
            if caminho and Path(caminho).exists():
                return FileResponse(
                    caminho,
                    media_type="application/pdf",
                    filename=Path(caminho).name,
                )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Erro ao gerar PDF NS: {exc}")

    # Fallback generico
    return {
        "ok": False,
        "tipo": tipo,
        "mensagem": f"Gerador PDF para '{tipo}' nao disponivel ou sem dados",
        "ns_ids": ns_ids,
        "nucleo": nucleo,
    }


# ---------------------------------------------------------------------------
# POST /api/export/excel
# ---------------------------------------------------------------------------
@router.post("/api/export/excel")
def api_export_excel(payload: dict = {}):
    """Gera workbook Excel (OSE, quantitativos, medicao)."""
    tipo = payload.get("tipo", "ose")  # ose, quantitativos, medicao, consolidado
    ns_ids = payload.get("ns_ids", [])
    nucleo = payload.get("nucleo", "")

    try:
        from generators.gerar_ns import gerar_excel_ns
    except ImportError:
        gerar_excel_ns = None

    if gerar_excel_ns is not None:
        try:
            export_dir = _ensure_export_dir()
            caminho = gerar_excel_ns(
                ns_ids=ns_ids, nucleo=nucleo, tipo=tipo, output_dir=str(export_dir)
            )
            if caminho and Path(caminho).exists():
                return FileResponse(
                    caminho,
                    media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    filename=Path(caminho).name,
                )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Erro ao gerar Excel: {exc}")

    return {
        "ok": False,
        "tipo": tipo,
        "mensagem": "Gerador Excel nao disponivel ou sem dados",
    }


# ---------------------------------------------------------------------------
# POST /api/export/ifc
# ---------------------------------------------------------------------------
@router.post("/api/export/ifc")
def api_export_ifc(payload: dict = {}):
    """Gera arquivo IFC (LOD 500) para a rede selecionada."""
    ns_ids = payload.get("ns_ids", [])
    nucleo = payload.get("nucleo", "OBRA_ATIVA")

    try:
        from generators.gerar_ifc_lod500 import gerar_ifc_lod500
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Motor IFC LOD 500 nao disponivel",
        )

    try:
        export_dir = _ensure_export_dir()
        paths = gerar_ifc_lod500({}, [], nucleo, str(export_dir))
        caminho = next((p for p in paths if p.endswith(".ifc")), None)
        
        if caminho and Path(caminho).exists():
            return FileResponse(
                caminho,
                media_type="application/octet-stream",
                filename=Path(caminho).name,
            )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao gerar IFC LOD 500: {exc}")

    return {"ok": False, "mensagem": "IFC gerado mas arquivo nao encontrado"}


# ---------------------------------------------------------------------------
# POST /api/export/nts292
# ---------------------------------------------------------------------------
@router.post("/api/export/nts292")
def api_export_nts292(payload: dict = {}):
    """Gera Cadastro As-Built DXF conforme NTS 292 (SABESP)."""
    nucleo = payload.get("nucleo", "OBRA_ATIVA")

    try:
        from generators.gerar_cadastro_nts292 import gerar_cadastro_nts292
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Motor Cadastro NTS 292 nao disponivel",
        )

    try:
        export_dir = _ensure_export_dir()
        paths = gerar_cadastro_nts292({}, [], nucleo, str(export_dir))
        caminho = next((p for p in paths if p.endswith(".dxf")), None)
        
        if caminho and Path(caminho).exists():
            return FileResponse(
                caminho,
                media_type="application/dxf",
                filename=Path(caminho).name,
            )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao gerar Cadastro NTS 292: {exc}")

    return {"ok": False, "mensagem": "Arquivo DXF NTS 292 nao gerado"}


# ---------------------------------------------------------------------------
# POST /api/export/landxml
# ---------------------------------------------------------------------------
@router.post("/api/export/landxml")
def api_export_landxml(payload: dict = {}):
    """Gera LandXML para Civil 3D."""
    ns_ids = payload.get("ns_ids", [])
    nucleo = payload.get("nucleo", "")

    try:
        from generators.gerar_civil3d import gerar_landxml
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Motor LandXML/Civil3D nao disponivel",
        )

    try:
        export_dir = _ensure_export_dir()
        caminho = gerar_landxml(ns_ids=ns_ids, nucleo=nucleo, output_dir=str(export_dir))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao gerar LandXML: {exc}")

    if caminho and Path(caminho).exists():
        return FileResponse(
            caminho,
            media_type="application/xml",
            filename=Path(caminho).name,
        )

    return {"ok": False, "mensagem": "LandXML gerado mas arquivo nao encontrado"}


# ---------------------------------------------------------------------------
# POST /api/export/msproject
# ---------------------------------------------------------------------------
@router.post("/api/export/msproject")
def api_export_msproject(payload: dict = {}):
    """Gera XML compativel com MS Project."""
    nucleo = payload.get("nucleo", "")

    try:
        from generators.gerar_project_xml import gerar_project_xml
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="Motor MS Project XML nao disponivel",
        )

    try:
        export_dir = _ensure_export_dir()
        caminho = gerar_project_xml(nucleo=nucleo, output_dir=str(export_dir))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao gerar MS Project XML: {exc}")

    if caminho and Path(caminho).exists():
        return FileResponse(
            caminho,
            media_type="application/xml",
            filename=Path(caminho).name,
        )

    return {"ok": False, "mensagem": "MS Project XML gerado mas arquivo nao encontrado"}
