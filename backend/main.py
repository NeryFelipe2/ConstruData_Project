"""CONSTRUDATAMAX API — Plataforma unificada de gestao de obras.

FastAPI server que consolida:
- V5 HydroNetwork (NS, RDO, WhatsApp, import pipeline)
- PALANTIR management modules (via frontend React)
- ConstruData_Project deployment (Vercel + Render)
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Garante que backend/ esta no path para imports como core.xxx, campo.xxx, motors.xxx
BACKEND_ROOT = Path(__file__).resolve().parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# ---------- App ----------
app = FastAPI(
    title="CONSTRUDATAMAX API",
    version="1.0.0",
    description="Plataforma unificada de gestao de obras — motor V5 + layout PALANTIR",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------- Health (MOVIDO PARA O TOPO) ----------
@app.get("/")
def raiz():
    return {"app": "CONSTRUDATAMAX", "version": "1.0.0", "status": "ok"}

@app.get("/health")
def health():
    return {"ok": True}

# ---------- V5 Routers (com Proteção contra Falha de Import) ----------
try:
    from api.routes_ns import router as ns_router
    from api.routes_rdo import router as rdo_router
    from api.routes_campo import router as campo_router
    from api.routes_cadastro import router as cadastro_router
    
    app.include_router(ns_router)
    app.include_router(rdo_router)
    app.include_router(campo_router)
    app.include_router(cadastro_router)
except Exception as e:
    print(f"⚠️ Erro ao carregar roteadores base V5: {e}")

# ---------- Novos Routers (Planejamento, Custos, IA, etc) ----------
try:
    from api.routes_import import router as import_router
    from api.routes_planning import router as planning_router
    from api.routes_cost import router as cost_router
    from api.routes_contracts import router as contracts_router
    from api.routes_export import router as export_router
    from api.routes_ai import router as ai_router

    app.include_router(import_router)
    app.include_router(planning_router)
    app.include_router(cost_router)
    app.include_router(contracts_router)
    app.include_router(export_router)
    app.include_router(ai_router)
except Exception as e:
    print(f"⚠️ Erro ao carregar novos roteadores (PALANTIR): {e}")

# ---------- Motores V5 Completo (Engenharia Pesada) ----------
try:
    from api.routes_verificacao import router as verificacao_router
    from api.routes_parametrico import router as parametrico_router
    from api.routes_perdas import router as perdas_router
    from api.routes_cronograma import router as cronograma_router

    app.include_router(verificacao_router)
    app.include_router(parametrico_router)
    app.include_router(perdas_router)
    app.include_router(cronograma_router)
except Exception as e:
    print(f"⚠️ Erro ao carregar motores de engenharia V5: {e}")

# ---------- OSE / Compras / ML Classificador ----------
try:
    from api.routes_ose_compras import router as ose_compras_router
    app.include_router(ose_compras_router)
except Exception:
    pass  # módulo opcional

# ---------- WhatsApp Closed-Loop (Ponto 4) ----------
try:
    from motors.whatsapp_receiver import router as whatsapp_router
    if whatsapp_router is not None:
        app.include_router(whatsapp_router)
except Exception:
    pass  # módulo opcional — não bloqueia o startup

# ---------- Startup e Banco ----------
@app.on_event("startup")
def on_startup():
    try:
        from core.database import bootstrap_database
        bootstrap_database(force_import=False)
    except Exception as e:
        print(f"❌ Erro no bootstrap do banco: {e}. O app continuará online via healthcheck.")
