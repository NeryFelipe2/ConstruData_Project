#!/usr/bin/env python3
"""
GERAR_CRONOGRAMA_MACRO.PY — Cronograma multinucleo + Export Primavera P6 + OpenProject
ConstruData - HydroNetwork · CT 11481051 · FCN Construcoes e Saneamento

WBS:
  Contrato SLNR Santos
    +-- N01 Verde e Teteu (180 NS, 2621m)
    |     +-- Fase 1: Escavacao
    |     +-- Fase 2: Assentamento
    |     +-- ...
    +-- N02 Pantanal Baixo
    +-- ...

Exports:
  1. MS Project XML (multinucleo)
  2. Primavera P6 XER
  3. OpenProject CSV
  4. JSON
  5. XLSX
  6. Cronograma por NS (sequencia executiva)
  7. Gantt HTML interativo
"""

import json, math, os, csv
from datetime import datetime, timedelta
from pathlib import Path
from xml.etree.ElementTree import Element, SubElement, tostring
from xml.dom import minidom

try:
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    _HAS_OPENPYXL = True
except ImportError:
    _HAS_OPENPYXL = False


# ══════════════════════════════════════════════════════════
# FASES PADRAO POR NUCLEO
# ══════════════════════════════════════════════════════════

FASES = [
    {"id": "TOP", "nome": "Topografia + Cadastro", "pct_ext": 1.0, "dias_fixo": 15, "predecessora": None},
    {"id": "PRJ", "nome": "Projeto + Planejamento", "pct_ext": 1.0, "dias_fixo": 10, "predecessora": "TOP"},
    {"id": "ESC", "nome": "Escavacao",              "pct_ext": 1.0, "dias_por_100m": 4, "predecessora": "PRJ"},
    {"id": "ASS", "nome": "Assentamento Tubulacao",  "pct_ext": 1.0, "dias_por_100m": 3, "predecessora": "ESC"},
    {"id": "PVS", "nome": "Montagem PVs/PIs",       "pct_ext": 0.3, "dias_por_100m": 2, "predecessora": "ASS"},
    {"id": "REA", "nome": "Reaterro + Compactacao",  "pct_ext": 1.0, "dias_por_100m": 2, "predecessora": "PVS"},
    {"id": "TST", "nome": "Teste Estanqueidade",     "pct_ext": 1.0, "dias_fixo": 5,  "predecessora": "REA"},
    {"id": "LAV", "nome": "Lavagem + Coliformes",    "pct_ext": 1.0, "dias_fixo": 7,  "predecessora": "TST"},
    {"id": "PAV", "nome": "Pavimentacao CBUQ",       "pct_ext": 1.0, "dias_por_100m": 2, "predecessora": "REA"},
    {"id": "CAD", "nome": "Cadastro NTS 292",        "pct_ext": 1.0, "dias_fixo": 10, "predecessora": "TST"},
    {"id": "LIG", "nome": "Ligacoes Prediais",       "pct_ext": 1.0, "dias_por_100m": 3, "predecessora": "LAV"},
    {"id": "MED", "nome": "Medicao + BM",            "pct_ext": 1.0, "dias_fixo": 5,  "predecessora": "CAD"},
]


def _dias_uteis(data_inicio, n_dias):
    """Calcula data fim pulando fins de semana."""
    dt = data_inicio
    dias = 0
    while dias < n_dias:
        dt += timedelta(days=1)
        if dt.weekday() < 5:
            dias += 1
    return dt


def gerar_cronograma_nucleo(nucleo_nome, extensao_m, n_trechos, data_inicio, equipes=2):
    """Gera cronograma de 1 nucleo com todas as fases."""
    tarefas = []
    fase_datas = {}

    for fase in FASES:
        if "dias_fixo" in fase:
            duracao = fase["dias_fixo"]
        else:
            duracao = max(1, int(math.ceil(extensao_m / 100 * fase["dias_por_100m"] / equipes)))

        pred = fase["predecessora"]
        if pred and pred in fase_datas:
            inicio = fase_datas[pred]["fim"]
        else:
            inicio = data_inicio

        fim = _dias_uteis(inicio, duracao)
        fase_datas[fase["id"]] = {"inicio": inicio, "fim": fim}

        tarefas.append({
            "id": fase["id"],
            "nome": fase["nome"],
            "inicio": inicio.strftime("%Y-%m-%d"),
            "fim": fim.strftime("%Y-%m-%d"),
            "duracao_dias": duracao,
            "predecessora": pred,
            "nucleo": nucleo_nome,
        })

    return tarefas


def gerar_cronograma_macro(nucleos, data_inicio_str="2026-04-01"):
    """
    Gera cronograma macro de TODOS os nucleos.

    Args:
        nucleos: [{nome, extensao_m, n_trechos, equipes}]
        data_inicio_str: data inicio do contrato
    """
    data_base = datetime.strptime(data_inicio_str, "%Y-%m-%d")
    wbs = {
        "projeto": "SLNR Santos — CT 11481051",
        "empresa": "FCN Construcoes e Saneamento",
        "data_inicio": data_inicio_str,
        "nucleos": [],
        "total_tarefas": 0,
    }

    dt_atual = data_base

    for nuc in nucleos:
        nome = nuc["nome"]
        ext = nuc.get("extensao_m", 0)
        n_tr = nuc.get("n_trechos", 0)
        eq = nuc.get("equipes", 2)

        tarefas = gerar_cronograma_nucleo(nome, ext, n_tr, dt_atual, eq)

        inicio_nuc = min(t["inicio"] for t in tarefas)
        fim_nuc = max(t["fim"] for t in tarefas)
        duracao_nuc = (datetime.strptime(fim_nuc, "%Y-%m-%d") - datetime.strptime(inicio_nuc, "%Y-%m-%d")).days

        nucleo_wbs = {
            "nome": nome,
            "extensao_m": ext,
            "n_trechos": n_tr,
            "equipes": eq,
            "inicio": inicio_nuc,
            "fim": fim_nuc,
            "duracao_dias": duracao_nuc,
            "fases": tarefas,
        }

        wbs["nucleos"].append(nucleo_wbs)
        wbs["total_tarefas"] += len(tarefas)

        # Proximo nucleo comeca 2 semanas depois (overlap parcial)
        dt_atual = _dias_uteis(datetime.strptime(inicio_nuc, "%Y-%m-%d"), 10)

    if wbs["nucleos"]:
        wbs["data_fim"] = max(n["fim"] for n in wbs["nucleos"])
        wbs["duracao_total_dias"] = (datetime.strptime(wbs["data_fim"], "%Y-%m-%d") - data_base).days

    return wbs


# ══════════════════════════════════════════════════════════
# EXPORT MS PROJECT XML
# ══════════════════════════════════════════════════════════

def exportar_project_xml(wbs, path):
    """Exporta cronograma macro para MS Project XML."""
    NS = "http://schemas.microsoft.com/project"

    proj = Element("Project", xmlns=NS)
    SubElement(proj, "Name").text = wbs["projeto"]
    SubElement(proj, "StartDate").text = wbs["data_inicio"] + "T08:00:00"
    SubElement(proj, "CalendarUID").text = "1"

    cals = SubElement(proj, "Calendars")
    cal = SubElement(cals, "Calendar")
    SubElement(cal, "UID").text = "1"
    SubElement(cal, "Name").text = "Padrao"
    SubElement(cal, "IsBaseCalendar").text = "1"

    tasks = SubElement(proj, "Tasks")
    uid = 0

    t0 = SubElement(tasks, "Task")
    SubElement(t0, "UID").text = str(uid)
    SubElement(t0, "ID").text = str(uid)
    SubElement(t0, "Name").text = wbs["projeto"]
    SubElement(t0, "OutlineLevel").text = "0"
    SubElement(t0, "Start").text = wbs["data_inicio"] + "T08:00:00"
    SubElement(t0, "Summary").text = "1"
    uid += 1

    for nuc in wbs["nucleos"]:
        tn = SubElement(tasks, "Task")
        SubElement(tn, "UID").text = str(uid)
        SubElement(tn, "ID").text = str(uid)
        SubElement(tn, "Name").text = f"{nuc['nome']} ({nuc['extensao_m']:.0f}m)"
        SubElement(tn, "OutlineLevel").text = "1"
        SubElement(tn, "Start").text = nuc["inicio"] + "T08:00:00"
        SubElement(tn, "Finish").text = nuc["fim"] + "T17:00:00"
        SubElement(tn, "Summary").text = "1"
        uid += 1

        pred_map = {}
        for fase in nuc["fases"]:
            tf = SubElement(tasks, "Task")
            SubElement(tf, "UID").text = str(uid)
            SubElement(tf, "ID").text = str(uid)
            SubElement(tf, "Name").text = fase["nome"]
            SubElement(tf, "OutlineLevel").text = "2"
            SubElement(tf, "Start").text = fase["inicio"] + "T08:00:00"
            SubElement(tf, "Finish").text = fase["fim"] + "T17:00:00"
            dur_hours = fase["duracao_dias"] * 8
            SubElement(tf, "Duration").text = f"PT{dur_hours}H0M0S"
            SubElement(tf, "Summary").text = "0"

            if fase["predecessora"] and fase["predecessora"] in pred_map:
                pl = SubElement(tf, "PredecessorLink")
                SubElement(pl, "PredecessorUID").text = str(pred_map[fase["predecessora"]])
                SubElement(pl, "Type").text = "1"

            pred_map[fase["id"]] = uid
            uid += 1

    xml_str = minidom.parseString(tostring(proj, encoding="unicode")).toprettyxml(indent="  ")
    with open(path, "w", encoding="utf-8") as f:
        f.write(xml_str)

    return path


# ══════════════════════════════════════════════════════════
# EXPORT PRIMAVERA P6 XER
# ══════════════════════════════════════════════════════════

def exportar_primavera_xer(wbs, path):
    """Exporta cronograma para formato Primavera P6 XER."""
    lines = []
    lines.append("ERMHDR\t13.0")
    lines.append(f"--- Generated by ConstruData - HydroNetwork | {datetime.now().isoformat()}")

    lines.append("%T\tPROJECT")
    lines.append("%F\tproj_id\tproj_short_name\tplan_start_date\tplan_end_date")
    lines.append(f"%R\t1\tSLNR\t{wbs['data_inicio']}\t{wbs.get('data_fim', wbs['data_inicio'])}")

    lines.append("%T\tCALENDAR")
    lines.append("%F\tclndr_id\tclndr_name\tdefault_flag")
    lines.append("%R\t1\tPadrao 5d/sem\tY")

    lines.append("%T\tPROJWBS")
    lines.append("%F\twbs_id\twbs_short_name\twbs_name\tparent_wbs_id\tproj_id")
    lines.append(f"%R\t1\tSLNR\t{wbs['projeto']}\t\t1")

    wbs_id = 2
    wbs_map = {}
    for nuc in wbs["nucleos"]:
        lines.append(f"%R\t{wbs_id}\t{nuc['nome'][:10]}\t{nuc['nome']}\t1\t1")
        wbs_map[nuc["nome"]] = wbs_id
        wbs_id += 1

    lines.append("%T\tTASK")
    lines.append("%F\ttask_id\ttask_code\ttask_name\twbs_id\tproj_id\ttarget_start_date\ttarget_end_date\ttarget_drtn_hr_cnt\ttask_type")

    task_id = 1
    for nuc in wbs["nucleos"]:
        nuc_wbs = wbs_map.get(nuc["nome"], 1)
        for fase in nuc["fases"]:
            code = f"{nuc['nome'][:3].upper()}_{fase['id']}"
            dur_h = fase["duracao_dias"] * 8
            lines.append(f"%R\t{task_id}\t{code}\t{fase['nome']}\t{nuc_wbs}\t1\t{fase['inicio']}\t{fase['fim']}\t{dur_h}\tTT_Task")
            task_id += 1

    lines.append("%T\tTASKPRED")
    lines.append("%F\ttask_pred_id\ttask_id\tpred_task_id\tpred_type")

    pred_id = 1
    task_id_map = {}
    tid = 1
    for nuc in wbs["nucleos"]:
        for fase in nuc["fases"]:
            task_id_map[f"{nuc['nome']}_{fase['id']}"] = tid
            if fase["predecessora"]:
                pred_key = f"{nuc['nome']}_{fase['predecessora']}"
                if pred_key in task_id_map:
                    lines.append(f"%R\t{pred_id}\t{tid}\t{task_id_map[pred_key]}\tPR_FS")
                    pred_id += 1
            tid += 1

    lines.append("%E")

    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    return path


# ══════════════════════════════════════════════════════════
# EXPORT OPENPROJECT CSV
# ══════════════════════════════════════════════════════════

def exportar_openproject_csv(wbs, path):
    """Exporta cronograma para OpenProject (CSV com WBS)."""
    rows = []

    rows.append({
        "Subject": wbs["projeto"],
        "Type": "Phase",
        "Status": "New",
        "Start date": wbs["data_inicio"],
        "Finish date": wbs.get("data_fim", ""),
        "Parent": "",
        "Estimated time": "",
    })

    for nuc in wbs["nucleos"]:
        rows.append({
            "Subject": nuc["nome"],
            "Type": "Phase",
            "Status": "New",
            "Start date": nuc["inicio"],
            "Finish date": nuc["fim"],
            "Parent": wbs["projeto"],
            "Estimated time": f"{nuc['duracao_dias'] * 8}h",
        })

        for fase in nuc["fases"]:
            rows.append({
                "Subject": fase["nome"],
                "Type": "Task",
                "Status": "New",
                "Start date": fase["inicio"],
                "Finish date": fase["fim"],
                "Parent": nuc["nome"],
                "Estimated time": f"{fase['duracao_dias'] * 8}h",
            })

    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)

    return path


# ══════════════════════════════════════════════════════════
# CRONOGRAMA POR NS — sequencia executiva definida pelo usuario
# ══════════════════════════════════════════════════════════

_CORES_EQUIPE = [
    "#1565c0", "#2e7d32", "#e65100", "#6a1b9a",
    "#00695c", "#c62828", "#0277bd", "#558b2f",
]


def gerar_cronograma_por_ns(ns_sequencia, data_inicio_str,
                             equipes=4, prod_m_dia=6.0,
                             nucleo="REDE"):
    """
    Gera cronograma detalhado por NS a partir da sequencia executiva.

    Args:
        ns_sequencia: lista de dicts na ordem de execucao
        data_inicio_str: "YYYY-MM-DD"
        equipes: N cadeias paralelas (round-robin)
        prod_m_dia: m executados por equipe por dia util
        nucleo: nome do nucleo
    """
    if not ns_sequencia:
        return {"tarefas": [], "total_dias": 0, "data_fim": data_inicio_str,
                "extensao_total_m": 0.0, "n_equipes": equipes}

    data_inicio = datetime.strptime(data_inicio_str, "%Y-%m-%d")

    cadeia_fim = {e: data_inicio for e in range(1, equipes + 1)}

    tarefas = []
    for i, ns in enumerate(ns_sequencia):
        equipe = (i % equipes) + 1
        ext_m = float(ns.get("ext_m") or 0)
        duracao = max(1, math.ceil(ext_m / prod_m_dia)) if ext_m > 0 else 1
        inicio = cadeia_fim[equipe]
        fim = _dias_uteis(inicio, duracao)
        cadeia_fim[equipe] = fim

        tarefas.append({
            "ns_id": ns.get("ordem", i + 1),
            "nome": f"NS{ns.get('ordem', i+1):03d} {ns.get('pv_ini','?')}→{ns.get('pv_fim','?')}",
            "pv_ini": ns.get("pv_ini", ""),
            "pv_fim": ns.get("pv_fim", ""),
            "rua": ns.get("rua", ""),
            "ext_m": round(ext_m, 1),
            "equipe": equipe,
            "inicio": inicio.strftime("%Y-%m-%d"),
            "fim": fim.strftime("%Y-%m-%d"),
            "duracao_dias": duracao,
        })

    data_fim = max(cadeia_fim[e] for e in cadeia_fim)
    total_dias = (data_fim - data_inicio).days
    ext_total = sum(t["ext_m"] for t in tarefas)

    return {
        "nucleo": nucleo,
        "tarefas": tarefas,
        "total_dias": total_dias,
        "data_inicio": data_inicio_str,
        "data_fim": data_fim.strftime("%Y-%m-%d"),
        "extensao_total_m": round(ext_total, 1),
        "n_equipes": equipes,
        "prod_m_dia": prod_m_dia,
        "gerado_em": datetime.now().isoformat(),
    }


def gerar_tudo(nucleos, data_inicio="2026-04-01", out_dir="."):
    """Gera cronograma macro + exporta para todos os formatos."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)

    wbs = gerar_cronograma_macro(nucleos, data_inicio)

    paths = []

    p1 = str(out / "CRONOGRAMA_MACRO_SLNR.xml")
    exportar_project_xml(wbs, p1)
    paths.append(p1)

    p2 = str(out / "CRONOGRAMA_MACRO_SLNR.xer")
    exportar_primavera_xer(wbs, p2)
    paths.append(p2)

    p3 = str(out / "CRONOGRAMA_MACRO_SLNR.csv")
    exportar_openproject_csv(wbs, p3)
    paths.append(p3)

    p4 = str(out / "CRONOGRAMA_MACRO_SLNR.json")
    with open(p4, "w", encoding="utf-8") as f:
        json.dump(wbs, f, indent=2, ensure_ascii=False)
    paths.append(p4)

    return wbs, paths
