# ANALYSIS - ConstruDataMax production diagnosis

## Date
2026-03-29

## Role
Codex / Context analyst

## Scope
This handoff explains why the platform still looks unchanged in production.

## Executive summary
- The local repository already contains important frontend integration fixes.
- The current blocker is now the public backend deployment, not only the frontend code.
- The Vercel build points to `https://construdata-api.onrender.com`.
- That host answers `/health`, but the actual platform routes still return `404`.
- Therefore the deployed frontend has no usable live API behind it.
- There is also a local-but-uncommitted dependency change in `backend/requirements.txt` that may matter for the next correct Render deploy.

## Production validation

### Frontend
- `https://construdataplatform.vercel.app` returns `200`
- The published JS bundle contains:
  - `construdata-api.onrender.com`
  - `/api/ns/importar`
  - `Backend retornou`
- This indicates the published frontend is closer to the patched local code than before.

### Backend host currently used by frontend
- `https://construdata-api.onrender.com/health` returns `200`
- Returned payload is not the expected main API health shape from `backend/main.py`
- `https://construdata-api.onrender.com/` returns `404`
- `https://construdata-api.onrender.com/docs` returns `404`
- `https://construdata-api.onrender.com/openapi.json` returns `404`
- `https://construdata-api.onrender.com/api/ns` returns `404`
- `https://construdata-api.onrender.com/api/parametrico/resumo` returns `404`
- `https://construdata-api.onrender.com/api/export/bim-segments` returns `404`

## Git and deploy context
- Local HEAD: `040722f`
- Remote `origin/main`: `0107071`
- Branch is ahead of remote by 1 commit
- There is an uncommitted local diff in `backend/requirements.txt`
- That diff comments out:
  - `geopandas>=0.12.0,<0.15.0`
  - `GDAL>=3.6.0,<3.7.0`
- Meaning:
  - the current production blocker is still the wrong backend service behind the Render hostname
  - but after fixing the Render target, the next deploy may still differ from local if this dependency change is required and remains uncommitted

## Main conclusion
- The Render hostname currently baked into the production frontend does not expose the main ConstruDataMax FastAPI app.
- It likely points to the wrong Render service, the wrong entrypoint, or another app instance.
- As long as that remains true, the platform will keep behaving as if the integration did not land.

## Why the user still sees "the same platform"
1. Frontend opens normally on Vercel
2. Frontend tries to use live API host `construdata-api.onrender.com`
3. That host does not expose the platform endpoints
4. Live modules cannot hydrate from real backend data
5. The user perceives the app as unchanged

## Local code findings still relevant

### 1. Upload path in local code
- File: `frontend/src/features/pre-construcao/components/UploadZone.tsx`
- Current state:
  - uses `const apiBase = import.meta.env.VITE_API_URL || ''`
  - posts to `${apiBase}/api/ns/importar`
  - only uses `mockBimExtraction(...)` in demo mode
- Meaning:
  - this file is no longer the primary production blocker by itself
  - the remaining blocker is whether `VITE_API_URL` points to the correct backend service

### 2. Planejamento store
- File: `frontend/src/store/planejamentoStore.ts`
- Current state:
  - `trechos` now start empty outside demo mode
  - but `notes` and `scenarios` still initialize with mock defaults
- Meaning:
  - Planejamento can still look partially mock even after backend is fixed
  - this is a secondary issue, not the main production blocker right now

### 3. Mapa import source
- File: `frontend/src/features/mapa-interativo/components/MapaHeader.tsx`
- Current state:
  - planning import now reads from `state.trechos`
- Meaning:
  - this earlier issue appears fixed in local code

## Repository evidence
- `backend/main.py`
  - defines `/`
  - defines `/health`
  - includes routers for `ns`, `export`, `parametrico`, and others
- `render.yaml`
  - service name: `construdatamax-api`
  - start command: `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`
- If the published host were truly serving this app, `/`, `/docs`, and `/api/ns` should not all be `404`

## Strong inference
- Either:
  - the wrong Render service URL is configured in Vercel, or
  - Render is running a different app than the repo's `backend/main.py`, or
  - the expected service name and actual public hostname diverged during deployment

## Next action for Antigravity
1. Open Render dashboard
2. Identify which service owns `construdata-api.onrender.com`
3. Compare it to the repo service defined in `render.yaml` as `construdatamax-api`
4. Verify start command and deployed branch
5. Decide whether the local `backend/requirements.txt` change must be committed before recreating or redeploying the correct backend service
6. Retest the public API routes after correcting the service target

## Next action for Claude Code
1. Hold on further frontend-only fixes until the backend hostname issue is resolved
2. After backend host is corrected, re-check Planejamento mock defaults and any remaining partial demo boot state

## Notes
- No source code was edited in this analysis pass.
- This analysis supersedes the earlier assumption that the backend was simply down.
