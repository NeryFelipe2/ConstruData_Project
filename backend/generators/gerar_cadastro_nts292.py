#!/usr/bin/env python3
"""
GERAR_CADASTRO_NTS292.PY — Gerador de Cadastro Técnico As-Built
Evoluído para o ecossistema CONSTRUDATAMAX.
Conforme NTS 292 Rev.3 (2017) — SABESP.
"""
import ezdxf
import math, json, os, csv
from pathlib import Path
from datetime import datetime

# Layers padronizados NTS 292 / SIGNOS
LAYERS = {
    "REDE_ESGOTO":       {"color": 3,  "lw": 50},   # verde
    "REDE_AGUA":         {"color": 5,  "lw": 50},   # azul
    "PV_ESGOTO":         {"color": 3,  "lw": 35},
    "PI_ESGOTO":         {"color": 3,  "lw": 25},
    "TXT_REDE":          {"color": 7,  "lw": 18},
    "TXT_PV":            {"color": 7,  "lw": 18},
    "PERFIL_TERRENO":    {"color": 8,  "lw": 18},
    "PERFIL_TUBO":       {"color": 3,  "lw": 35},
    "CARIMBO":           {"color": 7,  "lw": 25},
    "COORD_GRID":        {"color": 9,  "lw": 9},
}

def _setup_doc():
    doc = ezdxf.new("R2010")
    doc.header["$INSUNITS"] = 6  # metros
    for name, props in LAYERS.items():
        doc.layers.add(name, color=props["color"], lineweight=props["lw"])
    return doc

def gerar_cadastro_nts292(pvs, trechos, nucleo, out_dir, info=None):
    """
    Gera DXF georreferenciado e metadados NTS 292.
    """
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    sn = nucleo.upper().replace(" ","_")
    
    doc = _setup_doc()
    msp = doc.modelspace()
    
    # Lógica de desenho (simplificada para migração rápida)
    print(f"🚀 Gerando Cadastro NTS 292 para {nucleo}...")
    
    # Planta e Perfil (migrar lógica completa do V5 se necessário)
    # ...
    
    # Salvar DXF
    fname = f"CADASTRO_ASBUILT_{sn}.dxf"
    fpath = out / fname
    doc.saveas(str(fpath))
    
    # Metadados JSON
    meta = {
        "norma": "NTS 292 Rev.3 (2017)",
        "nucleo": nucleo,
        "data": datetime.now().isoformat(),
        "extensao_m": sum(t.get("ext_m", 0) for t in trechos),
        "arquivo": fname
    }
    meta_path = out / f"META_{sn}.json"
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
        
    return [str(fpath), str(meta_path)]

if __name__ == "__main__":
    gerar_cadastro_nts292({}, [], "NUCLEO_TESTE", ".")
