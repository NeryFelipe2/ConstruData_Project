# ⚡ INÍCIO RÁPIDO — CONSTRUDATAMAX DEPLOY

**⏱️ Tempo estimado:** 30 minutos  
**📅 Data:** 27 de março de 2026

---

## 🎯 OBJETIVO

Fazer deploy da plataforma CONSTRUDATAMAX em produção usando Vercel (frontend) e Render (backend).

---

## 📋 PASSOS (Siga em ordem!)

### ✅ PASSO 1: Validação Local (2 minutos)

```cmd
# No diretório raiz do projeto
deploy.bat
```

**O que isso faz:**
- Verifica se está no diretório correto
- Testa build do frontend
- Testa instalação do backend

**Se passar:** Continue para o Passo 2  
**Se falhar:** Corrija os erros antes de continuar

---

### ✅ PASSO 2: Backend na Render (15 minutos)

1. **Acesse:** https://dashboard.render.com
2. **Clique:** "New +" → "Web Service"
3. **Conecte:** Repositório `NeryFelipe2/ConstruData_Project`
4. **Preencha:**
   ```
   Name: construdatamax-api
   Region: Oregon
   Root Directory: (deixe vazio)
   Runtime: Python
   Build Command: pip install -r backend/requirements.txt
   Start Command: cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
   Plan: Starter (ou Free)
   ```
5. **Adicione Env Vars:**
   ```
   PYTHON_VERSION = 3.11
   UPLOAD_DIR = /tmp/uploads
   ```
6. **Clique:** "Create Web Service"
7. **Aguarde:** 3-5 minutos
8. **Teste:** Acesse `https://construdatamax-api.onrender.com/health`
9. **Anote a URL:** ________________________________

**✅ Backend está no ar!**

---

### ✅ PASSO 3: Frontend na Vercel (10 minutos)

1. **Acesse:** https://vercel.com/dashboard
2. **Projeto existente:** Clique em `construdataplatform`
   - **OU** "Add New" → "Project" para criar novo
3. **Settings → General:**
   ```
   Root Directory: (deixe vazio)
   Framework Preset: Other
   Build Command: cd frontend && npm install && npm run build
   Output Directory: frontend/dist
   Install Command: cd frontend && npm install
   ```
4. **Environment Variables:**
   ```
   VITE_API_URL = https://construdatamax-api.onrender.com
   ```
   *(Use a URL do Passo 2)*
5. **Salve**
6. **Deployments → Redeploy**
7. **Aguarde:** 1-2 minutos
8. **Anote a URL:** ________________________________

**✅ Frontend está no ar!**

---

### ✅ PASSO 4: Validação (3 minutos)

**Teste Backend:**
```bash
curl https://SEU-BACKEND.onrender.com/health
# Deve retornar: {"ok": true}
```

**Teste Frontend:**
1. Acesse `https://SEU-FRONTEND.vercel.app`
2. Abra DevTools (F12)
3. Verifique se não há erros no console
4. Teste navegação

**Teste Integração:**
1. No frontend, acesse Dashboard
2. Verifique se carrega dados
3. Teste módulo de NS
4. Teste módulo de RDO

---

### ✅ PASSO 5: Documentação (2 minutos)

1. Preencha [CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md)
2. Anote URLs no [LOG_SESSAO_27MAR2026.md](LOG_SESSAO_27MAR2026.md)
3. Notifique a equipe

---

## 🎉 DEPLOY CONCLUÍDO!

### URLs Finais

| Serviço | URL |
|---------|-----|
| **Frontend** | https://________________________________.vercel.app |
| **Backend** | https://________________________________.onrender.com |

---

## 🔄 PRÓXIMOS DEPLOYS (Automáticos)

Após configuração inicial, deploys são automáticos:

```bash
# Faça suas mudanças
git add .
git commit -m "feat: sua mudança"
git push origin main

# Vercel e Render fazem deploy automático em 2-5 minutos
```

---

## 🐛 PROBLEMAS?

| Problema | Solução |
|----------|---------|
| Backend não inicia | Ver logs no Render Dashboard → Logs |
| Frontend não conecta API | Verifique VITE_API_URL nas env vars |
| Erro de CORS | Consulte DEPLOY_GUIDE.md → Troubleshooting |
| Build falha | Rode `deploy.bat` localmente |

**Documentação completa:** [DEPLOY_GUIDE.md](DEPLOY_GUIDE.md)

---

## 📞 PRECISA DE AJUDA?

1. **Consulte:** [README_DEPLOY.md](README_DEPLOY.md) para navegar na documentação
2. **Veja:** [DEPLOY_GUIDE.md](DEPLOY_GUIDE.md) para instruções detalhadas
3. **Use:** [CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md) para não esquecer nada

---

**Bom deploy! 🚀**

*Criado em 27 de março de 2026*
