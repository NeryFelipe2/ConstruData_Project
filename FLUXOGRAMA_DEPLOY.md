# 📊 FLUXOGRAMA DE DEPLOY — CONSTRUDATAMAX

## 🗺️ VISÃO GERAL DO PROCESSO

```
┌─────────────────────────────────────────────────────────────────┐
│                    PREPARAÇÃO (30 min antes)                    │
│  • Ler DEPLOY_GUIDE.md                                          │
│  • Imprimir CHECKLIST_DEPLOY.md                                 │
│ • Executar deploy.bat para validação                           │
│  • Separar API Keys (Gemini, etc.)                              │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                   PASSO 1: BACKEND RENDER (15 min)              │
│                                                                 │
│  1.1 → Acessar dashboard.render.com                             │
│  1.2 → New + → Web Service                                      │
│  1.3 → Conectar repo GitHub                                     │
│  1.4 → Configurar serviço                                       │
│        • Name: construdatamax-api                               │
│        • Root Directory: backend                                │
│        • Build: pip install -r requirements.txt                 │
│        • Start: uvicorn main:app --host 0.0.0.0 --port $PORT   │
│  1.5 → Configurar Env Vars                                      │
│        • PYTHON_VERSION=3.11                                    │
│        • UPLOAD_DIR=/tmp/uploads                                │
│        • DATABASE_URL=(criar PostgreSQL)                        │
│  1.6 → Criar PostgreSQL (opcional)                              │
│  1.7 → Deploy → Aguardar 3-5 min                                │
│  1.8 → Testar health check                                      │
│        https://SEU-BACKEND.onrender.com/health                  │
│        Esperado: {"ok": true}                                   │
│                                                                 │
│  ✅ ANOTAR URL DO BACKEND                                       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                  PASSO 2: FRONTEND VERCEL (10 min)              │
│                                                                 │
│  2.1 → Acessar vercel.com/dashboard                             │
│  2.2 → Projeto existente OU criar novo                          │
│                                                                 │
│  ┌─► EXISTENTE:                                                 │
│  │   • Settings → General                                       │
│  │   • Root Directory: (vazio)                                  │
│  │   • Framework: Other                                         │
│  │   • Build: cd frontend && npm install && npm run build       │
│  │   • Output: frontend/dist                                    │
│  │   • Save                                                     │
│  │   • Deployments → Redeploy                                   │
│  │                                                              │
│  └─► NOVO:                                                      │
│      • Add New → Project                                        │
│      • Importar repo GitHub                                     │
│      • Configurar build (mesmo acima)                           │
│      • Deploy                                                   │
│                                                                 │
│  2.3 → Configurar Env Vars                                      │
│        • VITE_API_URL=https://SEU-BACKEND.onrender.com          │
│                                                                 │
│  2.4 → Aguardar deploy 1-2 min                                  │
│                                                                 │
│  ✅ ANOTAR URL DO FRONTEND                                      │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                 PASSO 3: VALIDAÇÃO (5 min)                      │
│                                                                 │
│  3.1 → Testar Backend                                           │
│        curl https://SEU-BACKEND.onrender.com/health             │
│        curl https://SEU-BACKEND.onrender.com/api/ns             │
│        curl https://SEU-BACKEND.onrender.com/api/dashboard      │
│                                                                 │
│  3.2 → Testar Frontend                                          │
│        • Acessar https://SEU-FRONTEND.vercel.app                │
│        • Abrir DevTools (F12)                                   │
│        • Verificar console sem erros                            │
│        • Testar navegação                                       │
│        • Testar dashboard                                       │
│        • Testar módulos NS e RDO                                │
│                                                                 │
│  3.3 → Testar Integração                                        │
│        • Frontend → Backend comunica                            │
│        • Sem erros de CORS                                      │
│        • Dados carregam                                         │
│                                                                 │
│  ✅ TODOS TESTES PASSARAM?                                      │
│     SIM → Deploy concluído ✅                                   │
│     NÃO → Ver troubleshooting no DEPLOY_GUIDE.md                │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    PASSO 4: DOCUMENTAÇÃO (2 min)                │
│                                                                 │
│  4.1 → Preencher CHECKLIST_DEPLOY.md                            │
│  4.2 → Anotar URLs no LOG_SESSAO_27MAR2026.md                   │
│  4.3 → Notificar equipe                                         │
│  4.4 → Agendar próximos passos                                  │
│                                                                 │
│  ✅ DEPLOY FINALIZADO! 🎉                                       │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    PÓS-DEPLOY (Contínuo)                        │
│                                                                 │
│  • Monitorar logs (Render + Vercel)                             │
│  • Verificar métricas (CPU, Memory, Response Time)              │
│  • Configurar alertas                                           │
│  • Fazer backup do banco de dados                               │
│  • Planejar próximos deploys                                    │
│                                                                 │
│  DEPLOY AUTOMÁTICO CONFIGURADO!                                 │
│  git push origin main → Deploy automático em 2-5 min            │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🔗 DEPENDÊNCIAS ENTRE SERVIÇOS

```
┌──────────────┐
│   GitHub     │
│  Repository  │
└──────┬───────┘
       │
       ├──────────────────────────┐
       │                          │
       ▼                          ▼
┌──────────────┐         ┌──────────────┐
│    Render    │         │    Vercel    │
│   (Backend)  │         │  (Frontend)  │
└──────┬───────┘         └──────┬───────┘
       │                        │
       │                        │
       ▼                        │
┌──────────────┐                │
│  PostgreSQL  │◄───────────────┘
│  (Database)  │         VITE_API_URL
└──────────────┘
```

---

## ⏱️ CRONOGRAMA ESTIMADO

```
Tempo Total: ~30 minutos

00:00 ─┬─ Preparação (5 min)
       │
05:00 ─┬─ Backend Render
       │  • Criar Web Service (5 min)
       │  • Configurar Env Vars (3 min)
       │  • Criar PostgreSQL (5 min)
       │  • Deploy + Health Check (5 min)
       │
20:00 ─┬─ Frontend Vercel
       │  • Configurar projeto (3 min)
       │  • Configurar Env Vars (2 min)
       │  • Deploy (2 min)
       │
27:00 ─┬─ Validação (5 min)
       │  • Testar backend (2 min)
       │  • Testar frontend (2 min)
       │  • Testar integração (1 min)
       │
32:00 ─┴─ Documentação (2 min)
```

---

## 🚦 PONTOS DE DECISÃO

```
                    INÍCIO
                      │
                      ▼
           ┌──────────────────┐
           │ Tem projeto na   │
           │ Vercel?          │
           └────┬──────┬──────┘
                │      │
               SIM    NÃO
                │      │
                │      └──────┐
                │             │
                ▼             ▼
        ┌───────────┐   ┌───────────┐
        │ Atualizar │   │   Criar   │
        │  projeto  │   │  projeto  │
        │ existente │   │   novo    │
        └─────┬─────┘   └─────┬─────┘
              │               │
              └───────┬───────┘
                      │
                      ▼
           ┌──────────────────┐
           │ Backend já está  │
           │ no Render?       │
           └────┬──────┬──────┘
                │      │
               SIM    NÃO
                │      │
                │      └──────┐
                │             │
                ▼             ▼
        ┌───────────┐   ┌───────────┐
        │  Redeploy │   │   Criar   │
        │    ou     │   │   Web     │
        │  Atualizar│   │  Service  │
        └─────┬─────┘   └─────┬─────┘
              │               │
              └───────┬───────┘
                      │
                      ▼
                VALIDAÇÃO
                      │
                      ▼
           ┌──────────────────┐
           │  Tudo OK?        │
           └────┬──────┬──────┘
                │      │
               SIM    NÃO
                │      │
                │      └──────┐
                │             │
                ▼             ▼
        ┌───────────┐   ┌───────────┐
        │  SUCESSO  │   │ Troublesh │
        │    ✅     │   │   ooting  │
        └───────────┘   └───────────┘
```

---

## 🔄 FLUXO DE DEPLOY AUTOMÁTICO

```
┌─────────────────────────────────────────────────────────────┐
│                    DESENVOLVIMENTO LOCAL                    │
│                                                             │
│  1. git checkout -b feature/nova-funcionalidade             │
│  2. Desenvolver e testar                                    │
│  3. git add .                                               │
│  4. git commit -m "feat: descrição"                         │
│  5. git push origin feature/nova-funcionalidade             │
│  6. Criar Pull Request no GitHub                            │
│  7. Code review                                             │
│  8. Merge na main                                           │
└─────────────────────────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                      GITHUB (main)                          │
│                                                             │
│  Detecta push na branch main                                │
│  Aciona webhooks da Vercel e Render                         │
└─────────────────────────────────────────────────────────────┘
                      │
                      ├─────────────────┐
                      │                 │
                      ▼                 ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐
│        VERCEL               │ │        RENDER               │
│  (Deploy Automático)        │ │  (Deploy Automático)        │
│                             │ │                             │
│  1. Detecta mudança         │ │  1. Detecta mudança         │
│  2. npm install             │ │  2. pip install             │
│  3. npm run build           │ │  3. uvicorn main:app        │
│  4. Deploy para CDN         │ │  4. Health check            │
│  5. Atualiza DNS            │ │  5. Service online          │
│                             │ │                             │
│  Tempo: 1-2 min             │ │  Tempo: 2-3 min             │
└─────────────────────────────┘ └─────────────────────────────┘
                      │                 │
                      └────────┬────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    PRODUÇÃO ATUALIZADA                      │
│                                                             │
│  Frontend: https://SEU-FRONTEND.vercel.app                  │
│  Backend:  https://SEU-BACKEND.onrender.com                 │
│                                                             │
│  Notificação automática por email                           │
└─────────────────────────────────────────────────────────────┘
```

---

## 🎯 ÁRVORE DE COMANDOS

```
DEPLOY
│
├─► PREPARAÇÃO
│   ├─► deploy.bat (Windows)
│   └─► deploy.sh (Linux/Mac)
│
├─► BACKEND (Render)
│   ├─► Criar Web Service
│   ├─► Configurar Env Vars
│   ├─► Criar PostgreSQL
│   └─► Testar Health Check
│
├─► FRONTEND (Vercel)
│   ├─► Atualizar/Criar Projeto
│   ├─► Configurar Build
│   ├─► Configurar Env Vars
│   └─► Redeploy
│
├─► VALIDAÇÃO
│   ├─► Testar Backend
│   ├─► Testar Frontend
│   └─► Testar Integração
│
└─► DOCUMENTAÇÃO
    ├─► Preencher Checklist
    ├─► Atualizar LOG
    └─► Notificar Equipe
```

---

*Fluxograma criado em 27 de março de 2026*
