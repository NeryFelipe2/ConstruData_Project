# SUPERLOG CONSTRUDATAMAX - MINIMO OPERACIONAL

Use este arquivo como contexto principal. Ele existe para evitar varredura ampla do repo e reduzir drasticamente o consumo de tokens.

Atualizado em: 2026-03-28

## Objetivo

Plataforma unificada de gestao de obras com foco em:
- gestao
- planejamento
- BIM
- RDO
- import DXF/DWG/LandXML

Nao focar em:
- simulacao hidraulica
- Manning
- perdas

## Stack real

- Frontend: React 19 + TypeScript + Vite + Zustand + Tailwind + Three.js + Leaflet
- Backend: FastAPI + SQLAlchemy 2.0 + SQLite/PostgreSQL
- Deploy: Vercel no frontend, Render no backend

## Estado real do codigo

- O frontend compila com `npm run build`.
- O backend tem `main.py` com 10 routers incluidos.
- O app tem landing em `/` e dashboard em `/app/*`.
- Existem 20 pastas em `frontend/src/features`.
- Existem 22 stores em `frontend/src/store`.
- O modo demo nasce ligado por padrao em `frontend/src/store/appModeStore.ts`.
- Quase toda a UI ainda roda em store local e mock data.
- So `frontend/src/store/rdoStore.ts` importa `frontend/src/lib/api.ts`.
- Mesmo no RDO, a UI atual salva localmente com `addRdo()`; nao chama a API de criacao.
- `frontend/src/lib/api.ts` existe, mas quase nenhuma feature usa.
- `pre-construcao` ainda processa com fluxo local/mock.
- `quantitativos` usa bases mock (`mockSinapi`, `mockSeinfra`).
- Varias rotas do backend tem fallback placeholder quando motores ou dependencias faltam.
- O arquivo `backend/requirements.txt` declara `python-multipart`, mas o ambiente auditado falhou ao importar `backend/main.py` quando essa dependencia nao estava instalada no Python em uso.

## Modulos existentes no frontend

- agenda
- bim
- equipamentos
- gestao-360
- gestao-equipamentos
- landing
- lps-lean
- mao-de-obra
- mapa-interativo
- nota-servico
- otimizacao-frota
- planejamento
- pre-construcao
- projetos
- quantitativos
- rdo
- rede-360
- relatorio360
- suprimentos
- torre-de-controle

## Leitura minima obrigatoria

Ler somente estes arquivos antes de qualquer analise:

1. `CLAUDE.md`
2. `superlog_construdatamax.md`
3. `frontend/src/App.tsx`
4. `frontend/src/store/appModeStore.ts`
5. `frontend/src/lib/api.ts`
6. `backend/main.py`
7. `backend/requirements.txt`

## Arquivos de entrada por problema

- Rotas/telas: `frontend/src/App.tsx`
- Demo versus live: `frontend/src/store/appModeStore.ts`
- Integracao frontend/backend: `frontend/src/lib/api.ts`
- RDO: `frontend/src/store/rdoStore.ts`, `frontend/src/features/rdo/*`, `backend/api/routes_rdo.py`
- Planejamento: `frontend/src/store/planejamentoStore.ts`, `backend/api/routes_planning.py`
- Quantitativos: `frontend/src/store/quantitativosStore.ts`, `frontend/src/features/quantitativos/*`, `backend/api/routes_cost.py`
- Importacao: `frontend/src/features/pre-construcao/*`, `backend/api/routes_import.py`
- IA: `backend/api/routes_ai.py`, `backend/motors/motor_gemini.py`, `backend/motors/motor_llm.py`

## Divergencias criticas ja detectadas

- Demo mode ON mascara o estado real e pode fazer parecer que a plataforma "funciona" sem backend.
- `rdoStore` tem metodos de API, mas a tela de criacao usa `addRdo()` local.
- `aiApi.assistant()` envia `{ message }`, mas `routes_ai.py` espera `{ pergunta }`.
- `contractsApi.list()` foi tipado como array, mas `routes_contracts.py` retorna objeto com `items`.
- `contractsApi.nucleos()` foi tipado como array, mas o backend retorna objeto com `contrato_id`, `nucleos` e `motor_disponivel`.
- `exportApi` devolve URLs, mas o backend expoe rotas `POST` que esperam payload.
- `routes_rdo.py` valida `payload.data`; a UI de RDO trabalha com `date`. Se a API for conectada sem adaptacao, ha risco de contrato quebrado.

## O que nao ler por padrao

Nao abrir estes caminhos sem motivo direto:

- `frontend/src/data/`
- `frontend/dist/`
- `frontend/node_modules/`
- `.claude/`
- `.claude/worktrees/`
- `LOG_SESSAO_27MAR2026.md`
- `FLUXOGRAMA_DEPLOY.md`
- docs longos de deploy

Esses arquivos custam contexto e raramente ajudam na primeira resposta.

## Fluxo recomendado para economizar tokens

1. Confirmar se o problema esta em demo mode, contrato API ou dependencia de ambiente.
2. Ler somente o modulo afetado e o router correspondente.
3. Evitar abrir stores/features nao relacionadas.
4. Nao escanear `frontend/src/data` se o problema for API.
5. Nao escanear backend inteiro se o problema for rota unica.
6. Rodar validacao localizada antes de abrir mais arquivos.

## Comandos curtos

```bash
# frontend
cd frontend
npm run build
npm run dev

# backend
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8787
```

## Resumo executivo

O projeto tem estrutura grande e visualmente pronta, mas ainda esta majoritariamente em modo demo/store local. O principal desperdicio de tokens vinha de assumir que tudo estava wired ao backend e de ler o repo inteiro. O caminho economico e correto e: checar demo mode, checar contrato de API, checar dependencia faltante, e so depois abrir o modulo afetado.
