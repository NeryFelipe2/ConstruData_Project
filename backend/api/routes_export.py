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
