# CLAUDE.md - CONSTRUDATAMAX

## Projeto

CONSTRUDATAMAX - plataforma unificada de gestao de obras.
Foco: gestao, planejamento, BIM, RDO e import DXF/DWG/LandXML.
Nao focar em: simulacao hidraulica, Manning e perdas.

## Entrada minima

Leia nesta ordem:

1. `CLAUDE.md`
2. `SOLICITACAO_CLAUDE.md`, se existir
3. somente os arquivos citados na solicitacao
4. `superlog_construdatamax.md` apenas quando faltar contexto operacional rapido

## Arquivos ancora

- Rotas/App: `frontend/src/App.tsx`
- Demo/live: `frontend/src/store/appModeStore.ts`
- Contratos API: `frontend/src/lib/api.ts`
- Backend entry: `backend/main.py`

## Regras

- Nao varrer o repo inteiro sem motivo.
- Comecar com no maximo 6 arquivos por tarefa.
- Se `SOLICITACAO_CLAUDE.md` existir, ela manda no escopo inicial.
- Nao abrir por padrao `frontend/src/data/`, `docs_historicos/` ou `.claude/worktrees/`.
- Checar primeiro demo mode, contrato de API e dependencia faltante.
- Fazer a menor mudanca viavel e validar so o caminho alterado.
- Usar docs de deploy do raiz apenas em tarefa de deploy.
- Responder curto: resultado, arquivos, validacao e risco.
