# 🚀 Deploy Automático com Render MCP Server

**Data:** 2026-03-29 17:15
**Status:** Solução identificada

---

## ✅ O Que É Render MCP Server

Servidor MCP oficial do Render que permite:
- `list_services` - Listar todos os serviços
- `get_service` - Detalhes de um serviço
- `create_web_service` - **Criar novo serviço web (DEPLOY)**
- `list_deploys` - Histórico de deploys
- `list_logs` - Logs em tempo real
- `update_environment_variables` - Variáveis de ambiente

---

## 🔧 COMO USAR PARA CORRIGIR O DEPLOY

### Pré-requisitos

1. **Render API Key**
   - Acessar: https://app.render.com/u/settings#api-keys
   - Criar nova API Key
   - Copiar e guardar

2. **Configurar MCP Server**
   - Adicionar ao projeto Qwen/Claude
   - Configurar com API Key

---

## 📋 PLANO DE AÇÃO

### Passo 1: Listar Serviços Existentes
```
Comando MCP: list_services
Objetivo: Identificar serviços 'construdata*', 'telegram', 'bot', 'webhook'
```

### Passo 2: Verificar Serviço Atual
```
Comando MCP: get_service {serviceId: "construdata-api"}
Objetivo: Confirmar se é o bot Telegram
```

### Passo 3: Criar Novo Serviço Correto
```
Comando MCP: create_web_service
Parâmetros:
  - name: construdatamax-api-v2
  - repo: https://github.com/NeryFelipe2/ConstruData_Project
  - branch: main
  - rootDir: (vazio)
  - buildCommand: pip install -r backend/requirements.txt
  - startCommand: cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT
  - plan: starter
  - region: oregon
  - autoDeploy: true
  - envVars:
    - PYTHON_VERSION: "3.11"
    - DATABASE_URL: (do banco existente)
    - GEMINI_API_KEY: (do Secrets)
    - UPLOAD_DIR: /tmp/uploads
```

### Passo 4: Aguardar Deploy
```
Comando MCP: list_deploys {serviceId: "novo-service-id"}
Status: building → deploying → live
```

### Passo 5: Validar Endpoints
```bash
curl https://construdatamax-api-v2.onrender.com/health
# Esperado: {"ok": true}

curl https://construdatamax-api-v2.onrender.com/docs
# Esperado: Swagger UI
```

### Passo 6: Atualizar Vercel
```
VITE_API_URL = https://construdatamax-api-v2.onrender.com
```

### Passo 7: (Opcional) Deletar Serviço Antigo
```
Identificar serviço antigo do bot Telegram
Avaliar se pode ser deletado
```

---

## ⚡ VANTAGENS DO MCP SERVER

| Vantagem | Descrição |
|----------|-----------|
| **Automático** | Sem CLI manual, tudo via API |
| **Rápido** | Cria serviço em minutos |
| **Verificável** | Logs e status em tempo real |
| **Seguro** | Não compartilha API Key no código |

---

## 🔑 COMO OBTER RENDER API KEY

1. Acessar https://app.render.com/u/settings#api-keys
2. Click em "Create API Key"
3. Nome: `construdatamax-deploy`
4. Copiar key (formato: `rnd_...`)
5. **Nunca commitar no git!**

---

## 📝 PRÓXIMOS PASSOS

1. **Antigravity**: Obter Render API Key
2. **Configurar MCP Server** no projeto
3. **Executar plano** acima para criar novo serviço
4. **Validar** endpoints
5. **Atualizar** Vercel

---

*Este guia permite deploy automatizado sem intervenção manual no dashboard*
