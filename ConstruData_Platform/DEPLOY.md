# Guia de Deploy — ConstruData Platform

> Stack: HTML estático + Tailwind CDN · Supabase (PostgreSQL) · Vercel (hosting gratuito)

---

## Pré-requisitos

| Ferramenta | Onde obter | Gratuito? |
|------------|-----------|-----------|
| Conta GitHub | github.com | ✅ |
| Conta Supabase | supabase.com | ✅ (500 MB, 50k MAU) |
| Conta Vercel | vercel.com | ✅ (100 GB bandwidth/mês) |
| Git instalado | git-scm.com | ✅ |

---

## Passo 1 — Configurar Supabase

### 1.1 Criar projeto
1. Acesse [supabase.com](https://supabase.com) → **New project**
2. Nome: `construdata-platform` · Senha forte · Região: `South America (São Paulo)`
3. Aguarde ~2 min até o banco estar pronto

### 1.2 Executar os scripts SQL (nesta ordem)
1. No painel Supabase → **SQL Editor** → **New query**
2. Execute cada arquivo em sequência:

```
sql/02_core.sql        ← profiles + projects + triggers
sql/03_engineering.sql ← files + relationships + tasks + team
sql/04_security.sql    ← RLS + políticas
```

3. Verifique: **Table Editor** deve mostrar 6 tabelas criadas

### 1.3 Obter as chaves de API
1. Supabase → **Settings** → **API**
2. Copie:
   - **Project URL**: `https://xxxxx.supabase.co`
   - **anon / public key**: `eyJhbGci...`
3. Guarde para os próximos passos

---

## Passo 2 — Subir para o GitHub

```bash
# Na pasta ConstruData_Platform/
cd c:\Users\felip\Downloads\ConstruData_Project\ConstruData_Platform

# Inicializar repositório (se ainda não tiver)
git init
git branch -M main

# Criar .gitignore
echo ".env" >> .gitignore
echo "node_modules/" >> .gitignore

# Adicionar todos os arquivos
git add public/ sql/ .env.example vercel.json README.md DEPLOY.md

# Commit inicial
git commit -m "feat: ConstruData Platform v1.0 - deploy ready"

# Criar repositório no GitHub (via gh CLI ou interface web)
# Se usar gh CLI:
gh repo create construdata-platform --public --push --source=.

# Ou criar manualmente no github.com e:
git remote add origin https://github.com/SEU_USUARIO/construdata-platform.git
git push -u origin main
```

> **Atenção:** nunca faça `git add .env` — o arquivo `.env` contém chaves sensíveis.

---

## Passo 3 — Deploy na Vercel

### 3.1 Importar projeto
1. Acesse [vercel.com](https://vercel.com) → **Add New** → **Project**
2. Conecte sua conta GitHub e selecione o repositório `construdata-platform`
3. Na tela de configuração:
   - **Framework Preset**: `Other`
   - **Root Directory**: `./` (raiz)
   - **Build Command**: *(deixe vazio — HTML estático)*
   - **Output Directory**: `public`

### 3.2 Configurar Environment Variables
1. Na mesma tela de configuração → **Environment Variables**
2. Adicione as duas variáveis (para todos os ambientes: Production, Preview, Development):

| Nome | Valor |
|------|-------|
| `SUPABASE_URL` | `https://xxxxx.supabase.co` |
| `SUPABASE_ANON_KEY` | `eyJhbGci...` |

3. Clique **Deploy** e aguarde ~30 segundos

### 3.3 Usar as variáveis no frontend HTML

Como o frontend é HTML estático (sem build step), as env vars da Vercel
**não são injetadas automaticamente** no HTML. Use uma das opções:

**Opção A — Hardcode no HTML** *(mais simples, para projetos privados)*
```html
<!-- Em public/index.html, substitua os placeholders: -->
const SUPABASE_URL = "https://xxxxx.supabase.co";
const SUPABASE_KEY = "eyJhbGci...";
```

**Opção B — Vercel Edge Function** *(para não expor as chaves no código)*
```js
// api/config.js (Vercel Serverless Function)
export default function handler(req, res) {
  res.json({
    url: process.env.SUPABASE_URL,
    key: process.env.SUPABASE_ANON_KEY
  });
}
```
```js
// No index.html, no init:
const cfg = await fetch("/api/config").then(r => r.json());
sbClient = supabase.createClient(cfg.url, cfg.key);
```

> A `anon key` é segura para o frontend quando o RLS está ativo (Task 4).
> A Vercel Edge Function é recomendada para times ou repositórios públicos.

---

## Passo 4 — Validar o Deploy

```
✅ Checklist pós-deploy:
□ Acessar a URL da Vercel (ex: construdata-platform.vercel.app)
□ Dashboard carrega com gráficos e dados SABESP
□ Botão "Testar DB" exibe: "✓ Supabase OK"
□ Criar um projeto via modal → aparece na tabela
□ "Importar Estrutura SABESP" cria pastas e tarefas
□ Exportar Excel → arquivo .xlsx baixado com sucesso
□ Testar em mobile (layout responsivo sidebar + conteúdo)
```

---

## Dicas de Otimização — Plano Gratuito

### Vercel Free
| Limite | Valor | Otimização |
|--------|-------|-----------|
| Bandwidth | 100 GB/mês | CDNs já usadas (Tailwind, Chart.js) = sem tráfego seu |
| Serverless executions | 100k/mês | Minimize chamadas à API Vercel |
| Build time | 6.000 min/mês | Build instantâneo (HTML estático) = quase zero |
| Custom domains | 1 | Use o domínio `.vercel.app` gratuito |

### Supabase Free
| Limite | Valor | Otimização |
|--------|-------|-----------|
| Banco | 500 MB | Imagens/arquivos grandes → Supabase Storage separado |
| Rows | Ilimitadas* | Use índices (já incluídos no schema) |
| MAU | 50.000 | Mais que suficiente para equipes internas |
| Pausa automática | 7 dias sem uso | Chame `testConnection()` 1x/semana OU ative "No pause" em Settings |

### Performance no HTML estático
```html
<!-- Adicione defer em scripts pesados para carregar mais rápido: -->
<script src="https://cdn.jsdelivr.net/npm/chart.js@4/..." defer></script>
<script src="https://cdn.sheetjs.com/..." defer></script>

<!-- Prefetch do Supabase para conexão mais rápida: -->
<link rel="preconnect" href="https://SEU_PROJECT_ID.supabase.co">
```

### Prevenir pausa automática do Supabase
```js
// No init do app, faz um ping leve:
setInterval(() => {
  if (sbClient) sbClient.from("projects").select("id").limit(1);
}, 1000 * 60 * 30); // a cada 30 minutos
```

---

## Estrutura Final do Repositório

```
construdata-platform/
├── public/
│   └── index.html          ← App completo (Tasks 5-9)
├── sql/
│   ├── 02_core.sql         ← profiles + projects
│   ├── 03_engineering.sql  ← files + tasks + teams
│   └── 04_security.sql     ← RLS
├── .env                    ← NÃO commitar (gitignore)
├── .env.example            ← Template (sim, commitar)
├── .gitignore
├── vercel.json             ← Config de deploy
├── README.md
└── DEPLOY.md               ← Este arquivo
```

---

## Suporte e Referências

- [Supabase Docs](https://supabase.com/docs)
- [Vercel Docs — Static Sites](https://vercel.com/docs/frameworks/static)
- [Chart.js Docs](https://www.chartjs.org/docs/latest/)
- [SheetJS Docs](https://docs.sheetjs.com/)

---

*ConstruData Platform · Engenharia Civil + SABESP · 2026*
