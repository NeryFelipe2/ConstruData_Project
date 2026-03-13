GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ============================================================
// Global Mapper Script - Trechos Rede de Esgoto SABESP
// Gerado por: processar_sabesp_v3.py
// Projecao: UTM SIRGAS2000 Zona 23S (EPSG:31983)
// ============================================================

DEFINE_PROJ PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Pontos PV de referencia
IMPORT FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/pvs_globalmapper.csv" TYPE=ASCII COORD_X_COL=X COORD_Y_COL=Y IMPORT_TYPE=POINT LABEL_COL=Montante LAYER_DESC="PVs_Base"

// Trechos como linhas com pares de coordenadas
IMPORT FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/trechos_globalmapper.csv" TYPE=ASCII COORD_X_COL=X_M COORD_Y_COL=Y_M COORD_X2_COL=X_J COORD_Y2_COL=Y_J IMPORT_TYPE=LINE LABEL_COL=ID_TRECHO LAYER_DESC="Trechos Esgoto SABESP"

// Estilo: verde para trechos rasos, amarelo para medios, vermelho para profundos
EDIT_VECTOR LAYER_DESC="Trechos Esgoto SABESP" LINE_WIDTH=2 LINE_COLOR=RGB(0,150,0)

// Exportar Shapefile
EXPORT_VECTOR FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/trechos_obra.shp" TYPE=SHAPEFILE SHAPE_TYPE=LINE ALL_LAYERS=YES PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"

// Exportar DXF
EXPORT_VECTOR FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/trechos_obra.dxf" TYPE=DXF ALL_LAYERS=YES

ZOOM_TO_LAYER
