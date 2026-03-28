# 📚 ÍNDICE DE DOCUMENTAÇÃO — CONSTRUDATAMAX

**Atualizado em:** 27 de março de 2026  
**Projeto:** CONSTRUDATAMAX (SABESP 11481051)

---

## 🚀 DEPLOY (Comece por aqui!)

### 📖 Documentos Principais

| Documento | Descrição | Quando usar |
|-----------|-----------|-------------|
| **[RESUMO_DEPLOY.md](RESUMO_DEPLOY.md)** | ⭐ **COMECE AQUI** — Visão geral rápida (5 min leitura) | Primeiro acesso ao deploy |
| **[DEPLOY_GUIDE.md](DEPLOY_GUIDE.md)** | Guia completo e detalhado (20+ páginas) | Deploy passo a passo completo |
| **[CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md)** | ✅ Checklist imprimível para seguir durante deploy | Durante o deploy |
| **[FLUXOGRAMA_DEPLOY.md](FLUXOGRAMA_DEPLOY.md)** | 🗺️ Fluxogramas visuais do processo | Para entender o fluxo |

### 🛠️ Scripts e Ferramentas

| Arquivo | Descrição | Plataforma |
|---------|-----------|------------|
| **[deploy.bat](deploy.bat)** | Script de validação pré-deploy | Windows |
| **[deploy.sh](deploy.sh)** | Script de validação pré-deploy | Linux/Mac |
| **[scripts/README.md](scripts/README.md)** | Documentação dos scripts | Todos |

### ⚙️ Configuração

| Arquivo | Descrição |
|---------|-----------|
| **[.env.example](.env.example)** | Template de variáveis de ambiente |
| **[vercel.json](vercel.json)** | Configuração de deploy Vercel |
| **[render.yaml](render.yaml)** | Configuração de deploy Render |
| **[CONFIG_PRODUCAO.md](CONFIG_PRODUCAO.md)** | Configurações avançadas de produção |

---

## 📋 QUAL DOCUMENTO USAR?

### Cenário: "Vou fazer meu primeiro deploy"

1. **Leia:** [RESUMO_DEPLOY.md](RESUMO_DEPLOY.md) (5 min)
2. **Imprima:** [CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md)
3. **Execute:** `deploy.bat` (validação local)
4. **Siga:** [DEPLOY_GUIDE.md](DEPLOY_GUIDE.md) passo a passo
5. **Consulte:** [FLUXOGRAMA_DEPLOY.md](FLUXOGRAMA_DEPLOY.md) se tiver dúvidas

### Cenário: "Já tenho experiência, só quero lembrar os passos"

1. **Use:** [CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md)
2. **Consulte:** [RESUMO_DEPLOY.md](RESUMO_DEPLOY.md)

### Cenário: "Tive um erro no deploy"

1. **Veja:** [DEPLOY_GUIDE.md](DEPLOY_GUIDE.md) → Seção "Troubleshooting"
2. **Consulte:** [CONFIG_PRODUCAO.md](CONFIG_PRODUCAO.md) → Seção "Problemas Comuns"

### Cenário: "Quero entender o fluxo completo"

1. **Leia:** [FLUXOGRAMA_DEPLOY.md](FLUXOGRAMA_DEPLOY.md)
2. **Estude:** [DEPLOY_GUIDE.md](DEPLOY_GUIDE.md)

### Cenário: "Deploy já está no ar, quero configurar produção"

1. **Leia:** [CONFIG_PRODUCAO.md](CONFIG_PRODUCAO.md)
2. **Configure:** Variáveis em [vercel.json](vercel.json) e [render.yaml](render.yaml)

---

## 📂 ESTRUTURA DE ARQUIVOS

```
CONSTRUDATAMAX/
│
├─ 📚 DOCUMENTAÇÃO DE DEPLOY
│  ├─ README_DEPLOY.md                 ← Você está aqui
│  ├─ RESUMO_DEPLOY.md                 ← Comece aqui!
│  ├─ DEPLOY_GUIDE.md                  ← Guia completo
│  ├─ CHECKLIST_DEPLOY.md              ← Checklist imprimível
│  ├─ FLUXOGRAMA_DEPLOY.md             ← Fluxo visual
│  └─ CONFIG_PRODUCAO.md               ← Config avançada
│
├─ 🛠️ SCRIPTS
│  ├─ deploy.bat                       ← Validação Windows
│  ├─ deploy.sh                        ← Validação Linux/Mac
│  └─ scripts/README.md                ← Docs dos scripts
│
├─ ⚙️ CONFIGURAÇÃO
│  ├─ .env.example                     ← Template env vars
│  ├─ vercel.json                      ← Config Vercel
│  └─ render.yaml                      ← Config Render
│
├─ 💻 CÓDIGO
│  ├─ backend/                         ← Backend FastAPI
│  │  ├─ main.py                       ← API principal
│  │  ├─ api/                          ← Routers
│  │  ├─ core/                         ← Models ORM
│  │  ├─ campo/                        ← RDO engine
│  │  └─ motors/                       ← Motors Python
│  │
│  └─ frontend/                        ← Frontend React
│     ├─ src/
│     │  ├─ features/                  ← 17 módulos PALANTIR
│     │  ├─ store/                     ← 21 Zustand stores
│     │  └─ lib/engines/               ← 8 engines TS
│     └─ package.json
│
└─ 📝 LOGS
   ├─ LOG_SESSAO_27MAR2026.md          ← Log de sessões
   └─ SUPERLOG_CONSTRUDATAMAX.md       ← Log geral
```

---

## 🎯 MAPA DE NAVEGAÇÃO RÁPIDA

### Por Tipo de Conteúdo

#### 📖 Guias e Tutoriais
- [RESUMO_DEPLOY.md](RESUMO_DEPLOY.md) — Visão geral
- [DEPLOY_GUIDE.md](DEPLOY_GUIDE.md) — Tutorial completo
- [FLUXOGRAMA_DEPLOY.md](FLUXOGRAMA_DEPLOY.md) — Fluxo visual

#### ✅ Checklists
- [CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md) — Checklist de deploy

#### ⚙️ Configuração
- [.env.example](.env.example) — Template de env vars
- [vercel.json](vercel.json) — Config Vercel
- [render.yaml](render.yaml) — Config Render
- [CONFIG_PRODUCAO.md](CONFIG_PRODUCAO.md) — Produção avançada

#### 🛠️ Scripts
- [deploy.bat](deploy.bat) — Windows
- [deploy.sh](deploy.sh) — Linux/Mac
- [scripts/README.md](scripts/README.md) — Documentação

#### 📝 Logs
- [LOG_SESSAO_27MAR2026.md](LOG_SESSAO_27MAR2026.md) — Sessões
- [SUPERLOG_CONSTRUDATAMAX.md](SUPERLOG_CONSTRUDATAMAX.md) — Log geral

---

## 📊 MATRIZ DE DOCUMENTOS

| Documento | Nível | Tipo | Páginas | Tempo Leitura |
|-----------|-------|------|---------|---------------|
| RESUMO_DEPLOY | ⭐ Iniciante | Resumo | 2 | 5 min |
| DEPLOY_GUIDE | ⭐⭐ Intermediário | Guia | 20+ | 30 min |
| CHECKLIST_DEPLOY | ⭐ Iniciante | Checklist | 3 | 2 min |
| FLUXOGRAMA_DEPLOY | ⭐⭐ Intermediário | Visual | 5 | 10 min |
| CONFIG_PRODUCAO | ⭐⭐⭐ Avançado | Técnico | 8 | 20 min |
| scripts/README | ⭐ Iniciante | Referência | 2 | 5 min |

---

## 🔗 LINKS EXTERNOS IMPORTANTES

### Plataformas de Deploy

| Plataforma | URL | Docs |
|------------|-----|------|
| **Vercel** | https://vercel.com/dashboard | https://vercel.com/docs |
| **Render** | https://dashboard.render.com | https://render.com/docs |

### Repositórios

| Repo | URL |
|------|-----|
| **CONSTRUDATAMAX (Principal)** | https://github.com/NeryFelipe2/ConstruData_Project |
| **Backup (Antigo)** | https://github.com/NeryFelipe2/ConstruData_Project_BACKUP |

### Ferramentas

| Ferramenta | URL |
|------------|-----|
| **FastAPI Docs** | https://fastapi.tiangolo.com |
| **React Docs** | https://react.dev |
| **Vite Docs** | https://vitejs.dev |

---

## 📞 CONTATOS E SUPORTE

### Projeto

- **Contrato:** SABESP 11481051 — SE LIGA NA REDE
- **Local:** Santos/SP
- **Responsável:** Felipe Nery — DGS/FCN

### Documentação

- **Criado em:** 27 de março de 2026
- **Última atualização:** 27 de março de 2026
- **Manutenção:** Equipe CONSTRUDATAMAX

---

## 🎯 PERGUNTAS FREQUENTES

### "Por onde começo?"

→ **[RESUMO_DEPLOY.md](RESUMO_DEPLOY.md)**

### "Quero um checklist para imprimir"

→ **[CHECKLIST_DEPLOY.md](CHECKLIST_DEPLOY.md)**

### "Preciso entender o fluxo completo"

→ **[FLUXOGRAMA_DEPLOY.md](FLUXOGRAMA_DEPLOY.md)**

### "Tive um erro, e agora?"

→ **[DEPLOY_GUIDE.md](DEPLOY_GUIDE.md)** → Seção "Troubleshooting"

### "Como configuro produção?"

→ **[CONFIG_PRODUCAO.md](CONFIG_PRODUCAO.md)**

### "Onde vejo as env vars?"

→ **[.env.example](.env.example)** e **[DEPLOY_GUIDE.md](DEPLOY_GUIDE.md)**

---

## 📈 ROADMAP DE LEITURA

### Para Iniciantes (Primeiro Deploy)

```
1. RESUMO_DEPLOY.md          (5 min)
2. CHECKLIST_DEPLOY.md       (2 min)
3. deploy.bat                (2 min)
4. DEPLOY_GUIDE.md           (30 min, seguindo passos)
5. FLUXOGRAMA_DEPLOY.md      (10 min, se necessário)
```

**Tempo total:** ~50 min

### Para Experientes (Deploy Rápido)

```
1. CHECKLIST_DEPLOY.md       (2 min)
2. deploy.bat                (2 min)
3. DEPLOY_GUIDE.md           (15 min, apenas passos)
```

**Tempo total:** ~20 min

### Para Configuração de Produção

```
1. CONFIG_PRODUCAO.md        (20 min)
2. vercel.json               (5 min)
3. render.yaml               (5 min)
```

**Tempo total:** ~30 min

---

## ✅ CHECKLIST DE DOCUMENTAÇÃO

Antes de iniciar o deploy, verifique se leu:

- [ ] RESUMO_DEPLOY.md
- [ ] CHECKLIST_DEPLOY.md
- [ ] Seção relevante do DEPLOY_GUIDE.md
- [ ] .env.example (para entender env vars)

Durante o deploy:

- [ ] CHECKLIST_DEPLOY.md impresso e sendo preenchido
- [ ] DEPLOY_GUIDE.md aberto para consulta

Após o deploy:

- [ ] LOG_SESSAO_27MAR2026.md atualizado
- [ ] URLs anotadas
- [ ] Equipe notificada

---

**🎉 Boa sorte com seu deploy!**

*Se tiver dúvidas, consulte o documento relevante acima ou o DEPLOY_GUIDE.md completo.*

---

*Índice criado em 27 de março de 2026*
