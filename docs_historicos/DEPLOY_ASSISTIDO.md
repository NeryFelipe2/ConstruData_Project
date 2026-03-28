# 🚀 DEPLOY ASSISTIDO — CONSTRUDATAMAX

**Criado em:** 27 de março de 2026  
**Status do Projeto:** ✅ Build testado e aprovado

---

## ✅ VALIDAÇÕES CONCLUÍDAS

- [x] Código no GitHub (main branch)
- [x] Build do frontend testado localmente (17.35s)
- [x] Dependências atualizadas
- [x] vercel.json configurado
- [x] render.yaml configurado

---

## 📋 DEPLOY PASSO A PASSO

### **PARTE 1: BACKEND (Render.com)** - 15 minutos

#### Passo 1.1: Acessar Render
```
🔗 URL: https://dashboard.render.com
```
- [ ] Acesse o link acima
- [ ] Faça login com GitHub

#### Passo 1.2: Criar Web Service
- [ ] Clique em **"New +"** (canto superior direito)
- [ ] Selecione **"Web Service"**

#### Passo 1.3: Conectar Repositório
- [ ] Procure por: `ConstruData_Project`
- [ ] Clique em **"Connect"** ao lado do repositório

#### Passo 1.4: Configurar Serviço
Preencha os campos:

| Campo | Valor |
|-------|-------|
| **Name** | `construdatamax-api` |
| **Region** | `Oregon` (us-west-2) |
| **Branch** | `main` |
| **Root Directory** | `backend` |
| **Runtime** | `Python` |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| **Plan** | `Starter` (recomendado) ou `Free` |

- [ ] Preencha todos os campos acima
- [ ] Clique em **"Advanced"** (opcional, deixe padrão)

#### Passo 1.5: Variáveis de Ambiente
Clique em **"Add Environment Variable"** e adicione:

```
PYTHON_VERSION = 3.11
UPLOAD_DIR = /tmp/uploads
```

**Opcional (se tiver API Key):**
```
GEMINI_API_KEY = sua-chave-aqui
```

- [ ] Adicione PYTHON_VERSION
- [ ] Adicione UPLOAD_DIR
- [ ] (Opcional) Adicione GEMINI_API_KEY

#### Passo 1.6: Criar Banco de Dados (Opcional mas Recomendado)

**Em outra aba:**
- [ ] Acesse: https://dashboard.render.com
- [ ] Clique **"New +"** → **"PostgreSQL"**
- [ ] Configure:
  - **Name:** `construdatamax-db`
  - **Database Name:** `construdatamax`
  - **PostgreSQL Version:** `16`
  - **Plan:** `Starter` ou `Free`
  - **Region:** `Oregon` (mesmo do Web Service)
- [ ] Clique **"Create Database"**
- [ ] Copie a **"Internal Database URL"** (aparece após criação)

**Volte no Web Service:**
- [ ] Adicione env var: `DATABASE_URL = (URL copiada)`

#### Passo 1.7: Finalizar e Deploy
- [ ] Clique em **"Create Web Service"** (final da página)
- [ ] Aguarde o deploy (3-5 minutos)
- [ ] Monitore em: **Logs** → **Deploy Logs**

#### Passo 1.8: Testar Health Check
- [ ] Quando status estiver **"Live"**, clique em **"Open Service"**
- [ ] Adicione `/health` no final da URL
- [ ] Deve aparecer: `{"ok": true}`

#### Passo 1.9: Anotar URL do Backend
```
URL do Backend: https://________________________________.onrender.com
```
- [ ] Anote esta URL (vai usar no frontend)

---

### **PARTE 2: FRONTEND (Vercel.com)** - 10 minutos

#### Passo 2.1: Acessar Vercel
```
🔗 URL: https://vercel.com/dashboard
```
- [ ] Acesse o link acima
- [ ] Faça login com GitHub

#### Passo 2.2: Importar Projeto
**Opção A - Projeto Existente:**
- [ ] Clique em `construdataplatform` (se existir)
- [ ] Vá em **Settings** → **General**

**Opção B - Novo Projeto:**
- [ ] Clique em **"Add New..."** → **"Project"**
- [ ] Em **"Import Git Repository"**, procure: `ConstruData_Project`
- [ ] Clique em **"Import"**

#### Passo 2.3: Configurar Build
Na tela de configuração:

| Campo | Valor |
|-------|-------|
| **Root Directory** | (deixe vazio) |
| **Framework Preset** | `Other` |
| **Build Command** | `cd frontend && npm install && npm run build` |
| **Output Directory** | `frontend/dist` |
| **Install Command** | `cd frontend && npm install` |

- [ ] Configure todos os campos acima

#### Passo 2.4: Variáveis de Ambiente
- [ ] Clique em **"Environment Variables"**
- [ ] Adicione:

```
VITE_API_URL = https://SEU-BACKEND.onrender.com
```
*(Substitua pela URL anotada no Passo 1.9)*

- [ ] (Opcional) Adicione:
```
VITE_APP_ENV = production
```

#### Passo 2.5: Deploy
- [ ] Clique em **"Deploy"**
- [ ] Aguarde o build (1-2 minutos)
- [ ] Monitore em: **Deployments** → Logs

#### Passo 2.6: Anotar URL do Frontend
```
URL do Frontend: https://________________________________.vercel.app
```
- [ ] Anote esta URL

---

### **PARTE 3: VALIDAÇÃO** - 5 minutos

#### Passo 3.1: Testar Backend
No terminal ou navegador:
```bash
curl https://SEU-BACKEND.onrender.com/health
```
- [ ] Deve retornar: `{"ok": true}`

```bash
curl https://SEU-BACKEND.onrender.com/api/ns
```
- [ ] Deve retornar lista de NS (pode ser vazia)

#### Passo 3.2: Testar Frontend
- [ ] Acesse: `https://SEU-FRONTEND.vercel.app`
- [ ] Página deve carregar
- [ ] Abra DevTools (F12)
- [ ] Verifique console sem erros

#### Passo 3.3: Testar Integração
- [ ] No frontend, acesse Dashboard
- [ ] Verifique se carrega dados
- [ ] Teste módulo de NS
- [ ] Teste módulo de RDO
- [ ] Verifique se não há erros de CORS no console

---

### **PARTE 4: DOCUMENTAÇÃO** - 2 minutos

#### Passo 4.1: Atualizar LOG
- [ ] Edite `LOG_SESSAO_27MAR2026.md`
- [ ] Anote URLs dos serviços
- [ ] Anote horário do deploy
- [ ] Descreva qualquer problema encontrado

#### Passo 4.2: Notificar Equipe
- [ ] Envie URLs para equipe
- [ ] Informe que sistema está em produção

---

## 📊 URLs FINAIS

| Serviço | URL | Status |
|---------|-----|--------|
| **Backend** | https://________________.onrender.com | 🟡 Pendente |
| **Frontend** | https://________________.vercel.app | 🟡 Pendente |
| **GitHub** | https://github.com/NeryFelipe2/ConstruData_Project | ✅ OK |

---

## 🔄 DEPLOY AUTOMÁTICO CONFIGURADO!

Após configurar tudo, os próximos deploys são automáticos:

```bash
# Faça suas mudanças
git add .
git commit -m "feat: sua mudança"
git push origin main

# Vercel e Render fazem deploy automático em 2-5 minutos
```

---

## 🐛 TROUBLESHOOTING RÁPIDO

### Backend não inicia
**Sintoma:** Erro no deploy do Render  
**Solução:**
1. Vá em **Logs** → **Deploy Logs**
2. Identifique o erro
3. Verifique se `requirements.txt` está correto
4. Tente redeploy

### Frontend não conecta com API
**Sintoma:** Erro de CORS ou "Network Error" no console  
**Solução:**
1. Verifique `VITE_API_URL` nas env vars da Vercel
2. Deve ser exatamente: `https://SEU-BACKEND.onrender.com`
3. Faça Redeploy na Vercel

### Build do frontend falha
**Sintoma:** Erro "tsc not found" ou similar  
**Solução:**
1. Verifique se `frontend/package.json` tem dependências dev
2. Execute localmente: `cd frontend && npm install && npm run build`
3. Commit e push das mudanças

---

## ✅ CHECKLIST FINAL

### Backend (Render)
- [ ] Web Service criado
- [ ] Root Directory = `backend`
- [ ] Build Command configurado
- [ ] Start Command configurado
- [ ] Env vars configuradas
- [ ] Health check retorna `{"ok": true}`

### Frontend (Vercel)
- [ ] Projeto importado/criado
- [ ] Build Command configurado
- [ ] Output Directory = `frontend/dist`
- [ ] VITE_API_URL configurado
- [ ] Deploy bem-sucedido
- [ ] Página carrega sem erros

### Validação
- [ ] Backend responde /health
- [ ] Frontend carrega
- [ ] Integração funciona
- [ ] Sem erros de CORS

---

## 📞 PRÓXIMOS PASSOS

1. **Seguir este guia** passo a passo
2. **Marcar cada checkbox** conforme completar
3. **Testar tudo** na validação
4. **Documentar** no LOG_SESSAO_27MAR2026.md

---

**🎉 Bom deploy!**

*Se tiver dúvidas, consulte o DEPLOY_GUIDE.md para instruções detalhadas.*

---

*Guia criado em 27 de março de 2026*
