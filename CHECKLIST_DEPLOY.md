# ✅ CHECKLIST RÁPIDO DE DEPLOY — CONSTRUDATAMAX

**Data do Deploy:** ___/___/_______  
**Responsável:** _______________________

---

## 🎯 PREPARAÇÃO (Antes de Começar)

- [ ] Tenho acesso à conta Vercel
- [ ] Tenho acesso à conta Render
- [ ] Tenho acesso ao GitHub (NeryFelipe2/ConstruData_Project)
- [ ] Tenho a API Key do Gemini (se for usar)
- [ ] Já li o DEPLOY_GUIDE.md

---

## 📦 BACKEND (Render) - 10 minutos

### Configuração do Web Service

- [ ] Acessei https://dashboard.render.com
- [ ] Cliquei em "New +" → "Web Service"
- [ ] Conectei o repositório `NeryFelipe2/ConstruData_Project`
- [ ] Nome: `construdatamax-api`
- [ ] Region: Oregon
- [ ] Root Directory: (vazio)
- [ ] Runtime: Python
- [ ] Build Command: `pip install -r backend/requirements.txt`
- [ ] Start Command: `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`
- [ ] Plan: Starter (ou Free)

### Variáveis de Ambiente

- [ ] PYTHON_VERSION = `3.11`
- [ ] UPLOAD_DIR = `/tmp/uploads`
- [ ] GEMINI_API_KEY = (preenchido ou deixado em branco)
- [ ] DATABASE_URL = (preenchido após criar DB)

### Banco de Dados (Opcional)

- [ ] Criei PostgreSQL: "New +" → "PostgreSQL"
- [ ] Nome: `construdatamax-db`
- [ ] Database Name: `construdatamax`
- [ ] Version: 16
- [ ] Copiei Internal Database URL
- [ ] Adicionei DATABASE_URL no Web Service

### Deploy e Validação

- [ ] Cliquei em "Create Web Service"
- [ ] Aguardei deploy completar (3-5 min)
- [ ] Testei health check: `https://SEU-SERVICO.onrender.com/health`
- [ ] Recebi resposta: `{"ok": true}`
- [ ] **URL do Backend anotada:** ________________________________

---

## 🌐 FRONTEND (Vercel) - 5 minutos

### Projeto Existente

- [ ] Acessei https://vercel.com/dashboard
- [ ] Selecionei projeto `construdataplatform`
- [ ] Fui em Settings → General
- [ ] Root Directory: (vazio)
- [ ] Framework Preset: Other
- [ ] Build Command: `cd frontend && npm install && npm run build`
- [ ] Output Directory: `frontend/dist`
- [ ] Install Command: `cd frontend && npm install`
- [ ] Adicionei VITE_API_URL = URL do Backend (acima)
- [ ] Salvei configurações
- [ ] Fui em Deployments → Redeploy

### OU Criar Novo Projeto

- [ ] "Add New..." → "Project"
- [ ] Importei `NeryFelipe2/ConstruData_Project`
- [ ] Root Directory: (vazio)
- [ ] Framework Preset: Other
- [ ] Build Command: `cd frontend && npm install && npm run build`
- [ ] Output Directory: `frontend/dist`
- [ ] Install Command: `cd frontend && npm install`
- [ ] VITE_API_URL = URL do Backend
- [ ] Cliquei "Deploy"

### Validação

- [ ] Deploy completou com sucesso (1-2 min)
- [ ] **URL do Frontend:** ________________________________
- [ ] Acessei URL do frontend
- [ ] Página carregou sem erros
- [ ] DevTools → Console sem erros
- [ ] Dashboard carrega dados

---

## 🧪 TESTES DE INTEGRAÇÃO - 5 minutos

### Backend

- [ ] GET `/health` → `{"ok": true}`
- [ ] GET `/api/ns` → lista vazia ou dados
- [ ] GET `/api/dashboard` → métricas

### Frontend

- [ ] Página inicial carrega
- [ ] Menu de navegação funciona
- [ ] Dashboard mostra dados
- [ ] Módulo NS abre sem erros
- [ ] Módulo RDO abre sem erros
- [ ] Não há erros no console (F12)

### CORS

- [ ] Sem erros de CORS no console
- [ ] Requisições frontend → backend funcionam

---

## 🔒 SEGURANÇA - 2 minutos

- [ ] HTTPS está ativo (automático)
- [ ] API Keys em env vars (não no código)
- [ ] DATABASE_URL em env var
- [ ] CORS configurado corretamente

---

## 📊 MONITORAMENTO - 2 minutos

### Render

- [ ] Acessei dashboard do serviço
- [ ] Verifiquei logs (sem erros)
- [ ] Verifiquei metrics (CPU, Memory OK)

### Vercel

- [ ] Acessei dashboard do projeto
- [ ] Verifiquei Function Logs
- [ ] Verifiquei Analytics (se disponível)

---

## 📝 DOCUMENTAÇÃO - 1 minuto

- [ ] Atualizei LOG_SESSAO_27MAR2026.md com deploy
- [ ] Anotei URLs dos serviços
- [ ] Compartilhei URLs com a equipe

---

## 🎉 CONCLUSÃO

**Backend URL:** https://________________________________.onrender.com  
**Frontend URL:** https://________________________________.vercel.app

**Status do Deploy:**
- [ ] ✅ Sucesso total
- [ ] ⚠️ Sucesso com ressalvas (ver observações)
- [ ] ❌ Falhou (ver observações)

**Observações:**
```
_________________________________________________________
_________________________________________________________
_________________________________________________________
```

**Próximos Passos:**
```
1. _____________________________________________________
2. _____________________________________________________
3. _____________________________________________________
```

---

**Assinatura:** _______________________  
**Horário de conclusão:** ___:___

---

*Checklist baseado no DEPLOY_GUIDE.md — 27 de março de 2026*
