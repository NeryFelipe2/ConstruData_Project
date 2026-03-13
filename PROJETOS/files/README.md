# 🚀 MAESTRO HydroNetwork

**Sistema Integrado para Engenharia de Saneamento**

> Importação de CAD (DXF/DWG) → Extração Automática de Dados → Cálculos de Engenharia → Dashboard Interativo

[![Python 3.8+](https://img.shields.io/badge/python-3.8+-blue.svg)](https://www.python.org/downloads/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Code style: black](https://img.shields.io/badge/code%20style-black-000000.svg)](https://github.com/psf/black)

---

## 📋 Descrição

**Maestro HydroNetwork** é uma plataforma integrada para engenharia de saneamento que:

✅ **Importa arquivos CAD** (DXF/DWG) ou CSV diretamente  
✅ **Extrai dados automaticamente** de geometria, cotas, coordenadas  
✅ **Calcula quantitativos** de engenharia conforme ABNT/SABESP  
✅ **Interface web intuitiva** - SÓ CLIQUES, nenhuma linha de comando  
✅ **Integra 12 repositórios** de ferramentas profissionais  
✅ **Exporta resultados** em Excel, CSV, HTML com gráficos  
✅ **Logs em tempo real** para auditoria completa  

---

## 🎯 Casos de Uso

- 🏗️ **Projetos de saneamento** - Redes de esgoto, drenagem
- 💧 **Engenharia hídrica** - Sistemas de abastecimento, hidrologia
- 📊 **Quantitativos de obra** - Volumetria, prazos, custos
- 🗺️ **Processamento de dados geoespaciais** - Redes, infraestrutura
- 📈 **Análise e planejamento** - Simulações, otimizações

---

## ⚡ Quick Start

### 1️⃣ Instalação

```bash
# Clonar repositório
git clone https://github.com/seu-usuario/maestro-hydronetwork.git
cd maestro-hydronetwork

# Instalar dependências
pip install --break-system-packages -r requirements.txt

# Ou com pip moderno
pip install -e .
```

### 2️⃣ Executar

```bash
# Inicia o servidor web
python -m maestro_hydro.web.app

# Ou use o script rápido
python scripts/start.py

# Acesse em: http://localhost:5000
```

### 3️⃣ Usar

1. **Abra o navegador** → `http://localhost:5000`
2. **Clique "Escolher Arquivo"** → Selecione seu DXF/DWG/CSV
3. **Clique "Processar"** → Sistema extrai e calcula tudo
4. **Veja resultados** → Tabelas, gráficos, resumos

---

## 📁 Estrutura do Projeto

```
maestro-hydronetwork/
├── src/
│   └── maestro_hydro/
│       ├── core/
│       │   ├── cad_processor.py      # Leitura de DXF/DWG
│       │   ├── calculator.py         # Cálculos de engenharia
│       │   ├── repositories.py       # Integração de 12 repos
│       │   └── models.py             # Modelos de dados
│       ├── web/
│       │   ├── app.py                # Flask application
│       │   ├── api.py                # API endpoints
│       │   └── templates/            # Templates HTML
│       ├── utils/
│       │   ├── logger.py             # Sistema de logging
│       │   ├── validators.py         # Validação de dados
│       │   └── export.py             # Exportação (Excel, CSV, HTML)
│       └── __init__.py
├── tests/                            # Testes unitários
├── docs/                             # Documentação
├── config/                           # Arquivos de configuração
│   └── default.yaml                  # Config padrão
├── data/                             # Dados de exemplo
├── scripts/                          # Scripts de inicialização
├── setup.py                          # Setup script
├── pyproject.toml                    # Pyproject config
├── requirements.txt                  # Dependências
└── README.md                         # Este arquivo
```

---

## 🔧 Funcionalidades Principais

### 📥 Importação de CAD

- **Formatos suportados**: DXF, DWG, CSV
- **Extração automática**: Geometria, cotas, coordenadas
- **Inteligência**: Detecta PVs, trechos, materiais
- **Validação**: Verifica consistência dos dados

### 🧮 Cálculos de Engenharia

- **Volumetria**: Escavação, lastro, envoltório, reaterro, excedente
- **Prazos**: Escavação, assentamento, pavimentação (por atividade e total)
- **Custos**: Diretos e com BDI, por item e totais
- **Normas**: Conforme ABNT, SABESP, DNIT
- **Edição em tempo real**: Mude parâmetros e recalcule instantaneamente

### 📊 Dashboard Web

- **Interface intuitiva**: Gradiente roxo/azul, botões grandes e coloridos
- **Tabelas interativas**: Dados editáveis, scrolláveis, responsivas
- **Gráficos dinâmicos**: Plotly interativo (zoom, pan, export)
- **Resumo executivo**: KPIs em cards coloridos
- **Logs ao vivo**: Processa e mostra progresso em tempo real

### 📤 Exportação

- **Excel**: Múltiplas abas com fórmulas dinâmicas
- **CSV**: Estruturado, pronto para GIS/SIG
- **HTML**: Auto-contido com código Python embutido
- **Gráficos**: Salvos como imagens

### 🔌 Integração de Repositórios

Sistema integra automaticamente:

1. QEsg - Qualidade de Esgotos
2. QWater - Qualidade de Água
3. InfraInnovator - Inovação em Infraestrutura
4. Civil3D Design Pro - Ferramentas avançadas
5. Civil 3D 2026 - Guia completo
6. Civil3D Tools - Ferramentas profissionais
7. GeoAI - IA Geoespacial
8. SAM GEO Plugin QGIS
9. Divya - Ferramentas de análise
10. QGIS Core - SIG
11. ProjectLibre - Gerenciador de projetos
12. HydroNetwork - Redes hidrológicas

---

## 📚 Documentação Completa

- [Guia de Início Rápido](docs/INICIO_RAPIDO.md)
- [Manual do Usuário](docs/MANUAL_USUARIO.md)
- [Referência de API](docs/API.md)
- [Guia de Desenvolvimento](docs/DESENVOLVIMENTO.md)
- [FAQ](docs/FAQ.md)

---

## 🛠️ Tecnologias

- **Backend**: Python 3.8+, Flask
- **Frontend**: HTML5, JavaScript, CSS3, Plotly.js
- **CAD Processing**: ezdxf (DXF/DWG)
- **Data Processing**: Pandas, NumPy, Shapely, GeoPandas
- **GIS**: GeoPandas, Shapely
- **Visualization**: Plotly, Matplotlib
- **Export**: openpyxl (Excel), xlsxwriter
- **Config**: PyYAML
- **Validation**: Pydantic

---

## 📋 Requisitos

- Python 3.8+
- Git (para repositórios)
- 10 GB disco (se instalar todos os 12 repos)
- Navegador moderno (Chrome, Firefox, Edge)

---

## 🚀 Instalação Detalhada

### Windows

```powershell
# Clone
git clone https://github.com/seu-usuario/maestro-hydronetwork.git
cd maestro-hydronetwork

# Cria venv (opcional mas recomendado)
python -m venv venv
venv\Scripts\activate

# Instala
pip install --break-system-packages -r requirements.txt

# Executa
python scripts/start.py
```

### Mac/Linux

```bash
# Clone
git clone https://github.com/seu-usuario/maestro-hydronetwork.git
cd maestro-hydronetwork

# Venv
python3 -m venv venv
source venv/bin/activate

# Instala
pip3 install -r requirements.txt

# Executa
python3 scripts/start.py
```

---

## 🎨 Interface Screenshots

(Adicione screenshots aqui)

- Dashboard principal com upload de CAD
- Tabela de dados extraídos
- Gráficos de volumetria e custos
- Resumo executivo com KPIs

---

## 🔒 Privacidade e Segurança

✅ **100% Local**: Todos os dados processam localmente, nunca saem do PC  
✅ **Código aberto**: Você vê exatamente o que está acontecendo  
✅ **Sem conexão externa**: Funciona offline após instalação  
✅ **HTTPS pronto**: Configure facilmente com SSL/TLS  

---

## 📞 Suporte e Contribuição

- **Issues**: https://github.com/seu-usuario/maestro-hydronetwork/issues
- **Discussions**: https://github.com/seu-usuario/maestro-hydronetwork/discussions
- **Pull Requests**: Bem-vindo!

---

## 📝 Licença

MIT License - Veja [LICENSE](LICENSE) para detalhes

---

## 🙏 Agradecimentos

- HydroNetwork pela inspiração de estrutura
- 12 repositórios de comunidade open-source
- Comunidade de engenharia e SIG do Brasil

---

## 🎯 Roadmap

- [ ] Suporte a GeoJSON/GeoPackage
- [ ] Integração com PostGIS
- [ ] Desktop app (Electron/PyQt)
- [ ] Suporte a shapefile de entrada/saída
- [ ] API REST documentada (Swagger)
- [ ] Integração com Civil 3D via plugin
- [ ] Análise de medição (as-built)
- [ ] Comparação orçado vs realizado

---

**Desenvolvido com ❤️ para engenheiros de saneamento brasileiros**

---

## Versão

**v1.0.0** - Release inicial com CAD import, cálculos completos e interface web intuitiva
