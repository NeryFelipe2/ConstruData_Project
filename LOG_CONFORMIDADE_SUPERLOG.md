# LOG DE CONFORMIDADE - SUPERLOG VS CODIGO

Data: 2026-03-28
Referencia auditada: `superlog_construdatamax.md`

## Parecer curto

Parcialmente de acordo.

O `superlog_construdatamax.md` atual esta, em geral, aderente ao estado real do codigo porque ele ja foi escrito como um retrato operacional minimo, e nao como material comercial. A divergencia principal nao esta na estrutura documentada, mas no fato de a plataforma ainda nao estar integralmente wired ao backend nem com deploy estavel em producao.

## Itens confirmados no codigo

- O frontend compila com `npm run build`.
- O backend sobe e responde `GET /health` em ambiente controlado.
- O `backend/main.py` inclui 10 routers.
- O app tem landing em `/` e shell em `/app/*`.
- Existem 20 modulos em `frontend/src/features`.
- Existem 22 stores em `frontend/src/store`.
- O modo demo nasce ligado por padrao em `frontend/src/store/appModeStore.ts`.
- Apenas `frontend/src/store/rdoStore.ts` importa `frontend/src/lib/api.ts`.
- `frontend/src/lib/api.ts` existe, mas ainda nao e o centro real da plataforma.
- `quantitativos` continua usando bases mock (`mockSinapi`, `mockSeinfra`).
- Varias rotas do backend retornam fallback ou placeholder quando motores/dependencias faltam.
- `backend/requirements.txt` declara `python-multipart`.

## O que nao esta conforme com a visao de plataforma integrada

- O backend publico no Render nao esta operacional no momento desta auditoria. O endpoint `https://construdatamax-api.onrender.com/health` responde `404` com `x-render-routing: no-server`.
- A criacao de RDO ainda nao esta conectada ao backend como fluxo principal. A tela usa `addRdo()` local em vez de `rdoApi.create(...)`.
- O contrato da API de assistente IA esta quebrado entre frontend e backend.
  Frontend envia `{ message }`.
  Backend espera `{ pergunta }`.
- O contrato de contratos tambem esta desalinhado.
  `contractsApi.list()` assume array.
  `routes_contracts.py` retorna objeto com `items`.
- O contrato de nucleos por contrato tambem esta desalinhado.
  `contractsApi.nucleos()` assume array.
  O backend retorna objeto com `contrato_id`, `nucleos` e `motor_disponivel`.
- O contrato de exportacao esta desalinhado.
  O frontend trata export como URL pronta.
  O backend expoe rotas `POST` que esperam payload.
- A plataforma continua majoritariamente orientada a store local e mock data fora do fluxo de RDO.
- A mensagem de fallback em `routes_ai.py` menciona `OPENAI_API_KEY`, mas o roteador multi-LLM implementado hoje esta centrado em Gemini, Groq, Mistral e Cohere; GPT/OpenAI nao esta realmente wired no backend atual.

## O que falta para dizer que a plataforma bate com a promessa operacional

- Ligar os modulos principais ao backend real, nao apenas a stores locais.
- Corrigir os contratos quebrados entre `frontend/src/lib/api.ts` e os routers FastAPI.
- Definir claramente quando o app esta em demo e quando esta em modo live.
- Tirar dependencias mock dos fluxos criticos de `pre-construcao`, `quantitativos` e partes do planejamento.
- Estabilizar o deploy do backend no Render.
- Revisar a camada de IA para alinhar o que o frontend envia com o que o backend realmente aceita.

## Evidencias verificadas nesta auditoria

- `frontend/src/App.tsx` confirma a estrutura `/` e `/app/*`.
- `frontend/src/store/appModeStore.ts` confirma demo mode default ON.
- `frontend/src/lib/api.ts` confirma os contratos hoje publicados pelo frontend.
- `backend/main.py` confirma os routers, `/` e `/health`.
- `backend/api/routes_rdo.py` confirma validacao de `payload.data`.
- `backend/api/routes_contracts.py` confirma retorno em objeto, nao array.
- `backend/api/routes_export.py` confirma exportacao por `POST` com payload.
- `backend/api/routes_ai.py` confirma uso de `pergunta` no assistente.
- `frontend/src/features/rdo/components/NovoRdoPanel.tsx` confirma uso de `addRdo()` local.
- `frontend/src/data/mockSinapi.ts` e `frontend/src/data/mockSeinfra.ts` continuam em uso por modulos operacionais.

## Conclusao

Se a pergunta for "o superlog minimo atual descreve o estado real do codigo?", a resposta e: sim, em grande parte.

Se a pergunta for "a plataforma ja entrega integralmente o que uma leitura otimista do markdown faria parecer?", a resposta e: nao.

O gap principal nao e de layout ou de organizacao de pastas. O gap principal e de integracao real, contrato de API e operacao em producao.

## Plano objetivo de correcao

### Prioridade 0 - Colocar o backend publico de pe

Objetivo:
- fazer `https://construdatamax-api.onrender.com/health` responder `200`

Acoes:
- sincronizar o servico do Render com o `render.yaml` atual da raiz
- confirmar `Build Command` e `Start Command` no painel do Render
- validar se o hostname publicado aponta para o servico correto
- testar `/health`, `/api/ns` e `/api/rdo`

Criterio de pronto:
- backend publico respondendo
- frontend conseguindo apontar para backend real via `VITE_API_URL`

### Prioridade 1 - Corrigir contratos API quebrados

Objetivo:
- eliminar os mismatches mais perigosos entre frontend e backend

Acoes:
- ajustar `aiApi.assistant()` para enviar `pergunta`
- ajustar `contractsApi.list()` para consumir `{ items }`
- ajustar `contractsApi.nucleos()` para consumir objeto com `nucleos`
- ajustar `exportApi` para trabalhar com `POST` real e payload
- revisar o contrato de `rdoApi.create()` com `routes_rdo.py`

Criterio de pronto:
- chamadas frontend/backend sem erro de shape
- tipagem alinhada com resposta real do FastAPI

### Prioridade 2 - Fazer o RDO usar backend de verdade

Objetivo:
- parar de salvar RDO apenas em store local

Acoes:
- trocar o fluxo de criacao em `NovoRdoPanel.tsx` para `createRdoViaApi`
- adaptar payload de `date` para `data`, se necessario
- manter fallback local apenas em demo mode
- validar listagem, criacao, fechamento e PDF do RDO

Criterio de pronto:
- criar um RDO no frontend gera registro no backend
- recarregar a pagina preserva os dados reais

### Prioridade 3 - Separar claramente demo mode de modo live

Objetivo:
- impedir que a plataforma pareca integrada quando ainda esta em mock

Acoes:
- exibir indicador visual de demo mode ativo
- bloquear certos fluxos live quando `isDemoMode` estiver ligado
- documentar no `superlog_construdatamax.md` quais modulos sao demo e quais sao live
- evitar que stores locais simulem integracao real sem aviso

Criterio de pronto:
- usuario sabe quando esta em demo
- testes de integracao nao ficam mascarados por mock

### Prioridade 4 - Reduzir dependencias mock nos modulos mais sensiveis

Objetivo:
- tirar os modulos operacionais do estado de "parece pronto"

Acoes:
- quantitativos: substituir `mockSinapi` e `mockSeinfra` por fonte real ou fallback explicitamente rotulado
- pre-construcao: distinguir pipeline real de pipeline mock
- planejamento: revisar quais tabs usam backend e quais ainda dependem de store/demo

Criterio de pronto:
- os modulos deixam claro quando usam dado real
- menos fluxo central dependente de `frontend/src/data`

### Prioridade 5 - Limpar a camada de IA

Objetivo:
- alinhar o que o app promete com o que a implementacao realmente suporta

Acoes:
- remover ou corrigir a mensagem que sugere `OPENAI_API_KEY` sem suporte real
- decidir oficialmente quais providers ficam ativos no projeto
- alinhar `routes_ai.py`, `motor_gemini.py` e `motor_llm.py`
- documentar env vars reais de IA no deploy

Criterio de pronto:
- mensagens de erro corretas
- frontend e backend falando do mesmo motor de IA

### Prioridade 6 - Estabilizacao tecnica minima

Objetivo:
- reduzir risco de regressao nas proximas correcoes

Acoes:
- criar smoke tests para `/health`, `/api/ns`, `/api/rdo`, `/api/contracts`
- adicionar um teste simples para o contrato do `api.ts`
- registrar checklist curto de validacao apos deploy

Criterio de pronto:
- qualquer quebra principal aparece antes do deploy final

## Ordem recomendada de execucao

1. Render e backend publico
2. Contratos de API
3. RDO real via backend
4. Demo mode versus live
5. Quantitativos, pre-construcao e planejamento
6. IA
7. Smoke tests

## Melhor sequencia para a proxima sessao

Se for atacar com menor risco e maior retorno, a proxima sessao deve fazer somente isto:

1. corrigir Render
2. alinhar `frontend/src/lib/api.ts` com `routes_ai.py`, `routes_contracts.py`, `routes_export.py` e `routes_rdo.py`
3. ligar criacao de RDO ao backend

Esse e o menor caminho para fazer a plataforma sair do estado "bonita em demo" para "minimamente integrada de verdade".
