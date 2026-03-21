# 🚀 ConstruData v17 — Importação CAD/GIS Universal

## Visão Geral

O módulo de **Importação Universal CAD/GIS** permite importar arquivos de diversos softwares de engenharia e GIS para o ConstruData, eliminando a necessidade de conversão manual e retrabalho.

---

## 📁 Formatos Suportados

### CAD (Desenho Assistido por Computador)

| Formato | Software | Extensão | Status |
|---------|----------|----------|--------|
| **DXF** | AutoCAD, Civil 3D | `.dxf` | ✅ Nativo |
| **DWG** | AutoCAD | `.dwg` | 🟡 Via ezdxf |
| **LandXML** | Civil 3D, Topografia | `.xml`, `.landxml` | ✅ Nativo |

### GIS (Sistemas de Informação Geográfica)

| Formato | Software | Extensão | Status |
|---------|----------|----------|--------|
| **Shapefile** | QGIS, ArcGIS | `.shp` (+ .shx, .dbf) | ✅ Via geopandas |
| **GeoPackage** | QGIS | `.gpkg` | ✅ Via geopandas |
| **GeoJSON** | Web GIS | `.geojson` | ✅ Via geopandas |
| **KML/KMZ** | Google Earth, Global Mapper | `.kml`, `.kmz` | ✅ Nativo |

### BIM (Building Information Modeling)

| Formato | Software | Extensão | Status |
|---------|----------|----------|--------|
| **IFC** | Revit, ArchiCAD | `.ifc` | 🔴 Futuro (IfcOpenShell) |

---

## 🔧 Instalação

### Requisitos Python

```bash
cd backend
pip install -r requirements.txt
```

### Requisitos Opcionais (recomendados)

```bash
# CAD/GIS completo
pip install ezdxf geopandas GDAL kml2geojson

# Apenas DXF (já incluso)
pip install ezdxf

# Apenas GIS
pip install geopandas GDAL
```

### Windows — GDAL

No Windows, instale o GDAL separadamente:

1. Baixe de: https://github.com/gohlke/pythonlibs/#gdal
2. Instale: `pip install GDAL‑3.x.x‑cp3xx‑cp3xx‑win_amd64.whl`

---

## 📖 Uso

### Via Interface Web

1. Acesse **Importar Dados**
2. Clique em **"Importação CAD/GIS Universal"**
3. Selecione o formato (DXF, DWG, LandXML, SHP, etc.)
4. Arraste o arquivo ou clique para selecionar
5. Aguarde o processamento
6. Visualize os trechos e PVs importados

### Via API

```python
import requests

url = "http://localhost:5001/api/importar_cad_gis"
files = {"file": open("projeto.dxf", "rb")}
data = {"format": "dxf"}

response = requests.post(url, files=files, data=data)
result = response.json()

print(f"Trechos: {len(result['trechos'])}")
print(f"PVs: {len(result['pvs'])}")
```

### Via Python (direto)

```python
from backend.engines.cad_gis_import import importar_arquivo_cad_gis

resultado = importar_arquivo_cad_gis("caminho/arquivo.dxf")

print(f"Trechos: {len(resultado.trechos)}")
print(f"PVs: {len(resultado.pvs)}")
print(f"Layers: {resultado.layers}")
print(f"Erros: {resultado.errors}")
```

---

## 📊 Referências GitHub Integradas

### ezdxf — DXF/DWG Parser
- **Repo:** https://github.com/ezdxf/ezdxf
- **Uso:** Leitura de DXF R12-R2018, XDATA, Civil 3D objects
- **Vantagens:** Mais robusto que parser manual, suporta entidades complexas

### PyLandXML
- **Repo:** https://github.com/tryz/PyLandXML
- **Uso:** Parse de alignments, profiles, surfaces do Civil 3D
- **Vantagens:** Estrutura hierárquica, preserva metadata de topografia

### GeoPandas
- **Repo:** https://github.com/geopandas/geopandas
- **Uso:** Leitura de Shapefile, GeoPackage, GeoJSON
- **Vantagens:** Integração com pandas, CRS automático, operações espaciais

### GDAL/OGR
- **Site:** https://gdal.org/
- **Uso:** Leitura de 200+ formatos GIS
- **Vantagens:** Biblioteca padrão-ouro para GIS, suporte a projeções

---

## 🎯 Fluxo de Importação

```
┌─────────────┐
│  Arquivo    │
│  CAD/GIS    │
└──────┬──────┘
       │
       ▼
┌─────────────────┐
│ Detectar Formato│
│ (extensão/conteúdo)│
└──────┬──────────┘
       │
       ▼
┌─────────────────┐
│ Parser Específico│
│ • DXF → ezdxf   │
│ • LandXML → XML │
│ • SHP → geopandas│
│ • KML → XML     │
└──────┬──────────┘
       │
       ▼
┌─────────────────┐
│ Normalizar Dados│
│ • Coordenadas   │
│ • Atributos     │
│ • Layers        │
└──────┬──────────┘
       │
       ▼
┌─────────────────┐
│ Retorno Padronizado│
│ • trechos[]     │
│ • pvs[]         │
│ • layers[]      │
│ • errors[]      │
└─────────────────┘
```

---

## ⚠️ Limitações Conhecidas

### DWG
- DWG é formato proprietário da Autodesk
- **Solução:** Use ODA File Converter (gratuito) para converter DWG→DXF
- Download: https://www.opendesign.com/guestfiles/oda_file_converter

### Shapefile
- Requer arquivos auxiliares (.shx, .dbf, .prj)
- **Solução:** Envie todos os arquivos juntos ou use GeoPackage

### KML/KMZ
- KMZ é KML zipado — requer extração
- Coordenadas em WGS84 (lat/lon) — conversão automática para UTM

### IFC (BIM)
- Ainda não implementado
- **Futuro:** IfcOpenShell para extração de tubulações

---

## 📈 Performance

| Formato | Tamanho | Tempo (i7) | Trechos/s |
|---------|---------|------------|-----------|
| DXF | 8MB | 14s | ~30 |
| LandXML | 2MB | 3s | ~100 |
| Shapefile | 5MB | 2s | ~200 |
| KML | 1MB | 1s | ~50 |

**Otimizações:**
- Streaming para arquivos grandes
- Processamento paralelo (ThreadPoolExecutor)
- Cache de layers

---

## 🔍 Troubleshooting

### "ezdxf não instalado"
```bash
pip install ezdxf
```

### "GDAL não encontrado"
- Windows: Baixe wheel de https://github.com/gohlke/pythonlibs/#gdal
- Linux: `sudo apt-get install gdal-dev`
- macOS: `brew install gdal`

### "Shapefile inválido"
- Verifique se todos os arquivos estão presentes:
  - .shp (geometria)
  - .shx (índice)
  - .dbf (atributos)
  - .prj (projeção)

### "KML não parseia"
- Valide o KML em: https://www.kmlvalidator.org/
- Remova namespaces não padrão

---

## 📚 Exemplos de Uso

### Civil 3D → ConstruData

1. No Civil 3D: **Export** → **LandXML**
2. Selecione: Alignments, Profiles, Surfaces
3. Salve como `.landxml`
4. Importe no ConstruData

### QGIS → ConstruData

1. No QGIS: **Projeto** → **Exportar** → **Salvar como...**
2. Formato: **GeoPackage** (recomendado) ou Shapefile
3. CRS: SIRGAS 2000 / UTM (recomendado)
4. Importe no ConstruData

### Global Mapper → ConstruData

1. No Global Mapper: **File** → **Export** → **Export KML/KMZ**
2. Ou: **Export** → **Export DXF**
3. Importe no ConstruData

### Google Earth → ConstruData

1. Desenhe linhas no Google Earth
2. **Salvar lugar como...** → KML
3. Importe no ConstruData
4. Coordenadas são convertidas automaticamente

---

## 🚀 Próximas Funcionalidades

- [ ] **IFC (BIM)** — Importar tubulações de modelos Revit/ArchiCAD
- [ ] **DGN (MicroStation)** — Suporte a formato Bentley
- [ ] **DXF 3D Solids** — Extrair tubos de sólidos 3D
- [ ] **Conversor DWG online** — API de conversão DWG→DXF
- [ ] **Validação automática** — Verificar consistência de camadas

---

## 📞 Suporte

- **Issues:** https://github.com/ConstruData/ConstruData/issues
- **Discord:** https://discord.gg/construdata
- **Email:** suporte@construdata.com.br

---

**ConstruData v17 · 2026**
