# ConstruData Project — Contexto para Qwen Code

## Visão Geral do Projeto

**ConstruData** é um sistema completo de engenharia sanitária para projetos de esgotamento sanitário, desenvolvido em Python (Flask) + React/TypeScript (Vite). O sistema integra cálculos hidráulicos, quantitativos, orçamento, cronograma e exportação de dados para obras de saneamento.

**Autor:** NeryFelipe · 2026

## Estrutura do Projeto

```
ConstruData_Project/
├── backend/                    # API Flask (porta 5001)
│   ├── main.py                 # Entry point do backend
│   ├── construdata_backend.py  # Backend completo (1473 linhas)
│   ├── cronograma_cpm.py       # Cálculo CPM para cronograma
│   ├── requirements.txt        # Flask, pandas, openpyxl
│   ├── data/
│   │   ├── uploads/            # Arquivos enviados (DXF/CSV/XLSX)
│   │   └── output/             # Arquivos gerados
│   ├── routers/                # Rotas da API
│   ├── engines/                # Motores de cálculo
│   └── logs/                   # Logs do sistema
│
├── frontend/                   # React + Vite (porta 5175)
│   ├── index.html              # Na raiz (fix do 404)
│   ├── vite.config.ts          # Proxy /api → localhost:5001
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── App.tsx             # UI completa
│   │   ├── api.ts              # Camada de comunicação com backend
│   │   ├── api-legacy.ts       # API legada
│   │   └── main.tsx            # Entry point React
│   └── public/                 # Arquivos estáticos
│
├── API/                        # Backend alternativo/legado
│   └── construdata_backend.py  # Backend v15
│
├── scripts/                    # Scripts AutoLISP e utilitários
│   ├── sistema_sabesp_v5.py    # Módulo SANEPAR
│   ├── *.lsp                   # Scripts AutoLISP (v4, v5)
│   └── importador_dwg_dxf_v5.py
│
├── hydronetwork/               # Módulo HydroNetwork (Notas de Serviço)
├── home/                       # Módulo Home
├── data/                       # Dados do projeto
│
├── ConstruData_v16_COMPLETO.html   # Sistema standalone (20k linhas)
├── ConstruData_v15_DEFINITIVO.html
├── ConstruData_v15_DEMO.xlsx
├── construdata_v16_modulo.js
├── layout_melhorado.css
├── tema_construplan.css
│
└── Arquivos de inicialização (.bat)
    ├── INICIAR_TUDO.bat        # Inicia backend + abre HTML
    ├── RODAR_CONSTRUDATA_V16.bat
    ├── ABRIR_CONSTRUDATA_COMPLETO.bat
    └── INSTALAR_NODE.bat, INSTALAR_PYTHON.bat
```

## Tecnologias Principais

### Backend
- **Python 3.x** com **Flask**
- **pandas** — Processamento de dados
- **openpyxl** — Geração de Excel (10 abas)
- **Porta padrão:** 5001

### Frontend
- **React 18.3** com **TypeScript**
- **Vite 4.5** — Build tool e dev server
- **Porta padrão:** 5175 (via Vite)
- Proxy configurado para `/api` → `http://localhost:5001`

### Standalone
- **ConstruData_v16_COMPLETO.html** — Versão single-file (20.766 linhas) com CSS/JS embutidos
- Inclui: HidroNetwork, RDO Hub, Ligações Prediais, cálculos NBR 9649

## Como Rodar o Projeto

### Opção 1 — Automático (Windows) — RECOMENDADO

```batch
# Duplo clique em:
INICIAR_TUDO.bat
# OU
RODAR_CONSTRUDATA_V16.bat
```

### Opção 2 — Manual

**Terminal 1 — Backend:**
```bash
cd backend
pip install -r requirements.txt
python main.py
# Rodando em http://localhost:5001
```

**Terminal 2 — Frontend (se usar React):**
```bash
cd frontend
npm install
npm run dev
# Rodando em http://localhost:5175
```

**Acesso:**
- Frontend React: http://localhost:5175
- HTML Standalone: Abrir `ConstruData_v16_COMPLETO.html` no navegador

## Endpoints da API

| Endpoint | Método | Descrição |
|----------|--------|-----------|
| `/api/upload` | POST | Upload DXF/CSV/XLSX |
| `/api/hidraulica` | POST | Manning + NBR 9649 (tensão trativa) |
| `/api/quantitativos` | POST | Volumes vala/berço/PV/reaterro |
| `/api/cronograma` | POST | Dias úteis + equipes (CPM) |
| `/api/bdi` | POST | BDI fórmula TCU Acórdão 2622/2013 |
| `/api/validar` | POST | Validações ABNT NBR 9649 |
| `/api/calcular_os` | POST | OS SANEPAR completa |
| `/api/gerar_excel` | POST | Excel 10 abas (download) |
| `/api/trechos` | GET/POST | CRUD trechos |
| `/api/sinapi` | GET | Tabela SINAPI SP 2025 |
| `/api/config` | GET/POST | Configuração da obra |
| `/api/logs` | GET | Logs em tempo real |
| `/api/exportar_lisp` | GET | Download AutoLISP v5 |
| `/api/exportar_gms` | GET | Download Global Mapper |
| `/api/exportar_csv` | POST | Exportar trechos como CSV |
| `/api/hello` | GET/POST | Health check |

## Funcionalidades Principais

### 1. Importação de Dados
- DXF (AutoCAD) — Parser PH_DATTUB/PH_DATIDN
- CSV — Planilhas de trechos
- XLSX — Excel SANEPAR

### 2. Cálculos Hidráulicos
- Fórmula de Manning
- Tensão trativa (NBR 9649)
- Velocidade crítica
- Diâmetros comerciais (75mm a 800mm)
- Materiais: PVC, PEAD, Concreto, Cerâmica

### 3. Quantitativos
- Volume de vala (m³)
- Volume de berço (m³)
- PV (Poço de Visita)
- Reaterro
- Cálculo por trecho

### 4. Orçamento
- BDI (Acórdão TCU 2622/2013)
- Tabela SINAPI SP 2025
- Composições SANEPAR

### 5. Cronograma
- Método CPM (Critical Path Method)
- Dias úteis
- Equipes de trabalho
- Sequenciamento de trechos

### 6. Exportação
- Excel (10 abas)
- CSV (ponto-e-vírgula)
- AutoLISP (v4, v5) — Integração AutoCAD/Civil 3D
- Global Mapper (.gms)
- GeoJSON

### 7. Módulos Integrados
- **HidroNetwork** — Notas de Serviço
- **RDO Hub** — Relatório Diário de Obra
- **Ligações Prediais (LPs)**
- **Construplan** — Layout brutalista (dark theme, verde neon)

## Convenções de Desenvolvimento

### Backend (Python)
- **Estilo:** snake_case para funções e variáveis
- **Docstrings:** Cada módulo tem docstring explicativa
- **Logging:** Função `log(msg, nivel)` global com thread-lock
- **CORS:** Implementado manualmente via `@app.after_request`
- **Tipo de retorno:** Type hints com `List`, `Dict`, `Any`, `Optional`

### Frontend (TypeScript/React)
- **Estilo:** camelCase para funções e variáveis
- **API layer:** Funções `get<T>()` e `post<T>()` genéricas
- **Componentes:** Functional components com hooks
- **Arquivos:** `.tsx` para componentes, `.ts` para utilitários

### Nomenclatura de Versões
- `v14`, `v15`, `v16` — Versões principais do ConstruData
- `COMPLETO` — Versão com todas as funcionalidades
- `DEFINITIVO` — Versão estabilizada
- Arquivos `.bak` — Backups automáticos

## Problemas Conhecidos e Fixes

### ✅ Fix do 404 (Vite)
**Problema:** `index.html` estava em `frontend/public/` causando 404.  
**Solução:** Movido para `frontend/` (raiz) + `vite.config.ts` com `root: '.'`

### ✅ CORS
**Solução:** Headers manuais no `@app.after_request` (sem flask-cors)

### ✅ Porta do Backend
**Padrão:** 5001 (configurado em `main.py` e `vite.config.ts`)

## Arquivos de Configuração

### `backend/requirements.txt`
```
Flask
pandas
openpyxl
```

### `frontend/package.json`
```json
{
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@types/react": "^18.3.1",
    "@vitejs/plugin-react": "^4.3.1",
    "typescript": "^5.5.3",
    "vite": "^4.5.14"
  }
}
```

### `frontend/vite.config.ts`
```typescript
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
});
```

## Temas e Estilos

### Tema Padrão (v16)
```css
--bg: #0f0f0f       /* Fundo principal */
--bg2: #141414      /* Fundo secundário */
--sf: #1a1a1a       /* Superfície */
--sf2: #1f1f1f      /* Superfície 2 */
--bd: #252525       /* Borda */
--tx: #eeeeee       /* Texto */
--blue: #1d6fce     /* Azul */
--cyan: #0891b2     /* Ciano */
--green: #059669    /* Verde */
--orange: #d97706   /* Laranja */
--red: #dc2626      /* Vermelho */
--acc: #6366f1      /* Acento */
--rdo: #e11d48      /* RDO Hub */
```

### Tema Construplan (Brutalista)
```css
--bg: #040608       /* Fundo escuro */
--accent: #00e87a   /* Verde neon */
--border: #182840   /* Borda azul */
Fontes: Space Mono, Sora
```

## Scripts de Inicialização (Windows)

| Arquivo | Função |
|---------|--------|
| `INICIAR_TUDO.bat` | Inicia backend + abre HTML |
| `RODAR_CONSTRUDATA_V16.bat` | Backend + navegador (recomendado) |
| `ABRIR_CONSTRUDATA_COMPLETO.bat` | Abre apenas o HTML |
| `INICIAR_V16.bat`, `INICIAR_V17.bat` | Versões específicas |
| `INSTALAR_NODE.bat` | Instala Node.js |
| `INSTALAR_PYTHON.bat` | Instala Python |
| `RUN_ALL_TESTS_V17.bat` | Roda testes |

## Referências Técnicas

- **NBR 9649** — Projeto de redes coletoras de esgoto sanitário
- **TCU Acórdão 2622/2013** — Fórmula BDI
- **SINAPI SP 2025** — Tabela de preços
- **SANEPAR** — Companhia de Saneamento do Paraná (OS, padrões)

## Dicas para Qwen Code

1. **Sempre verificar** `backend/main.py` e `frontend/vite.config.ts` para portas e proxy
2. **Backend completo** está em `backend/construdata_backend.py` (1473 linhas)
3. **Standalone** é `ConstruData_v16_COMPLETO.html` (20k linhas) — útil para testes rápidos
4. **Scripts AutoLISP** em `scripts/*.lsp` — integração com AutoCAD/Civil 3D
5. **Logs** são armazenados em `backend/logs/` e acessíveis via `/api/logs`
6. **Uploads** vão para `backend/data/uploads/`
7. **Outputs** (Excel, CSV) vão para `backend/data/output/`
