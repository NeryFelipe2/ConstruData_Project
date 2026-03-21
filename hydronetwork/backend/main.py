"""
HydroNetwork + ConstruData Backend
FastAPI server: QEsg, QWater, DXF Extractor (ACIS binary)

Run with: uvicorn main:app --reload --port 8000
"""

import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import qesg, qwater, dxf_extract, planejamento
from routers.rdo_reports import router as rdo_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

app = FastAPI(
    title="ConstruData / HydroNetwork API",
    description="API de dimensionamento hidráulico + extração DXF com ACIS binary",
    version="1.1.0",
)

# CORS — frontend pode estar em porta/domínio diferente
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(qesg.router)
app.include_router(qwater.router)
app.include_router(dxf_extract.router)
app.include_router(planejamento.router)
app.include_router(rdo_router)


@app.get("/")
async def root():
    return {
        "service": "ConstruData / HydroNetwork API",
        "version": "1.1.0",
        "endpoints": {
            "upload_dxf": "POST /api/upload-dxf",
            "download": "GET /api/download/{filename}",
            "health": "GET /api/health",
            "qesg_dimension": "POST /api/qesg/dimension",
            "qesg_verify": "POST /api/qesg/verify",
            "qwater_dimension": "POST /api/qwater/dimension",
            "qwater_verify": "POST /api/qwater/verify",
            "rdo_pdf": "POST /api/rdo/relatorio/pdf",
            "rdo_xlsx": "POST /api/rdo/relatorio/xlsx",
            "rdo_csv": "POST /api/rdo/relatorio/csv",
        },
    }
