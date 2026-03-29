# LLM_STATE - Coordination register

## Last update
2026-03-29 14:00 (Codex)

## Current production blocker
- Render public backend is still wrong.
- `https://construdata-api.onrender.com/health` does not match `backend/main.py`.
- Main platform routes in production remain blocked until Antigravity fixes the Render service and Vercel backend URL.

## Major action completed in this pass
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

## Next steps
1. Antigravity: fix Render and Vercel production configuration
2. Decide whether the imported legacy HTML should be mounted by FastAPI or kept as reference assets
3. Decide whether `construdata_gui.py` remains standalone or should be bridged to the modular backend
4. Evaluate whether `ler_dwg_universal.py` and `motor_teteu_esgoto.py` should enter the current web pipeline
