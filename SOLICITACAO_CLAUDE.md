# SOLICITACAO_CLAUDE.md

Use este arquivo como ordem operacional da tarefa atual.
Nao varra o repositorio.
Trabalhe com escopo minimo.

## Objetivo

Corrigir os contratos quebrados entre frontend e backend e ligar o fluxo principal de criacao de RDO ao backend real.
Fazer a menor mudanca viavel para sair do estado de mock parcial sem mexer em layout nem em modulos fora do escopo.

## Resultado esperado

- `frontend/src/lib/api.ts` alinhado com os routers FastAPI reais
- criacao de RDO usando backend quando estiver em modo live
- demo mode preservado
- build do frontend passando

## Escopo inicial permitido

- `frontend/src/lib/api.ts`
- `frontend/src/store/rdoStore.ts`
- `frontend/src/features/rdo/components/NovoRdoPanel.tsx`
- `frontend/src/store/appModeStore.ts`
- `backend/api/routes_ai.py`
- `backend/api/routes_contracts.py`
- `backend/api/routes_export.py`
- `backend/api/routes_rdo.py`

## Fora de escopo inicial

- `docs_historicos/`
- `frontend/src/data/`
- modulos fora de `rdo`
- layout, estilos e componentes visuais nao relacionados
- deploy Render/Vercel
- banco, models e migrations

## Restricoes

- nao mexer em layout
- nao criar novos modulos
- nao alterar schema de banco
- manter mudanca minima
- nao fazer refatoracao ampla
- so abrir mais arquivos se houver bloqueio tecnico real

## O que corrigir

- `aiApi.assistant()` deve enviar `pergunta`, nao `message`
- `contractsApi.list()` deve refletir retorno com `items`
- `contractsApi.nucleos()` deve refletir retorno com `contrato_id`, `nucleos` e `motor_disponivel`
- `exportApi` deve refletir que o backend expoe rotas `POST` com payload
- fluxo principal de criacao em `NovoRdoPanel.tsx` deve usar backend no modo live
- adaptar payload de RDO para o backend esperar `data`
- manter fallback/local store apenas quando estiver em demo mode

## Validacao permitida

- `npm run build` em `frontend/`
- verificacao localizada de tipagem/contrato
- sem suite completa
- sem varredura ampla de outros modulos

## Criterio de pronto

- frontend compila
- contrato de API entre `api.ts` e routers alvo fica coerente
- criar RDO em modo live usa chamada real ao backend

## Formato da resposta final

Use no maximo 8 linhas com:
- resultado
- arquivos alterados
- validacao
- risco ou pendencia

## Regra de execucao

Se a tarefa estiver clara, execute sem plano longo.
Se houver bloqueio real, faca no maximo 1 pergunta curta.
