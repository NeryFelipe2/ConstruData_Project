"""
Router LPS — Last Planner System
POST /api/lps/lookahead  → retorna 3 semanas de tarefas
POST /api/lps/ppc        → calcula PPC por semana
"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional, List
import datetime

router = APIRouter(prefix="/api/lps", tags=["LPS"])


def get_iso_week(d: datetime.date) -> str:
    year, week, _ = d.isocalendar()
    return f"{year}-W{week:02d}"


def next_weeks(n: int = 3) -> list[str]:
    today = datetime.date.today()
    return [get_iso_week(today + datetime.timedelta(weeks=i)) for i in range(n)]


class LookaheadRequest(BaseModel):
    project_id: Optional[str] = None
    semana_base: Optional[str] = None  # ex: "2026-W12"


class TaskPPC(BaseModel):
    semana_iso: str
    comprometidas: int
    concluidas: int


@router.post("/lookahead")
def lookahead(data: LookaheadRequest):
    """Retorna 3 semanas de lookahead com estrutura vazia para preenchimento."""
    semanas = next_weeks(3)
    if data.semana_base:
        # parse e usar como base
        try:
            year = int(data.semana_base.split("-W")[0])
            week = int(data.semana_base.split("-W")[1])
            base = datetime.date.fromisocalendar(year, week, 1)
            semanas = [get_iso_week(base + datetime.timedelta(weeks=i)) for i in range(3)]
        except Exception:
            pass

    return {
        "semanas": semanas,
        "lookahead": [
            {
                "semana": sem,
                "label": f"Semana {sem}",
                "tasks": [],
                "comprometidas": 0,
                "concluidas": 0,
                "ppc": None,
            }
            for sem in semanas
        ],
    }


@router.post("/ppc")
def calcular_ppc(tasks: List[TaskPPC]):
    """Calcula PPC por semana e PPC geral."""
    resultados = []
    total_comp = sum(t.comprometidas for t in tasks)
    total_conc = sum(t.concluidas for t in tasks)
    for t in tasks:
        ppc = round(t.concluidas / t.comprometidas * 100, 1) if t.comprometidas > 0 else None
        resultados.append({"semana": t.semana_iso, "ppc": ppc, "comprometidas": t.comprometidas, "concluidas": t.concluidas})
    ppc_geral = round(total_conc / total_comp * 100, 1) if total_comp > 0 else None
    return {"ppc_geral": ppc_geral, "semanas": resultados, "total_comprometidas": total_comp, "total_concluidas": total_conc}
