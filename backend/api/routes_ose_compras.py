"""Rotas REST para OSE (Gabarito SABESP), Compras e ML Classificador."""
from __future__ import annotations

from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from core.config import SAIDA_ROOT

router = APIRouter(tags=["ose-compras-ml"])

_EXPORT_DIR = SAIDA_ROOT / "exports"


def _ensure_export_dir() -> Path:
    _EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    return _EXPORT_DIR


# ---------------------------------------------------------------------------
# POST /api/export/ose
# Gera Ordem de Serviço para Gabarito SABESP (xlsx) para 1 NS
# ---------------------------------------------------------------------------
@router.post("/api/export/ose")
def api_export_ose(payload: dict = {}):
    """
    Gera OSE (Ordem de Serviço) em formato SABESP para uma NS.

    Body:
        ns_id   : int  — número da NS
        nucleo  : str  — nome do núcleo
        cfg     : dict — empresa, contrato, cidade, engenheiro (opcional)
    """
    ns_id = int(payload.get("ns_id", 1))
    nucleo = payload.get("nucleo", "OBRA_ATIVA")
    cfg = payload.get("cfg") or {}

    try:
        from generators.gerar_ose import gerar_ose
    except ImportError:
        raise HTTPException(status_code=501, detail="Motor OSE não disponível (openpyxl faltando?)")

    try:
        from core.database import get_session
        from core.models import NS, PV, Trecho

        with get_session() as session:
            ns = session.query(NS).filter(NS.id == ns_id).first()
            if not ns:
                raise HTTPException(status_code=404, detail=f"NS {ns_id} não encontrada")

            pvs_raw = session.query(PV).filter(PV.ns_id == ns_id).all()
            pvs = {p.nome: p.to_dict() for p in pvs_raw}

            tr_raw = session.query(Trecho).filter(Trecho.ns_id == ns_id).first()
            trecho = tr_raw.to_dict() if tr_raw else {
                "pv_ini": ns.pv_ini, "pv_fim": ns.pv_fim,
                "ext_m": ns.ext_m, "dn_mm": ns.dn_mm,
                "material": ns.material, "rua": ns.rua,
            }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Banco indisponível: {exc}")

    out_dir = _ensure_export_dir()
    out_path = out_dir / f"OSE_NS{ns_id:03d}_{nucleo}.xlsx"

    try:
        caminho = gerar_ose(ns_id, trecho, pvs, nucleo, str(out_path), cfg or None)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao gerar OSE: {exc}")

    if Path(caminho).exists():
        return FileResponse(
            caminho,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            filename=Path(caminho).name,
        )
    raise HTTPException(status_code=500, detail="OSE gerada mas arquivo não encontrado")


# ---------------------------------------------------------------------------
# POST /api/export/compras
# Gera lista de compras consolidada para um núcleo
# ---------------------------------------------------------------------------
@router.post("/api/export/compras")
def api_export_compras(payload: dict = {}):
    """
    Gera lista de compras (Excel + HTML + JSON) para um núcleo.

    Body:
        nucleo : str  — nome do núcleo (vazio = todos)
        formato: str  — "json" | "xlsx" | "html" (padrão: "json")
    """
    nucleo = payload.get("nucleo", "")
    formato = payload.get("formato", "json")

    try:
        from generators.gerar_compras import gerar_compras
    except ImportError:
        raise HTTPException(status_code=501, detail="Motor Compras não disponível")

    try:
        from core.database import get_session, get_rede_como_dicts
        dados = get_rede_como_dicts(nucleo)
        pvs = {p["nome"]: p for p in dados.get("pvs", [])}
        trechos = dados.get("trechos", [])
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Banco indisponível: {exc}")

    if not trechos:
        return {"ok": False, "mensagem": "Nenhum trecho importado — faça upload de um DXF primeiro"}

    out_dir = _ensure_export_dir() / f"compras_{nucleo or 'geral'}"

    try:
        resultado = gerar_compras(pvs, trechos, nucleo or "OBRA_ATIVA", str(out_dir))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro ao gerar compras: {exc}")

    if formato == "xlsx":
        xlsx_path = out_dir / "COMPRAS.xlsx"
        if xlsx_path.exists():
            return FileResponse(
                str(xlsx_path),
                media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                filename=f"COMPRAS_{nucleo or 'geral'}.xlsx",
            )
    if formato == "html":
        html_path = out_dir / "COMPRAS.html"
        if html_path.exists():
            return FileResponse(str(html_path), media_type="text/html")

    # Padrão: JSON
    return {
        "ok": True,
        "nucleo": nucleo or "OBRA_ATIVA",
        "total_ns": resultado.get("total_ns", 0),
        "total_itens": resultado.get("total_itens", 0),
        "custo_total": resultado.get("custo_total", 0),
        "compras": resultado.get("compras", []),
    }


# ---------------------------------------------------------------------------
# POST /api/ml/classificar-trechos
# Prediz quais trechos são reais usando modelo XGBoost treinado
# ---------------------------------------------------------------------------
@router.post("/api/ml/classificar-trechos")
def api_ml_classificar(payload: dict = {}):
    """
    Prediz quais trechos são reais (vs artefatos do DXF) usando XGBoost.

    Body:
        nucleo : str — filtra por núcleo (vazio = todos)
    """
    nucleo = payload.get("nucleo", "")

    try:
        from motors.ml_classificador import predizer
    except ImportError:
        raise HTTPException(status_code=501, detail="Motor ML não disponível (xgboost/sklearn faltando)")

    try:
        from core.database import get_rede_como_dicts
        dados = get_rede_como_dicts(nucleo)
        pvs = {p["nome"]: p for p in dados.get("pvs", [])}
        trechos = dados.get("trechos", [])
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Banco indisponível: {exc}")

    if not trechos:
        return {"ok": True, "motor_disponivel": True, "mensagem": "Sem trechos para classificar", "resultado": []}

    try:
        preds = predizer(trechos, pvs)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro na predição: {exc}")

    resultado = []
    for t, real in zip(trechos, preds):
        resultado.append({
            "pv_ini": t.get("pv_ini"),
            "pv_fim": t.get("pv_fim"),
            "ext_m": t.get("ext_m"),
            "real": real,
        })

    return {
        "ok": True,
        "total": len(resultado),
        "reais": sum(1 for r in resultado if r["real"]),
        "falsos": sum(1 for r in resultado if not r["real"]),
        "resultado": resultado,
        "motor_disponivel": True,
    }


# ---------------------------------------------------------------------------
# POST /api/ml/treinar-modelo
# Treina XGBoost com o dataset acumulado de decisões do usuário
# ---------------------------------------------------------------------------
@router.post("/api/ml/treinar-modelo")
def api_ml_treinar(payload: dict = {}):
    """Treina/re-treina o classificador XGBoost com o dataset de validações."""
    try:
        from motors.ml_classificador import treinar_modelo
    except ImportError:
        raise HTTPException(status_code=501, detail="Motor ML não disponível")

    try:
        resultado = treinar_modelo()
        return {"ok": True, **resultado}
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no treino: {exc}")


# ---------------------------------------------------------------------------
# POST /api/ml/salvar-decisoes
# Salva validações do usuário (real/falso) para alimentar o dataset
# ---------------------------------------------------------------------------
@router.post("/api/ml/salvar-decisoes")
def api_ml_salvar(payload: dict = {}):
    """
    Salva as decisões do usuário no dataset de treino.

    Body:
        nucleo      : str
        checkstates : list[bool] — true=real, false=falso (índice = trecho)
    """
    nucleo = payload.get("nucleo", "")
    checkstates = payload.get("checkstates", [])

    try:
        from motors.ml_classificador import salvar_decisoes
        from core.database import get_rede_como_dicts
        dados = get_rede_como_dicts(nucleo)
        pvs = {p["nome"]: p for p in dados.get("pvs", [])}
        trechos = dados.get("trechos", [])
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    n = salvar_decisoes(trechos, pvs, checkstates, nucleo)
    return {"ok": True, "total_amostras_dataset": n}
