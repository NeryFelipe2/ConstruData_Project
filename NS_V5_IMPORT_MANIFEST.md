# NS V5 Import Manifest

## Date
2026-03-29

## Goal
Bring the missing platform pieces from `C:\Users\felip\Downloads\NOVA NS Versao 5` into `CONSTRUDATAMAX` without duplicating the backend/frontend pieces already fused earlier.

## Already present in CONSTRUDATAMAX
These V5 blocks were already integrated before this pass, so they were not copied again:

- `backend/core/*`
- `backend/api/routes_ns.py`
- `backend/api/routes_rdo.py`
- `backend/api/routes_campo.py`
- `backend/api/routes_cadastro.py`
- `backend/campo/*`
- `backend/cadastro/*`
- `backend/importers/ler_dxf_gdal.py`
- `backend/importers/ler_dwg_aec.py`
- `backend/importers/ler_landxml.py`
- `backend/importers/construdata_pipeline.py`
- `backend/generators/gerar_ns.py`
- `backend/generators/gerar_civil3d.py`
- `backend/generators/gerar_cadastro_nts292.py`
- `backend/generators/gerar_ifc_lod500.py`
- `backend/generators/gerar_project_xml.py`
- `backend/motors/motor_custo.py`
- `backend/motors/motor_medicao.py`
- `backend/motors/motor_ml.py`
- `backend/motors/motor_lean_lps.py`
- `backend/motors/motor_parametrico.py`
- `backend/motors/motor_perdas.py`
- `backend/motors/motor_microplanejamento.py`
- `backend/motors/motor_gemini.py`
- `backend/motors/motor_llm.py`
- `backend/motors/motor_contratos.py`
- `backend/motors/motor_status_ns.py`
- `backend/motors/construdata_analytics.py`
- React frontend modules already replacing several legacy HTML workflows

## Imported in first pass

### Root operational files
- `ABRIR.bat`
- `ABRIR_CONSTRUDATA.bat`
- `ABRIR_GUI_ATUALIZADO.bat`
- `ABRIR_SLNR_PLANILHA.bat`
- `ConstruData_SABESP_v5.py`
- `construdata_gui.py`
- `construdata_integrador.py`
- `construdata_planner.py`
- `ANALYTICS_COMPLETO.py`
- `analisar_dwg.py`
- `automacao_civil3d.py`
- `consolidar_ns.py`

### Backend additions missing from modular layout
- `backend/importers/ler_dwg_universal.py`
- `backend/motors/motor_teteu_esgoto.py`

### Legacy or operational platform directories
- `config/`
- `dados_contrato/`
- `html/`
- `catalogos/`
- `pipes_catalog/`
- `C3DRENESG4.bundle/`
- `ConstruData.bundle/`
- `civil3d_pipe_exporter/`
- `EPANET/`
- `third_party/`

## Imported in second pass

### Root support and reference files
The remaining useful top-level V5 files that were still absent from `CONSTRUDATAMAX` were also imported, excluding archives and generated temp/output noise. This second pass added:

- root documentation and manuals such as `README.md`, `MANUAL_DEFINITIVO_PLATAFORMA.md`, `FLUXOGRAMA_E_MANUAL_COMPLETO.md`, `SUPERLOG_*`, `LOG_*`, `GUIA_*`, `PROMPT_*`
- templates and data files such as `OSE-Modelo_1_TEMPLATE.xlsx`, `CONSOLIDADO_NOTAS_SERVICO.*`, `COMPARATIVO_TETEU.xlsx`, `CUSTOS_TETEU.xlsx`, `DIMENSIONAL_TETEU_PROSANE.xlsx`, `TETEU_ESGOTO - Dimensiona(Esgoto).*`
- extra utility and test scripts that were not present anywhere else in the repo, including:
  - `LER_DWG_BIM.py`
  - `LER_DWG_DIRETO.py`
  - `TESTE_DWG_COMPLETO.py`
  - `construdata_sabesp_v5_FINAL.py`
  - `gerar_*` legacy helper scripts not yet represented elsewhere
  - `processar_*`, `verificar_*`, `testar_*`, `diagnostico_*` one-off operational scripts
- additional example and data directories:
  - `cronograma/`
  - `exemplos/`
  - `EXEMPLO_COMPLETO/`
  - `TRECHOS_NS_COMPLETOS/`
  - `analiticos/`
  - `analiticos construdata/`

## Intentionally not copied
These were left out to avoid duplicated implementations or generated noise:

- legacy `api/`, `campo/`, `cadastro/`, `core/` at repo root
  because their active equivalents already live under `backend/`
- generated output folders such as `SAIDA_*`, `tmp_*`, `microplan_teste_saida`
- duplicate historical platform snapshots such as:
  - `CONSTRUDATA_HYDRONETWORK_PLATAFORMA_COMPLETA*`
  - `ConstruData_HydroNetwork_V4*`
  - `Construdata hydronetwork v5`
  - `Construdata hydronetwork v6`
  - `CONSTRUDATA_HYDRONETWORK_V7_FINAL`
- the source-side `construdata/` directory because it contains local-environment residue and is not part of the clean platform runtime
- source control/editor folders such as `.git/`, `.vscode/`, `.qwen/`, `.kilo/`

## Current state after import
- `CONSTRUDATAMAX` now contains:
  - the modular web platform already present before this pass
  - the missing V5 desktop/HTML/Civil3D/EPANET/config/data assets added in the first pass
  - the remaining root docs, templates, examples, analytics artifacts, and unique helper scripts added in the second pass
- This import does not automatically wire the legacy HTML or desktop GUI into the current React/FastAPI runtime.
- It does make those assets available inside the same repository so they can be launched, ported, or referenced without going back to the original `NOVA NS Versao 5` folder.

## Validation
- `py_compile` passed for the imported Python set after one inherited V5 syntax bug was corrected in `LER_DWG_DIRETO.py`.
- Remaining findings are warnings in docstring example paths, not compile blockers.

## Recommended next steps
1. Decide whether the legacy HTML screens should stay as reference assets or be mounted by FastAPI as static routes.
2. Decide whether `construdata_gui.py` should remain a standalone desktop launcher or be adapted to call the modular backend.
3. Evaluate whether `ler_dwg_universal.py` and `motor_teteu_esgoto.py` should be connected into the current import pipeline and verification routes.
