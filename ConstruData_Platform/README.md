# ConstruData Platform

Sistema de Gestão de Engenharia Civil com lógica Civil 3D + Padrão SABESP.

## Stack

| Camada | Tecnologia | Observação |
|--------|-----------|------------|
| Frontend | HTML + Tailwind CSS + Vanilla JS | CDN apenas, sem build |
| Banco de Dados | Supabase (PostgreSQL) | Gratuito, 500MB |
| Hospedagem | Vercel (Static) | Deploy automático via GitHub |
| CAD/DXF | ezdxf (backend) / parseador JS nativo | Leitura de arquivos Civil 3D |
| Exportação | SheetJS (xlsx) via CDN | Excel com 10 abas |

## Estrutura de Pastas

```
ConstruData_Platform/
├── public/
│   └── index.html            ← App principal (tudo em 1 arquivo)
├── src/
│   ├── js/
│   │   ├── supabase-client.js  ← Conexão Supabase
│   │   ├── dxf.js              ← Parser DXF (Civil 3D logic)
│   │   ├── equipe.js           ← Dimensionamento de equipe SABESP
│   │   ├── planejamento.js     ← Cronograma + CPM
│   │   ├── hidraulica.js       ← Cálculos Manning/NBR 9649
│   │   └── sinapi.js           ← Tabela SINAPI SP 2025
│   └── css/
│       └── theme.css           ← Variáveis de tema (dark mode)
├── .env                        ← NÃO commitado (chaves reais)
├── .env.example                ← Template com nomes das variáveis
├── vercel.json                 ← Configuração Vercel
└── README.md                   ← Este arquivo
```

## Variáveis de Ambiente

### Local (`.env`)
```
SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Vercel (sem expor chaves)
- No painel Vercel → Settings → Environment Variables
- Adicionar `SUPABASE_URL` e `SUPABASE_ANON_KEY`
- A `anon key` do Supabase é segura para frontend (Row Level Security controla acesso)
- **Nunca** use a `service_role key` no frontend

## CDN Dependencies

```html
<!-- Tailwind CSS -->
<script src="https://cdn.tailwindcss.com"></script>

<!-- Supabase JS SDK -->
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>

<!-- SheetJS para exportação Excel -->
<script src="https://cdn.sheetjs.com/xlsx-latest/package/dist/xlsx.full.min.js"></script>

<!-- Chart.js para gráficos -->
<script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js"></script>

<!-- Lucide Icons -->
<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.min.js"></script>
```

## Módulos Planejados (10 Tasks)

- [x] **Task 1** — Arquitetura e estrutura de pastas
- [ ] **Task 2** — Schema do banco Supabase (tabelas: projetos, trechos, equipes, cronograma)
- [ ] **Task 3** — HTML base com Tailwind + navegação por abas
- [ ] **Task 4** — Parser DXF (leitura de arquivos Civil 3D)
- [ ] **Task 5** — Módulo Hidráulica (Manning + NBR 9649)
- [ ] **Task 6** — Módulo Quantitativos (volumes, escavação)
- [ ] **Task 7** — Dimensionamento de Equipe (padrão SABESP)
- [ ] **Task 8** — Cronograma CPM + integração SABESP
- [ ] **Task 9** — Exportação Excel (10 abas) + relatório PDF
- [ ] **Task 10** — Deploy Vercel + configuração Supabase produção

## Como Executar Hoje

### Opção A — Abrir diretamente no browser
```
Abrir public/index.html no Chrome/Edge
```

### Opção B — Backend local (cálculos pesados)
```bash
cd backend
python main.py   # Flask na porta 5001
```

### Opção C — Deploy Vercel (produção)
```bash
npm i -g vercel
vercel --prod
```

## Sobre o Projeto

ConstruData integra lógica de processamento de arquivos DXF/AutoCAD Civil 3D com:
- Cálculos hidráulicos (Manning, NBR 9649, ABNT)
- Dimensionamento de equipes padrão SABESP/SANEPAR
- Cronograma com dias úteis + CPM
- Cálculo de BDI (Acórdão TCU 2622/2013)
- Exportação para Excel (10 abas) e AutoLISP
- Tabela SINAPI SP 2025

Desenvolvido para engenharia de saneamento, obras de infraestrutura e gestão de projetos civis.
