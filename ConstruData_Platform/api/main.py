"""
ConstruData Platform v2.0 — FastAPI Backend
Porta: 5001
Executar: uvicorn main:app --host 0.0.0.0 --port 5001 --reload
"""
import os
import math
import base64
import io
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(
    title="ConstruData API v2.0",
    description="Backend para ConstruData Platform — Saneamento SABESP",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers v2.0 ─────────────────────────────────────────────
from routers import ns, lps, ifc, gis
from routers.rdo_reports import router as rdo_router
app.include_router(ns.router)
app.include_router(lps.router)
app.include_router(ifc.router)
app.include_router(gis.router)
app.include_router(rdo_router)


# ── Health ────────────────────────────────────────────────────
@app.get("/")
@app.get("/api")
@app.get("/api/")
def root():
    return {"status": "ok", "version": "2.0.0", "service": "ConstruData API"}

@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "healthy", "version": "2.0.0"}


# ── Hidráulica (compatível com Flask v16) ─────────────────────
class HidraulicaInput(BaseModel):
    diametro: float = 200      # mm
    declividade: float = 0.5   # %
    manning: float = 0.013
    lamina: float = 75         # % do Ø
    tipo: str = "ES"           # ES | AG | DR

@app.post("/api/hidraulica")
def calcular_hidraulica(data: HidraulicaInput):
    D = data.diametro / 1000
    I = data.declividade / 100
    lp = data.lamina / 100
    theta = 2 * math.acos(max(-1, min(1, 1 - 2 * lp)))
    A = ((theta - math.sin(theta)) / 8) * D * D
    P = theta / 2 * D
    Rh = A / P if P > 0 else 0
    n = data.manning
    V = (1 / n) * (Rh ** (2/3)) * (I ** 0.5) if I > 0 else 0
    Q = V * A * 1000
    Re = V * D / 1e-6 if V > 0 else 0
    tau = 9810 * Rh * I

    ok = True
    msgs = []
    if data.tipo == "ES":
        if V < 0.65: ok = False; msgs.append("V < 0,65 m/s")
        if V > 5.0:  ok = False; msgs.append("V > 5,0 m/s")
        if lp > 0.75: ok = False; msgs.append("Lâmina > 75%")
        if I * 100 < 0.5: ok = False; msgs.append("Dec < 0,5%")
        if tau < 1.0: ok = False; msgs.append("τ < 1,0 Pa")

    return {
        "velocidade_ms": round(V, 4),
        "vazao_ls": round(Q, 4),
        "raio_hidraulico_m": round(Rh, 6),
        "numero_reynolds": round(Re),
        "regime": "Laminar" if Re < 2300 else "Transição" if Re < 4000 else "Turbulento",
        "tensao_trativa_pa": round(tau, 4),
        "nbr9649_ok": ok,
        "alertas": msgs,
    }


# ── DXF Processing (skeleton — requer ezdxf) ─────────────────
class DXFInput(BaseModel):
    filename: str
    layers_es: str = "ESGOTO;ES-*"
    layers_ag: str = "AGUA;AG-*"

@app.post("/api/processar_dxf")
def processar_dxf(data: DXFInput):
    return {
        "status": "skeleton",
        "message": "Instale ezdxf para habilitar: pip install ezdxf",
        "filename": data.filename,
    }


# ── Orçamento ─────────────────────────────────────────────────
class OrcamentoInput(BaseModel):
    extensao_m: float
    diametro_mm: int = 200
    bdi_pct: float = 25.0
    tipo: str = "ES"

@app.post("/api/orcamento")
def calcular_orcamento(data: OrcamentoInput):
    ext = data.extensao_m
    sinapi = {
        "escavacao": {"un": "m³", "q": ext * 0.75 * 1.75, "p": 14.52},
        "tubo_pvc_200": {"un": "m",  "q": ext,              "p": 72.88},
        "pv_concreto":  {"un": "un", "q": math.ceil(ext/16),"p": 3078.0},
        "ramal_agua":   {"un": "un", "q": int(ext/6*0.5),   "p": 650.0},
        "ramal_esgoto": {"un": "un", "q": int(ext/6*0.5),   "p": 850.0},
        "reaterro":     {"un": "m³", "q": ext*0.75*1.75*0.72,"p": 19.98},
        "pavimentacao": {"un": "m²", "q": ext*1.2,          "p": 89.0},
    }
    subtotal = sum(v["q"] * v["p"] for v in sinapi.values())
    bdi_val = subtotal * data.bdi_pct / 100
    total = subtotal + bdi_val
    return {
        "extensao_m": ext,
        "subtotal": round(subtotal, 2),
        "bdi_pct": data.bdi_pct,
        "bdi_valor": round(bdi_val, 2),
        "total": round(total, 2),
        "itens": {k: {"quantidade": round(v["q"], 2), "unidade": v["un"], "preco": v["p"], "total": round(v["q"]*v["p"], 2)} for k, v in sinapi.items()},
    }


# ── SINAPI SP ─────────────────────────────────────────────────
SINAPI_SP = [
    {"cod": "73965/001", "desc": "Tubo PVC esgoto DN 150mm",        "un": "m",   "preco": 42.80},
    {"cod": "73965/002", "desc": "Tubo PVC esgoto DN 200mm",        "un": "m",   "preco": 65.20},
    {"cod": "74130/001", "desc": "Escavação manual vala h≤1,3m",    "un": "m³",  "preco": 30.78},
    {"cod": "74131/001", "desc": "Escavação mecânica vala h≤4m",    "un": "m³",  "preco": 14.52},
    {"cod": "74244/001", "desc": "Reaterro compactado vala",        "un": "m³",  "preco": 19.98},
    {"cod": "74088/001", "desc": "Poço visita concreto h=2m",       "un": "un",  "preco": 3078.00},
    {"cod": "72326/001", "desc": "Ramal predial água DN 20mm",      "un": "un",  "preco": 650.00},
    {"cod": "72327/001", "desc": "Ramal predial esgoto DN 100mm",   "un": "un",  "preco": 850.00},
    {"cod": "74255/001", "desc": "Caixa inspeção 60×60cm",          "un": "un",  "preco": 1854.00},
    {"cod": "95669/001", "desc": "Pavim. concreto fck20 e=15cm",    "un": "m²",  "preco": 89.00},
    {"cod": "95670/001", "desc": "Pavim. CBUQ e=5cm",               "un": "m²",  "preco": 156.00},
    {"cod": "73962/001", "desc": "Tubo concreto simples DN 300mm",  "un": "m",   "preco": 95.40},
    {"cod": "74050/001", "desc": "Tubo PEAD DN 200mm",              "un": "m",   "preco": 87.30},
    {"cod": "73960/001", "desc": "Tubo PVC água DN 100mm",          "un": "m",   "preco": 38.90},
    {"cod": "74101/001", "desc": "Brita n°1",                       "un": "m³",  "preco": 108.00},
    {"cod": "74052/001", "desc": "Tubo PEAD DN 100mm",              "un": "m",   "preco": 52.00},
    {"cod": "74260/001", "desc": "Areia lavada grossa",             "un": "m³",  "preco": 85.00},
    {"cod": "92205/001", "desc": "Mão de obra pedreiro",            "un": "h",   "preco": 28.50},
    {"cod": "88316/001", "desc": "Mão de obra servente",            "un": "h",   "preco": 19.80},
    {"cod": "73965/003", "desc": "Tubo PVC esgoto DN 250mm",        "un": "m",   "preco": 98.50},
]

@app.get("/api/sinapi/buscar")
def buscar_sinapi(q: Optional[str] = None):
    if q:
        q_lower = q.lower()
        return [s for s in SINAPI_SP if q_lower in s["desc"].lower() or q_lower in s["cod"]]
    return SINAPI_SP


# ── RDO salvar (requer variável de ambiente SUPABASE_SERVICE_ROLE_KEY) ──
class RDOInput(BaseModel):
    project_id: Optional[str] = None
    data: str
    equipe_number: int
    producao_m: float
    ligacoes_dia: int = 0
    clima: str = "bom"
    observacoes: Optional[str] = None
    spi: Optional[float] = None

@app.post("/api/rdo/salvar")
async def salvar_rdo(data: RDOInput):
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    supabase_url = os.getenv("SUPABASE_URL", "https://vblfdikfobsirwpdnybw.supabase.co")
    if not service_key:
        return {"status": "offline", "message": "SUPABASE_SERVICE_ROLE_KEY não configurada. Salvo localmente no frontend."}
    try:
        from supabase import create_client
        sb = create_client(supabase_url, service_key)
        result = sb.table("rdos").insert(data.dict(exclude_none=True)).execute()
        return {"status": "ok", "id": result.data[0].get("id") if result.data else None}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── IA / Visão Computacional (análise de cor via Pillow) ──────
@app.post("/api/ia/detectar")
async def ia_detectar(file: UploadFile = File(...)):
    """
    Análise de imagem do canteiro via cores (Pillow).
    Estima presença de coletes de segurança (amarelo/laranja)
    e conta regiões de interesse sem ML pesado.
    """
    try:
        from PIL import Image
        import struct
    except ImportError:
        return {"status": "unavailable", "message": "Pillow não instalado. Use: pip install Pillow",
                "deteccoes": []}

    content = await file.read()
    try:
        img = Image.open(io.BytesIO(content)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Imagem inválida: {e}")

    w, h = img.size
    # Reduz para análise rápida
    thumb = img.resize((min(w, 320), min(h, 240)))
    tw, th = thumb.size
    pixels = list(thumb.getdata())

    # Conta pixels por faixa de cor (HSV aproximado via RGB)
    yellow_orange = 0  # coletes de segurança
    blue_hardhat  = 0  # capacetes azuis
    white_region  = 0  # capacetes brancos / EPIs
    dark_region   = 0  # sombras / pessoas

    for r, g, b in pixels:
        # Amarelo/laranja: colete de segurança
        if r > 180 and g > 120 and b < 80 and r > g > b:
            yellow_orange += 1
        # Azul: uniforme/capacete
        elif b > 120 and b > r + 20 and b > g + 10:
            blue_hardhat += 1
        # Branco: EPIs gerais
        elif r > 200 and g > 200 and b > 200:
            white_region += 1
        # Escuro: silhuetas/trabalhadores
        elif r < 80 and g < 80 and b < 80:
            dark_region += 1

    total_px = tw * th
    def pct(v): return round(v / total_px * 100, 1)

    deteccoes = []
    if yellow_orange > total_px * 0.01:
        deteccoes.append({"classe": "Colete Segurança", "categoria": "EPI",
                          "confianca": min(95, pct(yellow_orange) * 3),
                          "descricao": f"{pct(yellow_orange)}% pixels amarelo/laranja"})
    if blue_hardhat > total_px * 0.005:
        deteccoes.append({"classe": "Capacete/Uniforme", "categoria": "EPI",
                          "confianca": min(90, pct(blue_hardhat) * 4),
                          "descricao": f"{pct(blue_hardhat)}% pixels azul"})
    if dark_region > total_px * 0.03:
        deteccoes.append({"classe": "Área de Sombra/Trabalhadores", "categoria": "Pessoa",
                          "confianca": min(70, pct(dark_region)),
                          "descricao": f"{pct(dark_region)}% região escura"})

    return {
        "status": "ok",
        "arquivo": file.filename,
        "resolucao": f"{w}×{h}px",
        "analise_cores": {
            "amarelo_laranja_pct": pct(yellow_orange),
            "azul_pct": pct(blue_hardhat),
            "branco_pct": pct(white_region),
            "escuro_pct": pct(dark_region),
        },
        "seguranca": {
            "coletes_detectados": yellow_orange > total_px * 0.01,
            "epis_presentes": len(deteccoes) > 0,
            "nivel_risco": "Baixo" if yellow_orange > total_px * 0.03 else
                           "Médio" if yellow_orange > total_px * 0.01 else "Alto",
        },
        "deteccoes": deteccoes,
        "nota": "Análise baseada em histograma de cor (Pillow). Para detecção YOLO use COCO-SSD no cliente."
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=5001, reload=True)
