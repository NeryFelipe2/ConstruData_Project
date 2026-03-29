"""Rotas REST relacionadas a Notas de Servico."""
from __future__ import annotations

import shutil
import tempfile
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from core.config import SAIDA_ROOT
from core.database import atualizar_status_ns, detalhe_ns, detalhe_ns_completo, listar_ns
from motors.motor_importacao import importar_arquivo_projeto

router = APIRouter(tags=["ns"])
_MULTIPART_DETAIL = "Upload desabilitado: dependencia python-multipart ausente no backend"

_IMPORTS_PUBLIC = SAIDA_ROOT / "imports_public"

try:
    import multipart  # type: ignore  # noqa: F401

    _MULTIPART_AVAILABLE = True
except Exception:
    _MULTIPART_AVAILABLE = False


def _build_artifacts(outputs: dict, run_id: str, dest_dir: Path) -> list[dict]:
    """Copy generated files to a stable public dir and return artifact metadata."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    artifacts: list[dict] = []

    kind_map = {
        "landxml": ("LandXML (Civil 3D)", [".xml"]),
        "cadastro_nts292": ("Cadastro NTS 292 (DXF)", [".dxf", ".json"]),
        "bim_lod500": ("BIM LOD 500", [".ifc", ".csv", ".json"]),
        "cronograma": ("Cronograma MS Project", [".xml", ".json"]),
    }

    for kind, (label, _exts) in kind_map.items():
        paths = outputs.get(kind)
        if not paths:
            continue
        if isinstance(paths, str):
            paths = [paths]
        for p in paths:
            src = Path(str(p))
            if not src.exists():
                continue
            dst = dest_dir / src.name
            shutil.copy2(src, dst)
            artifacts.append({
                "kind": kind,
                "label": label,
                "filename": src.name,
                "download_url": f"/api/imports/{run_id}/{src.name}",
            })

    return artifacts


@router.get("/api/ns")
def api_listar_ns(nucleo: str = Query(default=""), status: str = Query(default="")):
    return {"items": listar_ns(nucleo=nucleo, status=status)}


@router.get("/api/ns/{ns_id}")
def api_detalhe_ns(ns_id: int, completo: bool = Query(default=True)):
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
    """Retorna sessao do WhatsApp vinculada a esta NS."""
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


@router.get("/api/imports/{run_id}/{filename:path}")
def api_download_artifact(run_id: str, filename: str):
    """Serve generated import artifacts by run_id."""
    # Block path traversal
    safe_name = Path(filename).name
    if safe_name != filename or ".." in filename:
        raise HTTPException(status_code=400, detail="Nome de arquivo invalido")
    file_path = _IMPORTS_PUBLIC / run_id / safe_name
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Artefato nao encontrado")
    return FileResponse(str(file_path), filename=safe_name)


if _MULTIPART_AVAILABLE:
    @router.post("/api/ns/importar")
    async def api_importar_projeto(
        file: UploadFile = File(...),
        nucleo: str | None = Form(default=None),
        data_inicio: str | None = Form(default=None),
    ):
        """
        Recebe arquivo de projeto e executa a importacao V5 unificada.
        """
        temp_dir = Path(tempfile.mkdtemp())
        file_path = temp_dir / (file.filename or "importacao.dxf")

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        try:
            saida_dir = temp_dir / "SAIDA_IMPORTACAO"
            resultado = importar_arquivo_projeto(
                input_path=file_path,
                nucleo=nucleo,
                out_dir=saida_dir,
                data_inicio=data_inicio,
            )

            # Persist artifacts with stable download URLs
            run_id = uuid.uuid4().hex[:12]
            artifacts: list[dict] = []
            outputs = resultado.get("outputs", {})
            if outputs:
                dest_dir = _IMPORTS_PUBLIC / run_id
                artifacts = _build_artifacts(outputs, run_id, dest_dir)

            resultado["artifacts"] = artifacts
            # Remove internal temp paths from response
            resultado.pop("outputs", None)

            return {
                "status": "success",
                "message": "Projeto importado e integrado ao motor NS V5 com sucesso",
                "resultado": resultado,
            }
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Erro no processamento do motor: {exc}")
        finally:
            shutil.rmtree(temp_dir, ignore_errors=True)
else:
    @router.post("/api/ns/importar")
    def api_importar_projeto_indisponivel():
        raise HTTPException(status_code=503, detail=_MULTIPART_DETAIL)
