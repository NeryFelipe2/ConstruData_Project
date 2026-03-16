# PROMPT: Evolucao ConstruData — Cronograma Editavel + QWater Funcional + RDO Unificado

## CONTEXTO GERAL
A plataforma ConstruData (hydronetwork) ja tem ~66 paginas e muitos engines implementados. Porem alguns modulos estao incompletos, duplicados ou nao funcionam. Este prompt cobre 4 grandes melhorias que devem ser feitas **em sequencia**, testando build apos cada uma.

**Diretorio do projeto:** `hydronetwork/src/`
**Stack:** React 18 + Vite + TypeScript + shadcn/ui + Tailwind CSS (frontend) | FastAPI + Python (backend)
**Store global:** `useProjectStore` (Zustand-like com localStorage + CustomEvent)
**Layout:** dark sidebar + light content (NAO mudar)

---

## TAREFA 1: CRONOGRAMA EDITAVEL (estilo OpenProject/ProjectLibre + LPS)

### Problema atual
- `CronogramaPage.tsx` e **read-only** (so mostra barras Recharts, sem edicao)
- `CronogramaObras.tsx` tem CPM e tabela editavel, mas o Gantt e **estatico** (nao tem drag-and-drop, nao tem arrastar barras)
- `EdicaoTrechos.tsx` tem um botao "Gerar Planejamento" mas **nao tem cronograma visual** dentro dele
- Existem **3 engines de schedule separados** que nao conversam entre si:
  - `lib/engines/projectSchedule.ts` (CPM + Kahn topological sort + forward/backward pass + slack)
  - `lib/engines/scheduleEngine.ts` (produtividade + equipes + dias uteis + Gantt financeiro)
  - `lib/scheduleEngine.ts` (simples, round-robin entre 2 equipes)
- O LPS (`lib/engines/lpsEngine.ts`) tem A* sequencing + lookahead 6 semanas + PPC mas **nao aparece visualmente no cronograma**
- `engine/lps.ts` tem modelo de dados completo (constraints, lookahead, weekly commitments, PPC) com `LPSModule.tsx` como UI
- `engine/trechoSchedule.ts` tem schedule por trecho com override manual de datas

### O que fazer

#### 1.1 Unificar os 3 engines de schedule em um so
Base: `lib/engines/projectSchedule.ts` (ja tem CPM com Kahn topological sort)
- **Absorver de `scheduleEngine.ts`:** `calcCronogramaTrechos()` (produtividade m/equipe/dia), `dimensionarEquipes()` (calculo inverso), `ganttFinanceiro()` (curva S por componente), `addDiasUteis()` (dias uteis com feriados)
- **Absorver de `trechoSchedule.ts`:** override manual de datas (se usuario setar data, nao recalcular automaticamente)
- **Deprecar** `lib/scheduleEngine.ts` e `engine/trechoSchedule.ts` — criar re-exports para nao quebrar imports existentes
- **Funcoes finais do engine unificado:**
  - `calcularCPM(tarefas)` — ja existe, manter
  - `buildGanttData(tarefas)` — ja existe, manter
  - `gerarCronogramaPadrao()` — ja existe (10 tarefas SABESP), manter
  - `calcCronogramaTrechos(trechos, config)` — trazer de scheduleEngine
  - `dimensionarEquipes(trechos, prazo)` — trazer de scheduleEngine
  - `ganttFinanceiro(trechos, semanas)` — trazer de scheduleEngine
  - `addDiasUteis(data, dias, config)` — trazer de scheduleEngine
  - `exportarMSProjectXML(tarefas)` — ja existe, manter

#### 1.2 Tornar o Gantt interativo em CronogramaObras.tsx
O Gantt atual e renderizado com divs absolutas. Tornar interativo:
- **Drag horizontal** nas barras = mover data inicio (onMouseDown + onMouseMove no div da barra)
- **Resize handle** na borda direita = mudar duracao
- **Setas de dependencia** — clicar no circulo a direita de uma barra e arrastar ate outra barra cria predecessor (SVG lines)
- **Milestones** — losango para tarefas com duracao 0
- **Linha de hoje** — vertical vermelha na posicao do dia atual
- **Baseline comparison** — barras fantasma (opacity 0.3) mostrando planejado original vs posicao atual
- **Zoom** — botoes dia/semana/mes que mudam `pxPerDay` (ja existe variavel de zoom)
- **NAO adicionar biblioteca pesada** — usar refs + mouse events nativos do React

#### 1.3 Integrar LPS no cronograma
- Adicionar tab "LPS" no `CronogramaObras.tsx` que renderiza `LPSModule.tsx` (ja existe em `components/hydronetwork/modules/LPSModule.tsx`)
- As barras do Gantt devem ter cores de status LPS:
  - Azul = planejado (should)
  - Amarelo = pode executar (can)
  - Verde = vai executar (will)
  - Verde-escuro = executado (did)
  - Vermelho = nao executado (didn't)
- PPC semanal como badge nas colunas de semana do Gantt
- Icone de alerta (triangulo amarelo) nas barras que tem restricoes pendentes (material, mao-de-obra, equipamento, aprovacao, clima, acesso, tecnica)

#### 1.4 Matar CronogramaPage.tsx
- Redirecionar rota `/importar/cronograma` para `CronogramaObras` no `App.tsx`
- Deletar `CronogramaPage.tsx` (ou manter como redirect)

### Arquivos a modificar
- `src/pages/CronogramaObras.tsx` — principal (adicionar interatividade + tab LPS)
- `src/lib/engines/projectSchedule.ts` — unificar engines
- `src/lib/engines/scheduleEngine.ts` — deprecar, re-export
- `src/lib/scheduleEngine.ts` — deprecar, re-export
- `src/engine/trechoSchedule.ts` — deprecar, re-export
- `src/pages/CronogramaPage.tsx` — deletar ou redirecionar
- `src/App.tsx` — ajustar rota `/importar/cronograma`
- Manter: `src/components/cronograma/CostDashboard.tsx`, `MeasurementPanel.tsx`, `ImportConfigPanel.tsx`

### Referencias no codigo existente
- CPM: `projectSchedule.ts` -> `calcularCPM()` (forward/backward pass, Kahn sort)
- LPS: `lpsEngine.ts` -> `planejarSequencia()` (A*), `gerarLookahead()`, `analisarPPC()`
- LPS UI: `components/hydronetwork/modules/LPSModule.tsx` (7 tabs: Dashboard, Lookahead, Weekly, PPC, Constraints, Lean, Analytics)
- Gantt data: `projectSchedule.ts` -> `buildGanttData()`
- Template: `projectSchedule.ts` -> `gerarCronogramaPadrao()` (10 tarefas SABESP padrao)
- Dias uteis: `scheduleEngine.ts` -> `addDiasUteis()`
- Equipes: `scheduleEngine.ts` -> `dimensionarEquipes()`

---

## TAREFA 2: QWATER FUNCIONAL

### Problema atual
- `DimensionamentoTubulacao.tsx` (rota `/hydronetwork/agua`) faz calculo **client-side** via `pypeflowCalcs.ts` — funciona para tubo individual
- O backend tem `routers/qwater.py` + `engines/qwater_engine.py` com Hazen-Williams e Colebrook-White — **funciona mas NAO e chamado pelo frontend**
- **Discrepancia:** frontend usa C=150 para PVC, backend usa C=140 (NBR 12218 recomenda 140)
- `epanetSimulation.ts` -> `simularRede()` retorna **dados fake hardcoded** (pressure=20, flow=0.01) nas linhas 18-20 — NAO FUNCIONA
- `engine/qwaterEngine.ts` (509 linhas) tem dimensionamento avancado (Bresse, demand zones, network numbering, pressure propagation) mas **nao tem UI**
- `engine/qwaterEpanetBridge.ts` (163 linhas) converte dados para INP mas depende de epanet-js WASM que **nao esta instalado**

### O que fazer

#### 2.1 Conectar frontend ao backend
- Em `DimensionamentoTubulacao.tsx`, adicionar botao "Verificar no Servidor" que chama `POST ${VITE_API_URL}/api/qwater/dimension`
- Padronizar C=140 para PVC em **ambos** (`pypeflowCalcs.ts` linha onde define `HW_COEFICIENTES.PVC` e `qwater_engine.py`)
- Mostrar resultado do backend ao lado do client-side para comparacao
- Tratar erro quando backend estiver offline (toast com mensagem amigavel)

#### 2.2 Ativar EPANET no browser
- Instalar `epanet-js` via npm: `npm install epanet-js`
- Em `epanetSimulation.ts`:
  - Implementar `simularRede()` de verdade usando epanet-js WASM (substituir linhas 18-20 com dados fake)
  - Manter `gerarINP()` como esta (ja funciona corretamente)
  - Fallback: se WASM falhar, mostrar toast "Simulacao EPANET indisponivel, usando calculo simplificado"
- Testar com dados demo do store

#### 2.3 Criar UI para qwaterEngine avancado
Adicionar novas tabs em `DimensionamentoTubulacao.tsx`:
- **Tab "Rede"** (usa `engine/qwaterEngine.ts`):
  - Carregar trechos do `useProjectStore`
  - Botao "Dimensionar Rede" -> `dimensionWaterNetwork()`
  - Botao "Calcular Pressoes" -> `propagateNetworkPressure()`
  - Tabela de resultados por trecho (DN, V, hf, pressao, atende/nao-atende com badges coloridos)
  - Diametro economico Bresse como referencia
- **Tab "EPANET"** (usa `engine/qwaterEpanetBridge.ts`):
  - Botao "Gerar .INP" (download arquivo)
  - Botao "Simular" (executa epanet-js, mostra resultados)
  - Tabela de nos com pressao e tabela de links com vazao/velocidade
  - Mapa simples de pressoes nos nos (circulos coloridos verde/amarelo/vermelho)

#### 2.4 Corrigir validacoes
- Backend `qwater.py`: adicionar validacao (comprimento > 0, vazao > 0, cotas validas) com HTTPException 422
- Frontend: try/catch em todas as chamadas ao backend com toast de erro

### Arquivos a modificar
- `src/pages/DimensionamentoTubulacao.tsx` — adicionar tabs Rede + EPANET + botao verificar servidor
- `src/lib/engines/epanetSimulation.ts` — implementar simulacao real com epanet-js
- `src/lib/engines/pypeflowCalcs.ts` — mudar C PVC de 150 para 140
- `src/engine/qwaterEngine.ts` — ja pronto, so precisa de UI que chame
- `src/engine/qwaterEpanetBridge.ts` — ja pronto, so precisa de UI que chame
- `backend/routers/qwater.py` — adicionar validacao de entrada
- `package.json` — adicionar `epanet-js`

---

## TAREFA 3: RDO UNIFICADO

### Problema atual
Existem **2 sistemas de RDO paralelos** que nao conversam:

**RDO Original** (usa Supabase):
- `RDO.tsx` — form basico (6 campos: data, terreno, observacoes, GPS, fotos)
- `RDONew.tsx` — form avancado com 5 tabs (Date/Services/Justifications/Survey/Approvals), servicos do catalogo, multi-level approval, clima
- `RDOHistory.tsx` — seletor de projeto + `RDOHistoryView`
- `RDOPhotos.tsx` — galeria com URLs assinadas do Supabase Storage
- Components: `RDOHistoryView.tsx` (analytics + charts + export PDF/CSV), `EditRDODialog.tsx`, `ImportRDODialog.tsx` (JSON/CSV/PDF/ZIP)
- Storage: tabelas Supabase `rdos`, `daily_reports`, `services_catalog`, `construction_sites`

**RDO Hydro** (usa localStorage):
- `RDOHydro.tsx` — orquestrador de 7 modulos (trechos, Gantt, custos, mapa, simulacoes, LPS, medicao)
- `RDOHydroModule.tsx` — form com DXF export
- `RDOFormComplete.tsx` — form detalhado (clima manha/tarde/noite, equipe completa, equipamentos, servicos, segmentos)
- `RDOExecutionForm.tsx` — EXCELENTE: selecao trechos + tipo servico + equipe (HH) + equipamentos com custo + materiais SINAPI + quantitativos auto + ocorrencias tipadas + workflow
- `RDOProgressMap.tsx` — mapa de progresso
- `RDODashboardView.tsx` — dashboard KPIs
- Engines: `rdoEngine.ts` (CRUD + avanco fisico + resumo mensal), `rdoIntegration.ts` (medicao mensal + curva S + sync trechos)
- Storage: localStorage key `cdt-rdo-entries`

### O que fazer

#### 3.1 Criar pagina RDO Unificado
Nova pagina `src/pages/RDOUnificado.tsx` com tabs:
1. **Novo RDO** — merge de `RDONew.tsx` (melhor form) + `RDOExecutionForm.tsx` (melhor execucao):
   - Clima: auto-fetch de API + campos manuais (manha/tarde/noite)
   - GPS: captura de geolocalizacao
   - Equipe: encarregado, oficial, ajudante, operador com calculo HH (R$25/HH)
   - Equipamentos: lista dinamica com nome, qtd, horas, custo/hora
   - Materiais: lookup SINAPI com codigo, descricao, qtd, unidade, custo
   - Servicos: selecao de trechos + tipo servico + quantidade + unidade
   - Quantitativos: auto-calculados dos trechos selecionados (escavacao, reaterro, tubulacao, pavimentacao)
   - Ocorrencias: tipo (tecnica/ambiental/social/juridica/climatica/seguranca) + severidade + impacto dias/custo
   - Fotos: upload com geolocalizacao e legenda
   - Terreno: seco/umido/lamacento/alagado
2. **Historico** — `RDOHistoryView.tsx` (ja funciona: filtros, charts, export PDF/CSV)
3. **Fotos** — galeria unificada
4. **Medicao** — medicoes mensais geradas automaticamente dos RDOs (`rdoIntegration.ts` -> `gerarMedicoesMensais()`)
5. **Curva S** — planejado vs executado (`rdoIntegration.ts` -> `gerarCurvaS()`)
6. **Import** — `ImportRDODialog.tsx` (ja suporta JSON/CSV/PDF/ZIP)

#### 3.2 Storage hibrido
- **Padrao:** localStorage (funciona offline, via `rdoEngine.ts`)
- **Opcional:** sync para Supabase quando configurado (detectar se Supabase esta configurado, se sim, salvar em ambos)
- Ao carregar: merge localStorage + Supabase (dedup por id)

#### 3.3 Unificar engine
- `rdoEngine.ts` como base (ja tem CRUD + avanco fisico + resumo mensal + localStorage)
- Absorver de `rdoIntegration.ts`: `gerarMedicoesMensais()`, `gerarCurvaS()`, `syncTrechoProgress()`, `calculateQuantitativos()`
- Manter `rdoIntegration.ts` com re-exports para nao quebrar

#### 3.4 Ajustar rotas no App.tsx
```
/rdo           -> RDOUnificado
/rdo-new       -> RDOUnificado
/rdo-history   -> RDOUnificado (tab historico)
/rdo-photos    -> RDOUnificado (tab fotos)
/hydronetwork/rdo              -> RDOUnificado
/hydronetwork/rdo-planejamento -> RDOUnificado (tab medicao)
/hydronetwork/rdo-historico    -> RDOUnificado (tab historico)
/hydronetwork/fotos-validacao  -> RDOUnificado (tab fotos)
```

#### 3.5 Workflow de aprovacao
Manter 4 niveis: Fiscal -> Residente -> Gestor -> Cliente
- Status: rascunho -> enviado -> em_revisao -> aprovado/rejeitado
- Cada nivel pode aprovar, rejeitar com justificativa, ou devolver
- Notificacao via toast quando status muda

### Arquivos a modificar
- `src/pages/RDOUnificado.tsx` — NOVO (merge de tudo)
- `src/lib/engines/rdoEngine.ts` — absorver rdoIntegration
- `src/lib/engines/rdoIntegration.ts` — deprecar, re-export
- `src/App.tsx` — ajustar todas as rotas RDO
- `src/components/AppSidebar.tsx` — ajustar links na sidebar
- Manter como estao: `RDOHistoryView.tsx`, `EditRDODialog.tsx`, `ImportRDODialog.tsx`, `RDOExecutionForm.tsx`

---

## TAREFA 4: LIMPEZA E INTEGRACAO

### O que fazer

#### 4.1 Verificar integracao via useProjectStore
- Cronograma le trechos do store ✓
- RDO atualiza progresso dos trechos no store (metrosExec, pctConcluido, status)
- QWater dimensiona trechos do store (DN, material, velocidade, pressao)
- Mudanca em qualquer modulo dispara `CustomEvent` para os outros atualizarem

#### 4.2 Remover codigo morto
- Engines deprecados que ja tem re-export funcionando
- `CronogramaPage.tsx` se redirecionada
- Imports nao utilizados em todos os arquivos modificados

#### 4.3 Build final
```bash
cd hydronetwork && npm run build
```
Deve passar **sem erros e sem warnings criticos**.

#### 4.4 Commit e push
```bash
git add -A
git commit -m "feat: cronograma editavel + qwater funcional + rdo unificado"
git push
```

---

## ORDEM DE EXECUCAO
1. **Tarefa 1** (Cronograma) -> `npm run build` -> verificar que compila
2. **Tarefa 2** (QWater) -> `npm run build` -> verificar que compila
3. **Tarefa 3** (RDO) -> `npm run build` -> verificar que compila
4. **Tarefa 4** (Limpeza) -> build final -> commit -> push

## REGRAS OBRIGATORIAS
- **NAO adicionar bibliotecas pesadas** (exceto `epanet-js` que e necessario para simulacao)
- **Manter layout** dark sidebar + light content (CSS variables `--sidebar-*`)
- **Manter compatibilidade** com `useProjectStore` (todas as pages devem ler/escrever no store)
- **Cada tarefa deve buildar** sem erros antes de passar para a proxima
- **Usar funcoes/engines que ja existem** — NAO reescrever o que funciona
- **Re-exports** para engines deprecados (nao quebrar imports existentes)
- **Testar** abrindo a pagina no browser apos cada tarefa
