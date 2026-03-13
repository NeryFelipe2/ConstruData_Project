#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SCRIPT: Unir Coordenadas + Dados Saneamento - SABESP
Autor: Mestre PhD Global Mapper Pro Max Blaster Ultra
"""

import pandas as pd
import os

print("=" * 70)
print("🚀 PROCESSANDO DADOS DE SANEAMENTO")
print("=" * 70)

# === CONFIGURAÇÃO ===
DIR_BASE = r"C:/PROJETOS/SABESP"
DIR_ENTRADA = os.path.join(DIR_BASE, "01_ENTRADA")
DIR_SAIDA = os.path.join(DIR_BASE, "03_SAIDAS")

os.makedirs(DIR_SAIDA, exist_ok=True)

# === 1. LER COORDENADAS ===
print("\n📍 Lendo Coordenadas.csv...")
try:
    coord = pd.read_csv(
        os.path.join(DIR_ENTRADA, "Coordenadas.csv"),
        sep=';',
        encoding='latin-1',
        header=None,
        names=['X', 'Y', 'NOME_PV'],
        skipinitialspace=True
    )
    
    # Limpar e converter
    coord['NOME_PV'] = coord['NOME_PV'].str.strip()
    coord['X'] = coord['X'].str.replace(',', '.').astype(float)
    coord['Y'] = coord['Y'].str.replace(',', '.').astype(float)
    
    print(f"✅ {len(coord)} PVs com coordenadas carregados")
except Exception as e:
    print(f"❌ Erro: {e}")
    coord = pd.DataFrame()

# === 2. LER DADOS DA REDE ===
print("\n💧 Lendo rede_saneamento_base.csv...")
try:
    dados = pd.read_csv(
        os.path.join(DIR_ENTRADA, "rede_saneamento_base.csv"),
        sep=';',
        encoding='latin-1',
        skipinitialspace=True
    )
    
    print(f"✅ {len(dados)} trechos carregados")
    print(f"📋 Colunas: {list(dados.columns)[:10]}...")
    
except Exception as e:
    print(f"❌ Erro: {e}")
    dados = pd.DataFrame()

# === 3. UNIR DADOS ===
if not coord.empty and not dados.empty:
    print("\n🔗 Unindo dados...")
    
    # Verificar colunas disponíveis
    if 'Montante' in dados.columns:
        resultado = pd.merge(
            dados,
            coord,
            left_on='Montante',
            right_on='NOME_PV',
            how='left'
        )
        print(f"✅ {len(resultado)} registros unidos")
    else:
        print("⚠️  Coluna 'Montante' não encontrada")
        resultado = dados
else:
    resultado = dados if not dados.empty else coord

# === 4. CALCULAR CAMPOS ===
print("\n🧮 Calculando profundidades e volumes...")

# Verificar colunas existentes e calcular
if 'Cota Ter. Montante' in resultado.columns and 'Cota Colet. Montante' in resultado.columns:
    resultado['PROF_CALC_M'] = resultado['Cota Ter. Montante'] - resultado['Cota Colet. Montante']
    
if 'Cota Ter. Jusante' in resultado.columns and 'Cota Colet. Jusante' in resultado.columns:
    resultado['PROF_CALC_J'] = resultado['Cota Ter. Jusante'] - resultado['Cota Colet. Jusante']

# Volume de escavação
if 'Extensão' in resultado.columns:
    LARGURA_VALA = 0.80
    
    if 'Prof.Colet. Montante' in resultado.columns and 'Prof.Colet. Jusante' in resultado.columns:
        resultado['PROF_MEDIA'] = (resultado['Prof.Colet. Montante'] + resultado['Prof.Colet. Jusante']) / 2
    else:
        resultado['PROF_MEDIA'] = 0
    
    resultado['VOL_EXC_M3'] = resultado['Extensão'] * LARGURA_VALA * resultado['PROF_MEDIA']
    print("✅ Volumes calculados")

# === 5. EXPORTAR ===
print("\n💾 Exportando CSV consolidado...")

# Selecionar colunas úteis
colunas_saida = []
for col in ['Montante', 'Jusante', 'NOME_PV', 'X', 'Y', 
            'Cota Ter. Montante', 'Cota Colet. Montante', 'Prof.Colet. Montante', 'PROF_CALC_M',
            'Cota Ter. Jusante', 'Cota Colet. Jusante', 'Prof.Colet. Jusante', 'PROF_CALC_J',
            'Extensão', 'Diâmetro', 'PROF_MEDIA', 'VOL_EXC_M3']:
    if col in resultado.columns:
        colunas_saida.append(col)

arquivo_saida = os.path.join(DIR_SAIDA, "tabela_saneamento_final.csv")

if not resultado.empty:
    resultado[colunas_saida].to_csv(
        arquivo_saida,
        index=False,
        sep=';',
        decimal=',',
        encoding='cp1252'
    )
    print(f"✅ Arquivo salvo: {arquivo_saida}")
    print(f"📊 Total de linhas: {len(resultado)}")
    print(f"📋 Total de colunas: {len(colunas_saida)}")
else:
    print("❌ Nenhum dado para exportar")

print("\n" + "=" * 70)
print("✅ PROCESSAMENTO CONCLUÍDO!")
print("=" * 70)