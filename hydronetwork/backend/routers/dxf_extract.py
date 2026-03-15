"""
Router para extração de DXF com decodificação ACIS binary.
POST /api/dxf/extract — recebe DXF, retorna trechos + caixas + resumo
"""

import tempfile
import json
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/api/dxf", tags=["DXF Extractor"])


@router.post("/extract")
async def extract_dxf(file: UploadFile = File(...)):
    """
    Recebe um arquivo DXF e retorna:
    - trechos: lista de trechos PV-a-PV com cotas, declividade, DN
    - caixas: lista de PVs com coordenadas e cotas 3D (via ACIS)
    - resumo: estatísticas da extração
    """
    if not file.filename or not file.filename.lower().endswith('.dxf'):
        raise HTTPException(status_code=400, detail="Arquivo deve ser .dxf")

    # Salvar arquivo temporário
    with tempfile.NamedTemporaryFile(suffix='.dxf', delete=False) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name

    try:
        from engines.extrair_dxf_acis import ExtratorDXF

        ext = ExtratorDXF()
        with tempfile.TemporaryDirectory() as tmp_dir:
            resultado = ext.processar(tmp_path, dir_saida=tmp_dir)

        return JSONResponse(content={
            "trechos": resultado["trechos"],
            "caixas": resultado["caixas"],
            "resumo": resultado["resumo"],
            "log": resultado.get("log", []),
        })

    except ImportError as e:
        raise HTTPException(
            status_code=500,
            detail=f"Dependência ausente: {e}. Instale com: pip install ezdxf openpyxl"
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro na extração: {str(e)}")
    finally:
        Path(tmp_path).unlink(missing_ok=True)


@router.post("/extract/json")
async def extract_dxf_json(file: UploadFile = File(...)):
    """Versão simplificada — retorna JSON direto."""
    if not file.filename or not file.filename.lower().endswith('.dxf'):
        raise HTTPException(status_code=400, detail="Arquivo deve ser .dxf")

    with tempfile.NamedTemporaryFile(suffix='.dxf', delete=False) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name

    try:
        from engines.extrair_dxf_acis import ExtratorDXF

        ext = ExtratorDXF()
        json_str = ext.processar_para_json(tmp_path)
        return JSONResponse(content=json.loads(json_str))

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        Path(tmp_path).unlink(missing_ok=True)
