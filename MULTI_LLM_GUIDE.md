# MULTI_LLM_GUIDE — Protocolo de Orquestração ConstruDataMax

Este documento rege a comunicação e divisão de trabalho entre as IAs participantes do projeto para maximizar a economia de tokens e precisão técnica.

## 👥 Papéis e Responsabilidades

| IA | Especialidade | Quando usar |
| :--- | :--- | :--- |
| **Qwen / Codex** | **Analistas de Contexto** | Para `grep` em massa, leitura detalhada de logs, entender arquitetura legado e resumir caminhos. |
| **Antigravity (Me)** | **Arquiteto de Deploy/Sistemas** | Para integração de back-end com front-end, automação de deploy (Render/Vercel) e orquestração de outras IAs. |
| **Claude Code** | **Executor de Lógica/UI** | Para criar componentes front-end, novos endpoints e correções de bugs em arquivos específicos. |

## 📐 Leis de Ouro da Orquestração

1. **Memória de Handoff**: Sempre verifique o arquivo `LLM_STATE.md` antes de começar qualquer sessão.
2. **Não Repita Leitura**: Se a IA anterior já resumiu o conteúdo de um arquivo de 500+ linhas, NÃO releia o arquivo inteiro. Use o resumo.
3. **Drafting (Rascunho)**: IAs de Análise (Qwen) devem propor *pseudo-código* ou *planos de edição*. IAs de Execução (Antigravity/Claude) transformam isso em código real.
4. **Token Management**: Nunca peça um `ls -R` (recursivo) no root se você já sabe em qual diretório o problema está.

## 🔄 Fluxo de Trabalho Padrão

1.  **Analista (Qwen)** descobre a causa do erro e indica os arquivos.
2.  **Orquestrador (Antigravity/User)** define o plano de ação.
3.  **Executor (Claude Code)** faz as alterações pontuais.
4.  **Orquestrador (Antigravity)** valida e realiza o deploy.

---
*Manual de Operação v1.0 — Criado pelo Antigravity.*
