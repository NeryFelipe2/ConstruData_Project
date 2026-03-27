# 🔧 CORREÇÃO VERCEL — Root Directory

**Problema:** A Vercel está procurando pasta `hydronetwork` que não existe.

**Solução:** Atualizar configurações do projeto na Vercel.

---

## ✅ PASSO A PASSO

### 1. Acesse o Projeto na Vercel
```
https://vercel.com/dashboard
```
- [ ] Clique no projeto `construdataplatform` (ou o nome que estiver usando)

### 2. Vá em Settings
- [ ] Clique em **"Settings"** (menu superior)
- [ ] Clique em **"General"** (menu lateral esquerdo)

### 3. Atualize Root Directory
Na seção **"Root Directory"**:

**OPÇÃO CORRETA:**
```
Deixe EM BRANCO (vazio)
```

**NÃO preencha nada!** Deixe o campo vazio.

### 4. Verifique Build Settings
Na seção **"Build & Development Settings"**:

| Campo | Valor |
|-------|-------|
| **Framework Preset** | `Other` |
| **Build Command** | `cd frontend && npm install && npm run build` |
| **Output Directory** | `frontend/dist` |
| **Install Command** | `cd frontend && npm install` |

### 5. Salve
- [ ] Clique **"Save"**

### 6. Redeploy
- [ ] Vá em **"Deployments"**
- [ ] Clique **"Redeploy"** no último deploy
- [ ] Confirme **"Redeploy"**

---

## 🎯 CONFIGURAÇÃO CORRETA

Seu projeto na Vercel deve ficar assim:

```
└── (root do repo)
    ├── vercel.json              ← Este arquivo existe ✅
    ├── frontend/
    │   ├── package.json
    │   ├── src/
    │   └── dist/                ← Output do build
    └── backend/
        ├── main.py
        └── requirements.txt
```

**Root Directory:** (vazio)  
**Build Command:** `cd frontend && npm install && npm run build`  
**Output Directory:** `frontend/dist`

---

## ❌ O QUE NÃO FAZER

- ❌ NÃO preencha Root Directory com `hydronetwork`
- ❌ NÃO preencha Root Directory com `frontend`
- ❌ NÃO mude Output Directory para `dist`

---

## 🔄 SE AINDA DER ERRO

### Opção 1: Recriar Projeto na Vercel

1. Acesse: https://vercel.com/dashboard
2. Clique **"Add New..."** → **"Project"**
3. Importe: `NeryFelipe2/ConstruData_Project`
4. **Configure:**
   - Root Directory: **(deixe vazio)**
   - Framework Preset: `Other`
   - Build Command: `cd frontend && npm install && npm run build`
   - Output Directory: `frontend/dist`
   - Install Command: `cd frontend && npm install`
5. **Environment Variables:**
   ```
   VITE_API_URL = https://SEU-BACKEND.onrender.com
   ```
6. Clique **"Deploy"**

### Opção 2: Usar CLI da Vercel

```bash
# No diretório raiz do projeto
npx vercel link
npx vercel pull
npx vercel --prod
```

---

## ✅ CHECKLIST

- [ ] Root Directory está vazio
- [ ] Build Command = `cd frontend && npm install && npm run build`
- [ ] Output Directory = `frontend/dist`
- [ ] Install Command = `cd frontend && npm install`
- [ ] Redeploy realizado
- [ ] Build completou com sucesso

---

*Guia criado em 27 de março de 2026*
