# SABESP – Processamento de Rede de Esgoto Sanitário

Script Python para unir coordenadas de Poços de Visita (PVs) com dados hidráulicos da rede, calcular profundidades e volumes de escavação, e exportar para Excel e Global Mapper.

---

## 📁 Estrutura de Pastas

```
C:/PROJETOS/SABESP/
├── 01_ENTRADA/
│   ├── Coordenadas.csv              ← Arquivo de coordenadas UTM dos PVs
│   └── rede_saneamento_base.xls     ← Exportação Civil 3D / ProSaneamento
├── 02_SCRIPTS/
│   ├── unir_dados_saneamento.py     ← Script principal
│   └── importar_pvs.gms             ← Script Global Mapper (gerado automaticamente)
└── 03_SAIDAS/
    └── tabela_saneamento_final.csv  ← Resultado final (gerado automaticamente)
```

---

## ⚙️ Pré-requisitos

- **Python 3.10+** — [python.org/downloads](https://www.python.org/downloads/)
- **pip** (incluído com o Python)

Instale as dependências com:

```bash
pip install -r requirements.txt
```

Ou manualmente:

```bash
pip install pandas openpyxl xlrd
```

---

## 🚀 Como Usar

### 1. Preparar os arquivos de entrada

Coloque os dois arquivos na pasta `C:/PROJETOS/SABESP/01_ENTRADA/`:

| Arquivo | Formato esperado |
|---|---|
| `Coordenadas.csv` | `X;Y;NOME_PV` — separador `;`, decimal `,` |
| `rede_saneamento_base.xls` | Exportação Civil 3D / ProSaneamento |

**Exemplo de linha no Coordenadas.csv:**
```
361810,218;7351812,698;P I 223
```

### 2. Executar o script

```bash
cd C:\PROJETOS\SABESP\02_SCRIPTS
python unir_dados_saneamento.py
```

Ou com caminho completo:

```bash
python C:\PROJETOS\SABESP\02_SCRIPTS\unir_dados_saneamento.py
```

### 3. Verificar as saídas

Após a execução, verifique:

- **`03_SAIDAS/tabela_saneamento_final.csv`** → Abra com duplo-clique no Excel
- **`02_SCRIPTS/importar_pvs.gms`** → Script pronto para o Global Mapper

---

## 📊 Campos Calculados

| Campo | Fórmula | Descrição |
|---|---|---|
| `PROF_CALC_M` | `Cota_Ter_Montante − Cota_Col_Montante` | Profundidade calculada no PV montante |
| `PROF_CALC_J` | `Cota_Ter_Jusante − Cota_Col_Jusante` | Profundidade calculada no PV jusante |
| `PROF_MEDIA` | `(PROF_CALC_M + PROF_CALC_J) / 2` | Profundidade média do trecho |
| `VOL_EXC_M3` | `Extensão × 0,80 × PROF_MEDIA` | Volume de escavação (vala 0,80 m de largura) |

---

## 🗺️ Usando o Script Global Mapper

1. Abra o **Global Mapper**
2. Vá em **File → Run Script...**
3. Selecione `C:/PROJETOS/SABESP/02_SCRIPTS/importar_pvs.gms`
4. O script irá:
   - Importar os PVs como pontos com todos os atributos
   - Exportar automaticamente como **Shapefile** e **DXF**

---

## ⚠️ Tratamento de Erros

O script lida automaticamente com:

- **Encoding do CSV**: testa `latin-1`, `cp1252`, `utf-8`, `iso-8859-1`
- **Formato do XLS**: testa engines `xlrd` e `openpyxl`
- **Nomes de PV com vírgulas**: `"P,V, 80"` → `"P V 80"`
- **Espaços extras**: `" P I 223 "` → `"P I 223"`
- **PVs sem coordenadas**: lista no log com aviso
- **Colunas ausentes**: avisa e continua sem interromper

Se o nome de algum PV do Excel não bate com o CSV, o script exibe uma lista de PVs sem coordenadas para facilitar a correção manual.

---

## 🔧 Ajustes Comuns

### Mudar a largura da vala (padrão: 0,80 m)

No script, linha com `VOL_EXC_M3`:

```python
df_merged["VOL_EXC_M3"] = (df_merged["Extensão"] * 0.80 * df_merged["PROF_MEDIA"]).round(3)
#                                                   ^^^^
#                                       Altere este valor para a largura desejada
```

### Colunas com nomes diferentes no XLS

Edite o dicionário `mapa_candidatos` na função `mapear_colunas()` e adicione o nome exato como aparece no seu arquivo:

```python
"Extensão": ["extensão", "extensao", "comprimento", "SEU_NOME_AQUI"],
```

---

## 📋 Exemplo de Saída CSV

```
Montante;Jusante;X;Y;Cota_Ter_Montante;Cota_Col_Montante;Prof_Montante;PROF_CALC_M;Cota_Ter_Jusante;Cota_Col_Jusante;Prof_Jusante;PROF_CALC_J;Extensão;Diâmetro;PROF_MEDIA;VOL_EXC_M3
P V 80;P V 79;357870,550;7353517,098;3,251;2,632;0,619;0,619;3,180;2,550;0,630;0,630;22,000;200;0,625;11,000
```

---

## 📞 Suporte

Em caso de dúvidas, verifique:
1. Os nomes dos arquivos em `01_ENTRADA/` estão corretos
2. As dependências estão instaladas (`pip install -r requirements.txt`)
3. O log de execução no terminal — erros são descritos com clareza
