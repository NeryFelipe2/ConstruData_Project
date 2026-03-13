"""
Router IFC — BIM Processing
POST /api/ifc/parse  → parse arquivo .IFC, retorna contagens por tipo e metadados
"""
from fastapi import APIRouter, UploadFile, File, HTTPException
import re
from collections import Counter

router = APIRouter(prefix="/api/ifc", tags=["BIM/IFC"])


@router.post("/parse")
async def parse_ifc(file: UploadFile = File(...)):
    """
    Recebe upload de arquivo .IFC e retorna:
    - Contagem de elementos por tipo IFC
    - Total de entidades
    - Lista dos primeiros 500 elementos com GUID, tipo, nome
    """
    if not file.filename.lower().endswith(".ifc"):
        raise HTTPException(status_code=400, detail="Arquivo deve ter extensão .ifc")

    content = await file.read()
    try:
        text = content.decode("utf-8", errors="ignore")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Erro ao ler arquivo: {str(e)}")

    # Parse básico por regex (sem ifcopenshell)
    entity_pattern = re.compile(r"#(\d+)\s*=\s*(IFC\w+)\s*\(([^;]*)", re.IGNORECASE)
    matches = entity_pattern.findall(text)

    types_counter = Counter(m[1].upper() for m in matches)
    total = len(matches)

    # Lista detalhada dos primeiros 500
    elements = []
    for seq, ifc_type, attrs in matches[:500]:
        # Tenta extrair nome do primeiro campo string
        name_match = re.search(r"'([^']{2,60})'", attrs)
        name = name_match.group(1) if name_match else "—"
        elements.append({
            "seq": seq,
            "type": ifc_type.upper(),
            "name": name[:60],
            "lod": "LOD300",
        })

    # Tipos mais relevantes para saneamento
    saneamento_types = ["IFCPIPESEGMENT", "IFCPIPEFITTING", "IFCFLOWSEGMENT",
                        "IFCCOLUMN", "IFCWALL", "IFCSLAB", "IFCBEAM",
                        "IFCFLOWTERMINAL", "IFCSITE", "IFCBUILDING"]

    top_types = [
        {"type": k, "count": v, "is_mep": k in saneamento_types}
        for k, v in types_counter.most_common(30)
    ]

    return {
        "file_name": file.filename,
        "total_entities": total,
        "types": top_types,
        "elements": elements,
        "summary": {
            "total_types": len(types_counter),
            "ifc_pipes": types_counter.get("IFCPIPESEGMENT", 0),
            "ifc_fittings": types_counter.get("IFCPIPEFITTING", 0),
            "ifc_walls": types_counter.get("IFCWALL", 0),
            "ifc_slabs": types_counter.get("IFCSLAB", 0),
        }
    }
