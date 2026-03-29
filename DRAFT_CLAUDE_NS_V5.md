# Draft For Claude - NS V5 closing pass

## Goal
Finish the remaining gaps so the published web platform matches the usable NS V5 workflow beyond the already-working upload/import path.

## Execution order
1. Fix broken export endpoints
2. Persist and expose upload-generated V5 artifacts
3. Remove demo behavior from Mapa Interativo live flow
4. Remove mock boot from Planejamento and hydrate live data

---

## Task 1 - Fix export endpoints

### Files
- `backend/api/routes_export.py`
- `backend/generators/gerar_civil3d.py`
- `backend/generators/gerar_project_xml.py`
- `backend/generators/gerar_ifc_lod500.py`
- `backend/generators/gerar_cadastro_nts292.py`
- `backend/core/database.py`
- `backend/core/models.py`

### Problem
- `routes_export.py` is still calling generators with wrong signatures or empty data.
- Public validation on 2026-03-29:
  - `POST /api/export/landxml` -> `500 gerar_landxml() got an unexpected keyword argument 'ns_ids'`
  - `POST /api/export/msproject` -> `500 gerar_project_xml() got an unexpected keyword argument 'output_dir'`
  - `POST /api/export/ifc` -> `200 {"ok":false}`
  - `POST /api/export/nts292` -> `200 {"ok":false}`

### Required implementation
- In `backend/api/routes_export.py`, add one helper that loads persisted network data from DB for a given `nucleo`.
- Use `core.database.get_session()` plus `core.models.NS`, `PV`, and `Trecho`.
- Build:
  - `pvs: dict[str, dict]`
  - `trechos: list[dict]`
- Then call generators with their real signatures:
  - `gerar_landxml(pvs, trechos, nucleo, out_path)`
  - `gerar_project_xml(pvs, trechos, nucleo, out_dir, data_inicio=...)`
  - `gerar_ifc_lod500(pvs, trechos, nucleo, out_dir)`
  - `gerar_cadastro_nts292(pvs, trechos, nucleo, out_dir)`
- For `landxml`, create the output path yourself, call the generator, and return `FileResponse(out_path)`.
- For `msproject`, call the generator, take the first `.xml` path from the returned list, and return that file.
- For `ifc`, if the generator still only emits CSV/JSON, do not lie to the API. Either:
  - return the JSON/CSV package explicitly with a correct endpoint contract, or
  - extend the generator so it truly emits `.ifc` and returns that path.
- For `nts292`, return the generated `.dxf` path from real persisted data, not `{}` and `[]`.

### Validation
- Local:
  - `python -m compileall backend`
  - POST against local `/api/export/landxml`
  - POST against local `/api/export/msproject`
  - POST against local `/api/export/nts292`
- Public:
  - repeat the same calls through `https://construdataplatform.vercel.app`
- Acceptance:
  - `landxml` returns downloadable XML
  - `msproject` returns downloadable XML
  - `nts292` returns downloadable DXF
  - `ifc` either returns a real IFC or the endpoint contract is renamed/fixed so it no longer advertises nonexistent IFC output

---

## Task 2 - Persist and expose upload-generated V5 artifacts

### Files
- `backend/api/routes_ns.py`
- `backend/motors/motor_importacao.py`
- `frontend/src/store/preConstrucaoStore.ts`
- `frontend/src/features/pre-construcao/components/UploadZone.tsx`
- `frontend/src/features/pre-construcao/components/ExtractionView.tsx`
- `frontend/src/lib/api.ts`

### Problem
- The upload route returns container-local paths like `/tmp/...`.
- `UploadZone.tsx` only consumes `takeoff_items` and `cost_matches`.
- `preConstrucaoStore.ts` has no field for artifact metadata or download links.

### Required implementation
- In `backend/api/routes_ns.py`:
  - stop returning raw temp filesystem paths to the browser.
  - persist import outputs under a stable app path, for example:
    - `SAIDA_ROOT / "imports_public" / <run_id> / ...`
  - create `run_id` per upload.
  - after `importar_arquivo_projeto(...)`, map `resultado.outputs` to sanitized artifact records:
    - `kind`
    - `label`
    - `filename`
    - `download_url`
- Add a backend download route such as:
  - `GET /api/imports/{run_id}/{artifact_path:path}`
  - serve with `FileResponse`
  - block path traversal
- In `frontend/src/store/preConstrucaoStore.ts`:
  - add `artifacts` state
  - add `setArtifacts()`
- In `UploadZone.tsx`:
  - read `payload.outputs` or the new `payload.artifacts`
  - store them
- In `ExtractionView.tsx`:
  - render a small "Artefatos V5" panel with buttons/links for:
    - LandXML
    - Cadastro NTS292
    - BIM LOD500
    - Cronograma

### Validation
- Local upload through `/api/ns/importar`
- Confirm JSON response returns URLs, not `/tmp/...`
- Click/download each returned artifact from the browser
- Acceptance:
  - user sees the generated V5 outputs in the web UI
  - links remain valid after the upload request finishes

---

## Task 3 - Remove demo behavior from Mapa Interativo live mode

### Files
- `frontend/src/features/mapa-interativo/components/MapaHeader.tsx`
- `frontend/src/features/mapa-interativo/components/MapaCanvas.tsx`
- `frontend/src/store/mapaInterativoStore.ts`

### Problem
- `Ajustar` currently calls `loadDemoData()`
- BIM import fabricates lat/lng from `BASE_LAT`, `BASE_LNG`, and scaled coordinates
- Planejamento import fabricates coordinates from the trecho index

### Required implementation
- Replace the `Ajustar` button behavior:
  - it must trigger fit-to-bounds only
  - it must never inject demo data
- Reuse the existing fit logic already present in `MapaCanvas.tsx`.
- Introduce a small store signal if needed, for example:
  - `fitRequestToken`
  - `requestFit()`
- In `MapaCanvas.tsx`, run `fitBounds(...)` when `fitRequestToken` changes.
- In `MapaHeader.tsx`, remove placeholder import logic that invents coordinates.
- Minimal acceptable live behavior:
  - BIM/Planejamento import buttons should consume existing real geometry or call backend-backed map hydration
  - if real geometry is not available yet, show a clear alert and do nothing
  - do not fabricate map positions in production

### Validation
- Load real imported map data
- Click `Ajustar`
- Confirm data stays intact and viewport changes only
- Trigger BIM/Planejamento import
- Confirm no fake Salvador-based geometry is injected

---

## Task 4 - Remove mock boot from Planejamento and hydrate live data

### Files
- `frontend/src/store/planejamentoStore.ts`
- `frontend/src/lib/api.ts`
- optionally `frontend/src/features/planejamento/components/TrechosPanel.tsx`

### Problem
- In live mode, `notes` still start with `MOCK_NOTES`
- In live mode, `scenarios` still start with `MOCK_BASE_SCENARIO`
- `fetchFromApi()` does not hydrate trechos; it only pings APIs and sets `isScheduleDirty`

### Required implementation
- In `planejamentoStore.ts`:
  - outside demo mode, initialize:
    - `notes: []`
    - `scenarios: []`
- Rewrite `fetchFromApi()` to hydrate actual planning inputs.
- Minimal backend-backed mapping:
  - call `nsApi.list(nucleo?)`
  - map each NS item into `PlanTrecho`
  - fill:
    - `code <- codigo`
    - `description <- pv_ini/pv_fim + material + dn`
    - `lengthM <- ext_m`
    - `diameterMm <- dn_mm`
    - `unitCostBRL <- custo_previsto / ext_m` when possible
    - `plannedStartDate <- data_inicio`
    - `plannedEndDate <- data_fim`
- Keep `importTrechosFromPlatform()` as a manual supplement if useful, but it should not be the only live path.

### Validation
- Enter Planejamento after a real NS V5 import
- Run `fetchFromApi()`
- Confirm:
  - no mock notes/scenarios appear
  - trechos are populated from real NS data
  - `Gerar Planejamento` works on those trechos

---

## Suggested acceptance test after all tasks
1. Upload `sample.landxml` through the public app
2. Confirm NS list updates
3. Confirm BIM segments update
4. Confirm V5 artifact panel shows downloadable links
5. Download:
   - LandXML
   - NTS292 DXF
   - BIM artifact
   - Project XML
6. Open Mapa and confirm:
   - `Ajustar` does not load demo
   - imported geometry remains real
7. Open Planejamento and confirm:
   - no mock notes/scenarios on boot
   - trechos hydrate from live NS data

## Notes for execution
- Do not touch `EPANET/` or `render_deploy_auto.py`
- Keep the existing working upload path intact
- Prefer the smallest patch that turns placeholder behavior into real backend-backed behavior
