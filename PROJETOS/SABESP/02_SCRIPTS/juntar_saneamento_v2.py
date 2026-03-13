#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SCRIPT: Juntar Coordenadas + Dados Hidráulicos - SANEAMENTO SABESP
Autor: Mestre PhD Global Mapper Pro Max Blaster Ultra
CORRECAO: Encoding Windows-1252 para arquivos brasileiros
"""

import pandas as pd
import os
from pathlib import Path

# === CONFIGURAÇÃO DE CAMINHOS ===
DIR_BASE = r"C:/PROJETOS/SABESP"
DIR_ENTRADA = os.path.join(DIR_BASE, "01_ENTRADA")
DIR_SAIDA = os.path.join(DIR_BASE, "03_SAIDAS")

# Criar pasta de saída se não existir
os.makedirs(DIR_SAIDA, exist_ok=True)

print("=" * 60)
print("🚀 INICIANDO PROCESSAMENTO DE SANEAMENTO")
print("=" * 60)

# === 1. LER COORDENADAS DOS PVs ===
print("\n📍 Lendo Coordenadas.csv...")
try:
    # Tenta diferentes encodings comuns no Brasil
    for encoding in ['utf-8', 'latin-1', 'cp1252', 'iso-8859-1']:
        try:
            coord = pd.read_csv(
                os.path.join(DIR_ENTRADA, "Coordenadas.csv"),
                sep=';',
                encoding=encoding,
                skipinitialspace=True,
                on_bad_lines='skip'
            )
            print(f"✅ Encoding detectado: {encoding}")
            break
        except UnicodeDecodeError:
            continue
    else:
        # Se nenhum encoding funcionar, força latin-1
        coord = pd.read_csv(
            os.path.join(DIR_ENTRADA, "Coordenadas.csv"),
            sep=';',
            encoding='latin-1',
            skipinitialspace=True,
            on_bad_lines='skip'
        )
        print("⚠️  Usando encoding latin-1 (forçado)")
    
    # Limpar nomes de colunas
    coord.columns = coord.columns.str.strip()
    
    # Selecionar apenas colunas úteis
    if 'Poço' in coord.columns and 'X' in coord.columns and 'Y' in coord.columns:
        coord = coord[['Poço', 'X', 'Y']].copy()
        coord.columns = ['NOME_PV', 'EASTING', 'NORTHING']
        
        # Limpar nomes dos PVs (remover aspas e espaços extras)
        coord['NOME_PV'] = coord['NOME_PV'].astype(str).str.strip().str.replace('"', '')
        
        # Converter coordenadas (substituir vírgula por ponto para decimal)
        coord['EASTING'] = coord['EASTING'].astype(str).str.replace(',', '.').astype(float)
        coord['NORTHING'] = coord['NORTHING'].astype(str).str.replace(',', '.').astype(float)
        
        print(f"✅ {len(coord)} PVs carregados com coordenadas")
    else:
        print(f"❌ Colunas não encontradas. Colunas disponíveis: {list(coord.columns)}")
        coord = pd.DataFrame()
        
except Exception as e:
    print(f"❌ Erro ao ler Coordenadas.csv: {e}")
    coord = pd.DataFrame()

# === 2. LER DADOS HIDRÁULICOS DO EXCEL ===
print("\n💧 Lendo rede_saneamento_base.xls...")
try:
    dados = pd.read_excel(
        os.path.join(DIR_ENTRADA, "rede_saneamento_base.xls"),
        header=0,
        engine='openpyxl'
    )
    
    print(f"✅ {len(dados)} linhas carregadas do Excel")
    print(f"📋 Colunas disponíveis: {len(dados.columns)}")
    
    # Selecionar apenas colunas úteis (ajuste conforme seu arquivo real)
    colunas_mapeamento = {
        'Montante': 'PV_MONT',
        'Jusante': 'PV_JUS',
        'Extensão': 'COMP_M',
        'Diâmetro': 'DIAM_MM',
        'Cota Ter. Montante': 'COTA_TER_M',
        'Cota Colet. Montante': 'COTA_COL_M',
        'Prof.Colet. Montante': 'PROF_M',
        'Cota Ter. Jusante': 'COTA_TER_J',
        'Cota Colet. Jusante': 'COTA_COL_J',
        'Prof.Colet. Jusante': 'PROF_J'
    }
    
    # Filtrar colunas que existem no arquivo
    colunas_existentes = {k: v for k, v in colunas_mapeamento.items() if k in dados.columns}
    dados = dados[list(colunas_existentes.keys())].copy()
    dados.rename(columns=colunas_existentes, inplace=True)
    
    print(f"✅ {len(dados.columns)} colunas selecionadas")
    
except Exception as e:
    print(f"❌ Erro ao ler Excel: {e}")
    dados = pd.DataFrame()

# === 3. UNIR COM COORDENADAS ===
if not coord.empty and not dados.empty:
    print("\n🔗 Unindo dados por nome do PV...")
    resultado = pd.merge(
        dados,
        coord,
        left_on='PV_MONT',
        right_on='NOME_PV',
        how='left'
    )
    print(f"✅ {len(resultado)} trechos unidos")
else:
    print("\n⚠️  Dados insuficientes para unir")
    resultado = dados if not dados.empty else coord

# === 4. CALCULAR CAMPOS DE ENGENHARIA ===
print("\n🧮 Calculando profundidades e volumes...")

if 'COTA_TER_M' in resultado.columns and 'COTA_COL_M' in resultado.columns:
    # Profundidade calculada (confere com a informada)
    resultado['PROF_CALC_M'] = resultado['COTA_TER_M'] - resultado['COTA_COL_M']
    
    if 'COTA_TER_J' in resultado.columns and 'COTA_COL_J' in resultado.columns:
        resultado['PROF_CALC_J'] = resultado['COTA_TER_J'] - resultado['COTA_COL_J']
    
    # Volume de escavação
    LARGURA_VALA = 0.80
    if 'PROF_M' in resultado.columns and 'PROF_J' in resultado.columns:
        resultado['PROF_MEDIA'] = (resultado['PROF_M'].fillna(0) + resultado['PROF_J'].fillna(0)) / 2
    else:
        resultado['PROF_MEDIA'] = resultado.get('PROF_CALC_M', 0)
    
    if 'COMP_M' in resultado.columns:
        resultado['VOL_EXC_M3'] = resultado['COMP_M'] * LARGURA_VALA * resultado['PROF_MEDIA']
    
    print("✅ Cálculos concluídos")

# === 5. EXPORTAR CSV LIMPO ===
print("\n💾 Exportando CSV consolidado...")
colunas_saida = [
    'PV_MONT', 'PV_JUS', 'NOME_PV', 'EASTING', 'NORTHING',
    'COTA_TER_M', 'COTA_COL_M', 'PROF_M', 'PROF_CALC_M',
    'COTA_TER_J', 'COTA_COL_J', 'PROF_J', 'PROF_CALC_J',
    'COMP_M', 'DIAM_MM', 'PROF_MEDIA', 'VOL_EXC_M3'
]

# Manter apenas colunas que existem
colunas_final = [c for c in colunas_saida if c in resultado.columns]

arquivo_saida = os.path.join(DIR_SAIDA, "tabela_saneamento_consolidada.csv")
resultado[colunas_final].to_csv(
    arquivo_saida,
    index=False,
    sep=';',
    decimal=',',
    encoding='cp1252',  # Encoding compatível com Excel brasileiro
    na_rep=''
)

print(f"\n{'=' * 60}")
print(f"✅ CONCLUÍDO!")
print(f"📁 Arquivo salvo: {arquivo_saida}")
print(f"📊 Total de trechos: {len(resultado)}")
print(f"🔍 Colunas exportadas: {len(colunas_final)}")
print(f"{'=' * 60}")