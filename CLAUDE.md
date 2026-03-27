# CLAUDE.md — CONSTRUDATAMAX

## Projeto
CONSTRUDATAMAX — Plataforma unificada de gestao de obras
Fusao de 3 plataformas: NOVA NS V5 (motor) + PALANTIR (layout) + ConstruData_Project (deploy)
Contrato SABESP 11481051 — SE LIGA NA REDE — Santos/SP — Felipe Nery — DGS/FCN

## 🚀 Deploy (Importante!)

**Documentação completa de deploy:**

| Documento | Descrição |
|-----------|-----------|
| **[README_DEPLOY.md](README_DEPLOY.md)** | ⭐ **COMECE AQUI** — Índice de todos os docs |
| **[RESUMO_DEPLOY.md](RESUMO_DEPLOY.md)** | Visão geral rápida (5 min) |
| **[DEPLOY_GUIDE.md](DEPLOY_GUIDE.md)** | Guia completo (20+ páginas) |
| **[CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md)** | Checklist imprimível |
| **[FLUXOGRAMA_DEPLOY.md](FLUXOGRAMA_DEPLOY.md)** | Fluxo visual do processo |
| **[CONFIG_PRODUCAO.md](CONFIG_PRODUCAO.md)** | Configurações avançadas |

**Scripts de validação:**
- Windows: `deploy.bat`
- Linux/Mac: `deploy.sh`

## Stack
- **Frontend:** React 19 + Vite 8 + Zustand 5 + Tailwind CSS v4 + Three.js + Leaflet
- **Backend:** FastAPI + SQLAlchemy 2.0 + SQLite/PostgreSQL
- **Deploy:** Vercel (frontend) + Render (backend)

## Estrutura
```
frontend/src/features/   # 17 modulos PALANTIR (React)
frontend/src/store/      # 21 Zustand stores
frontend/src/lib/engines/ # 8 TS engines (ConstruData_Project)
frontend/src/lib/api.ts  # Cliente API unificado
backend/core/            # ORM models (NS, PV, Trecho, RDO, WhatsApp)
backend/api/             # FastAPI routers (10 routers)
backend/campo/           # RDO engine + WhatsApp bot + webhook
backend/motors/          # 9 Python motors (custo, LPS, ML, AI, etc)
backend/importers/       # DXF/DWG/LandXML pipeline
backend/generators/      # NS, Civil3D, IFC, Project XML
```

## Foco
- Gestao, planejamento, BIM 7D
- NAO: simulacao hidraulica, Manning, perdas
- Import de projetos existentes (DXF/DWG/LandXML)
- RDO + WhatsApp (critical path)

## Comandos
```bash
# Backend
cd backend && uvicorn main:app --port 8787

# Frontend
cd frontend && npm run dev

# Build
cd frontend && npm run build
```

## API
- V5: /api/ns, /api/rdo, /webhook/whatsapp, /api/dashboard, /api/curva-s, /api/cronograma
- New: /api/import/*, /api/planning/*, /api/cost/*, /api/contracts/*, /api/export/*, /api/ai/*
