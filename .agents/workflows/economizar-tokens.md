---
description: Guia Antigravity para economizar tokens neste projeto.
---

// turbo-all
1. Leia o `superlog_construdatamax.md` e o `CLAUDE.md` (apenas as primeiras 50 linhas se possível).
2. Identifique o módulo afetado (ex: `frontend/src/features/rdo`).
3. Nunca execute `list_dir` recursivo na raiz.
4. Se o erro for de API, verifique `frontend/src/store/appModeStore.ts` para ver se o Demo Mode está ativo.
5. Se for backend, verifique `backend/main.py` e o arquivo da rota específica em `backend/api/`.
6. Envie respostas que contenham apenas o código modificado ou o comando de correção.
