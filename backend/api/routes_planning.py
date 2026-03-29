"""Rotas REST para planejamento: LPS, microplanejamento, ML, OS, status."""
from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from core.config import PROJECT_ROOT
from core.database import get_session

router = APIRouter(tags=["planning"])


# ---------------------------------------------------------------------------
# GET /api/planning/lps
# ---------------------------------------------------------------------------
@router.get("/api/planning/lps")
def api_lps(nucleo: str = Query(default="")):
    """Retorna entradas LPS (Last Planner System) para o nucleo."""
    try:
        from motors.motor_lean_lps import gerar_relatorio_lean_lps
    except ImportError:
        return {
            "items": [],
            "motor_disponivel": False,
            "mensagem": "Motor Lean LPS nao disponivel (dependencias faltando)",
        }

    try:
        from core.database import get_session
        from core.models import NS
        from datetime import datetime

        STATUS_EXECUTADO = {"EXECUTADO", "CADASTRADO", "MEDIDO"}
        STATUS_EM_EXEC   = {"EM_EXECUCAO"}

        def _iso_week(d) -> str:
            if d is None:
                d = datetime.today().date()
            import datetime as _dt
            if isinstance(d, str):
                try:
                    d = _dt.date.fromisoformat(d)
                except ValueError:
                    d = datetime.today().date()
            day = d
            day = _dt.date(day.year, day.month, day.day)
            day += _dt.timedelta(days=4 - (day.isoweekday() or 7))
            year_start = _dt.date(day.year, 1, 1)
            week = (day - year_start).days // 7 + 1
            return f"{day.year}-W{week:02d}"

        with get_session() as session:
            notas = session.query(NS).filter(NS.nucleo == nucleo).all() if nucleo else session.query(NS).all()
            trechos_raw = [{"ext_m": n.ext_m or 0, "material": n.material or "PVC"} for n in notas]

            activities = []
            for n in notas:
                st = (n.status.value if hasattr(n.status, "value") else str(n.status)).upper()
                completed = st in STATUS_EXECUTADO
                ready = "green"
                if st in STATUS_EM_EXEC:
                    ready = "yellow"
                elif not completed and n.data_fim and n.data_fim < datetime.today().date():
                    ready = "red"

                activities.append({
                    "id": str(n.id),
                    "week": _iso_week(n.data_inicio),
                    "trechoCode": f"{n.pv_ini}-{n.pv_fim}",
                    "description": n.rua or f"NS {n.id} ({n.pv_ini} → {n.pv_fim})",
                    "planned": True,
                    "completed": completed,
                    "readyStatus": ready,
                    "responsibleTeam": n.nucleo or "Equipe",
                    "plannedMeters": n.ext_m or 0,
                    "executedMeters": n.ext_m if completed else None,
                })

        relatorio = gerar_relatorio_lean_lps(trechos_raw, nucleo=nucleo or "OBRA_ATIVA")
        return {"relatorio": relatorio, "activities": activities, "motor_disponivel": True}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no motor LPS: {exc}")


# ---------------------------------------------------------------------------
# GET /api/planning/microplan/{nucleo}
# ---------------------------------------------------------------------------
@router.get("/api/planning/microplan/{nucleo}")
def api_microplan(nucleo: str):
    """Retorna dados de microplanejamento para o nucleo."""
    try:
        from motors.motor_microplanejamento import obter_microplanejamento
    except ImportError:
        return {
            "nucleo": nucleo,
            "etapas": [],
            "motor_disponivel": False,
            "mensagem": "Motor microplanejamento nao disponivel",
        }

    try:
        resultado = obter_microplanejamento(nucleo)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no microplanejamento: {exc}")

    if isinstance(resultado, dict):
        resultado["motor_disponivel"] = True
        return resultado

    return {"nucleo": nucleo, "etapas": resultado, "motor_disponivel": True}


# ---------------------------------------------------------------------------
# GET /api/planning/scenarios
# ---------------------------------------------------------------------------
@router.get("/api/planning/scenarios")
def api_ml_scenarios():
    """Retorna cenarios de predicao ML (produtividade, prazo, custo)."""
    try:
        from motors.motor_ml import gerar_cenarios
    except ImportError:
        return {
            "cenarios": [
                {"nome": "Otimista", "prazo_dias": 90, "custo_bdi": 1.15, "produtividade": 1.2},
                {"nome": "Base", "prazo_dias": 120, "custo_bdi": 1.25, "produtividade": 1.0},
                {"nome": "Pessimista", "prazo_dias": 150, "custo_bdi": 1.35, "produtividade": 0.8},
            ],
            "motor_disponivel": False,
            "mensagem": "Motor ML nao disponivel — cenarios placeholder",
        }

    try:
        cenarios = gerar_cenarios()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Erro no motor ML: {exc}")

    return {"cenarios": cenarios, "motor_disponivel": True}


# ---------------------------------------------------------------------------
# POST /api/planning/os
# ---------------------------------------------------------------------------
@router.post("/api/planning/os")
def api_gerar_os(payload: dict):
    """Gera Ordem de Servico para NS(s) selecionadas."""
    ns_ids = payload.get("ns_ids", [])
    if not ns_ids:
        raise HTTPException(status_code=400, detail="Campo 'ns_ids' obrigatorio (lista de IDs)")

    with get_session() as session:
        from core.models import NS

        notas = session.query(NS).filter(NS.id.in_(ns_ids)).all()
        if not notas:
            raise HTTPException(status_code=404, detail="Nenhuma NS encontrada para os IDs informados")

        os_data: list[dict[str, Any]] = []
        for ns in notas:
            os_data.append({
                "ns_id": ns.id,
                "ns_numero": getattr(ns, "numero", None) or ns.id,
                "nucleo": getattr(ns, "nucleo", ""),
                "status": getattr(ns, "status", ""),
                "endereco": getattr(ns, "endereco", ""),
                "data_os": date.today().isoformat(),
            })

    return {"ok": True, "ordens_servico": os_data, "total": len(os_data)}


# ---------------------------------------------------------------------------
# GET /api/planning/status-summary
# ---------------------------------------------------------------------------
@router.get("/api/planning/status-summary")
def api_status_summary(nucleo: str = Query(default="REDE")):
    """Retorna contagem de NS por status usando motor_status_ns."""
    try:
        from motors.motor_status_ns import carregar_status_ns, resumo_status
        from core.config import PROJECT_ROOT
        
        # Tenta carregar do JSON de status (verdade central da V5)
        out_root = str(PROJECT_ROOT / "backend" / "SAIDA_HYDRONETWORK")
        status_data = carregar_status_ns(nucleo, out_root)
        
        if status_data:
            summary = resumo_status(status_data)
            return {"summary": summary, "origem": "motor_v5", "motor_disponivel": True}
    except Exception:
        pass

    # Fallback via SQLAlchemy se o motor V5 nao tiver o arquivo
    with get_session() as session:
        from core.models import NS
        from sqlalchemy import func
        rows = session.query(NS.status, func.count(NS.id)).group_by(NS.status).all()
        summary = {status or "sem_status": count for status, count in rows}

    return {"summary": summary, "origem": "banco_dados", "motor_disponivel": False}
