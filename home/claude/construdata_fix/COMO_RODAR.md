# ✅ Como rodar o ConstruData localmente

## Problema corrigido
O Vite dava 404 porque o `index.html` estava em `frontend/public/` em vez de ficar na **raiz** do frontend.

## Solução aplicada
- `index.html` movido para `frontend/` (raiz do projeto Vite)
- `vite.config.ts` corrigido com `root: '.'`

## Para rodar

```bash
cd frontend
npm install
npm run dev
```

Acesse: http://localhost:5175

## Estrutura correta

```
frontend/
├── index.html          ← AQUI (não em public/)
├── vite.config.ts
├── package.json
├── tsconfig.json
├── public/             ← arquivos estáticos (favicon, etc.)
│   └── vite.svg
└── src/
    ├── main.tsx
    └── App.tsx
```

## Se seu projeto já tinha código no src/
Basta copiar seus arquivos `.tsx` de volta para `src/` — só o `index.html` e o `vite.config.ts` precisavam ser corrigidos.
