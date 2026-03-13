"""
Router GIS — Shapefile Processing
POST /api/gis/shp  → processa .zip com shapefile, retorna GeoJSON
"""
from fastapi import APIRouter, UploadFile, File, HTTPException
import json
import zipfile
import io
import struct

router = APIRouter(prefix="/api/gis", tags=["GIS"])


def read_dbf_header(data: bytes):
    """Lê cabeçalho do DBF e retorna lista de campos."""
    if len(data) < 32:
        return []
    num_records = struct.unpack_from('<I', data, 4)[0]
    header_size = struct.unpack_from('<H', data, 8)[0]
    record_size = struct.unpack_from('<H', data, 10)[0]
    fields = []
    offset = 32
    while offset < header_size - 1 and data[offset] != 0x0D:
        name = data[offset:offset+11].rstrip(b'\x00').decode('latin-1', errors='ignore')
        ftype = chr(data[offset+11])
        flen = data[offset+16]
        fields.append({'name': name, 'type': ftype, 'len': flen})
        offset += 32
    return fields, num_records, record_size, header_size


@router.post("/shp")
async def process_shapefile(file: UploadFile = File(...)):
    """
    Recebe .zip contendo shapefile (.shp + .dbf + .prj).
    Retorna GeoJSON simplificado com atributos do DBF.
    """
    if not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Envie um arquivo .zip com os arquivos do shapefile")

    content = await file.read()
    try:
        zf = zipfile.ZipFile(io.BytesIO(content))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"ZIP inválido: {str(e)}")

    names = zf.namelist()
    shp_name = next((n for n in names if n.lower().endswith('.shp')), None)
    dbf_name = next((n for n in names if n.lower().endswith('.dbf')), None)

    if not shp_name:
        raise HTTPException(status_code=400, detail="Arquivo .shp não encontrado no ZIP")

    try:
        # Tenta usar geopandas se disponível
        import geopandas as gpd
        gdf = gpd.read_file(f"zip://{file.filename}!{shp_name}" if False else zf.extract(shp_name, '/tmp'))
        geojson = json.loads(gdf.to_crs('EPSG:4326').to_json())
        return {"type": "FeatureCollection", "features": geojson.get("features", [])[:500],
                "total_features": len(geojson.get("features", []))}
    except ImportError:
        pass

    # Fallback: retornar metadados sem geometria real
    feature_count = 0
    attributes = []
    if dbf_name:
        try:
            dbf_data = zf.read(dbf_name)
            result = read_dbf_header(dbf_data)
            if result:
                fields, num_records, record_size, header_size = result
                feature_count = num_records
                # Lê primeiros 10 registros
                pos = header_size
                for _ in range(min(10, num_records)):
                    if pos + record_size > len(dbf_data):
                        break
                    rec = {}
                    field_pos = pos + 1  # skip deletion flag
                    for f in fields:
                        val = dbf_data[field_pos:field_pos + f['len']].decode('latin-1', errors='ignore').strip()
                        rec[f['name']] = val
                        field_pos += f['len']
                    attributes.append(rec)
                    pos += record_size
        except Exception:
            pass

    return {
        "status": "metadata_only",
        "message": "geopandas não disponível. Instale com: pip install geopandas",
        "file_name": file.filename,
        "shp_file": shp_name,
        "feature_count": feature_count,
        "sample_attributes": attributes[:5],
        "type": "FeatureCollection",
        "features": []
    }
