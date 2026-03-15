"""
Router para extração de DXF com decodificação ACIS binary.

Endpoints:
  POST /api/upload-dxf    — upload DXF, processa, retorna trechos + caixas + downloads
  GET  /api/download/{fn} — serve CSV/XLSX gerado
  GET  /api/health        — status + versão + dependências
"""

import os
import time
import uuid
import json
import logging
import threading
from pathlib import Path
from datetime import datetime

from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse, FileResponse

logger = logging.getLogger("dxf_extract")

router = APIRouter(tags=["DXF Extractor"])

# Diretório de uploads/saídas
UPLOAD_DIR = Path(os.environ.get("PROSANE_UPLOAD_DIR", "/tmp/prosane_uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB
CLEANUP_AGE_SECONDS = 3600  # 1 hora


# ── Limpeza automática de arquivos > 1h ──────────────────────────────────────

def _cleanup_old_files():
    """Remove arquivos mais velhos que CLEANUP_AGE_SECONDS."""
    now = time.time()
    count = 0
    for f in UPLOAD_DIR.iterdir():
        if f.is_file() and (now - f.stat().st_mtime) > CLEANUP_AGE_SECONDS:
            f.unlink(missing_ok=True)
            count += 1
    if count:
        logger.info(f"Limpeza: {count} arquivos removidos de {UPLOAD_DIR}")


def _schedule_cleanup():
    """Roda limpeza a cada 15 minutos em background."""
    _cleanup_old_files()
    t = threading.Timer(900, _schedule_cleanup)
    t.daemon = True
    t.start()


# Iniciar limpeza na importação do módulo
_schedule_cleanup()


# ── POST /api/upload-dxf ─────────────────────────────────────────────────────

@router.post("/api/upload-dxf")
async def upload_dxf(file: UploadFile = File(...)):
    """
    Recebe arquivo DXF via multipart form upload.
    Processa com ExtratorDXF (ACIS binary decoder).
    Retorna trechos, caixas, resumo e links para download CSV/XLSX.
    """
    t0 = time.time()

    # Validação: extensão
    if not file.filename or not file.filename.lower().endswith('.dxf'):
        raise HTTPException(status_code=400, detail="Arquivo deve ser .dxf")

    # Validação: tamanho
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail=f"Arquivo muito grande (max {MAX_FILE_SIZE // 1024 // 1024}MB)")

    if len(content) < 100:
        raise HTTPException(status_code=400, detail="Arquivo DXF inválido (muito pequeno)")

    # Salvar com prefixo único
    prefix = uuid.uuid4().hex[:8]
    safe_name = Path(file.filename).stem.replace(" ", "_")
    dxf_path = UPLOAD_DIR / f"{prefix}_{safe_name}.dxf"
    dxf_path.write_bytes(content)

    logger.info(f"Upload: {file.filename} ({len(content)} bytes) → {dxf_path.name}")

    try:
        from engines.extrair_dxf_acis import ExtratorDXF

        ext = ExtratorDXF()
        resultado = ext.processar(str(dxf_path), dir_saida=str(UPLOAD_DIR))

        elapsed = round(time.time() - t0, 2)
        logger.info(f"Processado: {file.filename} em {elapsed}s — "
                     f"{resultado['resumo']['n_trechos']} trechos, "
                     f"{resultado['resumo']['n_caixas']} caixas")

        # Montar links de download
        csv_name = Path(resultado.get("csv_path", "")).name if resultado.get("csv_path") else None
        xlsx_name = Path(resultado.get("xlsx_path", "")).name if resultado.get("xlsx_path") else None

        return JSONResponse(content={
            "status": "ok",
            "tempo_s": elapsed,
            "resumo": resultado["resumo"],
            "trechos": resultado["trechos"],
            "caixas": resultado["caixas"],
            "downloads": {
                "csv": f"/api/download/{csv_name}" if csv_name else None,
                "xlsx": f"/api/download/{xlsx_name}" if xlsx_name else None,
            },
            "log": resultado.get("log", []),
        })

    except ImportError as e:
        raise HTTPException(
            status_code=500,
            detail=f"Dependência ausente: {e}. Instale com: pip install ezdxf openpyxl"
        )
    except Exception as e:
        logger.exception(f"Erro ao processar {file.filename}")
        raise HTTPException(status_code=500, detail=f"Erro na extração: {str(e)}")


# ── GET /api/download/{filename} ─────────────────────────────────────────────

@router.get("/api/download/{filename}")
async def download_file(filename: str):
    """Serve CSV ou XLSX gerado pelo extrator."""
    # Sanitizar: só permitir nome simples (sem path traversal)
    safe = Path(filename).name
    filepath = UPLOAD_DIR / safe

    if not filepath.exists():
        raise HTTPException(status_code=404, detail="Arquivo não encontrado")

    # Verificar extensão permitida
    if filepath.suffix.lower() not in ('.csv', '.xlsx', '.xls'):
        raise HTTPException(status_code=403, detail="Tipo de arquivo não permitido")

    media_type = "text/csv" if filepath.suffix == ".csv" else \
                 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    return FileResponse(
        path=str(filepath),
        filename=safe,
        media_type=media_type,
    )


# ── GET /api/health ──────────────────────────────────────────────────────────

@router.get("/api/health")
async def health():
    """Status do serviço + versão + dependências instaladas."""
    deps = {}
    for pkg in ["ezdxf", "openpyxl", "fastapi", "numpy", "pydantic"]:
        try:
            mod = __import__(pkg)
            deps[pkg] = getattr(mod, "__version__", "installed")
        except ImportError:
            deps[pkg] = "NOT INSTALLED"

    # Contar arquivos no diretório de uploads
    upload_files = list(UPLOAD_DIR.iterdir()) if UPLOAD_DIR.exists() else []

    return {
        "status": "ok",
        "version": "1.1.0",
        "service": "ConstruData DXF Extractor (ACIS binary)",
        "dependencies": deps,
        "upload_dir": str(UPLOAD_DIR),
        "files_in_cache": len(upload_files),
        "max_file_size_mb": MAX_FILE_SIZE // 1024 // 1024,
        "cleanup_age_minutes": CLEANUP_AGE_SECONDS // 60,
        "timestamp": datetime.now().isoformat(),
    }
