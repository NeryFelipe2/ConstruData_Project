# SUPERLOG CONSTRUDATAMAX - FALLBACK OPERACIONAL

Use este arquivo apenas quando a tarefa nao trouxer contexto suficiente.
Ele nao e leitura padrao de sessao.

Atualizado em: 2026-03-28

## Estado real do projeto

- Frontend: React 19 + TypeScript + Vite + Zustand + Tailwind + Three.js + Leaflet
- Backend: FastAPI + SQLAlchemy 2.0 + SQLite/PostgreSQL
- Deploy: Vercel no frontend, Render no backend
- O frontend compila com `npm run build`
- `backend/main.py` inclui 10 routers
- O app tem landing em `/` e dashboard em `/app/*`
- O demo mode nasce ligado por padrao em `frontend/src/store/appModeStore.ts`
- A maior parte da UI ainda usa store local e mock data
- `frontend/src/store/rdoStore.ts` e o principal ponto ja ligado a `frontend/src/lib/api.ts`

## Arquivos de entrada por problema

- Rotas e navegacao: `frontend/src/App.tsx`
- Demo versus live: `frontend/src/store/appModeStore.ts`
- Contratos frontend/backend: `frontend/src/lib/api.ts`
- RDO: `frontend/src/store/rdoStore.ts`, `frontend/src/features/rdo/*`, `backend/api/routes_rdo.py`
- Contratos: `backend/api/routes_contracts.py`
- Exportacao: `backend/api/routes_export.py`
- IA: `backend/api/routes_ai.py`
- Backend entry e healthcheck: `backend/main.py`
- Dependencias backend: `backend/requirements.txt`

## Divergencias criticas ja conhecidas

- Demo mode ON mascara o estado real da integracao
- A criacao principal de RDO ainda pode ficar no fluxo local se a tela nao chamar a API
- `aiApi.assistant()` deve enviar `pergunta`, nao `message`
- `contractsApi.list()` deve consumir retorno com `items`
- `contractsApi.nucleos()` deve consumir `{ contrato_id, nucleos, motor_disponivel }`
- `exportApi` deve refletir rotas `POST` com payload
- `routes_rdo.py` espera `payload.data`, nao `date`
- Se `backend/main.py` falhar ao subir, confirme dependencias antes de investigar rotas

## O que nao ler por padrao

- `frontend/src/data/`
- `docs_historicos/`
- `.claude/`
- `.claude/worktrees/`
- docs longos de deploy

## Fluxo curto

1. Confirmar se o problema e demo mode, contrato de API ou dependencia de ambiente.
2. Ler apenas o modulo afetado e o router correspondente.
3. Validar localmente antes de abrir mais arquivos.
