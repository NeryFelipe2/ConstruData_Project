# 📊 SISTEMA INTEGRADO DE ENGENHARIA SABESP
## Processamento e Cálculos de Rede de Esgoto

**Versão**: 1.0  
**Data**: Março 2025  
**Desenvolvido para**: Projetos de Saneamento  
**Normas**: ABNT, SABESP, DNIT

---

## 📋 ÍNDICE

1. [Visão Geral](#visão-geral)
2. [Características Principais](#características-principais)
3. [Instalação](#instalação)
4. [Estrutura do Sistema](#estrutura-do-sistema)
5. [Como Usar](#como-usar)
6. [Formato de Dados de Entrada](#formato-de-dados-de-entrada)
7. [Parâmetros de Configuração](#parâmetros-de-configuração)
8. [Saídas Geradas](#saídas-geradas)
9. [Troubleshooting](#troubleshooting)
10. [Exemplos de Cálculos](#exemplos-de-cálculos)

---

## 🎯 Visão Geral

O **Sistema Integrado de Engenharia SABESP** é uma solução Python completa para processamento, validação e cálculos de projetos de rede de esgoto. O sistema:

- **Importa dados** de múltiplos formatos (CSV, DXF, IFC, XML/LandXML)
- **Valida** integridade e plausibilidade dos dados
- **Calcula** quantitativos de engenharia conforme normas ABNT/SABESP
- **Gera** planilha Excel editável com fórmulas dinâmicas
- **Cria** dashboard HTML interativo com tabelas, gráficos e backup completo do código
- **Registra** todas as etapas em logs detalhados

### 🔑 Benefícios

✅ **Controle Total**: Você vê e edita todos os dados em uma única plataforma  
✅ **Transparência Completa**: Todo o código Python está no HTML para auditoria  
✅ **Logs Detalhados**: Cada erro de cada etapa é registrado  
✅ **Sem Dependências Externas**: Tudo funciona offline  
✅ **Editável**: Planilha Excel com fórmulas dinâmicas para ajustes  
✅ **Interativo**: Dashboard HTML com gráficos em tempo real

---

## ✨ Características Principais

### 1️⃣ **Leitura de Múltiplos Formatos**
- CSV (ProSaneamento ou dados estruturados)
- DXF (AutoCAD/Civil 3D)
- IFC (Industry Foundation Classes)
- XML LandXML
- **Tratamento automático de encoding** (UTF-8, Latin-1, CP1252)

### 2️⃣ **Validação Robusta**
- Verificação de campos obrigatórios
- Validação de valores (extensões, profundidades, declividades)
- Sequenciamento lógico (montante → jusante)
- Conformidade com normas (ABNT 9649, SABESP)
- **Logs detalhados de cada validação**

### 3️⃣ **Cálculos de Engenharia**
```
Volumetria:
  ✓ Escavação (considerando taludes)
  ✓ Lastro de areia
  ✓ Envoltório de areia
  ✓ Reaterro compactado
  ✓ Excedente de escavação

Pavimentação:
  ✓ Área asfalto (CBUQ)
  ✓ Área passeio
  ✓ Área terra

Prazos:
  ✓ Escavação (por produtividade)
  ✓ Assentamento
  ✓ Pavimentação
  ✓ Prazo total sequenciado

Custos:
  ✓ Custo direto (por item)
  ✓ Custo com BDI
  ✓ Análise de custos por atividade
```

### 4️⃣ **Saídas Profissionais**

**Excel Interativo** (`saida_planejamento_completo.xlsx`)
- Abas: Dados Brutos, Volumetria, Prazos e Custos, Resumo Executivo
- Fórmulas dinâmicas para recálculos automáticos
- Células editáveis para ajustes de campo

**Dashboard HTML** (`saida_dashboard.html`)
- Tabelas interativas com todos os dados
- Gráficos (volumes, custos, prazos)
- **Código Python completo embutido** (backup)
- **Logs de processamento integrados**
- Resumo executivo com KPIs

---

## 💻 Instalação

### Pré-requisitos
- Python 3.8+
- pip (gerenciador de pacotes)

### Passo 1: Instalar Dependências

```bash
pip install --break-system-packages -r requirements.txt
```

### Passo 2: Preparar Dados de Entrada

Coloque seu arquivo CSV em uma pasta acessível:
```bash
dados_rede.csv  # ou outro nome, conforme config
```

### Passo 3: Ajustar Configuração

Edite `config_projeto_saneamento.yaml`:
```yaml
entrada:
  csv: "seu_arquivo.csv"

parametros_engenharia:
  largura_vala: 1.5
  bdi: 1.25
  custos_unitarios:
    escavacao_m3: 50.00
    # ... outros custos
```

### Passo 4: Executar

```bash
python sistema_eng_sabesp_html.py
```

---

## 📁 Estrutura do Sistema

```
projeto/
├── sistema_eng_sabesp_html.py       # Script principal
├── config_projeto_saneamento.yaml   # Configuração (EDITE ISTO!)
├── requirements.txt                 # Dependências
├── dados_rede.csv                   # Seus dados de entrada
├── README.md                        # Este arquivo
│
├── saida_planejamento_completo.xlsx # ← Excel gerado
├── saida_dashboard.html             # ← HTML gerado (abra no navegador!)
├── saida_rede_geodata.shp          # ← Shapefile gerado
│
└── logs/
    └── execucao_YYYYMMDD_HHMMSS.log  # Logs detalhados
```

---

## 🚀 Como Usar

### Fluxo Básico

```
1. Prepare seu CSV com dados de rede
2. Ajuste config_projeto_saneamento.yaml
3. Execute: python sistema_eng_sabesp_html.py
4. Abra saida_dashboard.html no navegador
5. Edite valores em saida_planejamento_completo.xlsx
```

### Exemplo Prático

**1. Seu CSV deve ter estas colunas:**
```csv
montante;jusante;extensao;dn;material;cota_terreno_montante;cota_terreno_jusante;...
PV-01;PV-02;150;0,3;PVC;100,0;98,5;...
```

**2. Rode o sistema:**
```bash
$ python sistema_eng_sabesp_html.py

[2025-03-08 14:30:45] INICIANDO SISTEMA DE ENGENHARIA SABESP
[2025-03-08 14:30:46] ✓ Configuração carregada
[2025-03-08 14:30:47] ✓ CSV lido com sucesso
[2025-03-08 14:30:48] ✓ Dados validados
[2025-03-08 14:30:50] ✓ Volumetria calculada
[2025-03-08 14:30:51] ✓ Prazos calculados
[2025-03-08 14:30:52] ✓ Custos calculados
[2025-03-08 14:30:53] ✓ Excel gerado
[2025-03-08 14:30:55] ✓ HTML gerado

✓ PROCESSAMENTO CONCLUÍDO COM SUCESSO!
```

**3. Visualize os resultados:**
- Abra `saida_dashboard.html` no navegador
- Navegue pelas abas: Dados → Volumetria → Custos → Gráficos → Código → Logs

---

## 📊 Formato de Dados de Entrada

### Colunas Obrigatórias

| Coluna | Tipo | Descrição | Exemplo |
|--------|------|-----------|---------|
| `montante` | String | PV de montante | PV-01 |
| `jusante` | String | PV de jusante | PV-02 |
| `extensao` | Float | Comprimento do trecho (m) | 150.0 |
| `dn` | Float | Diâmetro nominal (m) | 0.3 |
| `material` | String | Material do tubo | PVC, Concreto |
| `cota_terreno_montante` | Float | Cota do terreno (m) | 100.0 |
| `cota_terreno_jusante` | Float | Cota do terreno (m) | 98.5 |
| `cota_fundo_montante` | Float | Cota de fundo do coletor (m) | 95.0 |
| `cota_fundo_jusante` | Float | Cota de fundo do coletor (m) | 93.5 |
| `profundidade` | Float | Profundidade média (m) | 5.0 |
| `declividade` | Float | Inclinação longitudinal | 0.01 |
| `tipo_acessorio` | String | Tipo de PV | PV, Caixa |
| `nome_rua` | String | Nome do logradouro | Rua A |
| `coord_x` | Float | Coordenada UTM X | 1000 |
| `coord_y` | Float | Coordenada UTM Y | 2000 |

### Formato Exemplo (CSV)

```csv
montante;jusante;extensao;dn;material;cota_terreno_montante;cota_terreno_jusante;cota_fundo_montante;cota_fundo_jusante;profundidade;declividade;tipo_acessorio;nome_rua;coord_x;coord_y
PV-01;PV-02;150;0,3;PVC;100,0;98,5;95,0;93,5;5,0;0,0100;PV;Rua A;1000;2000
PV-02;PV-03;200;0,4;PVC;98,5;96,0;93,5;91,0;5,0;0,0125;PV;Rua A;1150;2050
```

**Observações:**
- Use **ponto-e-vírgula (`;`)** como separador de colunas
- Use **vírgula (`,`)** para decimais (padrão brasileiro)
- Encoding: UTF-8, Latin-1 ou CP1252 (detectado automaticamente)

---

## ⚙️ Parâmetros de Configuração

### Arquivo: `config_projeto_saneamento.yaml`

#### Seção: `parametros_engenharia`

```yaml
# GEOMETRIA DA VALA
largura_vala: 1.5              # Largura em metros (padrão SABESP)
talude: 0.5                    # Proporção (1:0.5 vertical:horizontal)

# ESPESSURAS
espessura_lastro: 0.10         # Areia de lastro (m)
espessura_envoltorio: 0.30     # Areia ao redor do tubo (m)

# FATORES
fator_empolamento: 1.30        # Expansão do solo (30%)

# PRODUTIVIDADES (para cálculo de prazos)
produtividade_escavacao_m3_dia: 5       # m³/dia
produtividade_assentamento_m_dia: 20    # m/dia
produtividade_pavimentacao_m2_dia: 15   # m²/dia

# ECONÔMICOS
bdi: 1.25                      # 25% BDI
perc_pavimentacao_asfalto: 0.60    # 60%
perc_pavimentacao_passeio: 0.20    # 20%

# CUSTOS UNITÁRIOS (R$)
custos_unitarios:
  escavacao_m3: 50.00
  lastro_m3: 80.00
  envoltorio_m3: 100.00
  reaterro_m3: 40.00
  assentamento_m: 200.00
  pavimentacao_asfalto_m2: 150.00
```

### Ajustes Recomendados

**Para projetos urbanos:**
```yaml
largura_vala: 1.5
talude: 0.5
bdi: 1.30  # Mais riscos
```

**Para projetos rurais:**
```yaml
largura_vala: 2.0
talude: 1.0  # Taludes mais suaves
bdi: 1.20   # Menos riscos
```

---

## 📤 Saídas Geradas

### 1️⃣ **Excel** (`saida_planejamento_completo.xlsx`)

**Aba 1: Dados Brutos**
- Todos os dados de entrada importados
- Completo e estruturado

**Aba 2: Volumetria**
- Volume escavação (m³)
- Volume lastro (m³)
- Volume envoltório (m³)
- Volume reaterro (m³)
- Cálculos transparentes

**Aba 3: Prazos e Custos**
- Prazo escavação (dias)
- Prazo assentamento (dias)
- Prazo pavimentação (dias)
- **Prazo total** (dias)
- Custos diretos e com BDI

**Aba 4: Resumo Executivo**
- Total de trechos
- Extensão total
- Volume total
- Custo total
- Prazo total
- Parâmetros utilizados

✏️ **Editável**: Você pode mudar custos, produtividades, etc. e fórmulas recalculam automaticamente!

### 2️⃣ **Dashboard HTML** (`saida_dashboard.html`)

**Abas Interativas:**

1. 📋 **Dados** - Tabela com todos os dados de entrada
2. 📦 **Volumetria** - Volumes calculados por trecho
3. 💰 **Prazos e Custos** - Prazos e custos totalizados
4. 📈 **Gráficos** - Visualizações em plotly
5. 💻 **Código** - Código Python **COMPLETO** embutido
6. 📝 **Logs** - **TODOS OS LOGS** de processamento

✅ **Backup Completo**: Abra no navegador, salve a página HTML e tenha todo o projeto documentado!

### 3️⃣ **Logs** (`logs/execucao_*.log`)

Arquivo de log detalhado com:
- Timestamp de cada operação
- Status ✓ ou ❌
- Mensagens de erro/aviso
- Valores calculados
- Validações realizadas

---

## 🆘 Troubleshooting

### ❌ "CSV not found"

**Solução:**
```bash
# Verifique o caminho em config_projeto_saneamento.yaml
entrada:
  csv: "caminho/do/seu/arquivo.csv"

# Coloque o arquivo no mesmo diretório do script
```

### ❌ "UnicodeDecodeError"

**Solução:**
```
O sistema tenta automaticamente:
1. UTF-8
2. Latin-1
3. CP1252
4. ISO-8859-1

Se ainda falhar, edite o CSV com encoding UTF-8:
- Abra em Notepad++
- Encoding → Encode in UTF-8
- Salve
```

### ❌ "Dados vazios no HTML"

**Solução:**
```
Verifique se o CSV tem:
✓ Colunas corretas (minúsculas, sem espaços)
✓ Dados preenchidos
✓ Separador correto (;)
✓ Decimal com vírgula (,)
```

### ❌ "Módulo X não encontrado"

**Solução:**
```bash
pip install --break-system-packages pandas openpyxl plotly PyYAML
```

---

## 📐 Exemplos de Cálculos

### Exemplo 1: Volumetria de Escavação

**Dados:**
- Extensão: 150 m
- Profundidade média: 5,0 m
- Largura da vala: 1,5 m
- Talude: 0,5 (1:0,5)

**Cálculo:**
```
Largura do fundo = 1,5 + (5,0 × 0,5 × 2) = 6,5 m
Área da vala = ((1,5 + 6,5) / 2) × 5,0 = 20,0 m²
Volume = 20,0 m² × 150 m = 3.000 m³
```

### Exemplo 2: Custo Total com BDI

**Dados:**
- Custo direto: R$ 10.000
- BDI: 25% (1,25)

**Cálculo:**
```
Custo com BDI = 10.000 × 1,25 = R$ 12.500
```

### Exemplo 3: Prazo Total

**Dados:**
- Volume escavação: 3.000 m³
- Produtividade: 5 m³/dia
- Extensão: 150 m
- Assentamento: 20 m/dia
- Área pavimentação: 225 m²
- Produtividade: 15 m²/dia

**Cálculos:**
```
Prazo escavação = 3.000 / 5 = 600 dias
Prazo assentamento = 150 / 20 = 7,5 dias
Prazo pavimentação = 225 / 15 = 15 dias
Prazo total = 600 + 7,5 + 15 = 622,5 dias
```

---

## 📞 Suporte

### Documentação
- Veja logs detalhados em `logs/execucao_*.log`
- Abra HTML e veja aba "Código" para entender os cálculos
- Verifique aba "Logs" para troubleshooting

### Validações do Sistema
O sistema valida automaticamente:
- ✓ Campos obrigatórios
- ✓ Tipos de dados
- ✓ Valores plausíveis
- ✓ Sequenciamento (montante → jusante)
- ✓ Conformidade com normas

### Erros Comuns Tratados
- Encoding de CSV (auto-detecta)
- Valores negativos (alerta)
- Profundidades extremas (aviso)
- Declividades fora de padrão (aviso)

---

## 🎓 Normas Técnicas Referenciadas

- **ABNT NBR 9649** - Projetos de redes de esgotos sanitários
- **SABESP** - Padrões técnicos para saneamento
- **DNIT** - Especificações para escavação e aterro

---

## 📝 Changelog

### v1.0 (Mar 2025)
- ✓ Leitura de CSV, DXF, IFC, XML
- ✓ Validação robusta com logs
- ✓ Cálculos de volumetria, prazos, custos
- ✓ Excel editável com fórmulas
- ✓ Dashboard HTML interativo
- ✓ Backup de código Python no HTML
- ✓ Logs detalhados integrados

---

## 📄 Licença

Este sistema é desenvolvido para fins de engenharia de saneamento e pode ser livremente utilizado e modificado para seus projetos.

---

**Sistema criado para oferecer CONTROLE TOTAL, TRANSPARÊNCIA COMPLETA e DOCUMENTAÇÃO AUDITÁVEL de projetos de saneamento.**

```
Desenvolvido com Python + Pandas + Openpyxl + Plotly
Documentação completa em HTML e Excel
Logs detalhados de cada etapa
```

---

*Último atualizado: Março 2025*
