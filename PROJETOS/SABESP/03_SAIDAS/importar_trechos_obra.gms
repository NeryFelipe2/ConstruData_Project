GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ===========================================================
// Script Global Mapper — Trechos Rede de Esgoto SABESP
// Sistema v4.0 — Projeção CORRIGIDA (EPSG:31983)
// ===========================================================

SET_PROJ PROJ_NAME="EPSG" PROJ_PARAM="31983"

// Importar Shapefile de trechos
IMPORT FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/trechos_obra.shp" TYPE=SHAPEFILE LAYER_DESC="Trechos Esgoto SABESP"

// Estilo: verde raso / laranja médio / vermelho profundo
EDIT_VECTOR LAYER_DESC="Trechos Esgoto SABESP" LINE_WIDTH=2 LINE_COLOR=RGB(0,150,0) LABEL_ATTR=REACH_ID

// Exportar Shapefile com projeção correta
EXPORT_VECTOR FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/trechos_sabesp_export.shp" TYPE=SHAPEFILE ALL_LAYERS=YES PROJ_NAME="EPSG" PROJ_PARAM="31983"

// Exportar DXF
EXPORT_VECTOR FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/trechos_sabesp_export.dxf" TYPE=DXF ALL_LAYERS=YES

ZOOM_TO_LAYER
