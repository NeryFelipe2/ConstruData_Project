# CONSTRUDATA + HYDRONETWORK — PROMPT DE INTEGRAÇÃO COMPLETA

> **Versão:** 1.0 — 14/03/2026
> **Autor:** Felipe Nery + Claude (Anthropic)
> **Projeto:** SABESP — Rede de Esgoto Sanitário — Santos/SP
> **Contrato:** SE LIGA NA REDE — Consórcio SLNR Santos

---

## CONTEXTO PARA O CLAUDE

Você é o engenheiro de software principal do ConstruData/HydroNetwork. A plataforma JÁ EXISTE como aplicação React + Vite + shadcn/ui + Tailwind + Supabase + FastAPI. Sua missão é INTEGRAR todos os módulos listados abaixo para que conversem entre si através de um modelo de dados unificado.

A plataforma é para engenharia de saneamento básico (redes de esgoto e água) da SABESP em Santos/SP, dentro do programa SE LIGA NA REDE (Consórcio SLNR Santos). O usuário importa uma rede (DXF, CSV, SHP, GPKG, GeoJSON, XLSX) e a plataforma AUTOMATICAMENTE gera: planejamento completo, cronograma Gantt, orçamento SINAPI/SABESP, medição mensal, LPS (planejado × executado), RDO com fotos, gestão de materiais, ordens de serviço e relatórios — tudo integrado trecho a trecho.

### STACK EXISTENTE
- **Frontend:** React 18 + Vite + TypeScript + shadcn/ui + Tailwind CSS + Leaflet + epanet-js (WASM) + SheetJS + dxf-parser + shpjs + Chart.js + jsPDF + QRCode
- **Backend:** FastAPI (Python) com engines `qesg` e `qwater` + Supabase (auth + DB + storage)
- **Python engines:** `sabesp_santos.py` v6.0 (83 núcleos), `sistema_sabesp_v5.py` (quantitativos ABNT)
- **AutoLISP:** `extrair_prosaneamento_v5.lsp`, `gerar_os_civil3d_v5.lsp`
- **Dashboard standalone:** `construplan_brutal.html` (3793 linhas, dark theme, 8 abas: Dashboard, RDO, Mapa de Calor, Equipes, Curvas S, Replanejamento, SuperLog, Testes)

### REPOS DE ORIGEM (8 repositórios)
1. `service-note-creator` — Calculadora OSE campo (engine.ts: Manning, DIE, volumes SANEPAR)
2. `nery-main` — ConstruData expandido (20+ páginas, 27 libs: parsers, EPANET, GeoAI, custos, cronograma, transientes, vazamentos, resiliência)
3. `radiant-day-greetings` — Snapshot intermediário (12 páginas core)
4. `hydronetwork-main` — Plataforma SaaS (65+ páginas, 233 componentes, 15 hooks, backend FastAPI, Supabase)
5. `SABESP` — Python desktop (14 scripts, 8 LISPs, 2 HTMLs)
6. `files__1_` — Importador universal Python + LISP
7. `rede_esgoto` — Shapefiles de exemplo
8. `construplan_brutal.html` — Dashboard standalone HTML

### DADOS DE REFERÊNCIA (arquivos que definem o modelo)
1. `ConstruData_v15.xlsx` — 10 abas: RESUMO, DETALHAMENTO (455 trechos × 34 cols), HIDRAULICA, ORCAMENTO, SINAPI_SP_2025, BDI_TCU, CRONOGRAMA, MATERIAIS, ORDENS_SERVICO, LOG
2. `Planejamento_1000Ligacoes_ATUALIZADO.xlsx` — 11 abas: MEDIÇÃO FICTÍCIA, CUSTOS POR TRECHO (474 rows), GANTT EXECUÇÃO, GANTT FINANCEIRO, PREMISSAS, TRECHOS (462 × 26 cols), RESUMO MACRO, QUANTITATIVOS, GANTT MATERIAL, DIMENSIONAMENTO 30 DIAS, MEDIÇÃO MENSAL
3. `planejamento_sabesp_completo.xlsx` — 10 abas: RESUMO_GERAL, PREMISSAS, TODOS_NUCLEOS (83), MAPA_CALOR, MEDICAO_TRECHO, CUSTOS_DETALHADOS, COMPARATIVO, CRONOGRAMA, MEDICAO_MENSAL, ATRIB_QGIS
4. `ox_nucleos.gpkg` — GeoPackage: nucleos_enriquecido (83 × 51 cols) + nucleos_poligono (1903 polígonos) + camadas DXF
5. `nucleos_enriquecido.shp/.csv` — Shapefile + CSV com 51 campos enriquecidos
6. `nucleos_heatmap.qml` — Estilo QGIS categorizado por URGENCIA (5 classes)
7. `ordens_servico_sabesp.geojson` — 79 OS (campos: numero, nome, setor, urgencia, status, ligacoes, extensao, custo_total, percent_concluido, material, dn_agua, dn_esgoto)
8. `AREAS_IRREGULARES_ENRIQUECIDO.geojson` — 85 áreas (campos: TAG, NOME, MUNICIPIO, SETOR_ABST, TAG_NUCLEO, AGUA_REGULARIZAR, ESGOTO_REGULARIZAR, DOMIC_SBSP)
9. `sabesp_santos.py` v6.0 — Engine Python: lê GPKG → calcula 41 campos → grava GPKG + CSV + QML + carrega QGIS
10. `construplan_brutal.html` — Dashboard 8 abas com Chart.js, exporta XLSX, 79 núcleos ativos

### NÚMEROS DO PROJETO
- 83 núcleos mapeados, 79 ativos
- 24.748 ligações (9.530 água + 15.216 esgoto)
- R$ 166.468.930 custo total (BDI 25% TCU)
- 42 núcleos críticos (>180 dias), 18 alto, 10 médio, 9 baixo
- 455 trechos PV-a-PV no DXF (7.483m extensão)
- 462 trechos no planejamento 1000 ligações (7.712m)
- 1.903 polígonos de áreas no GPKG

---

## 1. MODELO DE DADOS UNIFICADO (CORE)

### 1.1 Entidade central: TRECHO (PV a PV)

```typescript
interface Trecho {
  // === IDENTIFICAÇÃO ===
  id: string;                    // "T-001"
  nucleoTag: string;             // "010476"
  area: string;                  // "Morro do Teteu"
  pvInicio: string;              // "PV-MTE-001"
  pvFim: string;                 // "PV-MTE-002"
  nomeRua: string;

  // === GEOMETRIA (DXF/CSV/SHP/GPKG) ===
  comprimento_m: number;
  dn_mm: number;
  material: string;
  profInicio_m: number;
  profFim_m: number;
  profMedia_m: number;
  cotaTerrenoInicio: number;
  cotaTerrenoFim: number;
  cotaFundoInicio: number;
  cotaFundoFim: number;
  declividade: number;
  tipoPavimento: string;
  coordX_inicio: number;
  coordY_inicio: number;
  coordX_fim: number;
  coordY_fim: number;

  // === HIDRÁULICA (engine) ===
  velocidadeManning: number;
  tensaoTrativaPA: number;
  lamina_yd: number;
  vazaoPlena_ls: number;
  okVelocidade: boolean;
  okTensao: boolean;
  okGeral: boolean;
  alertasHidraulicos: string[];

  // === QUANTITATIVOS (NBR 9649/9814) ===
  larguraVala_m: number;
  escavacao_m3: number;
  lastro_m3: number;
  envoltorio_m3: number;
  brita_m3: number;
  reaterro_m3: number;
  asfalto_m2: number;
  passeio_m2: number;
  bgs_m3: number;
  cbuq_m3: number;
  escavacaoPV_m3: number;
  concretoPV_m3: number;
  numRamais: number;
  numPVs: number;
  valaCompartilhada: boolean;

  // === CUSTOS (SINAPI/SABESP + BDI TCU 25%) ===
  custoTubo: number;
  custoEscavacao: number;
  custoReaterro: number;
  custoPV: number;
  custoPavimentacao: number;
  custoRamal: number;
  subtotalSemBDI: number;
  bdiPercent: number;
  totalComBDI: number;
  percentDoTotal: number;

  // === CRONOGRAMA ===
  equipe: string;
  dataInicioPlan: string;
  dataFimPlan: string;
  duracaoDias: number;
  semanaExecucao: number;
  predecessores: string[];

  // === LPS — PLANEJADO × EXECUTADO ===
  statusExec: 'planejado' | 'em_andamento' | 'concluido' | 'paralisado';
  pctConcluido: number;
  metrosExecutados: number;
  dataInicioReal: string | null;
  dataFimReal: string | null;
  motivoParalisacao: string | null;

  // === MEDIÇÃO ===
  medicoes: MedicaoTrecho[];
  acumuladoMedido: number;
  saldoAMedir: number;

  // === RDO ===
  rdos: RDOEntry[];
}
```

### 1.2 Entidade NÚCLEO (macro — sabesp_santos.py)

```typescript
interface Nucleo {
  tag: string;               // "010476"
  nome: string;              // "Favela Piratininga"
  setor: string;             // "ST-JD. PIRATININGA"
  municipio: string;
  tipoTerreno: string;       // "Urbano" | "Alagado/Dique" | "Montanhoso"
  dificuldade: number;       // 2-5
  coeficiente: number;       // 1.05-1.40
  ligAgua: number;  ligEsgoto: number;  ligTotal: number;  domicilios: number;
  extAgua_m: number;  extEsgoto_m: number;  extTotal_m: number;  metrReal_m: number;
  volEscav: number;  volReat: number;  numPVs: number;  areaPav: number;
  custoRedeAgua: number;  custoRedeEsgoto: number;  custoEscavacao: number;
  custoReaterro: number;  custoPVs: number;  custoRamalAgua: number;
  custoRamalEsgoto: number;  custoCaixaInsp: number;  custoPavim: number;
  custoFixo: number;  subtotal: number;  bdi: number;  custoTotal: number;
  custoPorMetro: number;  custoPorLigacao: number;  eficiencia: number;
  diasNecessarios: number;  semanas: number;  meses: number;  equipes30d: number;
  urgencia: string;          // "Critico" | "Alto" | "Medio" | "Baixo" | "Sem dados"
  corHeatmap: string;        // "#D50000"
  dataInicio: string;  dataFim: string;
  rkCusto: number;  rkLigacoes: number;  rkTempo: number;
  pctTotal: number;  prioridade: string;
  trechos: Trecho[];
  ordensServico: OrdemServico[];
  geometry: GeoJSON.Geometry;
}
```

### 1.3 Entidades complementares

```typescript
interface MedicaoTrecho {
  mesRef: string;  numMedicao: number;  quantidadeMedida: number;
  valorMedido: number;  acumulado: number;  percentExec: number;  aprovado: boolean;
}

interface MedicaoContratual {
  item: string;  descricao: string;  numPreco: string;  unidade: string;
  qtdTotal: number;  precoUnit: number;  valorTotal: number;
  medicoesMensais: { mes: string; qtd: number; valor: number; saldo: number }[];
  executadoAcc: number;
}

interface RDOEntry {
  id: string;  trechoId: string;  nucleoTag: string;  data: string;
  condicaoTempo: string;  equipe: string;
  efetivo: { cargo: string; qtd: number }[];
  equipamentos: { nome: string; qtd: number; horasUso: number }[];
  servicosExecutados: string;  metrosAvancados: number;
  fotos: { url: string; legenda: string; timestamp: string }[];
  observacoes: string;  assinatura: string;
}

interface OrdemServico {
  numero: string;  nucleoTag: string;  trechoId: string | null;
  nome: string;  setor: string;  urgencia: string;
  status: 'planejamento' | 'emitida' | 'em_execucao' | 'concluida' | 'paralisada';
  ligacoes: number;  extensao: number;  custoTotal: number;
  percentConcluido: number;  material: string;  dnAgua: number;  dnEsgoto: number;
  geometry: GeoJSON.Point;
}

interface MaterialItem {
  codigo: string;  descricao: string;  unidade: string;
  qtdTotal: number;  custoUnit: number;  totalSemBDI: number;  totalComBDI: number;
  semanasGantt: { semana: string; qtd: number }[];
}

interface LPSEntry {
  trechoId: string;  nucleoTag: string;  semana: string;
  metroPlanejado: number;  metroExecutado: number;
  custoPlanejado: number;  custoExecutado: number;
  ppc: number;  causaDesvio: string | null;
}

interface Premissa {
  parametro: string;  valor: number;  unidade: string;  norma: string;
}
```

---

## 2. FLUXO DE DADOS — DA IMPORTAÇÃO AO RELATÓRIO

```
IMPORTAÇÃO (DXF / CSV / SHP / GPKG / GeoJSON / XLSX)
      │
      ▼
┌─────────────────────────────────────────────────┐
│  PARSER UNIVERSAL (universalParser.ts)           │
│  Detecta formato → Trecho[] + Nucleo[]           │
│  Corrige CRS → SIRGAS 2000 UTM 23S              │
└─────────────────────┬───────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────┐
│  PIPELINE AUTOMÁTICO (autoPipeline.ts)           │
│  1. calcHidraulica    → vel, τ, y/D             │
│  2. calcQuantitativos → volumes, áreas           │
│  3. calcCustos        → R$ por serviço           │
│  4. calcCronograma    → Gantt + equipes          │
│  5. calcMateriais     → lista + Gantt suprim.    │
│  6. calcMedicao       → mensal/semanal           │
│  7. gerarOS           → ordens serviço           │
│  8. calcLPS           → planej × exec            │
│  9. calcNucleos       → rankings, heatmap        │
└─────────────────────┬───────────────────────────┘
                      │
          ┌───────────┼───────────┬──────────────┐
          ▼           ▼           ▼              ▼
   ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
   │PLATAFORMA│ │  EXCEL   │ │   GIS    │ │  OUTROS  │
   │ 20 módulos│ │ 23 abas  │ │GPKG+SHP │ │PDF+HTML  │
   │  (React) │ │(openpyxl)│ │+QML+CSV  │ │+GMS+LISP │
   └──────────┘ └──────────┘ └──────────┘ └──────────┘
```

### REGRA DE OURO: O TRECHO É REI
Toda informação se vincula a um TRECHO. Editar um trecho dispara recálculo em TODOS os módulos.

---

## 3. ENTREGÁVEIS COMPLETOS

### 3.1 Na plataforma React (20 módulos)

| # | Módulo | Descrição |
|---|--------|-----------|
| 1 | Dashboard | KPIs: trechos, extensão, custo, % exec, SPI/CPI |
| 2 | Importar Dados | Upload multi-formato, preview, mapeamento |
| 3 | Edição de Trechos | Tabela editável, recálculo auto, ✓/✗ |
| 4 | Verificação Hidráulica | Manning NBR 9649/12218 |
| 5 | Orçamento | SINAPI/SABESP + BDI TCU 25% |
| 6 | Cronograma/Gantt | Execução + financeiro + material |
| 7 | Materiais | Lista consolidada, curva ABC, Gantt suprim. |
| 8 | Medição Mensal | Por trecho + formato contratual SABESP |
| 9 | LPS (Plan × Exec) | PPC, causas desvio, Lean constraints |
| 10 | RDO Digital | Diário + fotos, vinculado trecho/medição |
| 11 | Ordens de Serviço | OS por trecho/núcleo, aprovações |
| 12 | Mapa Interativo | Leaflet: trechos, PVs, núcleos |
| 13 | Mapa de Calor | Heatmap urgência/custo/equipes |
| 14 | Curvas S | Físico + financeiro acumulado |
| 15 | Perfil Longitudinal | CT, GI, tubo por trecho |
| 16 | Simulação EPANET | Via WASM (epanet-js) |
| 17 | Equipes | Dimensionamento + alocação |
| 18 | Replanejamento | Cenários what-if |
| 19 | Núcleos | 83 núcleos com 51 atributos |
| 20 | Projetos | Multi-projeto, histórico |

### 3.2 Excel (23 abas — openpyxl via FastAPI)

| # | ABA | REFERÊNCIA |
|---|-----|------------|
| 1 | RESUMO | ConstruData_v15 |
| 2 | DETALHAMENTO | ConstruData_v15 (34 cols) |
| 3 | HIDRAULICA | ConstruData_v15 |
| 4 | ORCAMENTO | ConstruData_v15 |
| 5 | SINAPI_SP | ConstruData_v15 |
| 6 | BDI_TCU | ConstruData_v15 |
| 7 | CRONOGRAMA | ConstruData_v15 |
| 8 | MATERIAIS | ConstruData_v15 |
| 9 | ORDENS_SERVICO | ConstruData_v15 |
| 10 | PREMISSAS | Planej_1000Lig |
| 11 | TRECHOS_PLAN | Planej_1000Lig (26 cols) |
| 12 | CUSTOS_TRECHO | Planej_1000Lig |
| 13 | GANTT_EXECUCAO | Planej_1000Lig (blocos █) |
| 14 | GANTT_FINANCEIRO | Planej_1000Lig |
| 15 | GANTT_MATERIAL | Planej_1000Lig |
| 16 | MEDICAO_MENSAL | Planej_1000Lig |
| 17 | MEDICAO_CONTRATUAL | Planej_1000Lig (9 medições) |
| 18 | DIMENSIONAMENTO | Planej_1000Lig |
| 19 | NUCLEOS | planej_completo (83 núcleos) |
| 20 | MAPA_CALOR | planej_completo |
| 21 | COMPARATIVO | planej_completo |
| 22 | ATRIB_QGIS | planej_completo |
| 23 | LOG | ConstruData_v15 |

### 3.3 GIS

| # | ARQUIVO | CONTEÚDO |
|---|---------|----------|
| 1 | ox_nucleos.gpkg | nucleos_enriquecido (83×51) + nucleos_poligono (1903) |
| 2 | nucleos_enriquecido.shp | Shapefile 51 campos |
| 3 | nucleos_enriquecido.csv | CSV UTF-8 BOM |
| 4 | nucleos_heatmap.qml | QGIS categorizado URGENCIA |
| 5 | ordens_servico_sabesp.geojson | 79 OS com geometria |
| 6 | AREAS_IRREGULARES_ENRIQUECIDO.geojson | 85 áreas |
| 7 | trechos_obra.shp | Trechos PV-a-PV |
| 8 | pvs_obra.shp | PVs com cotas |

### 3.4 Outros

| # | ARQUIVO | CONTEÚDO |
|---|---------|----------|
| 1 | construplan_brutal.html | Dashboard 8 abas offline |
| 2 | relatorio_tecnico.md | Relatório markdown |
| 3 | Scripts GMS | Global Mapper |
| 4 | Scripts AutoLISP | Civil 3D |
| 5 | PDFs | Relatórios via jsPDF |

---

## 4. ENGINE sabesp_santos.py v6.0 — PARÂMETROS E FÓRMULAS

### Parâmetros
```python
P = {
    "m_por_lig": 6.0, "prod_m_dia": 6.0, "larg_vala": 0.75,
    "prof_vala": 1.75, "fator_pv": 16.0, "pct_cim": 0.87, "pct_cbuq": 0.13,
    "du_mes": 22, "tubo_dn200": 200.12, "escav_m3": 30.78, "reat_m3": 19.98,
    "pv_un": 3078.00, "ramal_ag": 650.00, "ramal_es": 850.00,
    "caixa_insp": 1854.00, "pavim_cim_m2": 89.00, "pavim_cbuq_m2": 156.00,
    "mobiliz": 5000.00, "bdi": 0.25, "dt_inicio": "2026-03-16",
}
```

### Terreno
```python
TERRENO = {
    "MORRO":("Montanhoso",5,1.40), "MONTE":("Montanhoso",5,1.40),
    "PENHA":("Montanhoso",4,1.35), "DIQUE":("Alagado/Dique",4,1.30),
    "PALAFITA":("Alagado/Dique",4,1.30), "PANTANAL":("Alagado/Dique",3,1.25),
    "NOROESTE":("Urbano Denso",3,1.15), "ALEMOA":("Urbano Denso",3,1.15),
    "CANELEIRA":("Urbano",2,1.08),  # default: ("Urbano",2,1.10)
}
```

### Fórmulas
```
ext_agua = lig_agua × 6.0          metr_real = ext_total × coef_terreno
vol_escav = metr_real × 0.75 × 1.75   vol_reat = vol_escav × 0.72
num_pvs = round(ext_total / 16)     area_pav = metr_real × 1.20
subtotal = Σ custos                  total = subtotal × 1.25
dias = metr_real / 6.0               equipes = ceil(dias / 30)
urgencia: Critico(>180d) Alto(91-180) Medio(31-90) Baixo(≤30)
```

### Cores heatmap
```
Sem dados=#AAAAAA  Baixo=#00C853  Medio=#FFD600  Alto=#FF6D00  Critico=#D50000
```

---

## 5. ENGINE HIDRÁULICO — engine.ts

### DIE por material (metros)
```
PVC:      200→0.200  250→0.250  300→0.315  400→0.400  500→0.500  600→0.630
Concreto: 200→0.260  300→0.370  400→0.480  600→0.700  800→0.920
Manning:  PVC=0.013  PEAD=0.011  Concreto=0.015  Cerâmica=0.014
```

### Fórmulas Manning
```
Q_plena = (1/n) × A × Rh^(2/3) × I^(0.5)
y/D via bisseção (80 iter), θ = 2×acos(1-2×y/D)
V = Q/A,  τ = 9810 × Rh × I
Validação: V≥0.6 m/s, τ≥1.0 Pa, y/D≤75%
```

---

## 6. PROGRAMAÇÃO — 12 SPRINTS (24 SEMANAS)

### SPRINT 1 — MODELO DE DADOS (Sem 1-2)
Criar src/types/core.ts + projectStore.ts (Zustand) + migration Supabase + hooks.
Eliminar localStorage fragmentado.

### SPRINT 2 — IMPORTAÇÃO UNIFICADA (Sem 3-4)
Parser universal multi-formato. Pipeline automático de 9 etapas pós-importação.
Formatos: DXF, CSV, XLSX, SHP, GeoJSON, GPKG.

### SPRINT 3 — ENGINE HIDRÁULICO (Sem 5-6)
Unificar engine.ts + qesg_engine.py + hydraulicCalcs.ts.
Manning esgoto + Hazen-Williams água. Endpoint FastAPI.

### SPRINT 4 — QUANTITATIVOS + CUSTOS (Sem 7-8)
Portar sistema_sabesp_v5.py + sabesp_santos.py para TypeScript + FastAPI.
SINAPI editável + BDI TCU. Recálculo em cascata.

### SPRINT 5 — CRONOGRAMA/GANTT (Sem 9-10)
Sequenciamento por equipe. Gantt execução + financeiro + material.
Dimensionamento automático equipes ↔ prazo.

### SPRINT 6 — MEDIÇÃO MENSAL (Sem 11-12)
Medição por trecho + formato contratual SABESP (9 medições).
Distribuição automática, acumulado, saldo. BM em PDF.

### SPRINT 7 — LPS PLANEJADO × EXECUTADO (Sem 13-14)
PPC semanal, causas de desvio, Lean constraints.
Curva S, SPI/CPI. Vinculado ao RDO.

### SPRINT 8 — RDO DIGITAL (Sem 15-16)
Formulário + fotos (Supabase Storage). RDO → atualiza trecho → LPS → medição → dashboard.

### SPRINT 9 — MATERIAIS + ALMOXARIFADO (Sem 17-18)
Lista consolidada, Gantt suprimentos, curva ABC, alertas de ruptura.

### SPRINT 10 — ORDENS DE SERVIÇO (Sem 19-20)
OS automática por trecho/núcleo. Fluxo de aprovação. QR Code campo.

### SPRINT 11 — MAPA + GIS (Sem 21-22)
Leaflet com trechos/PVs/núcleos. Cores por urgência. Import/export GIS completo.

### SPRINT 12 — EXPORTAÇÃO + DASHBOARD (Sem 23-24)
XLSX 23 abas + GPKG + SHP + CSV + QML + GeoJSON + PDF + HTML.
Botão "Exportar Tudo" → ZIP. Dashboard 8 abas do construplan em React.

---

## 7. REGRAS DE INTEGRAÇÃO

### 7.1 Cascata de recálculo
```
campo alterado → declividade → Manning → volumes → custos → cronograma → materiais → medição → LPS → núcleo
```

### 7.2 RDO → Sistema
```
RDO(15m) → trecho.metrosExec+=15 → pctConcluido → LPS.ppc → medicao.valor → curvaS → dashboard
```

### 7.3 GPKG 51 campos
```
TAG, NOME, SETOR, LIG_AGUA, LIG_ESG, LIG_TOTAL, DOMIC,
TIPO_TER, DIFIC, COEF, EXT_AG_M, EXT_ES_M, EXT_TOT_M,
METR_REAL, VOL_ESCAV, VOL_REAT, N_PVS, AREA_PAV,
C_RED_AG, C_RED_ES, C_ESCAV, C_REAT, C_PVS, C_RAM_AG, C_RAM_ES,
C_CAIXA, C_PAVIM, C_FIXO, C_SUBTOTAL, C_BDI, C_TOTAL,
C_POR_M, C_POR_LIG, EFICIENCIA, DIAS_NEC, SEMANAS, MESES, EQ_30D,
URGENCIA, COR_HM, COR_HM_HEX, DATA_INI, DATA_FIM,
RK_CUSTO, RK_LIG, RK_TEMPO, PCT_TOTAL, PRIORIDADE, MUNICIPIO
```

---

## 8. ESTRUTURA DE ARQUIVOS FINAL

```
src/
├── types/          core.ts, sinapi.ts
├── store/          projectStore.ts + actions/
├── hooks/          useProject, useTrecho, useMedicao, useLPS, useExport
├── lib/
│   ├── parsers/    universal, dxf, csv, xlsx, shp, geojson, gpkg
│   ├── engines/    hydro, quant, cost, schedule, nucleo, material, medicao, lps
│   ├── pipeline/   autoPipeline.ts
│   └── export/     excel, shapefile, dxf, pdf, html
├── pages/          20 módulos (ver seção 3.1)
└── components/     trecho/, gantt/, medicao/, lps/, rdo/, mapa/, export/

backend/
├── main.py
├── engines/        qesg, qwater, quant, nucleo, export
├── routers/        calc, export, trechos, nucleos, medicoes, rdos, lps
└── models/         schemas.py
```

---

## 9. COMO USAR ESTE PROMPT

### Para implementar um Sprint:
```
Cole este documento + diga "Implementar Sprint N"
```

### Para gerar Excel 23 abas:
```
Cole seções 3.2 + 4 + 6(Sprint 12) + diga "Criar endpoint export/excel"
```

### Para gerar GIS:
```
Cole seções 3.3 + 4 + 7.3 + diga "Criar endpoint export/gis"
```

---

**FIM — v1.0 — 14/03/2026 — Felipe Nery + Claude**
