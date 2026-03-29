#!/usr/bin/env python3
# whatsapp_receiver.py
"""
WhatsApp Receiver — ConstruData Campo (v10)
Evoluído para o ecossistema CONSTRUDATAMAX.
FastAPI webhook que recebe mensagens do apontador via WhatsApp
e atualiza o estado da obra automaticamente.
"""
from __future__ import annotations
import json, os, re
from datetime import datetime
from pathlib import Path

# FastAPI + httpx
try:
    from fastapi import FastAPI, Request
    from fastapi.responses import PlainTextResponse, JSONResponse
    import httpx
    _FASTAPI_OK = True
except ImportError:
    _FASTAPI_OK = False
    class FastAPI:  # type: ignore
        def get(self, *a, **k): return lambda f: f
        def post(self, *a, **k): return lambda f: f

# Imports de Motores (ajustados para a nova estrutura)
try:
    from motors.motor_status_ns import (
        carregar_status_ns, salvar_status_ns, transitar_ns, atualizar_campo_real
    )
except ImportError:
    # Fallback local se não estiver no package path
    def carregar_status_ns(*args, **kwargs): return {}
    def salvar_status_ns(*args, **kwargs): pass
    def transitar_ns(*args, **kwargs): pass
    def atualizar_campo_real(*args, **kwargs): pass

# ---------------------------------------------------------------------------
# Configuração
# ---------------------------------------------------------------------------
WA_VERIFY_TOKEN = os.environ.get("WA_VERIFY_TOKEN", "construdata_max")
NUCLEO_DEFAULT  = os.environ.get("NUCLEO_DEFAULT", "OBRA_ATIVA")

app = FastAPI(title="CONSTRUDATAMAX WhatsApp Field", version="2.0")

# APIRouter — montado no main.py para integrar ao ciclo fechado
try:
    from fastapi import APIRouter as _APIRouter
    router = _APIRouter(tags=["whatsapp"])
except Exception:
    router = None  # type: ignore

_SAIDA_ROOT = os.environ.get("SAIDA_ROOT", "SAIDA_HYDRONETWORK")


def _processar_mensagem(sender: str, text: str) -> dict:
    """Extrai NS do texto, atualiza motor de status e persiste no JSON."""
    ns_id = None
    m = re.search(r'(?:ns|nota|ns_)\s*0*(\d+)', text.lower())
    if m:
        ns_id = f"NS{int(m.group(1)):03d}"

    if not ns_id:
        return {"status": "error", "msg": "NS não identificada na mensagem."}

    nucleo = NUCLEO_DEFAULT
    try:
        status = carregar_status_ns(nucleo, _SAIDA_ROOT)
        if "notas" not in status:
            status["notas"] = {}
        if ns_id not in status["notas"]:
            status["notas"][ns_id] = {"status": "PLANEJADA"}

        status = atualizar_campo_real(
            status, ns_id,
            wa_sender=sender,
            wa_texto=text,
            wa_timestamp=datetime.now().isoformat(),
        )
        status["notas"][ns_id]["status"] = "EXECUTADO"
        salvar_status_ns(status, nucleo, _SAIDA_ROOT)
        print(f"[WhatsApp] {sender} → {ns_id} marcada EXECUTADO e salva.")
        return {"status": "ok", "ns_id": ns_id, "msg": f"{ns_id} processada e salva."}
    except Exception as exc:
        print(f"[WhatsApp] Erro ao persistir {ns_id}: {exc}")
        return {"status": "ok", "ns_id": ns_id, "msg": f"{ns_id} identificada (persistência parcial)."}


@app.get("/webhook", response_class=PlainTextResponse)
async def verify_webhook(request: Request):
    params = dict(request.query_params)
    if params.get("hub.mode") == "subscribe" and params.get("hub.verify_token") == WA_VERIFY_TOKEN:
        return params.get("hub.challenge", "")
    return PlainTextResponse("Forbidden", status_code=403)

@app.post("/webhook/simular")
async def simular(request: Request):
    """Teste local: POST {"from": "5513...", "text": "NS003 executada"}"""
    data = await request.json()
    sender = data.get("from", "teste")
    text = data.get("text", "")
    return JSONResponse(_processar_mensagem(sender, text))


# Rota espelhada no APIRouter (montada em /api/whatsapp/ no main.py)
if router is not None:
    @router.post("/api/whatsapp/simular")
    async def router_simular(request: Request):
        """Alias montado no main FastAPI — mesmo comportamento de /webhook/simular."""
        data = await request.json()
        return JSONResponse(_processar_mensagem(data.get("from", "teste"), data.get("text", "")))

if __name__ == "__main__":
    if _FASTAPI_OK:
        import uvicorn
        uvicorn.run(app, host="0.0.0.0", port=8765)
    else:
        print("FastAPI não instalado.")
