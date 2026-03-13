GLOBAL_MAPPER_SCRIPT VERSION="1.00"
// ===========================================================
// Script Global Mapper — PVs Rede de Esgoto SABESP
// Sistema v4.0 — Projeção CORRIGIDA (EPSG:31983)
//
// CORREÇÕES v4.0:
//   ANTES (ERRADO):
//     DEFINE_PROJ PROJ_NAME="UTM Zone 23 (South)" DATUM="SIRGAS 2000"
//     → ERROR: did not have an END_DEFINE_PROJ line
//     → WARNING: Unknown parameter DATUM
//
//   AGORA (CORRETO):
//     SET_PROJ PROJ_NAME="EPSG" PROJ_PARAM="31983"
//     → SIRGAS 2000 / UTM zone 23S (EPSG:31983) — sintaxe GM v23+
//
// USO: File > Run Script (Ctrl+F9) > selecionar este arquivo
// ===========================================================

// Definir projeção de trabalho: SIRGAS 2000 / UTM zone 23S
SET_PROJ PROJ_NAME="EPSG" PROJ_PARAM="31983"

// Importar Shapefile de pontos PV
IMPORT FILENAME="C:/PROJETOS/SABESP/03_SAIDAS/pvs_obra.shp" TYPE=SHAPEFILE LAYER_DESC="PVs Esgoto SABESP"

// Estilo visual dos pontos
EDIT_VECTOR LAYER_DESC="PVs Esgoto SABESP" POINT_SYMBOL=CIRCLE POINT_SIZE=12 POINT_COLOR=RGB(0,0,200) LABEL_ATTR=MONTANTE LABEL_COLOR=RGB(0,0,0) LABEL_SIZE=10

// Definir projeção do arquivo carregado
REPROJECT_LAYER LAYER_DESC="PVs Esgoto SABESP" PROJ_NAME="EPSG" PROJ_PARAM="31983"

ZOOM_TO_LAYER
