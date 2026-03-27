# SUPERLOG CONSTRUDATAMAX — Contexto Portavel para Claude

> Use este arquivo colando no inicio de qualquer conversa com Claude para ter todo o contexto do projeto.
> Atualizado em: 2026-03-27

---

## 1. O QUE E O CONSTRUDATAMAX

Plataforma unificada de gestao de obras criada pela fusao de 3 sistemas:

| Plataforma | Contribuicao | Tech |
|---|---|---|
| **NOVA NS Versao 5** | Motor/engine: import DXF/DWG, NS lifecycle, RDO+WhatsApp, 9 motors Python | FastAPI, SQLAlchemy 2.0, Python |
| **CONSTRUDATA PALANTIR** | Brain/layout: 17 modulos React, dark theme, BIM 3D/4D/5D, torre de controle | React 19, Zustand, Three.js, Leaflet |
| **ConstruData_Project** | Deploy + engines TS: Vercel/Render, 8 engines TypeScript, export, parser | Vite, Tailwind, Flask→FastAPI |

**Contrato:** SABESP 11481051 — SE LIGA NA REDE — Santos/SP
**Empresa:** DGS Engenharia / FCN Construcoes e Saneamento
**Responsavel:** Felipe Nery (eng. civil/sanitarista)

**Foco:** Gestao, planejamento, BIM 7D. NAO simulacao hidraulica/Manning/perdas.

---

## 2. STACK COMPLETO

### Frontend (Vercel)
- React 19.2.4 + TypeScript 5.9
- Vite 8 (build + dev proxy)
- Zustand 5 (21 stores)
- Tailwind CSS v4 (dark theme: #0d2040 bg, #2abfdc accent, Space Grotesk)
- Three.js 0.183 (BIM 3D/4D/5D, lazy-loaded)
- Leaflet + react-leaflet (mapas interativos)
- xlsx, zod, react-hook-form, dnd-kit, date-fns, shpjs, pdfjs-dist, cobe

### Backend (Render)
- FastAPI + Uvicorn (Python 3.11)
- SQLAlchemy 2.0 (ORM)
- SQLite (dev) / PostgreSQL 16 (prod via Render)
- ezdxf (DXF), lxml (XML), GDAL (GIS opcional)
- reportlab + openpyxl + pandas (relatorios)
- google-genai (Gemini AI vision/LLM)
- evolutionapi (WhatsApp bot)

---

## 3. ESTRUTURA DE PASTAS

```
CONSTRUDATAMAX/
├── frontend/
│   ├── src/
│   │   ├── App.tsx                    # Router: / (landing) + /app/* (17 modulos)
│   │   ├── features/                  # 17 modulos React (PALANTIR)
│   │   │   ├── torre-de-controle/     # Command center multi-projeto + riscos
│   │   │   ├── gestao-360/            # JobCosting + ChangeOrders + simulacao atraso
│   │   │   ├── relatorio360/          # Dashboard executivo diario (Kanban)
│   │   │   ├── bim/                   # Three.js 3D/4D/5D viewer
│   │   │   ├── mapa-interativo/       # Leaflet editor de redes (UTM auto-detect)
│   │   │   ├── planejamento/          # Gantt + S-curve + ABC + Cenarios (9 tabs)
│   │   │   ├── lps-lean/             # LookAhead + PPC + Restricoes + Takt (6 tabs)
│   │   │   ├── pre-construcao/        # Pipeline OCR estimativa (5 etapas)
│   │   │   ├── suprimentos/           # Three-Way Match (PO x GRN x NF)
│   │   │   ├── mao-de-obra/           # 12 sub-tabs gestao de equipes
│   │   │   ├── rdo/                   # RDO 5 tabs (wired ao backend V5)
│   │   │   ├── quantitativos/         # BQ + biblioteca de custos
│   │   │   ├── projetos/              # Gestao de projetos + fases + orcamento
│   │   │   ├── agenda/                # Gantt scheduler
│   │   │   ├── gestao-equipamentos/   # Frota + manutencao + utilizacao
│   │   │   ├── otimizacao-frota/      # Roteamento + manutencao preditiva
│   │   │   └── rede-360/             # Operacoes de rede
│   │   ├── store/                     # 21 Zustand stores
│   │   ├── lib/
│   │   │   ├── api.ts                 # Cliente API unificado (fetch -> FastAPI)
│   │   │   ├── engines/               # 8 engines TS (cost, lps, schedule, material, etc)
│   │   │   ├── parsers/universalParser.ts  # CSV, XLSX, GeoJSON
│   │   │   ├── exporters/index.ts     # CSV, QML, Markdown, GeoJSON
│   │   │   └── pipeline/autoPipeline.ts    # Orquestrador: import -> engines -> store
│   │   ├── data/                      # Mock data (modo demo)
│   │   ├── types/
│   │   │   ├── index.ts               # Tipos PALANTIR
│   │   │   └── core.ts                # Tipos ConstruData (Trecho, Nucleo, Config)
│   │   └── styles/globals.css
│   ├── package.json
│   ├── vite.config.ts                 # Proxy /api -> localhost:8787
│   └── vercel.json                    # SPA rewrite + security headers
│
├── backend/
│   ├── main.py                        # FastAPI app (10 routers)
│   ├── core/
│   │   ├── models.py                  # NS, PV, Trecho, RDO, RDOApontamento, RDOEquipe,
│   │   │                              # RDOOcorrencia, RDOFoto, ChecklistNS, WhatsAppSession
│   │   ├── database.py                # SQLAlchemy sessions, bootstrap, migrations
│   │   └── config.py                  # Paths, DATABASE_URL, API config (env-driven)
│   ├── api/
│   │   ├── routes_ns.py               # GET/PATCH /api/ns
│   │   ├── routes_rdo.py              # GET/POST/PATCH /api/rdo, GET /api/rdo/{id}/pdf
│   │   ├── routes_campo.py            # POST /webhook/whatsapp, GET /api/dashboard,curva-s,cronograma
│   │   ├── routes_cadastro.py         # /api/cadastro
│   │   ├── routes_import.py           # POST /api/import/upload, /pipeline, /validate
│   │   ├── routes_planning.py         # GET /api/planning/lps, microplan, scenarios, status-summary
│   │   ├── routes_cost.py             # POST /api/cost/quantitativos, bdi, medicao; GET sinapi
│   │   ├── routes_contracts.py        # CRUD /api/contracts
│   │   ├── routes_export.py           # POST /api/export/pdf,excel,ifc,landxml,msproject
│   │   └── routes_ai.py              # POST /api/ai/analyze-photo, assistant, summary
│   ├── campo/                         # CRITICAL PATH
│   │   ├── rdo_engine.py              # Motor RDO: criar, apontar, equipe, foto, fechar, PDF
│   │   ├── whatsapp_bot.py            # State machine WhatsApp (Evolution API)
│   │   └── webhook_server.py          # Webhook receiver
│   ├── motors/
│   │   ├── motor_custo.py             # SINAPI pricing + BDI
│   │   ├── motor_medicao.py           # S-curve + Earned Value
│   │   ├── motor_lean_lps.py          # Last Planner System
│   │   ├── motor_ml.py                # ML predictions
│   │   ├── motor_gemini.py            # Gemini AI vision + LLM
│   │   ├── motor_llm.py               # Multi-LLM (Gemini, Claude, GPT)
│   │   ├── motor_contratos.py         # Multi-contrato
│   │   ├── motor_status_ns.py         # NS status tracker
│   │   └── motor_microplanejamento.py # Resource allocation
│   ├── importers/
│   │   ├── ler_dxf_gdal.py            # DXF via GDAL
│   │   ├── ler_dwg_aec.py             # DWG via Civil 3D/accoreconsole
│   │   ├── ler_landxml.py             # LandXML (Civil 3D)
│   │   ├── construdata_pipeline.py    # 6-stage pipeline
│   │   └── dxf_stream_parser.py       # Stream parser complementar
│   ├── generators/
│   │   ├── gerar_ns.py                # NS PDF A4 + HTML + GeoJSON
│   │   ├── gerar_civil3d.py           # LandXML + DXF + Dynamo + .scr
│   │   ├── gerar_ifc_lod500.py        # IFC LOD500 + Navisworks
│   │   ├── gerar_project_xml.py       # MS Project XML
│   │   └── gerar_cadastro_nts292.py   # As-built NTS292 DXF
│   ├── cadastro/
│   │   ├── nts292.py, as_built.py, base_topografica.py, signos.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── render.yaml
│
├── CLAUDE.md
└── SUPERLOG_CONSTRUDATAMAX.md          # << ESTE ARQUIVO

```

---

## 4. ENDPOINTS DA API

### V5 (existentes)
```
GET    /health
GET    /api/ns?nucleo=&status=           -> lista NS
GET    /api/ns/{id}                      -> detalhe NS com PVs e trechos
PATCH  /api/ns/{id}/status               -> atualizar status NS
GET    /api/rdo?nucleo=                  -> lista RDOs
POST   /api/rdo                          -> criar RDO completo
PATCH  /api/rdo/{id}/fechar              -> fechar RDO
GET    /api/rdo/{id}/pdf                 -> download PDF
POST   /webhook/whatsapp                 -> webhook Evolution API
GET    /api/dashboard?nucleo=            -> metricas dashboard
GET    /api/fotos/{ns_id}               -> fotos da NS
GET    /api/curva-s?nucleo=             -> dados S-curve
GET    /api/cronograma?nucleo=          -> cronograma
```

### Novos
```
POST   /api/import/upload               -> upload DXF/DWG/LandXML
POST   /api/import/pipeline             -> rodar pipeline completo
POST   /api/import/validate             -> validar dados importados
GET    /api/planning/lps?nucleo=        -> LPS entries + PPC
GET    /api/planning/microplan/{nucleo} -> micro-planejamento
GET    /api/planning/scenarios          -> cenarios ML
POST   /api/planning/os                 -> gerar Ordem de Servico
GET    /api/planning/status-summary     -> resumo status NS
POST   /api/cost/quantitativos         -> calcular quantitativos
POST   /api/cost/bdi                   -> calcular BDI
GET    /api/cost/sinapi                -> tabela SINAPI
POST   /api/cost/medicao              -> medicao mensal
GET    /api/contracts                   -> listar contratos
POST   /api/contracts                   -> criar contrato
PATCH  /api/contracts/{id}/activate    -> ativar contrato
GET    /api/contracts/{id}/nucleos     -> nucleos do contrato
POST   /api/export/pdf/{type}          -> gerar PDF
POST   /api/export/excel               -> gerar Excel
POST   /api/export/ifc                 -> gerar IFC
POST   /api/export/landxml             -> gerar LandXML
POST   /api/export/msproject           -> gerar MS Project XML
POST   /api/ai/analyze-photo           -> Gemini analise de foto
POST   /api/ai/assistant               -> assistente AI
POST   /api/ai/summary                -> resumo executivo AI
```

---

## 5. MODELOS DO BANCO (SQLAlchemy 2.0)

- **NS** (Nota de Servico): seq, nucleo, pv_ini, pv_fim, ext_m, dn_mm, material, rua, status (PLANEJADA/EM_EXECUCAO/CONCLUIDA/MEDIDA/BLOQUEADA), custo_previsto/realizado, ct/cf reais, cadastro_ok, wa_*
- **PV**: nome, x, y, lat, lon, ct, cf, prof, tipo, material, is_agua
- **Trecho**: pv_ini, pv_fim, ext_m, dn_mm, material, decl_mm, ct/cf ini/fim
- **RDO**: data, numero, nucleo, responsavel, contrato, clima, status (ABERTO/FECHADO/ASSINADO), total_custo
- **RDOApontamento**: servico, quantidade, unidade, dn_mm, custo_unit/total, hora_inicio/fim
- **RDOEquipe**: funcao (Encanador, Ajudante, Operador...), quantidade
- **RDOOcorrencia**: tipo (parada, chuva, acidente, material), descricao
- **RDOFoto**: caminho, legenda, lat, lon
- **ChecklistNS**: descricao, concluido
- **WhatsAppSession**: telefone, estado, contexto (JSON), ultima_msg

---

## 6. WHATSAPP BOT (State Machine)

Fluxo: IDLE -> SELECAO_NUCLEO -> SELECAO_NS -> SERVICO -> QUANTIDADE -> DN -> FOTO -> MAIS_SERVICOS -> EQUIPE -> OCORRENCIA

Nucleos: Verde e Teteu, Pantanal, Criadores, Sao Manoel, Israel
Servicos: Escavacao, Assentamento, Reaterro, Recomposicao, Ligacao predial, Montagem PV, Teste estanqueidade
Integration: Evolution API webhook -> whatsapp_bot.py -> rdo_engine.py -> banco

Foto: upload -> motor_gemini.analisar_foto_para_rdo() -> auto-legenda (material, DN, profundidade, solo, condicao)

---

## 7. FRONTEND - 17 MODULOS

| # | Modulo | Rota | Funcao |
|---|--------|------|--------|
| 1 | Torre de Controle | /app/torre-de-controle | Command center multi-projeto + mapa + riscos |
| 2 | Gestao 360 | /app/gestao-360 | JobCosting + ChangeOrders + simulacao atraso |
| 3 | Relatorio 360 | /app/relatorio360 | Dashboard executivo diario (Kanban drag-drop) |
| 4 | BIM 3D/4D/5D | /app/bim | Three.js viewer (lazy-loaded) |
| 5 | Mapa Interativo | /app/mapa-interativo | Leaflet editor de redes + UTM + 3D perfil |
| 6 | Planejamento | /app/planejamento | Gantt + S-curve + ABC + Histogram + Cenarios |
| 7 | LPS/Lean | /app/lps-lean | LookAhead + PPC + Restricoes + Takt |
| 8 | Pre-Construcao | /app/pre-construcao | OCR -> normalizacao -> matching SINAPI |
| 9 | Suprimentos | /app/suprimentos | Three-Way Match (PO x GRN x NF) |
| 10 | Mao de Obra | /app/mao-de-obra | 12 sub-tabs (equipe, folha, escalas, etc) |
| 11 | RDO | /app/rdo | 5 tabs: dashboard, novo, historico, integracao, financeiro |
| 12 | Quantitativos | /app/quantitativos | BQ + composicao + banco de custos |
| 13 | Projetos | /app/projetos | Fases + orcamento + docs + BIM link |
| 14 | Agenda | /app/agenda | Gantt scheduler drag-drop |
| 15 | Gestao Equipamentos | /app/gestao-equipamentos | Registry + manutencao + utilizacao |
| 16 | Frota | /app/otimizacao-frota | Roteamento + manutencao preditiva + buy/lease |
| 17 | Rede 360 | /app/rede-360 | Operacoes de rede (outages, ordens, risco) |

---

## 8. ENGINES TYPESCRIPT (Frontend)

| Engine | Funcao |
|--------|--------|
| costEngine.ts | SINAPI + BDI + custos por trecho |
| lpsEngine.ts | PPC semanal + LPS entries |
| scheduleEngine.ts | Gantt CPM + ES/EF/LS/LF + caminho critico |
| materialEngine.ts | Consolidacao + distribuicao semanal |
| medicaoEngine.ts | Medicao mensal + contratual |
| nucleoEngine.ts | Agregacao nucleos + heatmap |
| osEngine.ts | Ordens de servico por trecho/nucleo |
| quantEngine.ts | Escavacao, reaterro, asfalto, PV |

---

## 9. DEPLOY

### Frontend (Vercel)
- `npm run build` -> `dist/`
- vercel.json: SPA rewrite + security headers (HSTS, nosniff, DENY)
- Env: `VITE_API_URL=https://construdatamax-api.onrender.com`

### Backend (Render)
- render.yaml: Python 3.11, uvicorn, PostgreSQL 16
- Dockerfile disponivel para Fly.io (regiao GRU Sao Paulo)
- Health check: GET /health
- DATABASE_URL: automatico via Render database service

---

## 10. COMO RODAR LOCAL

```bash
# Backend
cd CONSTRUDATAMAX/backend
pip install -r requirements.txt
uvicorn main:app --port 8787

# Frontend
cd CONSTRUDATAMAX/frontend
npm install
npm run dev
# Abre http://localhost:5173
# Proxy /api -> localhost:8787 via vite.config.ts
```

---

## 11. VALIDACAO

- Teteu Esgoto: 61 PVs, 67 trechos (confirmado)
- Pantanal: 137 NS, 165 PVs, 0 mismatches, 100% DN/CT/CF
- 809 NS carregadas no banco consolidado
- CRS: EPSG:31983 (UTM 23S Santos)

---

## 12. O QUE NAO TEM / FALTA

- Integracao real Evolution API (WhatsApp) em producao
- Gemini API key em producao
- NTS 292 completo (base topografica real)
- Alembic migrations (banco usa ALTER TABLE simples)
- Testes automatizados (apenas py_compile e smoke test manual)
- Stores PALANTIR 15-21 ainda usando mock data (6 wired ao backend)
