"""Rotas REST para importacao de arquivos DXF/DWG/LandXML/CSV/XLSX."""
from __future__ import annotations

import shutil
import tempfile
import uuid
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, UploadFile, File

from core.config import PROJECT_ROOT, SAIDA_ROOT
from motors.motor_importacao import importar_arquivo_projeto

router = APIRouter(tags=["import"])
_MULTIPART_DETAIL = "Upload desabilitado: dependencia python-multipart ausente no backend"

try:
    import multipart  # type: ignore  # noqa: F401

    _MULTIPART_AVAILABLE = True
except Exception:
    _MULTIPART_AVAILABLE = False

_ALLOWED_EXTENSIONS = {".dxf", ".dwg", ".landxml", ".xml", ".csv", ".xlsx", ".xls", ".gpkg"}
_UPLOAD_DIR = SAIDA_ROOT / "uploads"


def _ensure_upload_dir() -> Path:
    _UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    return _UPLOAD_DIR


# ---------------------------------------------------------------------------
# POST /api/import/upload
# ---------------------------------------------------------------------------
if _MULTIPART_AVAILABLE:
    @router.post("/api/import/upload")
    async def api_upload_file(file: UploadFile = File(...)):
        """Recebe arquivo (DXF, DWG, LandXML, CSV, XLSX), salva em dir temporario e retorna preview."""
        if not file.filename:
            raise HTTPException(status_code=400, detail="Nome do arquivo ausente")

        ext = Path(file.filename).suffix.lower()
        if ext not in _ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Extensao '{ext}' nao suportada. Aceitas: {sorted(_ALLOWED_EXTENSIONS)}",
            )

        upload_dir = _ensure_upload_dir()
        unique_name = f"{uuid.uuid4().hex[:8]}_{file.filename}"
        dest = upload_dir / unique_name

        with open(dest, "wb") as buf:
            shutil.copyfileobj(file.file, buf)

        size_kb = dest.stat().st_size / 1024.0
        preview: dict[str, Any] = {
            "filename": file.filename,
            "stored_as": unique_name,
            "size_kb": round(size_kb, 1),
            "extension": ext,
        }

        if ext == ".dxf":
            try:
                import ezdxf

                doc = ezdxf.readfile(str(dest))
                msp = doc.modelspace()
                layer_counts: dict[str, int] = {}
                for e in msp:
                    layer_counts[e.dxf.layer] = layer_counts.get(e.dxf.layer, 0) + 1
                preview["layers"] = dict(sorted(layer_counts.items(), key=lambda x: -x[1])[:30])
                preview["total_entities"] = sum(layer_counts.values())
            except Exception:
                preview["layers"] = None

        if ext in (".csv", ".xlsx", ".xls"):
            try:
                import pandas as pd

                if ext == ".csv":
                    df = pd.read_csv(str(dest), nrows=5)
                else:
                    df = pd.read_excel(str(dest), nrows=5)
                preview["columns"] = list(df.columns)
                preview["rows_preview"] = df.fillna("").to_dict(orient="records")
            except Exception:
                preview["columns"] = None

        return {"ok": True, "preview": preview}
else:
    @router.post("/api/import/upload")
    def api_upload_file_indisponivel():
        raise HTTPException(status_code=503, detail=_MULTIPART_DETAIL)


# ---------------------------------------------------------------------------
# POST /api/import/pipeline
# ---------------------------------------------------------------------------
@router.post("/api/import/pipeline")
def api_run_pipeline(payload: dict):
    """Executa o motor unificado de importacao no arquivo ja carregado."""
    stored_as = payload.get("stored_as")
    if not stored_as:
        raise HTTPException(status_code=400, detail="Campo 'stored_as' obrigatorio")

    filepath = _UPLOAD_DIR / stored_as
    if not filepath.exists():
        raise HTTPException(status_code=404, detail=f"Arquivo nao encontrado: {stored_as}")

    try:
        resultado = importar_arquivo_projeto(
            input_path=filepath,
            nucleo=payload.get("nucleo"),
            out_dir=_UPLOAD_DIR / f"pipeline_{filepath.stem}",
            data_inicio=payload.get("data_inicio"),
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no pipeline: {exc}")

    return {
        "ok": True,
        "ns_count": resultado.get("ns_count", 0),
        "pv_count": resultado.get("pvs", 0),
        "trecho_count": resultado.get("trecho_count", 0),
        "resultado": resultado,
    }


# ---------------------------------------------------------------------------
# POST /api/import/validate
# ---------------------------------------------------------------------------
@router.post("/api/import/validate")
def api_validate_import(payload: dict):
    """Valida dados importados (consistencia PVs, trechos, cotas)."""
    stored_as = payload.get("stored_as")
    if not stored_as:
        raise HTTPException(status_code=400, detail="Campo 'stored_as' obrigatorio")

    filepath = _UPLOAD_DIR / stored_as
    if not filepath.exists():
        raise HTTPException(status_code=404, detail=f"Arquivo nao encontrado: {stored_as}")

    ext = filepath.suffix.lower()
    warnings: list[str] = []
    errors: list[str] = []
    info: dict[str, Any] = {"filename": stored_as}

    # Validar DXF
    if ext == ".dxf":
        try:
            import ezdxf

            doc = ezdxf.readfile(str(filepath))
            msp = doc.modelspace()
            entity_count = sum(1 for _ in msp)
            info["entity_count"] = entity_count
            if entity_count == 0:
                errors.append("Arquivo DXF vazio (0 entidades no modelspace)")
            # Verificar layers ProSaneamento
            prosane_layers = [
                "TUBO_PVC", "PS_PONTOS_IDENTIFICACAO_TXT",
                "PH_DATCNX", "PH_DATTUB",
            ]
            existing_layers = {layer.dxf.name for layer in doc.layers}
            found = [l for l in prosane_layers if l in existing_layers]
            info["prosane_layers_found"] = found
            if not found:
                warnings.append("Nenhum layer ProSaneamento encontrado")
        except Exception as exc:
            errors.append(f"Erro ao ler DXF: {exc}")

    # Validar LandXML
    elif ext in (".landxml", ".xml"):
        try:
            from importers.ler_landxml import validar_landxml

            result = validar_landxml(str(filepath))
            info.update(result)
        except ImportError:
            warnings.append("Modulo ler_landxml nao disponivel")
        except Exception as exc:
            errors.append(f"Erro ao validar LandXML: {exc}")

    return {
        "ok": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "info": info,
    }
