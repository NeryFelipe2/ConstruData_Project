GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ============================================================
// Global Mapper Script - PVs Rede de Esgoto SABESP
// Gerado por: processar_sabesp_v3.py
// Projecao: UTM SIRGAS2000 Zona 23S (EPSG:31983)
//
// INSTRUCOES:
//   1. Abra o Global Mapper
//   2. File > Run Script (Ctrl+F9)
//   3. Selecione este arquivo .gms
//
// NOTA SOBRE O CSV:
//   Este script usa o arquivo pvs_globalmapper.csv (virgula/ponto)
//   gerado automaticamente pelo Python para maximo de compatibilidade.
// ============================================================

// Definir projecao
DEFINE_PROJ PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Importar pontos PV (CSV com virgula e ponto decimal - padrao GM)
IMPORT FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/pvs_globalmapper.csv" TYPE=ASCII COORD_X_COL=X COORD_Y_COL=Y IMPORT_TYPE=POINT LABEL_COL=Montante LAYER_DESC="PVs Esgoto SABESP"

// Estilo visual dos pontos
EDIT_VECTOR LAYER_DESC="PVs Esgoto SABESP" POINT_SYMBOL=CIRCLE POINT_SIZE=10 POINT_COLOR=RGB(0,0,200) LABEL_ATTR=Montante LABEL_COLOR=RGB(0,0,0)

// Exportar Shapefile de pontos
EXPORT_VECTOR FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/pvs_obra.shp" TYPE=SHAPEFILE SHAPE_TYPE=POINT ALL_LAYERS=YES PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Exportar DXF
EXPORT_VECTOR FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/pvs_obra.dxf" TYPE=DXF ALL_LAYERS=YES

ZOOM_TO_LAYER
