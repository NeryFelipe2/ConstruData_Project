# Upstreams Canonicos

Este workspace passa a operar com duas fontes canonicas externas ao runtime ativo:

- `NOVA NS Versao 5`: cerebro tecnico e biblioteca-fonte principal
- `PALANTIR`: roupa visual, referencia de frontend e futuro assistente de ingestao

## Modelo operacional

- Runtime ativo atual:
  - backend: `CONSTRUDATAMAX/backend`
  - frontend: `CONSTRUDATAMAX/frontend`
- Cerebro de referencia:
  - `.upstreams/ns_v5_full` -> junction para `C:\Users\felip\Downloads\NOVA NS Versao 5`
- Roupa / assistente de referencia:
  - `.upstreams/palantir_local` -> junction para `C:\Users\felip\Downloads\CONSTRUDATA---PALANTIR-main\CONSTRUDATA---PALANTIR-main`
  - `.upstreams/palantir_git` -> clone Git real de `https://github.com/Joaodesouzanery/CONSTRUDATA---PALANTIR.git`

## Regras de arquitetura

1. `NOVA NS Versao 5` e a fonte de verdade para logica, motores, importacao, geracao, custos, NS, BIM tecnico e regras de engenharia.
2. `PALANTIR` e a fonte de verdade para linguagem visual, UX, estrutura de dashboard e futuros recursos de assistente.
3. O runtime do `CONSTRUDATAMAX` continua sendo o repositorio modular atual.
4. Novas migracoes devem copiar/adaptar do `ns_v5_full` para `backend/` e `frontend/` sem degradar o deploy atual.
5. O `PALANTIR` deve consumir e apresentar dados do cerebro V5, nao substituir os motores do V5.

## Estado atual

- `backend/` ja contem boa parte do motor V5 integrada ao pipeline web.
- `frontend/` ja opera como frente Palantir evoluida.
- Os upstreams abaixo existem localmente no workspace, mas ficam fora do Git para evitar inflar o repositorio com ~3.2 GB de legado bruto.

## Upstreams locais

| Alias | Tipo | Origem | Observacao |
|---|---|---|---|
| `ns_v5_full` | junction | `C:\Users\felip\Downloads\NOVA NS Versao 5` | espelho completo do cerebro legado |
| `palantir_local` | junction | `C:\Users\felip\Downloads\CONSTRUDATA---PALANTIR-main\CONSTRUDATA---PALANTIR-main` | espelho do pacote local |
| `palantir_git` | git clone | `https://github.com/Joaodesouzanery/CONSTRUDATA---PALANTIR.git` | clone atualizado do upstream |

## Commit do PALANTIR clonado

- `570c45d3f3974cd709e0b753bc2e61def4949101`

## Proximo passo recomendado

1. Mapear quais modulos do `PALANTIR` devem virar "assistente" acoplado ao runtime atual.
2. Extrair as partes de interface/fluxo que agregam sem substituir o backend V5 ja operacional.
3. Continuar tratando `NOVA NS Versao 5` como cerebro absoluto para motores e regras tecnicas.
