# ConstruData v15 — Integração Frontend + Backend

## Estrutura

```
projeto_final/
├── INICIAR.bat              ← Clique aqui para iniciar tudo
├── backend/
│   ├── construdata_backend.py   ← Flask (porta 5001)
│   ├── requirements.txt
│   └── data/
│       ├── uploads/
│       └── output/
└── frontend/
    ├── index.html           ← Na raiz (fix do 404)
    ├── vite.config.ts       ← Proxy /api → localhost:5001
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── main.tsx
        ├── App.tsx          ← UI completa
        └── api.ts           ← Todos endpoints mapeados
```

## Como rodar

### Opção 1 — Automático (Windows)
```
Clique duas vezes em INICIAR.bat
```

### Opção 2 — Manual

**Terminal 1 — Backend:**
```bash
cd backend
pip install -r requirements.txt
python construdata_backend.py
# Rodando em http://localhost:5001
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm install
npm run dev
# Rodando em http://localhost:5175
```

Acesse: **http://localhost:5175**

## Endpoints disponíveis

| Endpoint | Método | Descrição |
|---|---|---|
| `/api/upload` | POST | Upload DXF/CSV/XLSX |
| `/api/hidraulica` | POST | Manning + NBR 9649 |
| `/api/quantitativos` | POST | Volumes vala/berço/PV |
| `/api/cronograma` | POST | Dias úteis + equipes |
| `/api/bdi` | POST | BDI fórmula TCU |
| `/api/validar` | POST | Validação ABNT |
| `/api/calcular_os` | POST | OS SANEPAR completa |
| `/api/gerar_excel` | POST | Excel 10 abas (download) |
| `/api/trechos` | GET/POST | CRUD trechos |
| `/api/sinapi` | GET | Tabela SINAPI SP 2025 |
| `/api/config` | GET/POST | Config da obra |
| `/api/logs` | GET | Logs em tempo real |
| `/api/exportar_lisp` | GET | Download AutoLISP v5 |
| `/api/exportar_gms` | GET | Download Global Mapper |

## Problema do 404 — Corrigido

O `index.html` foi movido de `frontend/public/` para `frontend/` (raiz).
O `vite.config.ts` foi corrigido com `root: '.'` e proxy para o backend.
