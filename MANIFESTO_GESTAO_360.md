# 🧭 CONSTRUDATAMAX: Manifesto de Implantação & Economia de Tokens

Este documento é a "fonte de verdade" técnica para a integração entre a **NOVA NS Versão 5** (V5) e a plataforma **CONSTRUDATAMAX** (Frontend Palantir + Backend FastAPI). Sua finalidade é evitar leituras redundantes e economizar tokens nas sessões com o Claude Code.

---

## 🏗️ 1. Arquitetura Geral

O ecossistema opera como uma plataforma de **Gestão 360** orientada a dados.

-   **Frontend (Palantir):** `CONSTRUDATAMAX/frontend` (React + Vite + Tailwind + Zustand).
-   **Backend:** `CONSTRUDATAMAX/backend` (FastAPI).
-   **Motores de Inteligência (Core V5):** `CONSTRUDATAMAX/backend/motors` e `backend/generators`.
-   **Origem Legada:** `C:\Users\felip\Downloads\NOVA NS Versao 5` (Biblioteca de cálculos de Engenharia e Gestão).

---

## ⚙️ 2. Motores Integrados (V5 -> ConstrudataMax)

Estes motores já foram migrados e estão operacionais no backend:

| Módulo | Engine (V5 Source) | Localização no ConstrudataMax | Status |
| :--- | :--- | :--- | :--- |
| **Analytics (IA)**| `construdata_analytics.py` | `backend/motors/construdata_analytics.py` | ✅ Ativo via `/api/ai/analytics` |
| **Medição/Curva S**| `gerar_medicao_curva_s.py` | `backend/generators/gerar_medicao_curva_s.py`| ✅ Ativo via `/api/cronograma/medicao`|
| **BIM/IFC** | `gerar_ifc_lod500.py` | `backend/generators/gerar_ifc_lod500.py` | ✅ Ativo via `/api/export/ifc` |
| **BIM Segments** | *(novo)* | `backend/api/routes_export.py` | ✅ **FIADO** via `GET /api/export/bim-segments` |
| **Lean/LPS** | `motor_lean_lps.py` | `backend/motors/motor_lean_lps.py` | ✅ **FIADO** via `/api/planning/lps` (retorna `activities` + `relatorio`) |
| **Status NS** | `motor_status_ns.py` | `backend/motors/motor_status_ns.py` | ✅ Ativo via `/api/planning/status-summary` |
| **GIS Center** | *(novo)* | `backend/api/routes_parametrico.py` | ✅ **FIADO** via `GET /api/gis/center` |
| **WhatsApp/RDO** | `whatsapp_receiver.py` | `backend/motors/whatsapp_receiver.py` | ✅ **FIADO** — chama `motor_status_ns` real + montado em `/api/whatsapp/simular` |

---

## 🗄️ 3. Estrutura de Dados & Persistência

-   **Persistência JSON:** `backend/SAIDA_HYDRONETWORK/` (Estado atual de PVs/Trechos).
-   **Base SQL:** SQLite para histórico de status e RDO.
-   **Fluxograma Operacional:** DXF -> Pipeline de Importação -> Extração de Topologia -> Processamento de Gestão -> Dashboard UI.

---

## 🎯 4. Regras de Otimização de Tokens (Claude Code)

Para economizar tokens, o Claude Code deve seguir estas diretrizes:

1.  **Confiar no Manifesto:** Antes de reler um motor Python complexo, consulte a tabela acima.
2.  **Referencial Geográfico:** Usar as coordenadas extraídas pelo motor V5 no mapa (Leaflet).
3.  **Front-Backend Bridge:** Toda chamada deve passar pelo `frontend/src/lib/api.ts`.
4.  **Não Redundar Cálculos:** Motores Manning/Taylor/ML em `backend/motors` são a fonte final de verdade técnica.

---

## 🔌 5. Fiação Final Concluída (2026-03-29)

Os 4 pontos de "fiação" entre a inteligência V5 e o frontend Palantir foram implementados:

### Ponto 1 — GIS Real (Mapa)
- **Backend:** `GET /api/gis/center` em `routes_parametrico.py` — lê PVs do SQLite, retorna centróide WGS84 (lat/lon reais) ou fallback X/Y local.
- **Frontend:** `projetosStore.fetchFromApi()` agora chama `gisApi.center()` e injeta lat/lng em projetos sem coordenadas.
- **Resultado:** Após import de DXF, as obras aparecem no mapa na posição geográfica real.

### Ponto 2 — Motor Lean/LPS (Fiação do Store)
- **Backend:** `GET /api/planning/lps` agora retorna `{ activities: [...NS reais...], relatorio: { lps.ppc, lean.takt_metros_dia } }`.
- **Frontend:** `lpsStore.fetchFromApi()` agora mapeia as atividades NS do banco → `LpsActivity[]` e atualiza `taktTotalDays` com o Takt real.
- **Resultado:** O painel LPS exibe atividades e PPC vindos diretamente do processamento V5.

### Ponto 3 — BIM LOD 500 (Viewer)
- **Backend:** `GET /api/export/bim-segments` em `routes_export.py` — lê Trechos + PVs do SQLite e retorna segmentos 3D como JSON.
- **Frontend:** `bimStore.fetchFromApi()` chama `exportApi.bimSegments()` e cria um `BimProject` com os segmentos reais.
- **Resultado:** Clicar em "Ver BIM" carrega o modelo 3D com a geometria real da rede importada.

### Ponto 4 — WhatsApp Closed-Loop
- **Backend:** `whatsapp_receiver.py` agora chama `carregar_status_ns` + `atualizar_campo_real` + `salvar_status_ns` no `_processar_mensagem()`. Expõe `APIRouter` montado em `main.py` em `/api/whatsapp/simular`.
- **Frontend:** `whatsappApi.simular(from, text)` adicionado ao `api.ts` para testes de campo.
- **Resultado:** Mensagem do técnico → motor V5 processa → status salvo no JSON → mapa atualiza na próxima chamada a `fetchFromApi`.

---

## 🛠️ 6. Próximos Passos

1. **Polling em tempo real**: Adicionar `useEffect` com `setInterval(30s)` em `Gestao360MapDashboard` chamando `projetosStore.fetchFromApi()` para o mapa mudar de cor sem F5.
2. **CRS do DXF**: Se o DXF não usa WGS84, adicionar transformação de coordenadas (`proj4`) no pipeline de importação.
3. **Gantt SVG dinâmico**: Conectar fases do projeto ao `cronogramaApi` para Gantt com datas reais.

---

**Última Atualização:** 2026-03-29
**Ambiente:** CONSTRUDATAMAX Ecosystem
**Fiação V5→Palantir:** 4/4 pontos completos
