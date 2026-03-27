# 🚀 GUIA DE DEPLOY — CONSTRUDATAMAX

**Data:** 27 de março de 2026  
**Projeto:** CONSTRUDATAMAX — Plataforma Unificada de Gestão de Obras  
**Contrato:** SABESP 11481051 — SE LIGA NA REDE — Santos/SP

---

## 📋 VISÃO GERAL

| Componente | Plataforma | URL | Status |
|------------|-----------|-----|--------|
| **Frontend** | Vercel | `https://construdataplatform.vercel.app` | React 19 + Vite 8 |
| **Backend** | Render | `https://construdatamax-api.onrender.com` | FastAPI + Python 3.11 |
| **Banco de Dados** | Render PostgreSQL | `construdatamax-db` | PostgreSQL 16 |
| **Repositório** | GitHub | `NeryFelipe2/ConstruData_Project` | Main branch |

---

## 🎯 PRÉ-REQUISITOS

1. ✅ Conta na Vercel: https://vercel.com/dashboard
2. ✅ Conta na Render: https://dashboard.render.com
3. ✅ Acesso ao repositório GitHub: https://github.com/NeryFelipe2/ConstruData_Project
4. ✅ Node.js >= 20.0.0 (localmente, para testes)
5. ✅ Python 3.11 (localmente, para testes)

---

## 📦 DEPLOY DO BACKEND (RENDER)

### Passo 1: Criar o Web Service

1. Acesse https://dashboard.render.com
2. Clique em **"New +"** → **"Web Service"**
3. Conecte o repositório: **`NeryFelipe2/ConstruData_Project`**
4. Configure conforme abaixo:

| Campo | Valor |
|-------|-------|
| **Name** | `construdatamax-api` |
| **Region** | Oregon (us-west-2) |
| **Branch** | `main` |
| **Root Directory** | `backend` |
| **Runtime** | `Python` |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| **Plan** | `Starter` (ou Free para testes) |

### Passo 2: Configurar Variáveis de Ambiente

Adicione as seguintes environment variables:

| Key | Value | Descrição |
|-----|-------|-----------|
| `PYTHON_VERSION` | `3.11` | Versão do Python |
| `UPLOAD_DIR` | `/tmp/uploads` | Diretório de uploads |
| `GEMINI_API_KEY` | `SUA_CHAVE_AQUI` | Chave da API Gemini (opcional) |
| `DATABASE_URL` | *(ver Passo 3)* | URL do PostgreSQL |

### Passo 3: Criar Banco de Dados PostgreSQL (Opcional mas Recomendado)

1. No dashboard da Render, clique **"New +"** → **"PostgreSQL"**
2. Configure:
   - **Name:** `construdatamax-db`
   - **Database Name:** `construdatamax`
   - **PostgreSQL Version:** `16`
   - **Plan:** `Starter` (ou Free)
   - **Region:** Oregon (mesmo do Web Service)
3. Após criação, copie a **"Internal Database URL"**
4. Volte no Web Service e adicione como env var `DATABASE_URL`

### Passo 4: Deploy

1. Clique em **"Create Web Service"**
2. Aguarde o build e deploy (pode levar 3-5 minutos)
3. Após deploy, teste o health check:

```bash
# Substitua pela URL do seu serviço Render
curl https://construdatamax-api.onrender.com/health
```

**Resposta esperada:**
```json
{"ok": true}
```

### Passo 5: Anotar URL do Backend

Copie a URL do serviço (ex: `https://construdatamax-api.onrender.com`)  
Você precisará dela para configurar o frontend.

---

## 🌐 DEPLOY DO FRONTEND (VERCEL)

### Opção A: Atualizar Projeto Existente

Se você já tem o projeto `construdataplatform` na Vercel:

1. Acesse https://vercel.com/dashboard
2. Clique no projeto **`construdataplatform`**
3. Vá em **"Settings"** → **"General"**

#### Configurações de Build

| Campo | Valor |
|-------|-------|
| **Root Directory** | *(deixe vazio)* |
| **Framework Preset** | `Other` |
| **Build Command** | `cd frontend && npm install && npm run build` |
| **Output Directory** | `frontend/dist` |
| **Install Command** | `cd frontend && npm install` |

#### Variáveis de Ambiente

Adicione:

| Key | Value |
|-----|-------|
| `VITE_API_URL` | `https://construdatamax-api.onrender.com` |

4. Clique **"Save"**
5. Vá em **"Deployments"** → Clique **"Redeploy"** no último deploy

### Opção B: Criar Novo Projeto

1. Acesse https://vercel.com/dashboard
2. Clique **"Add New..."** → **"Project"**
3. Importe o repositório: **`NeryFelipe2/ConstruData_Project`**
4. Configure:

| Campo | Valor |
|-------|-------|
| **Root Directory** | *(deixe vazio)* |
| **Framework Preset** | `Other` |
| **Build Command** | `cd frontend && npm install && npm run build` |
| **Output Directory** | `frontend/dist` |
| **Install Command** | `cd frontend && npm install` |

5. Adicione a variável de ambiente:
   - **Key:** `VITE_API_URL`
   - **Value:** `https://construdatamax-api.onrender.com`

6. Clique **"Deploy"**

---

## ✅ VALIDAÇÃO PÓS-DEPLOY

### 1. Testar Backend

```bash
# Health check
curl https://SEU-BACKEND.onrender.com/health

# Listar NS (vazio inicialmente)
curl https://SEU-BACKEND.onrender.com/api/ns

# Dashboard
curl https://SEU-BACKEND.onrender.com/api/dashboard
```

### 2. Testar Frontend

1. Acesse a URL do frontend (ex: `https://construdataplatform.vercel.app`)
2. Verifique se a página carrega sem erros
3. Abra o DevTools (F12) → Console
4. Verifique se não há erros de CORS ou conexão com API

### 3. Testar Integração

No frontend, acesse:
- Dashboard
- Módulo de NS (Nota de Serviço)
- Módulo de RDO (Relatório Diário de Obra)

---

## 🔧 COMANDOS DE TESTE LOCAL

### Backend Local

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
source venv/bin/activate  # Linux/Mac
pip install -r requirements.txt
uvicorn main:app --port 8787 --reload
```

Acesse: http://localhost:8787/docs

### Frontend Local

```bash
cd frontend
npm install
npm run dev
```

Acesse: http://localhost:5173

---

## 📡 ENDPOINTS DA API

### Endpoints Core (V5)

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `GET` | `/health` | Health check |
| `GET` | `/api/ns` | Listar NS (filtros: nucleo, status) |
| `GET` | `/api/ns/{id}` | Detalhe NS |
| `PATCH` | `/api/ns/{id}/status` | Atualizar status NS |
| `GET` | `/api/rdo` | Listar RDOs |
| `POST` | `/api/rdo` | Criar RDO |
| `PATCH` | `/api/rdo/{id}/fechar` | Fechar RDO |
| `GET` | `/api/rdo/{id}/pdf` | Download PDF RDO |
| `POST` | `/webhook/whatsapp` | Webhook WhatsApp |
| `GET` | `/api/dashboard` | Métricas dashboard |
| `GET` | `/api/fotos/{ns_id}` | Fotos da NS |
| `GET` | `/api/curva-s` | Curva S |
| `GET` | `/api/cronograma` | Cronograma |

### Endpoints Novos

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| `POST` | `/api/import/upload` | Upload DXF/DWG/LandXML |
| `POST` | `/api/import/pipeline` | Rodar pipeline import |
| `POST` | `/api/import/validate` | Validar dados |
| `GET` | `/api/planning/lps` | LPS/PPC |
| `GET` | `/api/planning/microplan/{nucleo}` | Micro-planejamento |
| `GET` | `/api/planning/scenarios` | Cenários ML |
| `POST` | `/api/planning/os` | Gerar OS |
| `GET` | `/api/planning/status-summary` | Resumo status |
| `POST` | `/api/cost/quantitativos` | Quantitativos |
| `POST` | `/api/cost/bdi` | Calcular BDI |
| `GET` | `/api/cost/sinapi` | Tabela SINAPI |
| `POST` | `/api/cost/medicao` | Medição |
| `GET` | `/api/contracts` | Listar contratos |
| `POST` | `/api/contracts` | Criar contrato |
| `PATCH` | `/api/contracts/{id}/activate` | Ativar contrato |
| `POST` | `/api/export/pdf/{type}` | Gerar PDF |
| `POST` | `/api/export/excel` | Gerar Excel |
| `POST` | `/api/export/ifc` | Gerar IFC |
| `POST` | `/api/export/landxml` | Gerar LandXML |
| `POST` | `/api/export/msproject` | Gerar MS Project |
| `POST` | `/api/ai/analyze-photo` | Análise foto Gemini |
| `POST` | `/api/ai/assistant` | Assistente AI |
| `POST` | `/api/ai/summary` | Resumo executivo |

---

## 🐛 TROUBLESHOOTING

### Backend não inicia

1. Verifique logs no Render: **Logs** → **Deploy Logs**
2. Teste build localmente: `pip install -r requirements.txt`
3. Verifique se `main.py` está no diretório `backend/`

### Frontend não conecta com API

1. Verifique `VITE_API_URL` nas env vars da Vercel
2. Verifique CORS no backend (`backend/main.py`)
3. Teste endpoint diretamente: `curl https://SEU-BACKEND.onrender.com/health`

### Erro de CORS

Adicione no `backend/main.py`:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://construdataplatform.vercel.app", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### Banco de dados não conecta

1. Verifique se `DATABASE_URL` está correta
2. Use **Internal Database URL** (não a pública)
3. Verifique se Web Service e DB estão na mesma região

---

## 🔄 FLUXO DE DEPLOY CONTÍNUO

### Commit → Deploy Automático

1. Faça commit na branch `main`:
   ```bash
   git add .
   git commit -m "feat: descrição da mudança"
   git push origin main
   ```

2. **Render:** Deploy automático do backend (2-3 min)
3. **Vercel:** Deploy automático do frontend (1-2 min)

### Deploy Manual (quando necessário)

- **Render:** Dashboard → Web Service → **"Manual Deploy"**
- **Vercel:** Dashboard → Project → Deployments → **"Redeploy"**

---

## 📊 MONITORAMENTO

### Render

- **Metrics:** CPU, Memory, Request Count
- **Logs:** Real-time logs do serviço
- **Alerts:** Configure alertas de erro

### Vercel

- **Analytics:** Page views, performance
- **Logs:** Function logs (serverless)
- **Speed Insights:** Core Web Vitals

---

## 🔐 SEGURANÇA

### Checklist de Segurança

- [ ] HTTPS habilitado (automático na Vercel/Render)
- [ ] CORS configurado corretamente
- [ ] API Keys (Gemini) em env vars (nunca no código)
- [ ] DATABASE_URL em env vars
- [ ] Headers de segurança (HSTS, X-Frame-Options)
- [ ] Rate limiting (implementar se necessário)

---

## 📞 SUPORTE

### Documentação

- **Vercel:** https://vercel.com/docs
- **Render:** https://render.com/docs
- **FastAPI:** https://fastapi.tiangolo.com

### Contatos

- **Felipe Nery:** DGS/FCN — Contrato SABESP 11481051
- **GitHub:** https://github.com/NeryFelipe2/ConstruData_Project

---

## ✅ CHECKLIST FINAL

### Backend (Render)

- [ ] Web Service criado
- [ ] Root Directory = `backend`
- [ ] Build Command = `pip install -r requirements.txt`
- [ ] Start Command = `uvicorn main:app --host 0.0.0.0 --port $PORT`
- [ ] Env vars configuradas (PYTHON_VERSION, UPLOAD_DIR, GEMINI_API_KEY, DATABASE_URL)
- [ ] PostgreSQL criado e conectado
- [ ] Health check retorna `{"ok": true}`
- [ ] Logs sem erros

### Frontend (Vercel)

- [ ] Projeto criado/importado
- [ ] Root Directory = vazio
- [ ] Build Command = `cd frontend && npm install && npm run build`
- [ ] Output Directory = `frontend/dist`
- [ ] Env var `VITE_API_URL` configurada
- [ ] Deploy bem-sucedido
- [ ] Página carrega sem erros
- [ ] Console sem erros de CORS/API

### Integração

- [ ] Frontend conecta com backend
- [ ] Dashboard carrega dados
- [ ] Módulos NS e RDO funcionais
- [ ] Webhook WhatsApp configurado (opcional)

---

**🎉 Deploy concluído com sucesso!**

---

*Última atualização: 27 de março de 2026*
