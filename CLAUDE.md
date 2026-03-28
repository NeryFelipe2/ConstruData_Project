# CLAUDE.md - CONSTRUDATAMAX

## Projeto

CONSTRUDATAMAX - Plataforma unificada de gestao de obras.
Fusao de 3 plataformas: NOVA NS V5 + PALANTIR + ConstruData_Project.
Contrato SABESP 11481051 - SE LIGA NA REDE - Santos/SP.

## Leitura obrigatoria

Leia nesta ordem:

1. `superlog_construdatamax.md`
2. `CLAUDE.md`
3. `frontend/src/App.tsx`
4. `frontend/src/store/appModeStore.ts`
5. `frontend/src/lib/api.ts`
6. `backend/main.py`
7. `backend/requirements.txt`

## Documentos no raiz

- `superlog_construdatamax.md`
- `CLAUDE.md`
- `INICIO_RAPIDO.md`
- `CHECKLIST_DEPLOY.md`
- `CORRECAO_VERCEL.md`

Documentacao antiga, detalhada ou historica foi movida para `docs_historicos/`.

## Stack

- Frontend: React 19 + Vite + Zustand + Tailwind CSS v4 + Three.js + Leaflet
- Backend: FastAPI + SQLAlchemy 2.0 + SQLite/PostgreSQL
- Deploy: Vercel + Render

## Estrutura essencial

```text
frontend/src/features/
frontend/src/store/
frontend/src/lib/api.ts
backend/core/
backend/api/
backend/campo/
backend/motors/
backend/importers/
backend/generators/
```

## Foco

- gestao
- planejamento
- BIM 7D
- import de projetos existentes
- RDO + WhatsApp

Nao focar em:

- simulacao hidraulica
- Manning
- perdas

## Regras de economia

- Nao varrer o repo inteiro sem motivo.
- Nao abrir `frontend/src/data/` por padrao.
- Nao abrir `docs_historicos/` sem necessidade direta.
- Checar primeiro demo mode, contrato de API e dependencia faltante.

## Comandos

```bash
# backend
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8787

# frontend
cd frontend
npm run dev
npm run build
```

## API

- V5: `/api/ns`, `/api/rdo`, `/webhook/whatsapp`, `/api/dashboard`, `/api/curva-s`, `/api/cronograma`
- Novas: `/api/import/*`, `/api/planning/*`, `/api/cost/*`, `/api/contracts/*`, `/api/export/*`, `/api/ai/*`
