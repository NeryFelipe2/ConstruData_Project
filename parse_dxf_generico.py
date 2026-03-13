import re, math

def parse_dxf_generico(content):
    lines = content.splitlines()
    entities = []
    i = 0
    while i < len(lines) - 1:
        if lines[i].strip() == "0" and lines[i+1].strip() in ("LWPOLYLINE", "LINE", "POLYLINE"):
            ent = {"layer": "", "pts": []}
            i += 2
            while i < len(lines) - 1:
                if lines[i].strip() == "0": break
                if lines[i].strip() == "8": ent["layer"] = lines[i+1].strip()
                elif lines[i].strip() == "10":
                    try: ent["pts"].append({"x": float(lines[i+1].strip()), "y": 0})
                    except: pass
                elif lines[i].strip() == "20" and ent["pts"]:
                    try: ent["pts"][-1]["y"] = float(lines[i+1].strip())
                    except: pass
                i += 2
            if ent["pts"]: entities.append(ent)
            continue
        i += 2
    trechos = []
    for idx, ent in enumerate(entities):
        layer = ent.get("layer", "").upper()
        if any(ex in layer for ex in ("TEXT", "HATCH", "DIM", "MTEXT")): continue
        pts = ent.get("pts", [])
        if len(pts) < 2: continue
        ext = sum(math.sqrt((pts[k]["x"]-pts[k-1]["x"])**2+(pts[k]["y"]-pts[k-1]["y"])**2) for k in range(1,len(pts)))
        if ext < 0.5: continue
        dn = 200
        m = re.search(r"DN\s*(\d+)", layer)
        if m: dn = int(m.group(1))
        mat = "PVC"
        if "PEAD" in layer or "HDPE" in layer: mat = "PEAD"
        elif "CONC" in layer: mat = "Concreto"
        trechos.append({
            "montante": f"PV-{idx+1}M", "jusante": f"PV-{idx+1}J",
            "extensao": round(ext,3), "dn": dn, "material": mat,
            "cotaTerrenoMontante": 100.0, "cotaTerrenoJusante": 100.0,
            "cotaFundoMontante": 98.5, "cotaFundoJusante": 98.5,
            "profundidade": 1.5, "declividade": 0.01,
            "nomeRua": layer, "coordX": pts[0]["x"], "coordY": pts[0]["y"],
            "pctConcluido": 0, "statusExec": "nao_iniciado", "custoUnit": 450, "bdi": 25,
        })
    return {"tubos": len(trechos), "pvs": 0, "extensao_total": round(sum(t["extensao"] for t in trechos),1), "trechos": trechos}
