# TAREFAS PARA O CLAUDE CODE (REFINAMENTO DA ARQUITETURA CONSTRUDATAMAX)

Olá, Claude! O usuário iniciou uma reestruturação arquitetônica da plataforma **CONSTRUDATAMAX**. Parte do trabalho inicial (plano e limpeza de dados falsos) já foi executada. 

Para economizar os tokens do usuário, peço que você pegue daqui e refine implementando o seguinte:

## 1. Módulo "Pré-Construção" (Novo Motor de Importação)
- O usuário não quer mais que a aba de projetos lide com importação. A interface de importação (Upload de `.DWG`, `.DXF` e `.XML`) deve acontecer na aba **Pré-Construção**.
- **O que você deve fazer (Frontend):** 
  - Acesse e modifique `frontend/src/features/pre-construcao/components/UploadZone.tsx`.
  - Mude a action de Upload para apontar para o novo endpoint de importação que você vai criar no backend, em vez do comportamento "mockado" atual.
- **O que você deve fazer (Backend / Motores):**
  - O usuário solicitou que o nosso super motor de importação seja composto pelo motor do `ConstruData_Project` **junto com** as melhorias do `NOVA NS Versao 5`. Ambas as pastas estão em `C:\Users\felip\Downloads\`.
  - Seu trabalho é copiar/mesclar arquivos como `ler_dwg_universal.py`, `ler_dxf_gdal.py` e `gerar_ns.py` desses diretórios para `C:\Users\felip\Downloads\CONSTRUDATAMAX\backend\importers\` (ou `/motors`).
  - Crie uma rota (ex: `/api/ns/importar`) em `backend/api/routes_ns.py` para receber esse upload e repassar para as funções unificadas em Python.

## 2. Inserção do WhatsApp do Encarregado (Módulo RDO)
- O usuário perguntou onde configurar o número do encarregado para que o bot converse com ele pelo WhatsApp sobre as Notas de Serviço e RDO daquele projeto/núcleo.
- **O que você deve fazer:**
  - O backend já tem um modelo `WhatsAppSession` que correlaciona `telefone` => `nucleo` / `projeto`. A estrutura está em `backend/core/models.py`.
  - **Crie a UI no Frontend:** Projete e crie um Modal ou uma nova pequena aba em `frontend/src/features/rdo/components/` (ex: `RdoSettingsModal.tsx`) ou no cabeçalho do RDO. Esse modal deve permitir ao usuário digitar o DDD + WhatsApp de quem é o encarregado de determinado "Núcleo".
  - Ajuste a API (`backend/api/routes_rdo.py` ou `routes_campo.py`) para consumir salvar/atualizar o número quando o painel for salvo.

## Conclusão:
- Não tente re-explicar a arquitetura, simplesmente execute os três passos acima.
- O arquivo `mockProjetos.ts` já foi limpo, então não se preocupe com a remoção das demonstrações (esse passo já está feito). Apenas certifique-se de que a plataforma não quebre quando a lista de projetos estiver vazia.
