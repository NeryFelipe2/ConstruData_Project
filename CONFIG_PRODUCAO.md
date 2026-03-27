# 🎯 CONFIGURAÇÕES DE PRODUÇÃO — CONSTRUDATAMAX

## 🔒 CORS (Cross-Origin Resource Sharing)

### Configuração Atual (Desenvolvimento)
O `backend/main.py` está configurado com CORS aberto (`allow_origins=["*"]`), o que é aceitável para desenvolvimento, mas **não é recomendado para produção**.

### Configuração Recomendada para Produção

Edite `backend/main.py`:

```python
# Substitua a configuração atual por:
PRODUTION_ORIGINS = [
    "https://construdataplatform.vercel.app",  # Frontend Vercel
    "https://construdatamax.vercel.app",        # Frontend Vercel (alternativo)
    "http://localhost:5173",                     # Desenvolvimento local
    "http://localhost:8787",                     # Backend local
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=PRODUCTION_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### Por que restringir CORS?

- ✅ Segurança: Apenas domínios autorizados podem acessar sua API
- ✅ Prevenção de ataques CSRF
- ✅ Controle de acesso à API
- ✅ Monitoramento de origens legítimas

---

## 🌍 VARIÁVEIS DE AMBIENTE EM PRODUÇÃO

### Render (Backend)

| Variável | Valor | Obrigatório? |
|----------|-------|--------------|
| `PYTHON_VERSION` | `3.11` | ✅ Sim |
| `DATABASE_URL` | URL do PostgreSQL | ✅ Sim (se usar PostgreSQL) |
| `UPLOAD_DIR` | `/tmp/uploads` | ✅ Sim |
| `GEMINI_API_KEY` | Sua chave API | ❌ Opcional |
| `ENV` | `production` | ❌ Recomendado |

### Vercel (Frontend)

| Variável | Valor | Obrigatório? |
|----------|-------|--------------|
| `VITE_API_URL` | `https://SEU-BACKEND.onrender.com` | ✅ Sim |
| `VITE_APP_ENV` | `production` | ❌ Opcional |

---

## 📊 OTIMIZAÇÕES DE PRODUÇÃO

### Frontend (Vercel)

O `vercel.json` já inclui:

```json
{
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}
```

**Benefícios:**
- Cache de assets por 1 ano
- Carregamento mais rápido
- Menos requisições ao servidor

### Backend (Render)

**Recomendações:**

1. **Use o plano Starter ($7/mês)** para:
   - Mais memória RAM
   - CPU mais rápida
   - Sem "cold starts" (o servidor não dorme)

2. **Configure Health Check:**
   - Path: `/health`
   - Intervalo: 30 segundos
   - Timeout: 5 segundos

3. **Enable Auto-Deploy:** ✅ (já configurado no `render.yaml`)

---

## 🔍 MONITORAMENTO

### Render Metrics

Acesse: Dashboard → Seu Serviço → Metrics

**Métricas importantes:**
- CPU Usage (< 80%)
- Memory Usage (< 80%)
- Request Count
- Response Time (< 500ms)

### Vercel Analytics

Acesse: Dashboard → Seu Projeto → Analytics

**Métricas importantes:**
- Page Views
- Unique Visitors
- Core Web Vitals
- Function Invocations

---

## 🚨 ALERTAS E LOGS

### Configurar Alertas (Render)

1. Dashboard → Settings → Notifications
2. Configure email para:
   - Deploy failures
   - Service crashes
   - High CPU/Memory usage

### Logs em Tempo Real

**Render:**
```
Dashboard → Web Service → Logs
```

**Vercel:**
```
Dashboard → Project → Functions → Logs
```

---

## 🔄 CI/CD (Integração e Deploy Contínuos)

### Fluxo Automático

```mermaid
graph LR
    A[Git Push] --> B[GitHub]
    B --> C[Vercel Detecta Mudança]
    B --> D[Render Detecta Mudança]
    C --> E[Build Frontend]
    D --> F[Build Backend]
    E --> G[Deploy Frontend]
    F --> H[Deploy Backend]
    G --> I[Produção Atualizada]
    H --> I
```

### Boas Práticas de Commit

```bash
# Use mensagens padronizadas
git commit -m "feat: adiciona medicao de RDO"
git commit -m "fix: corrige erro de CORS"
git commit -m "deploy: atualiza configuracao de producao"
git commit -m "docs: atualiza README"
```

### Branch Protection (GitHub)

Recomendado configurar:

1. Settings → Branches → Add branch protection rule
2. Branch name pattern: `main`
3. ✅ Require pull request reviews
4. ✅ Require status checks to pass

---

## 🛡️ SEGURANÇA EM PRODUÇÃO

### Checklist de Segurança

- [ ] HTTPS habilitado (automático Vercel/Render)
- [ ] CORS restrito a domínios autorizados
- [ ] API Keys em env vars (nunca no código)
- [ ] DATABASE_URL em env var
- [ ] Headers de segurança configurados
- [ ] Rate limiting implementado (se necessário)
- [ ] Logs de erro monitorados
- [ ] Backups de banco de dados configurados

### Rate Limiting (Opcional)

Se necessário, adicione no `backend/main.py`:

```python
from slowapi import SlowAPILimiter
from slowapi.util import get_remote_address

limiter = SlowAPILimiter()

@app.on_event("startup")
async def on_startup():
    await limiter.init()
    bootstrap_database(force_import=False)

app.state.limiter = limiter
```

---

## 📈 ESCALABILIDADE

### Quando Escalar?

**Sinais de que precisa escalar:**

- CPU > 80% consistentemente
- Memory > 80% consistentemente
- Response time > 1s
- Erros de timeout
- Usuários reclamando de lentidão

### Como Escalar

**Render:**

1. Upgrade de plano:
   - Free → Starter ($7/mês)
   - Starter → Standard ($20/mês)
   - Standard → Pro ($50+/mês)

2. Vertical scaling (mais recursos)
3. Horizontal scaling (múltiplas instâncias) - planos superiores

**Vercel:**

- Escala automática (serverless)
- Planos: Hobby → Pro → Enterprise

---

## 🧪 TESTES EM PRODUÇÃO

### Testes de Fumaça (Smoke Tests)

Execute após cada deploy:

```bash
# Backend
curl https://SEU-BACKEND.onrender.com/health
curl https://SEU-BACKEND.onrender.com/api/ns
curl https://SEU-BACKEND.onrender.com/api/dashboard

# Frontend (manual)
# 1. Acesse URL do frontend
# 2. Verifique se carrega
# 3. Teste navegação
# 4. Teste módulos principais
```

### Testes Automatizados (Futuro)

Configure GitHub Actions:

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Test Backend
        run: cd backend && pytest
      - name: Test Frontend
        run: cd frontend && npm test
```

---

## 📊 SLA (Service Level Agreement)

### Metas de Disponibilidade

| Plano | Disponibilidade | Downtime/mês |
|-------|----------------|--------------|
| **Vercel Free** | 99.9% | ~43 minutos |
| **Vercel Pro** | 99.99% | ~4 minutos |
| **Render Starter** | 99.9% | ~43 minutos |
| **Render Standard** | 99.95% | ~21 minutos |

### Monitoramento de SLA

Use ferramentas como:

- UptimeRobot (grátis): https://uptimerobot.com
- Pingdom (pago): https://www.pingdom.com
- StatusCake (grátis/pago): https://www.statuscake.com

---

## 🎯 CHECKLIST PRÉ-PRODUÇÃO

Antes de ir para produção:

- [ ] Testes locais passaram
- [ ] Build frontend OK
- [ ] Build backend OK
- [ ] CORS configurado
- [ ] Env vars configuradas
- [ ] Banco de dados migrado
- [ ] Health check funcionando
- [ ] Logs monitorados
- [ ] Backup configurado
- [ ] Equipe notificada

---

*Documento criado em 27 de março de 2026*
