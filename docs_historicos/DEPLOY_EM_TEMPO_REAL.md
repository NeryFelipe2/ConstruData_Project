# 🚀 DEPLOY EM TEMPO REAL — CONSTRUDATAMAX

**Data:** 27 de março de 2026  
**Status:** 🟡 Deploy Automático em Andamento

---

## ✅ O QUE JÁ FOI FEITO

- [x] Código no GitHub (main branch)
- [x] Push realizado: `422688a - plataforma NS unificada`
- [x] Configurações Vercel (`vercel.json`) prontas
- [x] Configurações Render (`render.yaml`) prontas

---

## 🔄 DEPLOY AUTOMÁTICO (JÁ ESTÁ RODANDO!)

### Vercel (Frontend)
**Status:** 🟡 Build em progresso...

**Acompanhe:**
```
https://vercel.com/dashboard
```

**Configurações Ativas:**
- Build Command: `cd frontend && npm install && npm run build`
- Output: `frontend/dist`
- Install: `cd frontend && npm install`

**Tempo estimado:** 2-3 minutos

---

### Render (Backend)
**Status:** 🟡 Build em progresso...

**Acompanhe:**
```
https://dashboard.render.com
```

**Configurações Ativas:**
- Build: `pip install -r requirements.txt`
- Start: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Root: `backend`

**Tempo estimado:** 3-5 minutos

---

## 📊 MONITORAR DEPLOYS

### 1. Vercel (Frontend)

1. Acesse: https://vercel.com/dashboard
2. Clique no projeto `construdataplatform`
3. Veja o status em **Deployments**
4. Aguarde ficar **✅ Ready**
5. Clique em **Visit** para testar

### 2. Render (Backend)

1. Acesse: https://dashboard.render.com
2. Clique em `construdatamax-api`
3. Veja **Logs** → **Deploy Logs**
4. Aguarde status **Live**
5. Teste: `https://SEU-BACKEND.onrender.com/health`

---

## ✅ CHECKLIST PÓS-DEPLOY

### Frontend (Vercel)

- [ ] Deploy status = **Ready**
- [ ] URL acessível
- [ ] Sem erros no console (F12)
- [ ] Menu "Nota de Serviço" aparece
- [ ] Lista de NS carrega
- [ ] Detalhe da NS abre
- [ ] Todas as 7 tabs funcionam

### Backend (Render)

- [ ] Deploy status = **Live**
- [ ] Health check retorna `{"ok": true}`
- [ ] `/api/ns` retorna lista
- [ ] `/api/ns/{id}?completo=true` retorna dados completos
- [ ] Logs sem erros

---

## 🧪 TESTAR PLATAFORMA UNIFICADA

### 1. Acesse o Frontend
```
https://SEU-FRONTEND.vercel.app/app/nota-servico
```

### 2. Teste Cada Tab

**📊 Geral**
- [ ] Dados da NS aparecem
- [ ] PVs listados
- [ ] Custos visíveis

**📝 RDOs**
- [ ] RDOs vinculados aparecem
- [ ] Apontamentos mostrados
- [ ] Total calculado

**🏗️ BIM 3D**
- [ ] Resumo BIM aparece
- [ ] Coordenadas listadas
- [ ] Info 4D/5D visíveis

**📅 Cronograma**
- [ ] Datas início/fim
- [ ] Progresso físico (%)
- [ ] Checklist progress

**💰 Custos**
- [ ] Previsto vs Realizado
- [ ] Economia calculada
- [ ] BM informações

**✅ Checklist**
- [ ] 8 itens listados
- [ ] Progresso mostrado
- [ ] Fotos (se tiver)

**💬 WhatsApp**
- [ ] Session info (se tiver)
- [ ] Comandos listados
- [ ] Integração mostrada

---

## 🔧 SE DER ERRO

### Frontend não carrega

**Sintoma:** Tela em branco ou erro 404

**Solução:**
1. Vercel → Deployments → Clique no último
2. Veja **Logs** → Identifique erro
3. Se for build: `cd frontend && npm install && npm run build` localmente
4. Corrija e faça push novamente

### Backend não inicia

**Sintoma:** Erro 500 ou timeout

**Solução:**
1. Render → Logs → Deploy Logs
2. Identifique erro no `pip install`
3. Verifique `requirements.txt`
4. Corrija e faça push

### API não responde

**Sintoma:** Erro de CORS ou Network Error

**Solução:**
1. Verifique backend no Render
2. Teste: `https://SEU-BACKEND.onrender.com/health`
3. Se backend OK, verifique `VITE_API_URL` na Vercel
4. Vercel → Settings → Environment Variables
5. Adicione: `VITE_API_URL = https://SEU-BACKEND.onrender.com`
6. Redeploy na Vercel

---

## 📞 URLs FINAIS (preencher após deploy)

```
Frontend: https://________________________________.vercel.app
Backend:  https://________________________________.onrender.com

API Endpoint Test:
GET https://________________________________.onrender.com/api/ns
GET https://________________________________.onrender.com/health
```

---

## 🎉 DEPLOY CONCLUÍDO!

Quando todos os itens do checklist estiverem marcados:

1. ✅ Frontend no ar
2. ✅ Backend no ar
3. ✅ NS unificada funcionando
4. ✅ 7 tabs integradas
5. ✅ RDO + WhatsApp + BIM integrados

**Compartilhe com a equipe!**

---

*Deploy iniciado em: 27 de março de 2026*  
*Previsão de conclusão: 5-10 minutos*
