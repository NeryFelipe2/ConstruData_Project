# Scripts de Deploy - CONSTRUDATAMAX

## 📜 Scripts Disponíveis

### `deploy.bat` (Windows)
Script de validação e preparação para deploy em ambiente Windows.

**Uso:**
```cmd
deploy.bat
```

**O que faz:**
1. Verifica se está no diretório correto
2. Verifica se há mudanças não commitadas
3. Faz pull das últimas mudanças
4. Testa build do frontend
5. Testa instalação do backend
6. Mostra instruções de commit e deploy

### `deploy.sh` (Linux/Mac)
Script de validação e preparação para deploy em ambiente Unix.

**Uso:**
```bash
chmod +x deploy.sh
./deploy.sh
```

## 🚀 Fluxo de Deploy

### Deploy Automático (Recomendado)

1. **Execute o script de validação:**
   ```cmd
   deploy.bat
   ```

2. **Faça commit e push:**
   ```bash
   git add .
   git commit -m "deploy: descrição das mudanças"
   git push origin main
   ```

3. **Monitore os deploys:**
   - Vercel: https://vercel.com/dashboard
   - Render: https://dashboard.render.com

### Deploy Manual

#### Backend (Render)

1. Acesse https://dashboard.render.com
2. Selecione `construdatamax-api`
3. Clique em **"Manual Deploy"**
4. Aguarde o build (2-3 minutos)
5. Verifique logs

#### Frontend (Vercel)

1. Acesse https://vercel.com/dashboard
2. Selecione `construdataplatform`
3. Clique em **"Redeploy"** no último deploy
4. Aguarde o build (1-2 minutos)
5. Verifique logs

## 🔍 Validação Pós-Deploy

### Backend

```bash
# Health check
curl https://SEU-BACKEND.onrender.com/health

# Deve retornar: {"ok": true}
```

### Frontend

1. Acesse https://SEU-FRONTEND.vercel.app
2. Abra DevTools (F12)
3. Verifique console sem erros
4. Teste módulos principais

## 🐛 Troubleshooting

### Build falha no frontend

```bash
cd frontend
npm ci
npm run build
# Verifique erros no terminal
```

### Backend não inicia

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --port 8787
# Verifique logs de erro
```

### Deploy não é acionado

1. Verifique se o push foi para a branch `main`
2. Verifique se o repositório está conectado na Vercel/Render
3. Verifique logs de deploy

## 📊 URLs Importantes

| Serviço | URL |
|---------|-----|
| Vercel Dashboard | https://vercel.com/dashboard |
| Render Dashboard | https://dashboard.render.com |
| GitHub Repo | https://github.com/NeryFelipe2/ConstruData_Project |

## 📝 Boas Práticas

1. **Sempre teste localmente antes de deploy**
2. **Commit messages claras** (use convenção: feat:, fix:, deploy:, etc.)
3. **Não faça deploy direto na main** (use branches de feature)
4. **Monitore logs após deploy**
5. **Mantenha env vars atualizadas**

---

*Última atualização: 27 de março de 2026*
