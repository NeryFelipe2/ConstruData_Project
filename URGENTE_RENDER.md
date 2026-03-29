# 🚨 URGENTE: Corrigir Deploy no Render

**Data:** 2026-03-29 16:45
**Status:** Backend Render servindo aplicação errada

---

## 🔴 Problema

O endpoint `https://construdata-api.onrender.com` está retornando:
```json
{"status":"ok","telegram_bot":"running"}
```

**Esperado:**
```json
{"ok": true}
```

**Causa:** O serviço no Render está rodando um webhook do WhatsApp antigo, NÃO a API `backend/main.py`.

---

## ✅ O Que Já Foi Feito

- [x] Código `backend/main.py` está correto
- [x] Motores V5 restaurados
- [x] 16 API routes registradas
- [x] Frontend build OK
- [x] Git push realizado (commit `0107071`)
- [x] Deploy automático disparado no Render

---

## 🔧 SOLUÇÃO: Intervenção Manual no Render

### Passo 1: Acessar Render Dashboard
```
https://render.com/dashboard
```

### Passo 2: Localizar o Serviço
Buscar por:
- `construdatamax-api` (serviço correto definido no `render.yaml`)
- OU `construdata-api` (pode ser o serviço errado antigo)

### Passo 3: Verificar Configuração Atual

No serviço encontrado, verificar:
```
Settings > General:
- Name: construdatamax-api
- Region: Oregon
- Plan: Starter

Settings > Environment:
- PYTHON_VERSION: 3.11
- DATABASE_URL: (deve estar configurado)
- GEMINI_API_KEY: (deve estar configurado)
- UPLOAD_DIR: /tmp/uploads

Settings > Build & Deploy:
- Repository: NeryFelipe2/ConstruData_Project
- Branch: main
- Root Directory: (vazio)
- Build Command: pip install -r backend/requirements.txt
- Start Command: cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
```

### Passo 4: Identificar o Problema

**Verificar se:**
1. O Start Command está correto
2. A Branch é `main`
3. O Repository está certo

**Se estiver tudo correto mas ainda assim retornar `telegram_bot`:**
- O serviço pode estar apontando para outro container/instância
- Pode haver cache de deploy antigo

### Passo 5: Corrigir

**Opção A - Redeploy Manual:**
```
1. Settings > Manual Deploy
2. Selecionar branch: main
3. Click em "Deploy"
4. Aguardar build e deploy
```

**Opção B - Criar Novo Serviço (Recomendado se Opção A falhar):**

1. **New > Web Service**
2. **Connect repository:** NeryFelipe2/ConstruData_Project
3. **Branch:** main
4. **Root Directory:** (deixar vazio)
5. **Build Command:** `pip install -r backend/requirements.txt`
6. **Start Command:** `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`
7. **Instance Type:** Starter
8. **Region:** Oregon
9. **Add Environment Variables:**
   ```
   DATABASE_URL=postgresql://... (do banco existente)
   GEMINI_API_KEY=... (do Secrets)
   UPLOAD_DIR=/tmp/uploads
   ```
10. **Advanced:** Auto-Deploy: ON
11. **Click:** Create Web Service

### Passo 6: Validar Novo Deploy

Após deploy completar (5-10 minutos):

```bash
# Test 1: Health
curl https://NOVO_SERVICO.onrender.com/health
# Esperado: {"ok": true}

# Test 2: Root
curl https://NOVO_SERVICO.onrender.com/
# Esperado: {"app": "CONSTRUDATAMAX", "version": "1.0.0", "status": "ok"}

# Test 3: Docs
curl https://NOVO_SERVICO.onrender.com/docs
# Esperado: HTML do Swagger UI

# Test 4: API NS
curl https://NOVO_SERVICO.onrender.com/api/ns
# Esperado: {"items": [...]}
```

### Passo 7: Atualizar Vercel

Se o novo serviço funcionar:

1. **Acessar:** https://vercel.com/dashboard
2. **Projeto:** construdataplatform
3. **Settings > Environment Variables**
4. **Editar:** `VITE_API_URL`
5. **Novo valor:** `https://NOVO_SERVICO.onrender.com`
6. **Save**
7. **Deploy** (automático ou manual)

### Passo 8: Validação Final

Acessar:
```
https://construdataplatform.vercel.app/app/pre-construcao
```

Testar upload de arquivo DWG/PDF.

---

## 📊 Status Atual

| Item | Status |
|------|--------|
| Código Local | ✅ Pronto |
| Git Push | ✅ Realizado |
| Deploy Render | ⏳ Em andamento (auto) |
| Intervenção Manual | ❌ Necessária |
| Frontend Vercel | ⏳ Aguardando backend |

---

## 🎯 Próxima Ação

**Antigravity:** Executar Passos 1-8 acima para corrigir deploy no Render.

---

*Atualizar este arquivo após correção do Render*
