# SABESP Santos - Sistema Modular de Pre-Projeto

Sistema Python para pre-projeto de redes de agua e esgoto usando o `ox nucleos.gpkg` real de Santos/SP como base espacial.

## Escopo entregue

- Carga do GPKG real com 83 nucleos
- Reconstrucao de area de estudo a partir das `polylines`
- Geracao de 1000 ligacoes sinteticas distribuidas sobre a malha real
- Tabela de atributos avancada
- Clusterizacao espacial, Voronoi e grade IDW
- Projeto preliminar de rede de agua e esgoto
- Analise altimetrica estimada
- Identificacao de boosters e elevatorias
- Exportacao para CSV, XLSX, GeoJSON, SHP, DXF, IFC, SQLite
- Mapas PNG e HTML interativos
- Relatorio tecnico em MD, PDF e DOCX
- Planilha de planejamento para 1000 ligacoes

## Estrutura

```text
run_sabesp_network.py
sabesp_network_config.json
sabesp_network/
  __init__.py
  config.py
  data_loader.py
  spatial_analysis.py
  network_analysis.py
  exporters.py
  project.py
outputs/
  sabesp_network/
```

## Diagrama de modulos

```mermaid
flowchart LR
  A[run_sabesp_network.py] --> B[project.py]
  B --> C[config.py]
  B --> D[data_loader.py]
  B --> E[spatial_analysis.py]
  B --> F[network_analysis.py]
  B --> G[exporters.py]
  D --> E
  E --> F
  F --> G
```

## Diagrama de classes

```mermaid
classDiagram
  class WaterSewageProject {
    +load_data()
    +generate_attribute_table()
    +create_heatmap_polygons()
    +calculate_network_length()
    +analyze_elevations()
    +locate_pumping_stations()
    +hydraulic_analysis()
    +optimize_routing()
    +generate_bim_model()
    +create_planning_spreadsheet()
    +run()
  }

  class ProjectConfig
  class PreparedData
  class SpatialOutputs
  class NetworkOutputs

  WaterSewageProject --> ProjectConfig
  WaterSewageProject --> PreparedData
  WaterSewageProject --> SpatialOutputs
  WaterSewageProject --> NetworkOutputs
```

## Requisitos

Python 3.14+ com:

- geopandas
- shapely
- pandas
- numpy
- scipy
- networkx
- igraph
- scikit-learn
- matplotlib
- plotly
- folium
- rasterio
- ifcopenshell
- ezdxf
- openpyxl
- xlsxwriter
- sqlalchemy
- reportlab
- python-docx

Observacao:

- `fiona` e `osgeo` nao foram exigidos em runtime no pipeline atual.
- Para rotinas complementares de GDAL/OGR, o Python do QGIS 3.44.7 continua sendo a opcao mais segura no Windows.

## Como executar

No diretorio do projeto:

```powershell
python .\run_sabesp_network.py --config .\sabesp_network_config.json
```

## Entradas usadas

- `ox nucleos.gpkg`
- `AREAS_IRREGULARES_ENRIQUECIDO.geojson`

Camadas principais utilizadas:

- `nucleos_enriquecido`
- `polylines` filtrada por `AREA`

## Saidas principais

Diretorio:

- `outputs/sabesp_network/`

Arquivos chave:

- `outputs/sabesp_network/tables/attribute_table.xlsx`
- `outputs/sabesp_network/tables/planejamento_1000_ligacoes_sabesp.xlsx`
- `outputs/sabesp_network/maps/heatmap_poligonal.png`
- `outputs/sabesp_network/maps/heatmap_interativo.html`
- `outputs/sabesp_network/networks/water_lines.geojson`
- `outputs/sabesp_network/networks/sewer_lines.geojson`
- `outputs/sabesp_network/bim/pre_projeto_redes.ifc`
- `outputs/sabesp_network/cad/pre_projeto_redes.dxf`
- `outputs/sabesp_network/reports/relatorio_tecnico.pdf`
- `outputs/sabesp_network/manifest.json`

## Premissas importantes

- O GPKG `nucleos_enriquecido` foi detectado com coordenadas projetadas e rotulo CRS inconsistente; o pipeline corrige isso para `EPSG:31983`.
- Como nao ha MDT raster local versionado neste repositorio, a altimetria foi estimada a partir de:
  - distribuicao espacial
  - tipo de terreno
  - dificuldade de implantacao
- O caminhamento foi aproximado por grafo espacial k-nearest e arvore de minimo custo.
- As 1000 ligacoes sao um cenario de planejamento distribuido sobre a ocupacao real dos 83 nucleos.

## Limitacoes tecnicas

- A validacao hidraulica e preliminar, nao substitui EPANET, SWMM ou modelagem detalhada de projeto executivo.
- Boosters e elevatorias sao posicionados por criterios tecnicos de triagem, nao por sondagem de campo.
- Os shapefiles gerados sofrem truncamento de nomes de campo por limite do formato ESRI Shapefile.
- A camada `nucleos_poligono` existe no GPKG, mas a geometria nao foi usada como fonte principal porque parte dela apresenta comportamento inconsistente; a area foi reconstruida a partir das `polylines`.

## Artefatos de auditoria

- `outputs/sabesp_network/processing.log`
- `outputs/sabesp_network/manifest.json`

## Proximo passo recomendado

Se quiser evoluir isso para projeto executivo, a proxima etapa certa e acoplar:

1. MDT real em raster
2. rede viaria real
3. rede existente de agua/esgoto
4. calibracao hidraulica externa
5. regras normativas por concessionaria e trecho
