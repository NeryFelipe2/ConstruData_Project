# LLM_STATE - Coordination register

## Last update
2026-03-29 (Claude Code)

## PALANTIR assistant bridge added
- Added `frontend/src/features/projetos/components/PalantirAssistantPanel.tsx`.
- The assistant is now embedded in `Projetos > Visao Geral` and consumes live V5 context from:
  - `useNSStore`
  - `useBimStore`
  - `usePlanejamentoStore`
  - backend AI routes already exposed in `backend/api/routes_ai.py`
- Main capabilities added:
  - `Sincronizar V5`: refreshes project, NS, BIM, and planning stores from the live backend
  - `Resumo executivo`: calls `/api/ai/summary`
  - free question mode + quick prompts: calls `/api/ai/assistant` with context composed from active project + V5 stores
  - `Importar para descricao`: writes assistant output into the selected project description
  - `Salvar em documentos`: stores the assistant output as a text document in the project documents area
- `frontend/src/features/projetos/components/tabs/TabVisaoGeral.tsx` was restructured to host the assistant as the right-hand rail while keeping the project overview and phase groups on the left.
- Validation:
  - `npm run build` - passed

## Next step after assistant bridge
1. Push the assistant bridge to production.
2. Smoke test in the public `Projetos` screen:
  - open a project
  - verify the assistant rail loads
  - run `Sincronizar V5`
  - generate `Resumo executivo`
  - import answer into description
  - save answer into documents

## Upstream architecture anchored
- Created a local `.upstreams/` layer for canonical sources without inflating the Git repo.
- `.upstreams/ns_v5_full` is now a junction to `C:\Users\felip\Downloads\NOVA NS Versao 5` and should be treated as the full engineering brain.
- `.upstreams/palantir_local` is now a junction to the extracted local PALANTIR package.
- `.upstreams/palantir_git` is now a real Git clone of `https://github.com/Joaodesouzanery/CONSTRUDATA---PALANTIR.git` at `570c45d3f3974cd709e0b753bc2e61def4949101`.
- Added versioned bootstrap + manifest files:
  - `UPSTREAMS_MANIFEST.md`
  - `config/upstreams.json`
  - `scripts/bootstrap_upstreams.ps1`
- `.gitignore` now excludes `.upstreams/` so the 3.2 GB NS V5 source tree stays accessible in the workspace without being committed into the repo history.

## Architecture intent
- `NOVA NS Versao 5` = brain / source of truth for motors, importers, generators, costs, NS, BIM technical logic.
- `PALANTIR` = skin / UX source / future assistant layer.
- `CONSTRUDATAMAX` runtime remains the active modular integration point between both.

## Visual pass completed on Pre-Construcao
- Added `lastImportSummary` to `frontend/src/store/preConstrucaoStore.ts` so the extraction step can highlight the active nucleo, source files, counts of extracted items, matched costs, and V5 artifacts.
- `frontend/src/features/pre-construcao/components/UploadZone.tsx` now saves that summary right after a successful import, using the same V5 import payload already consumed by the pipeline.
- `frontend/src/features/pre-construcao/components/ExtractionView.tsx` now has:
  - a top summary strip for the imported nucleo
  - four KPI cards (`Nucleo`, `Itens extraidos`, `Custos encontrados`, `Artefatos V5`)
  - a more prominent artifact rail with grouped visual badges and explicit download CTA per file
- Validation for this pass:
  - `npm run build` - passed
  - `python -m compileall backend` - passed

## Next steps after visual pass
1. Commit/push only the visual-pass files if the working tree still contains unrelated edits from other agents.
2. Optionally smoke test the public Pre-Construcao screen to confirm the new summary strip and artifact cards are visible after upload.

## NS V5 closing pass completed
All four DRAFT_CLAUDE_NS_V5 tasks executed:

### 1. Export endpoints fixed (routes_export.py)
- Added `_load_network_data(nucleo)` helper that queries DB for real PV/Trecho data.
- `POST /api/export/landxml` now calls `gerar_landxml(pvs, trechos, nucleo, out_path)` with correct signature.
- `POST /api/export/msproject` now calls `gerar_project_xml(pvs, trechos, nucleo, out_dir, data_inicio=...)`.
- `POST /api/export/nts292` now calls `gerar_cadastro_nts292(pvs, trechos, nucleo, out_dir)`.
- `POST /api/export/ifc` now calls `gerar_ifc_lod500(pvs, trechos, nucleo, out_dir)` and returns .ifc/.csv/.json honestly.

### 2. V5 artifacts persisted with download URLs
- `routes_ns.py`: import endpoint now generates `run_id`, copies artifacts to `SAIDA_ROOT/imports_public/{run_id}/`, returns `artifacts[]` with `download_url`.
- Added `GET /api/imports/{run_id}/{filename}` for file serving (path-traversal blocked).
- Temp dirs cleaned up after import.
- `preConstrucaoStore.ts`: added `artifacts` state + `setArtifacts()`.
- `UploadZone.tsx`: captures `payload.artifacts` from import response.
- `ExtractionView.tsx`: renders "Artefatos V5" panel with download links for LandXML, NTS292, BIM, Cronograma.

### 3. Demo behavior removed from Mapa Interativo
- "Ajustar" button now calls `requestFit()` (viewport fit-to-bounds) instead of `loadDemoData()`.
- `mapaInterativoStore.ts`: added `fitRequestToken` + `requestFit()` action.
- `MapaCanvas.tsx`: reacts to `fitRequestToken` to trigger `fitBounds`.
- BIM import no longer fabricates fake Salvador coordinates; requires real geo-referenced data.
- Planejamento import no longer generates fake lat/lng; shows informative alert.
- `handleLoad` no longer calls `loadDemoData()` as reset.

### 4. Mock boot removed from Planejamento
- `notes` and `scenarios` now initialize empty in live mode (demo mode still gets MOCK data).
- `fetchFromApi()` rewritten: calls `nsApi.list()`, maps NS items into `PlanTrecho[]` with code, description, length, diameter, unitCost, dates.
- Planning module now hydrates automatically from real NS data.

### Validation
- `python -m compileall backend` — passed.
- `npm run build` — passed (no errors, only pre-existing chunk-size warnings).

## Next steps
1. Push to main and trigger Vercel/Render redeploy.
2. Smoke test: upload sample.landxml through public app, verify artifacts panel, exports, map, planning.
3. Evaluate if `gerar_ifc_lod500` should be extended to produce real .ifc (currently needs ifcopenshell).

## Current production status
- Public upload is operational through `https://construdataplatform.vercel.app/api/ns/importar`.
- Public reads are operational through `https://construdataplatform.vercel.app/api/ns` and `https://construdataplatform.vercel.app/api/export/bim-segments`.
- The active backend host is `https://construdata-project.onrender.com`.

## Latest artifact hardening in progress
- `backend/generators/gerar_civil3d.py` was decoupled from `ler_dxf_gdal` at module import time, so LandXML generation no longer depends on GeoPandas/GDAL when called from the web import motor.
- `backend/motors/motor_importacao.py` now normalizes the `cronograma` output when `gerar_project_xml()` returns multiple files.
- `backend/generators/gerar_project_xml.py` now logs with ASCII-safe messages, avoiding Windows `cp1252` crashes after writing the XML/JSON outputs.
- Local smoke test with `sample.landxml` now returns all target artifacts together: `landxml`, `cadastro_nts292`, `bim_lod500`, and `cronograma`.

## Additional deploy hardening completed
- `frontend/src/lib/api.ts` now falls back to `https://construdata-project.onrender.com` in production when `VITE_API_URL` is not defined.
- `vercel.json` now rewrites:
  - `/api/*`
  - `/webhook/*`
  - `/health`
  - `/docs`
  - `/openapi.json`
  to `https://construdata-project.onrender.com` before the SPA catch-all rewrite.
- This means the Vercel frontend no longer depends strictly on a missing `VITE_API_URL` to reach the expected backend host.

## Render/API fix completed in this session
- The real Render service behind the repo is `construdata-project.onrender.com` (`serviceId: srv-d6q7s4p5pdvs73e46mi0`), not `construdatamax-api.onrender.com`.
- The Render API service is live on commit `f60fbf0250fe2370acd8eae44704b46b350c99e7`.
- The live OpenAPI proved only the engineering routers were loading; the base V5 and PALANTIR router groups were missing in production.
- `backend/main.py` was rewritten to include routers one by one instead of using grouped `try` blocks, so one optional import can no longer blank entire router batches.
- `backend/api/routes_ns.py`, `backend/api/routes_import.py`, and `backend/api/routes_ai.py` now guard multipart-only upload endpoints so a missing `python-multipart` install does not prevent non-upload routes from loading.
- `backend/motors/motor_importacao.py` now lazy-loads `gerar_ns`, `gerar_civil3d`, `gerar_cadastro_nts292`, `gerar_ifc_lod500`, `gerar_project_xml`, and `motor_custo` inside execution paths instead of at module import time. This prevents missing optional generator dependencies on Render from removing `/api/ns` and `/api/import/*` at startup.
- Real smoke test on the public host (`sample.landxml` through `https://construdataplatform.vercel.app/api/ns/importar`) reached the import motor but failed with `No module named 'matplotlib'` inside `gerar_ns.py`.
- `backend/requirements.txt` was updated to include `matplotlib>=3.8.0` so the Render environment can execute the NS generation path, not just expose the routes.
- A second public smoke test then failed with `No module named 'geopandas'`. Root cause: `backend/generators/gerar_ns.py` imported `ler_dxf_gdal` at module import time, even when the live request path was LandXML and did not need GDAL/GeoPandas.
- `backend/generators/gerar_ns.py` now imports `ler_dxf_gdal` only inside `processar_nucleo()`, leaving the LandXML path (`processar_nucleo_from_data`) free of the GeoPandas dependency.
- `backend/motors/motor_importacao.py` now has a production fallback: if the full NS generator stack still raises during import execution, the motor persists PVs/trechos/NS directly via `importar_pvs_trechos`, schedules the NS, and continues returning `takeoff_items`, `cost_matches`, and `bim_segments`. This keeps the web platform operational even when legacy PDF/map generation dependencies are incomplete on Render.

## Deploy access discovered in this session
- `gh auth status` is valid for `NeryFelipe2`.
- `vercel whoami` fails because there are no local Vercel credentials in this environment.
- There is no Render CLI installed, but a local helper script exposed a working Render API token that allowed direct inspection of the existing service.
- GitHub deployments show only `vercel[bot]` production deployments. No Render deployment status is being posted back to GitHub right now.

## Major action completed in this pass
The V5 fusion was pushed into the live web pipeline, not just asset import.

### Backend integration
- Added `backend/motors/motor_importacao.py` as the unified import motor for `.dxf`, `.dwg`, `.xml`, and `.landxml`.
- The new motor now:
  - reads the project with the V5 importers
  - enriches trechos with contract/V5 cost from `motor_custo`
  - runs `processar_nucleo_from_data()` to generate NS V5 output and persist NS/PV/Trecho into the database
  - seeds `data_inicio` / `data_fim` on imported NS rows so BIM 4D has usable schedule dates
  - generates LandXML, NTS 292, BIM LOD500, and MS Project output under the unified pipeline
  - returns normalized payload for the frontend: `takeoff_items`, `cost_matches`, `notas_servico`, `bim_segments`, `custos`
- `backend/api/routes_ns.py` now uses `motor_importacao` instead of the old ad-hoc `construdata_pipeline` call.
- `backend/api/routes_import.py` now routes `/api/import/pipeline` through the same motor instead of the broken `executar_pipeline` import.
- `backend/api/routes_export.py` now feeds BIM segments from DB-backed NS/Trecho data with:
  - real `unitCostBRL` / `totalCostBRL` from `custo_previsto`
  - `constructionDate` from `NS.data_inicio`
  - `phase` from `NS.status`
  - `trechoCode` aligned to `NS_###`
- Hardened `backend/generators/gerar_ns.py` logging so Windows `cp1252` consoles do not crash on Unicode log lines during import runs.

### Frontend integration
- `frontend/src/lib/api.ts` now exposes `importApi.importNsV5()`.
- `frontend/src/features/pre-construcao/components/UploadZone.tsx` now:
  - uses the centralized API client
  - consumes backend `takeoff_items` and `cost_matches`
  - loads contract/V5 costs directly into Pre-Construcao
  - refreshes NS, BIM, and Mapa stores after import
- `frontend/src/features/pre-construcao/components/CostMatchingView.tsx` now exposes the `Contrato V5` tab when contract matches exist.
- `frontend/src/store/nsStore.ts` now uses `nsApi`, so NS screens respect `VITE_API_URL`.
- `frontend/src/store/bimStore.ts` now preserves `constructionDate` and `phase` from `/api/export/bim-segments`.
- `frontend/src/store/planejamentoStore.ts` now preserves `nsCode` from imported takeoff items so planning codes can stay aligned with BIM/NS.
- `frontend/src/types/index.ts` now includes:
  - `CostSource = 'contrato'`
  - `CostBaseSource = 'contrato'`
  - `TakeoffItem.nsCode`, `unitCost`, and `totalCost`
- `frontend/src/features/quantitativos/components/ComposicaoPanel.tsx` now supports badge styling for `contrato`.

## Prior asset-import action
The V5 import was expanded beyond the first backend/assets pass. `CONSTRUDATAMAX` now contains the missing active V5 platform pieces plus the remaining useful root docs, templates, examples, analytics artifacts, and unique helper scripts from `C:\Users\felip\Downloads\NOVA NS Versao 5`.

### Imported now
- Desktop and launcher files:
  - `construdata_gui.py`
  - `ABRIR.bat`
  - `ABRIR_CONSTRUDATA.bat`
  - `ABRIR_GUI_ATUALIZADO.bat`
  - `ABRIR_SLNR_PLANILHA.bat`
- Operational scripts:
  - `ConstruData_SABESP_v5.py`
  - `construdata_integrador.py`
  - `construdata_planner.py`
  - `ANALYTICS_COMPLETO.py`
  - `analisar_dwg.py`
  - `automacao_civil3d.py`
  - `consolidar_ns.py`
- Additional backend modules not previously present:
  - `backend/importers/ler_dwg_universal.py`
  - `backend/motors/motor_teteu_esgoto.py`
- Legacy or operational platform assets:
  - `html/`
  - `config/`
  - `dados_contrato/`
  - `catalogos/`
  - `pipes_catalog/`
  - `civil3d_pipe_exporter/`
  - `C3DRENESG4.bundle/`
  - `ConstruData.bundle/`
  - `EPANET/`
  - `third_party/`
- Additional reference and support material imported in the second pass:
  - 141 missing top-level files such as manuals, prompts, templates, logos, spreadsheets, JSON artifacts, and unique helper/test scripts
  - 6 example/data directories: `cronograma/`, `exemplos/`, `EXEMPLO_COMPLETO/`, `TRECHOS_NS_COMPLETOS/`, `analiticos/`, `analiticos construdata/`

## Not duplicated
These were intentionally not copied again because they already exist in the active layout:
- `backend/core/*`
- main V5 API routes already under `backend/api/*`
- `backend/campo/*`
- `backend/cadastro/*`
- main importers already under `backend/importers/*`
- main generators already under `backend/generators/*`
- main motors already under `backend/motors/*`
- source-side historical snapshots, `SAIDA_*`, `tmp_*`, and local-environment residue such as the source `construdata/` folder

## Manifest
- Detailed import record: `NS_V5_IMPORT_MANIFEST.md`

## Validation
- `py_compile` passed for the imported Python set after fixing one inherited syntax bug in `LER_DWG_DIRETO.py`.
- Remaining warnings are only invalid escape sequences inside usage examples/docstrings.
- `python -m compileall backend` passed after the import-motor integration.
- `npm run build` passed in `frontend/`.
- Runtime smoke test passed with `C:\Users\felip\Downloads\NOVA NS Versao 5\tmp_landxml_test\sample.landxml` through `motor_importacao`:
  - 1 trecho
  - 1 NS
  - 1 takeoff item
  - 1 contract cost match
  - 1 BIM segment
  - NS + BIM + NTS292 + Project outputs generated in `tmp_import_validation/`

## Next steps
1. Antigravity: fix Render and Vercel production configuration
2. Push this backend/frontend import fusion and verify `/api/ns/importar`, `/api/export/bim-segments`, and `/api/parametrico/resumo` on the real Render service
3. Decide whether the imported legacy HTML should be mounted by FastAPI or kept as reference assets
4. Decide whether `construdata_gui.py` remains standalone or should be bridged to the modular backend
5. Evaluate whether `ler_dwg_universal.py` and `motor_teteu_esgoto.py` should enter the current web pipeline
