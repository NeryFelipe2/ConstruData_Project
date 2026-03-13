import pandas as pd
import os

print("=" * 60)
print("🚀 UNINDO COORDENADAS COM DADOS DA REDE")
print("=" * 60)

# === CAMINHOS ===
DIR_BASE = r"C:/PROJETOS/SABESP"
DIR_ENTRADA = os.path.join(DIR_BASE, "01_ENTRADA")
DIR_SAIDA = os.path.join(DIR_BASE, "03_SAIDAS")

os.makedirs(DIR_SAIDA, exist_ok=True)

# === 1. LER COORDENADAS ===
print("\n📍 Lendo Coordenadas.csv...")
coord = pd.read_csv(
    os.path.join(DIR_ENTRADA, "Coordenadas.csv"),
    sep=';',
    encoding='latin-1',
    header=None,
    names=['X', 'Y', 'NOME_PV'],
    skipinitialspace=True
)

# Limpar nome do PV (remover espaços extras)
coord['NOME_PV'] = coord['NOME_PV'].str.strip()
coord['X'] = coord['X'].str.replace(',', '.').astype(float)
coord['Y'] = coord['Y'].str.replace(',', '.').astype(float)

print(f"✅ {len(coord)} PVs com coordenadas")

# === 2. LER DADOS DA REDE ===
print("\n💧 Lendo rede_saneamento_base.csv...")
rede = pd.read_csv(
    os.path.join(DIR_ENTRADA, "rede_saneamento_base.csv"),
    sep=';',
    encoding='latin-1',
    skipinitialspace=True
)

print(f"✅ {len(rede)} trechos da rede")

# === 3. PADRONIZAR NOMES DOS PVs ===
# Remover vírgulas e espaços extras para conseguir unir
coord['NOME_PV_PADRAO'] = coord['NOME_PV'].str.replace(',', '').str.replace('  ', ' ').str.strip()
rede['Montante_PADRAO'] = rede['Montante'].astype(str).str.replace(',', '').str.replace('  ', ' ').str.strip()
rede['Jusante_PADRAO'] = rede['Jusante'].astype(str).str.replace(',', '').str.replace('  ', ' ').str.strip()

# === 4. UNIR COORDENADAS COM A REDE (PELO PV MONTANTE) ===
print("\n🔗 Unindo dados...")
resultado = pd.merge(
    rede,
    coord,
    left_on='Montante_PADRAO',
    right_on='NOME_PV_PADRAO',
    how='left'
)

print(f"✅ {len(resultado)} trechos unidos com coordenadas")

# === 5. CALCULAR PROFUNDIDADE E VOLUME ===
print("\n🧮 Calculando profundidades e volumes...")

if 'Cota Ter. Montante' in resultado.columns and 'Cota Colet. Montante' in resultado.columns:
    resultado['PROF_CALC_M'] = resultado['Cota Ter. Montante'] - resultado['Cota Colet. Montante']

if 'Extensão' in resultado.columns:
    resultado['VOL_EXC_M3'] = resultado['Extensão'] * 0.80 * resultado.get('PROF_CALC_M', 1.5)

# === 6. EXPORTAR CSV FINAL ===
print("\n💾 Exportando CSV consolidado...")

# Selecionar colunas úteis
colunas_saida = []
for col in ['Montante', 'Jusante', 'NOME_PV', 'X', 'Y', 
            'Cota Ter. Montante', 'Cota Colet. Montante', 'PROF_CALC_M',
            'Extensão', 'Diâmetro', 'VOL_EXC_M3']:
    if col in resultado.columns:
        colunas_saida.append(col)

arquivo_saida = os.path.join(DIR_SAIDA, "tabela_pvs_com_coord.csv")
resultado[colunas_saida].to_csv(
    arquivo_saida,
    index=False,
    sep=';',
    decimal=',',
    encoding='cp1252'
)

print(f"\n{'=' * 60}")
print(f"✅ CONCLUÍDO!")
print(f"📁 Arquivo: {arquivo_saida}")
print(f"📊 Total de linhas: {len(resultado)}")
print(f"📋 Colunas: {len(colunas_saida)}")
print(f"{'=' * 60}")