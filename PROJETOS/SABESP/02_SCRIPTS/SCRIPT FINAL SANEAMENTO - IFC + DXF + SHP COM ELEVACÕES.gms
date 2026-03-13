GLOBAL_MAPPER_SCRIPT VERSION=1.00
/ ==============================================================================
/  SCRIPT FINAL SANEAMENTO - IFC + DXF + SHP COM ELEVACÕES
/  AUTOR: MESTRE PHD GLOBAL MAPPER PRO MAX BLASTER ULTRA
/  BASEADO NO: Global Mapper Scripting Reference v26.2
/  CORRECOES: OVERWRITE_EXISTING, GENERATE_ELEV_GRID, APPLY_ELEVS
/ ==============================================================================

/ 1. LIMPEZA
UNLOAD_ALL

/ 2. VARIAVEIS
DEFINE_VAR NAME="DIR_BASE" VALUE="C:/PROJETOS/SABESP"
DEFINE_VAR NAME="DIR_ENTRADA" VALUE="%DIR_BASE%/01_ENTRADA"
DEFINE_VAR NAME="DIR_SAIDA" VALUE="%DIR_BASE%/03_SAIDAS"

/ 3. NOMES DOS ARQUIVOS
DEFINE_VAR NAME="NOME_IFC" VALUE="rede_saneamento_base.ifc"
DEFINE_VAR NAME="NOME_DXF" VALUE="rede_saneamento.dxf"
DEFINE_VAR NAME="NOME_SHP" VALUE="rede_saneamento.shp"

/ 4. PARAMETROS DE ENGENHARIA
DEFINE_VAR NAME="LARGURA_VALA" VALUE="0.80"
DEFINE_VAR NAME="PROFUNDIDADE_MEDIA" VALUE="1.50"
DEFINE_VAR NAME="SOBREPOSICAO_ASF" VALUE="0.50"
DEFINE_VAR NAME="PRODUTIVIDADE_DIARIA" VALUE="50.0"

LOG_MESSAGE "=== INICIANDO PROCESSO FINAL SANEAMENTO ==="
LOG_MESSAGE "Diretorio de entrada: %DIR_ENTRADA%"
LOG_MESSAGE "Diretorio de saida: %DIR_SAIDA%"

/ ==============================================================================
/  5. IMPORTAR IFC (Pagina 52-54 do Manual)
/ ==============================================================================
LOG_MESSAGE "Importando IFC..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_IFC%" TYPE="AUTO" LAYER_DESC="REDE_IFC"

/ ==============================================================================
/  6. IMPORTAR DXF (Pagina 52-54 do Manual)
/ ==============================================================================
LOG_MESSAGE "Importando DXF..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_DXF%" TYPE="DXF" LAYER_DESC="REDE_DXF"

/ ==============================================================================
/  7. IMPORTAR SHAPEFILE (Pagina 52-54 do Manual)
/ ==============================================================================
LOG_MESSAGE "Importando Shapefile..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_SHP%" TYPE="SHAPEFILE" LAYER_DESC="REDE_SHP"

/ ==============================================================================
/  8. GERAR GRID DE ELEVAÇÃO A PARTIR DO IFC (Pagina 124-127 do Manual)
/     Isso extrai as cotas Z dos features 3D do IFC
/ ==============================================================================
LOG_MESSAGE "Gerando grid de elevacao a partir do IFC..."
GENERATE_ELEV_GRID FILENAME="REDE_IFC" ELEV_UNITS="METERS" GRID_ALG="TIN" GRID_BIN_SIZE="3" LAYER_DESC="GRID_ELEV_IFC" NO_DATA_DIST_MULT="0" GRID_SAVE_TIN="NO" GRID_FILL_TO_BOUNDS="NO" GRID_FLATTEN_AREAS="YES" GRID_HEIGHTS_RELATIVE="NO" GRID_USE_CONSTRAINTS="YES" GRID_IGNORE_ZERO="NO" GRID_TYPE="ELEV"

/ ==============================================================================
/  9. APLICAR ELEVAÇÕES AOS FEATURES VETORIAIS (Pagina 161 do Manual)
/     CALC_ELEV_SLOPE_STATS cria o atributo ELEVATION na tabela!
/ ==============================================================================
LOG_MESSAGE "Aplicando elevacoes aos features vetoriais..."
EDIT_VECTOR FILENAME="*" APPLY_ELEVS=YES CALC_ELEV_SLOPE_STATS=YES ELEV_ATTR="ELEVATION" REPLACE_EXISTING=YES

/ ==============================================================================
/  10. ADICIONAR ATRIBUTOS DE MEDIDA (Pagina 180 do Manual)
/      AREA_UNITS deve ter ESPACO ("SQUARE METERS")
/ ==============================================================================
LOG_MESSAGE "Calculando medidas geometricas..."
ADD_MEASURE_ATTRS FILENAME="*" DISTANCE_UNITS="METRIC" AREA_UNITS="SQUARE METERS"

/ ==============================================================================
/  11. CALCULAR ATRIBUTOS DE ENGENHARIA (Pagina 182 do Manual)
/ ==============================================================================
LOG_MESSAGE "Calculando quantitativos de engenharia..."

/ Volume de Escavacao
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="VOL_EXC_M3" FORMULA="LENGTH * %LARGURA_VALA% * %PROFUNDIDADE_MEDIA%"

/ Volume de Reaterro
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="VOL_RET_M3" FORMULA="VOL_EXC_M3 * 0.95"

/ Area de Asfalto
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="AREA_ASF_M2" FORMULA="LENGTH * (%LARGURA_VALA% + (2 * %SOBREPOSICAO_ASF%))"

/ Dias de Obra
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="DIAS_OBRA" FORMULA="LENGTH / %PRODUTIVIDADE_DIARIA%"

/ Origem do Arquivo
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="ORIGEM_ARQUIVO" FORMULA="<Feature Layer Name>"

/ ==============================================================================
/  12. EXPORTAR CSV (Pagina 224 do Manual)
/      OVERWRITE_EXISTING=YES para sobrescrever arquivo aberto
/ ==============================================================================
LOG_MESSAGE "Exportando CSV..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/relatorio_saneamento_final.csv" TYPE="CSV" EXPORT_ATTRS=YES EXPORT_HEADER=YES COORD_COL_NAMES="X,Y,Z" OVERWRITE_EXISTING=YES

/ ==============================================================================
/  13. EXPORTAR DXF PROCESSADO (Pagina 226 do Manual)
/ ==============================================================================
LOG_MESSAGE "Exportando DXF processado..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/rede_final.dxf" TYPE="DXF" EXPORT_ATTRS=YES GEN_3D_FEATURES=YES OVERWRITE_EXISTING=YES

/ ==============================================================================
/  14. EXPORTAR SHAPEFILE PROCESSADO (Pagina 220-223 do Manual)
/      SHAPE_TYPE e OBRIGATORIO para SHAPEFILE
/ ==============================================================================
LOG_MESSAGE "Exportando Shapefile processado..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/rede_final.shp" TYPE="SHAPEFILE" SHAPE_TYPE="LINES" EXPORT_ATTRS=YES GEN_PRJ_FILE=YES OVERWRITE_EXISTING=YES

/ ==============================================================================
/  15. RELATORIO FINAL
/ ==============================================================================
LOG_MESSAGE "=== PROCESSO CONCLUIDO COM SUCESSO ==="
LOG_MESSAGE "Arquivos gerados em: %DIR_SAIDA%"
LOG_MESSAGE "- relatorio_saneamento_final.csv (Tabela Excel)"
LOG_MESSAGE "- rede_final.dxf (DXF 3D)"
LOG_MESSAGE "- rede_final.shp (Shapefile)"
LOG_MESSAGE ""
LOG_MESSAGE "=== ATENCAO ==="
LOG_MESSAGE "Se CSV nao abrir: FECHE O EXCEL e rode novamente!"
LOG_MESSAGE "Se DXF falhar: FECHE O AUTOCAD e rode novamente!"
LOG_MESSAGE "Se SHP falhar: O arquivo DBF esta corrompido, reexporte!"