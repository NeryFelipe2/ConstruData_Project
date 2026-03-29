# ANALYSIS - ConstruDataMax production diagnosis

## Date
2026-03-29

## Role
Codex / Context analyst

## Scope
Fresh diagnosis of why the platform still looks unchanged in production.

## Executive summary
- The local repo already contains the main frontend code fixes for live API usage.
- The platform is still unchanged in production because infrastructure is broken in two places at once.
- Vercel is currently building without a backend base URL.
- The Render hostname previously considered usable also does not expose the main platform API.

## Production validation

### 1. Frontend public site
- `https://construdataplatform.vercel.app` returns `200`
- Current script asset observed in production: `/assets/index-mqkywaQ9.js`

### 2. What the current Vercel bundle contains
- Found in the current bundle:
  - `/api/ns/importar`
  - `Backend retornou`
- Not found in the current bundle:
  - `construdata-api.onrender.com`
  - `construdatamax-api.onrender.com`

### 3. Inference from the current bundle
- The production bundle is still issuing relative `/api/...` calls.
- That strongly suggests `VITE_API_URL` is empty or missing in the current Vercel production environment.

### 4. Vercel host behavior confirms that inference
- `https://construdataplatform.vercel.app/api/ns` returns frontend HTML, not API JSON
- Therefore the frontend host is not serving or proxying the platform API for that path
- A request such as `/api/ns/importar` will not reach the real backend service

### 5. Render host behavior
- `https://construdata-api.onrender.com/health` returns `200`
- Returned body seen on 2026-03-29: `{"status":"ok","telegram_bot":"running"}`
- But these routes on the same host return `404`:
  - `/`
  - `/docs`
  - `/openapi.json`
  - `/api/ns`
  - `/api/parametrico/resumo`
  - `/api/export/bim-segments`

### 6. Inference from the Render host
- Even if Vercel were pointed to `construdata-api.onrender.com`, that host is not exposing the main ConstruDataMax FastAPI app right now.
- It likely points to the wrong service, wrong entrypoint, or another app instance.

## Main conclusion
- There are two live blockers:
  1. Vercel production build is missing `VITE_API_URL`
  2. The Render hostname previously used as backend target is not serving the real platform API
- Either blocker alone would break the integration.
- Together they fully explain why the user still sees the platform "do mesmo jeito".

## Local repository findings

### UploadZone local code
- File: `frontend/src/features/pre-construcao/components/UploadZone.tsx`
- Current local behavior:
  - uses `const apiBase = import.meta.env.VITE_API_URL || ''`
  - posts to `${apiBase}/api/ns/importar`
  - throws if backend response is not OK
  - only uses `mockBimExtraction(...)` in demo mode
- Meaning:
  - local source is already closer to the intended behavior
  - current production failure is mostly configuration/deploy, not this local file alone

### Planejamento local code
- File: `frontend/src/store/planejamentoStore.ts`
- Current local behavior:
  - `trechos` start empty outside demo mode
  - `notes` and `scenarios` still keep mock defaults
- Meaning:
  - this remains a secondary issue for realism after backend connectivity is fixed

### Mapa local code
- File: `frontend/src/features/mapa-interativo/components/MapaHeader.tsx`
- Current local behavior:
  - planning import reads current `state.trechos`
- Meaning:
  - this earlier mapping issue appears already fixed locally

## Git and deploy context
- Local HEAD: `040722f`
- Remote `origin/main`: `0107071`
- Branch is ahead of remote by 1 commit
- There is an uncommitted local diff in `backend/requirements.txt`
- That diff comments out:
  - `geopandas>=0.12.0,<0.15.0`
  - `GDAL>=3.6.0,<3.7.0`
- Meaning:
  - after fixing Vercel and Render targets, the next backend deploy may still differ from local if this dependency change is required and remains uncommitted

## Repo evidence
- `backend/main.py`
  - defines `/`
  - defines `/health`
  - includes platform routers such as `ns`, `export`, `parametrico`
- `render.yaml`
  - expects service name `construdatamax-api`
  - expects start command `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`
- If the public Render hostname were truly serving this app, `/`, `/docs`, and `/api/ns` should not all be `404`

## Next action for Antigravity
1. Open Vercel dashboard
2. Confirm `VITE_API_URL` in Production env vars
3. Set it to the correct backend service URL
4. Redeploy Vercel
5. Open Render dashboard
6. Identify which service owns `construdata-api.onrender.com`
7. Compare it against the repo service expected by `render.yaml`
8. Decide whether `backend/requirements.txt` local diff must be committed before redeploying the real backend
9. Retest:
   - frontend upload
   - `/api/ns`
   - `/api/parametrico/resumo`
   - `/api/export/bim-segments`

## Next action for Claude Code
1. Do not spend more effort on frontend source changes until production env/deploy is corrected
2. After infra is corrected, re-check remaining partial mock state in Planejamento

## Notes
- No source code was edited in this analysis pass.
- This diagnosis supersedes earlier versions that considered only one blocker at a time.
