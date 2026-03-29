"""CONSTRUDATAMAX API - Plataforma unificada de gestao de obras.

FastAPI server que consolida:
- V5 HydroNetwork (NS, RDO, WhatsApp, import pipeline)
- PALANTIR management modules (via frontend React)
- ConstruData_Project deployment (Vercel + Render)
"""
from __future__ import annotations

import sys
from importlib import import_module
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Garante que backend/ esta no path para imports como core.xxx, campo.xxx, motors.xxx
BACKEND_ROOT = Path(__file__).resolve().parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

app = FastAPI(
    title="CONSTRUDATAMAX API",
    version="1.0.0",
    description="Plataforma unificada de gestao de obras - motor V5 + layout PALANTIR",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def raiz():
    return {"app": "CONSTRUDATAMAX", "version": "1.0.0", "status": "ok"}


@app.get("/health")
def health():
    return {"ok": True}


def _include_router(module_name: str, attr_name: str = "router") -> None:
    try:
        module = import_module(module_name)
        router = getattr(module, attr_name, None)
        if router is not None:
            app.include_router(router)
            print(f"[router] ok: {module_name}")
    except Exception as exc:
        print(f"[router] fail: {module_name}: {exc}")


for module_name in (
    "api.routes_ns",
    "api.routes_rdo",
    "api.routes_campo",
    "api.routes_cadastro",
    "api.routes_import",
    "api.routes_planning",
    "api.routes_cost",
    "api.routes_contracts",
    "api.routes_export",
    "api.routes_ai",
    "api.routes_verificacao",
    "api.routes_parametrico",
    "api.routes_perdas",
    "api.routes_cronograma",
    "api.routes_ose_compras",
    "motors.whatsapp_receiver",
):
    _include_router(module_name)


@app.on_event("startup")
def on_startup():
    try:
        from core.database import bootstrap_database

        bootstrap_database(force_import=False)
    except Exception as exc:
        print(f"[startup] bootstrap fail: {exc}. Healthcheck remains online.")
