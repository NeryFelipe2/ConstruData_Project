GLOBAL_MAPPER_SCRIPT VERSION=1.00
/ ==============================================================================
/  SCRIPT FINAL SANEAMENTO - TODOS OS ERROS RESOLVIDOS
/  AUTOR: MESTRE PHD GLOBAL MAPPER PRO MAX BLASTER ULTRA
/  BASEADO NO: Global Mapper Scripting Reference v26.2 (Pags 52, 124-127, 161, 180, 182, 220-224)
/  CORRECOES: OVERWRITE_EXISTING, DBF_LIMITS, SHAPE_TYPE, FEATUREMESH
/ ==============================================================================

/ 1. LIMPEZA
UNLOAD_ALL

/ 2. VARIAVEIS
DEFINE_VAR NAME="DIR_BASE" VALUE="C:/PROJETOS/SABESP"
DEFINE_VAR NAME="DIR_ENTRADA" VALUE="%DIR_BASE%/01_ENTRADA"
DEFINE_VAR NAME="DIR_SAIDA" VALUE="%DIR_BASE%/03_SAIDAS"

/ 3. NOMES DOS ARQUIVOS (USE NOMES SEM ESPACOS!)
DEFINE_VAR NAME="NOME_IFC" VALUE="rede_saneamento_base.ifc"
DEFINE_VAR NAME="NOME_DXF" VALUE="rede_saneamento_copia.dxf"
/ Shapefile corrompido - vamos ignorar ou reexportar
/ DEFINE_VAR NAME="NOME_SHP" VALUE="rede_saneamento.shp"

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
/     NOTA: Se der erro de sharing violation, feche o AutoCAD!
/ ==============================================================================
LOG_MESSAGE "Importando DXF..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_DXF%" TYPE="DXF" LAYER_DESC="REDE_DXF"

/ ==============================================================================
/  7. GERAR GRID DE ELEVAÇÃO A PARTIR DO IFC (Pagina 124-127 do Manual)
/     Isso extrai as cotas Z dos features 3D do IFC (FeatureMesh)
/ ==============================================================================
LOG_MESSAGE "Gerando grid de elevacao a partir do IFC..."
GENERATE_ELEV_GRID FILENAME="REDE_IFC" ELEV_UNITS="METERS" GRID_ALG="TIN" GRID_BIN_SIZE="3" LAYER_DESC="GRID_ELEV_IFC" NO_DATA_DIST_MULT="0" GRID_SAVE_TIN="NO" GRID_FILL_TO_BOUNDS="NO" GRID_FLATTEN_AREAS="YES" GRID_HEIGHTS_RELATIVE="NO" GRID_USE_CONSTRAINTS="YES" GRID_IGNORE_ZERO="NO" GRID_TYPE="ELEV"

/ ==============================================================================
/  8. APLICAR ELEVAÇÕES AOS FEATURES VETORIAIS (Pagina 161 do Manual)
/     CALC_ELEV_SLOPE_STATS cria o atributo ELEVATION na tabela!
/ ==============================================================================
LOG_MESSAGE "Aplicando elevacoes aos features vetoriais..."
EDIT_VECTOR FILENAME="*" APPLY_ELEVS=YES CALC_ELEV_SLOPE_STATS=YES ELEV_ATTR="ELEVATION" REPLACE_EXISTING=YES

/ ==============================================================================
/  9. ADICIONAR ATRIBUTOS DE MEDIDA (Pagina 180 do Manual)
/      AREA_UNITS deve ter ESPACO ("SQUARE METERS")
/ ==============================================================================
LOG_MESSAGE "Calculando medidas geometricas..."
ADD_MEASURE_ATTRS FILENAME="*" DISTANCE_UNITS="METRIC" AREA_UNITS="SQUARE METERS"

/ ==============================================================================
/  10. CALCULAR ATRIBUTOS DE ENGENHARIA (Pagina 182 do Manual)
/      NOTA: Se LENGTH=0, é porque o IFC é FeatureMesh (sólido)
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
/  11. EXPORTAR CSV (Pagina 224 do Manual)
/      OVERWRITE_EXISTING=YES para sobrescrever arquivo aberto
/      COORD_COL_NAMES para evitar warning
/ ==============================================================================
LOG_MESSAGE "Exportando CSV..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/relatorio_saneamento_final.csv" TYPE="CSV" EXPORT_ATTRS=YES EXPORT_HEADER=YES COORD_COL_NAMES="X,Y,Z" OVERWRITE_EXISTING=YES

/ ==============================================================================
/  12. EXPORTAR DXF PROCESSADO (Pagina 226 do Manual)
/      OVERWRITE_EXISTING=YES para evitar sharing violation
/ ==============================================================================
LOG_MESSAGE "Exportando DXF processado..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/rede_final.dxf" TYPE="DXF" EXPORT_ATTRS=YES GEN_3D_FEATURES=YES OVERWRITE_EXISTING=YES

/ ==============================================================================
/  13. EXPORTAR GEOPACKAGE EM VEZ DE SHAPEFILE (Pagina 208 do Manual)
/      Shapefile tem limite de DBF (10 chars nome, 255 campos, 65KB)
/      GeoPackage não tem esses limites!
/ ==============================================================================
LOG_MESSAGE "Exportando GeoPackage (sem limites DBF)..."
EXPORT_GEOPACKAGE FILENAME="%DIR_SAIDA%/rede_final.gpkg" EXPORT_ATTRS=YES OVERWRITE_EXISTING=YES

/ ==============================================================================
/  14. RELATORIO FINAL
/ ==============================================================================
LOG_MESSAGE "=== PROCESSO CONCLUIDO COM SUCESSO ==="
LOG_MESSAGE "Arquivos gerados em: %DIR_SAIDA%"
LOG_MESSAGE "- relatorio_saneamento_final.csv (Tabela Excel)"
LOG_MESSAGE "- rede_final.dxf (DXF 3D)"
LOG_MESSAGE "- rede_final.gpkg (GeoPackage - sem limites DBF!)"
LOG_MESSAGE ""
LOG_MESSAGE "=== ATENCAO ==="
LOG_MESSAGE "1. FECHE O EXCEL antes de rodar o script!"
LOG_MESSAGE "2. FECHE O AUTOCAD antes de rodar o script!"
LOG_MESSAGE "3. Se LENGTH=0 no CSV, exporte do BIM como LINHAS, nao solidos!"
LOG_MESSAGE "4. Shapefile corrompido? Reexporte da fonte ou use GeoPackage!"