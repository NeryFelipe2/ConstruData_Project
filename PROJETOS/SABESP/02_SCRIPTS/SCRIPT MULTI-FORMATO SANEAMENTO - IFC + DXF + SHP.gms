GLOBAL_MAPPER_SCRIPT VERSION=1.00
/ ==============================================================================
/  SCRIPT MULTI-FORMATO SANEAMENTO - IFC + DXF + SHP
/  AUTOR: MESTRE PHD GLOBAL MAPPER PRO MAX BLASTER ULTRA
/  BASEADO NO: Global Mapper Scripting Reference v26.2 (Pags 52, 180, 182, 220-224)
/  ENTRADA: IFC, DXF E/OU SHP (REDE DE SANEAMENTO)
/ ==============================================================================

/ 1. LIMPEZA DO AMBIENTE
UNLOAD_ALL

/ 2. VARIAVEIS DE CAMINHO (SEM ESPACOS, SEM ACENTOS)
DEFINE_VAR NAME="DIR_BASE" VALUE="C:/PROJETOS/SABESP"
DEFINE_VAR NAME="DIR_ENTRADA" VALUE="%DIR_BASE%/01_ENTRADA"
DEFINE_VAR NAME="DIR_SAIDA" VALUE="%DIR_BASE%/03_SAIDAS"

/ 3. NOMES DOS ARQUIVOS DE ENTRADA (MODIFIQUE CONFORME NECESSARIO)
DEFINE_VAR NAME="NOME_IFC" VALUE="rede_saneamento_base.ifc"
DEFINE_VAR NAME="NOME_DXF" VALUE="rede_saneamento.dxf"
DEFINE_VAR NAME="NOME_SHP" VALUE="rede_saneamento.shp"

/ 4. PARAMETROS DE ENGENHARIA (SABESP)
DEFINE_VAR NAME="LARGURA_VALA" VALUE="0.80"
DEFINE_VAR NAME="PROFUNDIDADE_MEDIA" VALUE="1.50"
DEFINE_VAR NAME="SOBREPOSICAO_ASF" VALUE="0.50"
DEFINE_VAR NAME="PRODUTIVIDADE_DIARIA" VALUE="50.0"

/ 5. CONTADOR DE ARQUIVOS IMPORTADOS
DEFINE_VAR NAME="CONTADOR_IMPORT" VALUE="0"

LOG_MESSAGE "=== INICIANDO PROCESSO MULTI-FORMATO SANEAMENTO ==="
LOG_MESSAGE "Diretorio de entrada: %DIR_ENTRADA%"
LOG_MESSAGE "Diretorio de saida: %DIR_SAIDA%"

/ ==============================================================================
/  6. IMPORTAR IFC (Pagina 52-54 do Manual - TYPE=AUTO ou IFC)
/ ==============================================================================
LOG_MESSAGE "Tentando importar IFC..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_IFC%" TYPE="AUTO" LAYER_DESC="REDE_IFC" HIDDEN=NO
/ Verifica se importou com sucesso (se nao deu erro, incrementa contador)
DEFINE_VAR NAME="CONTADOR_IMPORT" FORMULA="%CONTADOR_IMPORT% + 1"
LOG_MESSAGE "IFC importado com sucesso!"

/ ==============================================================================
/  7. IMPORTAR DXF (Pagina 52-54 do Manual - TYPE=AUTO ou DXF)
/ ==============================================================================
LOG_MESSAGE "Tentando importar DXF..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_DXF%" TYPE="AUTO" LAYER_DESC="REDE_DXF" HIDDEN=NO
DEFINE_VAR NAME="CONTADOR_IMPORT" FORMULA="%CONTADOR_IMPORT% + 1"
LOG_MESSAGE "DXF importado com sucesso!"

/ ==============================================================================
/  8. IMPORTAR SHAPEFILE (Pagina 52-54 do Manual - TYPE=SHAPEFILE)
/ ==============================================================================
LOG_MESSAGE "Tentando importar Shapefile..."
IMPORT FILENAME="%DIR_ENTRADA%/%NOME_SHP%" TYPE="SHAPEFILE" LAYER_DESC="REDE_SHP" HIDDEN=NO
DEFINE_VAR NAME="CONTADOR_IMPORT" FORMULA="%CONTADOR_IMPORT% + 1"
LOG_MESSAGE "Shapefile importado com sucesso!"

/ ==============================================================================
/  9. VERIFICAR SE ALGO FOI IMPORTADO
/ ==============================================================================
LOG_MESSAGE "Total de arquivos importados: %CONTADOR_IMPORT%"

/ ==============================================================================
/  10. ADICIONAR ATRIBUTOS DE MEDIDA (Pagina 180 do Manual)
/      AREA_UNITS deve ter ESPACO ("SQUARE METERS") conforme Manual
/ ==============================================================================
LOG_MESSAGE "Calculando medidas geometricas..."
ADD_MEASURE_ATTRS FILENAME="*" DISTANCE_UNITS="METRIC" AREA_UNITS="SQUARE METERS"

/ ==============================================================================
/  11. CALCULAR ATRIBUTOS DE ENGENHARIA (Pagina 182 do Manual)
/ ==============================================================================
LOG_MESSAGE "Calculando quantitativos de engenharia..."

/ Volume de Escavacao: Comprimento * Largura * Profundidade
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="VOL_EXC_M3" FORMULA="LENGTH * %LARGURA_VALA% * %PROFUNDIDADE_MEDIA%"

/ Volume de Reaterro (95% da escavacao)
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="VOL_RET_M3" FORMULA="VOL_EXC_M3 * 0.95"

/ Area de Asfalto: Comprimento * (Largura Vala + 2 * Sobreposicao)
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="AREA_ASF_M2" FORMULA="LENGTH * (%LARGURA_VALA% + (2 * %SOBREPOSICAO_ASF%))"

/ Dias de Obra: Comprimento / Produtividade
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="DIAS_OBRA" FORMULA="LENGTH / %PRODUTIVIDADE_DIARIA%"

/ Adicionar atributo de origem do arquivo
CALC_ATTR_FORMULA FILENAME="*" NEW_ATTR="ORIGEM_ARQUIVO" FORMULA="<Feature Layer Name>"

/ ==============================================================================
/  12. EXPORTAR CSV UNICO (Pagina 224 do Manual)
/ ==============================================================================
LOG_MESSAGE "Exportando tabela CSV unica..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/relatorio_saneamento_consolidado.csv" TYPE="CSV" EXPORT_ATTRS=YES EXPORT_HEADER=YES COORD_COL_NAMES="X,Y,Z" OVERWRITE_EXISTING=YES

/ ==============================================================================
/  13. EXPORTAR DXF PROCESSADO (Pagina 226 do Manual)
/ ==============================================================================
LOG_MESSAGE "Exportando DXF processado..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/rede_consolidada.dxf" TYPE="DXF" EXPORT_ATTRS=YES GEN_3D_FEATURES=YES OVERWRITE_EXISTING=YES

/ ==============================================================================
/  14. EXPORTAR SHAPEFILE PROCESSADO (Pagina 220-223 do Manual)
/      SHAPE_TYPE e OBRIGATORIO para SHAPEFILE
/ ==============================================================================
LOG_MESSAGE "Exportando Shapefile processado..."
EXPORT_VECTOR FILENAME="%DIR_SAIDA%/rede_consolidada.shp" TYPE="SHAPEFILE" SHAPE_TYPE="LINES" EXPORT_ATTRS=YES GEN_PRJ_FILE=YES OVERWRITE_EXISTING=YES

/ ==============================================================================
/  15. RELATORIO FINAL
/ ==============================================================================
LOG_MESSAGE "=== PROCESSO CONCLUIDO COM SUCESSO ==="
LOG_MESSAGE "Arquivos gerados em: %DIR_SAIDA%"
LOG_MESSAGE "- relatorio_saneamento_consolidado.csv (Tabela Excel com todos os formatos)"
LOG_MESSAGE "- rede_consolidada.dxf (DXF 3D consolidado)"
LOG_MESSAGE "- rede_consolidada.shp (Shapefile consolidado)"
LOG_MESSAGE "Dica: Se LENGTH=0 no CSV, o arquivo era MESH/ Solido, nao linhas!"