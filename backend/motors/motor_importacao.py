"""Motor unificado de importacao V5 -> web platform."""
from __future__ import annotations

import math
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import select

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from core.config import SAIDA_ROOT
from core.database import get_session, listar_ns
from core.models import NS

ALLOWED_IMPORT_EXTENSIONS = {".dxf", ".dwg", ".xml", ".landxml"}


def _slugify(value: str) -> str:
    return "".join(ch if ch.isalnum() else "_" for ch in value.upper()).strip("_") or "REDE"


def _guess_nucleo(input_path: Path) -> str:
    return input_path.stem.replace("_", " ").replace("-", " ").strip().title() or "Rede Importada"


def _coerce_start_date(value: str | date | datetime | None) -> date:
    if value is None:
        return datetime.now().date()
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return datetime.fromisoformat(str(value)[:10]).date()


def _ler_arquivo_projeto(input_path: Path) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    ext = input_path.suffix.lower()

    if ext in {".xml", ".landxml"}:
        from importers.ler_landxml import ler_landxml

        pvs, trechos, _ruas, meta = ler_landxml(str(input_path))
        return pvs, trechos, meta or {}

    if ext == ".dwg":
        from importers.ler_dwg_aec import ler_dwg_aec

        pvs, trechos, meta = ler_dwg_aec(str(input_path))
        return pvs, trechos, meta or {}

    if ext == ".dxf":
        try:
            from importers.dxf_stream_parser import parse_dxf_stream

            pvs = trechos = meta = None
            for _progress, result in parse_dxf_stream(file_path=str(input_path)):
                if result:
                    pvs, trechos, _ruas, meta = result
                    break
            if pvs and trechos:
                return pvs, trechos, meta or {}
        except Exception:
            pass

        from importers.ler_dxf_gdal import ler_dxf_gdal

        pvs, trechos, _ruas, meta = ler_dxf_gdal(str(input_path))
        return pvs, trechos, meta or {}

    raise ValueError(f"Formato nao suportado: {ext}")


def _enriquecer_trechos_com_custo(
    pvs: dict[str, Any],
    trechos: list[dict[str, Any]],
    nucleo: str,
) -> dict[str, Any]:
    from motors.motor_custo import custo_nucleo

    custos = custo_nucleo(pvs, trechos, nucleo=nucleo)
    for trecho, custo in zip(trechos, custos["trechos"]):
        trecho["custo"] = custo["total"]
        trecho["custo_unitario"] = custo["custo_por_metro"]
        trecho["custo_detalhado"] = custo
    return custos


def _programar_ns(nucleo: str, data_inicio: date) -> None:
    with get_session() as session:
        notas = session.execute(
            select(NS).where(NS.nucleo == nucleo).order_by(NS.seq.asc(), NS.id.asc())
        ).scalars().all()

        cursor = data_inicio
        for ns in notas:
            duracao = max(1, math.ceil(float(ns.ext_m or 0) / 40.0))
            ns.data_inicio = cursor
            ns.data_fim = cursor + timedelta(days=duracao - 1)
            cursor = ns.data_fim + timedelta(days=1)


def _build_takeoff_payload(
    nucleo: str,
    filename: str,
    trechos: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    notas = listar_ns(nucleo=nucleo)
    notas_by_seq = {int(item.get("seq") or 0): item for item in notas}

    takeoff_items: list[dict[str, Any]] = []
    cost_matches: list[dict[str, Any]] = []
    notas_servico: list[dict[str, Any]] = []

    for idx, trecho in enumerate(trechos, start=1):
        nota = notas_by_seq.get(idx, {})
        ext_m = round(float(trecho.get("ext_m") or 0), 2)
        unit_cost = round(float(trecho.get("custo_unitario") or 0), 2)
        total_cost = round(float(trecho.get("custo") or 0), 2)
        dn = int(trecho.get("dn_mm") or 0)
        material = str(trecho.get("material") or "PVC")
        pv_ini = str(trecho.get("pv_ini") or "")
        pv_fim = str(trecho.get("pv_fim") or "")
        ns_code = f"NS_{idx:03d}"
        item_id = f"{_slugify(nucleo)}-{idx:04d}"
        descricao = f"Rede {pv_ini} -> {pv_fim} DN{dn or '?'} {material}".strip()

        takeoff_items.append(
            {
                "id": item_id,
                "nsCode": ns_code,
                "description": descricao,
                "quantity": ext_m,
                "unit": "m",
                "confidence": 100,
                "source": filename,
                "unitCost": unit_cost,
                "totalCost": total_cost,
                "normalized": False,
            }
        )
        cost_matches.append(
            {
                "takeoffItemId": item_id,
                "source": "contrato",
                "code": ns_code,
                "description": f"{descricao} (Contrato 11481051)",
                "unit": "m",
                "unitCost": unit_cost,
                "score": 100,
                "selected": True,
            }
        )
        notas_servico.append(
            {
                "codigo": ns_code,
                "seq": idx,
                "pv_ini": pv_ini,
                "pv_fim": pv_fim,
                "ext_m": ext_m,
                "dn_mm": dn or None,
                "material": material,
                "status": nota.get("status", "PLANEJADA"),
                "data_inicio": nota.get("data_inicio"),
                "data_fim": nota.get("data_fim"),
                "custo_previsto": nota.get("custo_previsto", total_cost),
            }
        )

    return takeoff_items, cost_matches, notas_servico


def _build_bim_segments(
    pvs: dict[str, Any],
    trechos: list[dict[str, Any]],
    notas_servico: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    notas_by_seq = {int(ns["seq"]): ns for ns in notas_servico}
    segments: list[dict[str, Any]] = []

    for idx, trecho in enumerate(trechos, start=1):
        pvi = pvs.get(trecho.get("pv_ini"), {}) or {}
        pvf = pvs.get(trecho.get("pv_fim"), {}) or {}
        xi = float(pvi.get("x") or 0.0)
        yi = float(pvi.get("y") or 0.0)
        zi = -abs(float(pvi.get("cf") or pvi.get("ct") or 0.0))
        xf = float(pvf.get("x") or (xi + float(trecho.get("ext_m") or 0.0)))
        yf = float(pvf.get("y") or yi)
        zf = -abs(float(pvf.get("cf") or pvf.get("ct") or 0.0))
        length_m = round(float(trecho.get("ext_m") or 0.0), 2)
        unit_cost = round(float(trecho.get("custo_unitario") or 0.0), 2)
        total_cost = round(float(trecho.get("custo") or 0.0), 2)
        nota = notas_by_seq.get(idx, {})

        segments.append(
            {
                "id": f"seg-{idx}",
                "vertices": [[xi, yi, zi], [xf, yf, zf]],
                "trechoCode": f"NS_{idx:03d}",
                "lengthM": length_m,
                "avgDepthM": round((abs(zi) + abs(zf)) / 2, 2),
                "diameter": int(trecho.get("dn_mm") or 200),
                "material": str(trecho.get("material") or "PVC"),
                "unitCostBRL": unit_cost,
                "totalCostBRL": total_cost,
                "constructionDate": nota.get("data_inicio"),
                "phase": nota.get("status", "PLANEJADA"),
                "attributes": {
                    "PINI": str(trecho.get("pv_ini") or ""),
                    "PFIM": str(trecho.get("pv_fim") or ""),
                    "DN": int(trecho.get("dn_mm") or 200),
                },
            }
        )

    return segments


def importar_arquivo_projeto(
    input_path: str | Path,
    nucleo: str | None = None,
    out_dir: str | Path | None = None,
    data_inicio: str | date | datetime | None = None,
) -> dict[str, Any]:
    path = Path(input_path)
    if not path.exists():
        raise FileNotFoundError(f"Arquivo nao encontrado: {path}")
    if path.suffix.lower() not in ALLOWED_IMPORT_EXTENSIONS:
        raise ValueError(
            f"Extensao '{path.suffix.lower()}' nao suportada. Aceitas: {sorted(ALLOWED_IMPORT_EXTENSIONS)}"
        )

    nucleo_final = (nucleo or _guess_nucleo(path)).strip() or "Rede Importada"
    out_base = Path(out_dir) if out_dir else (SAIDA_ROOT / "imports")
    out_base.mkdir(parents=True, exist_ok=True)
    nucleo_dir = out_base / _slugify(nucleo_final)
    nucleo_dir.mkdir(parents=True, exist_ok=True)

    pvs, trechos, meta = _ler_arquivo_projeto(path)
    if not trechos:
        raise ValueError("Nenhum trecho foi identificado no arquivo importado")

    custos = _enriquecer_trechos_com_custo(pvs, trechos, nucleo_final)

    try:
        from generators.gerar_ns import processar_nucleo_from_data

        ns_ok, ns_err = processar_nucleo_from_data(pvs, trechos, nucleo_final, nucleo_dir)
        ns_generation_error = None
    except Exception as exc:
        from core.database import bootstrap_database, importar_pvs_trechos

        bootstrap_database(force_import=False)
        ns_ok = importar_pvs_trechos(pvs, trechos, nucleo_final)
        ns_err = max(0, len(trechos) - ns_ok)
        ns_generation_error = str(exc)
    _programar_ns(nucleo_final, _coerce_start_date(data_inicio))

    plan_dir = nucleo_dir / _slugify(nucleo_final) / "PLANEJAMENTO"
    bim_dir = plan_dir / "BIM"
    cadastro_dir = plan_dir / "CADASTRO"
    cronograma_dir = plan_dir / "CRONOGRAMA"
    for folder in (bim_dir, cadastro_dir, cronograma_dir):
        folder.mkdir(parents=True, exist_ok=True)

    outputs: dict[str, Any] = {
        "campo_dir": str(nucleo_dir / _slugify(nucleo_final) / "CAMPO"),
        "planejamento_dir": str(plan_dir),
    }
    if ns_generation_error:
        outputs["ns_generation_warning"] = ns_generation_error

    try:
        from generators.gerar_civil3d import gerar_landxml

        landxml_path = bim_dir / f"{_slugify(nucleo_final)}.xml"
        gerar_landxml(pvs, trechos, nucleo_final, str(landxml_path))
        outputs["landxml"] = [str(landxml_path)]
    except Exception as exc:
        outputs["landxml_error"] = str(exc)

    try:
        from generators.gerar_cadastro_nts292 import gerar_cadastro_nts292

        outputs["cadastro_nts292"] = gerar_cadastro_nts292(
            pvs, trechos, nucleo_final, str(cadastro_dir)
        )
    except Exception as exc:
        outputs["cadastro_nts292_error"] = str(exc)

    try:
        from generators.gerar_ifc_lod500 import gerar_ifc_lod500

        outputs["bim_lod500"] = gerar_ifc_lod500(pvs, trechos, nucleo_final, str(bim_dir))
    except Exception as exc:
        outputs["bim_lod500_error"] = str(exc)

    try:
        from generators.gerar_project_xml import gerar_project_xml

        project_xml = gerar_project_xml(
            pvs,
            trechos,
            nucleo_final,
            str(cronograma_dir),
            data_inicio=datetime.combine(_coerce_start_date(data_inicio), datetime.min.time()),
        )
        if isinstance(project_xml, (list, tuple, set)):
            outputs["cronograma"] = [str(path) for path in project_xml if path]
        else:
            outputs["cronograma"] = [str(project_xml)] if project_xml else []
    except Exception as exc:
        outputs["cronograma_error"] = str(exc)

    takeoff_items, cost_matches, notas_servico = _build_takeoff_payload(
        nucleo_final, path.name, trechos
    )

    return {
        "status": "success",
        "nucleo": nucleo_final,
        "input": str(path),
        "output_dir": str(nucleo_dir / _slugify(nucleo_final)),
        "meta": meta,
        "pvs": len(pvs),
        "trechos": trechos,
        "ns_count": ns_ok,
        "ns_errors": ns_err,
        "trecho_count": len(trechos),
        "extensao_m": round(sum(float(t.get("ext_m") or 0.0) for t in trechos), 2),
        "custos": custos,
        "notas_servico": notas_servico,
        "takeoff_items": takeoff_items,
        "cost_matches": cost_matches,
        "bim_segments": _build_bim_segments(pvs, trechos, notas_servico),
        "outputs": outputs,
        "timestamp": datetime.now().isoformat(),
    }
