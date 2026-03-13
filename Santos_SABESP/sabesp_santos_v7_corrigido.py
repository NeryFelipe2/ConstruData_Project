#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# sabesp_santos.py  v6.0  —  SE LIGA NA REDE · Santos SP · SABESP
#
# USO NO QGIS — Console Python:
#   exec(open(r'C:/Users/felip/Documents/Santos_SABESP/sabesp_santos.py').read())
#   main()
#
# ─── CONFIGURE AQUI ──────────────────────────────────────────────────────────
PASTA   = r"C:/Users/felip/Documents/Santos_SABESP"
GPKG    = "ox_nucleos.gpkg"
# ─────────────────────────────────────────────────────────────────────────────

import datetime, logging, math, os, sqlite3
from pathlib import Path

logging.basicConfig(level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("sabesp")

try:
    iface
except NameError:
    try:
        from qgis.utils import iface
    except Exception:
        iface = None

P = {
    "m_por_lig": 6.0, "prod_m_dia": 6.0, "larg_vala": 0.75,
    "prof_vala": 1.75, "fator_pv": 16.0, "pct_cim": 0.87, "pct_cbuq": 0.13,
    "du_mes": 22, "tubo_dn200": 200.12, "escav_m3": 30.78, "reat_m3": 19.98,
    "pv_un": 3078.00, "ramal_ag": 650.00, "ramal_es": 850.00,
    "caixa_insp": 1854.00, "pavim_cim_m2": 89.00, "pavim_cbuq_m2": 156.00,
    "mobiliz": 5000.00, "bdi": 0.25,
    "urg_baixo": 30, "urg_medio": 90, "urg_alto": 180,
    "dt_inicio": datetime.date(2026, 3, 16),
}

TERRENO = {
    "MORRO":("Montanhoso",5,1.40),"MONTE":("Montanhoso",5,1.40),
    "PENHA":("Montanhoso",4,1.35),"CRUZEIRO":("Montanhoso",4,1.30),
    "MARAPE":("Montanhoso",4,1.30),"DIQUE":("Alagado/Dique",4,1.30),
    "PALAFITA":("Alagado/Dique",4,1.30),"PANTANAL":("Alagado/Dique",3,1.25),
    "NOROESTE":("Urbano Denso",3,1.15),"ALEMOA":("Urbano Denso",3,1.15),
    "LESTE":("Urbano Misto",2,1.10),"SAO BENTO":("Urbano Misto",2,1.05),
    "PROGRESSO":("Urbano Misto",2,1.05),"CANELEIRA":("Urbano",2,1.08),
}

CAMPOS = [
    "TIPO_TER","DIFIC","COEF","EXT_AG_M","EXT_ES_M","EXT_TOT_M",
    "METR_REAL","VOL_ESCAV","VOL_REAT","N_PVS","AREA_PAV",
    "C_RED_AG","C_RED_ES","C_ESCAV","C_REAT","C_PVS","C_RAM_AG","C_RAM_ES",
    "C_CAIXA","C_PAVIM","C_FIXO","C_SUBTOTAL","C_BDI","C_TOTAL",
    "C_POR_M","C_POR_LIG","EFICIENCIA","DIAS_NEC","SEMANAS","MESES","EQ_30D",
    "URGENCIA","COR_HM","COR_HM_HEX","DATA_INI","DATA_FIM",
    "RK_CUSTO","RK_LIG","RK_TEMPO","PCT_TOTAL","PRIORIDADE",
]
TIPOS = {
    "TIPO_TER":"TEXT","DIFIC":"INTEGER","COEF":"REAL",
    "EXT_AG_M":"REAL","EXT_ES_M":"REAL","EXT_TOT_M":"REAL",
    "METR_REAL":"REAL","VOL_ESCAV":"REAL","VOL_REAT":"REAL",
    "N_PVS":"INTEGER","AREA_PAV":"REAL",
    "C_RED_AG":"REAL","C_RED_ES":"REAL","C_ESCAV":"REAL","C_REAT":"REAL",
    "C_PVS":"REAL","C_RAM_AG":"REAL","C_RAM_ES":"REAL","C_CAIXA":"REAL",
    "C_PAVIM":"REAL","C_FIXO":"REAL","C_SUBTOTAL":"REAL","C_BDI":"REAL",
    "C_TOTAL":"REAL","C_POR_M":"REAL","C_POR_LIG":"REAL",
    "EFICIENCIA":"REAL","DIAS_NEC":"REAL","SEMANAS":"REAL","MESES":"REAL",
    "EQ_30D":"INTEGER","URGENCIA":"TEXT","COR_HM":"TEXT","COR_HM_HEX":"TEXT",
    "DATA_INI":"TEXT","DATA_FIM":"TEXT",
    "RK_CUSTO":"INTEGER","RK_LIG":"INTEGER","RK_TEMPO":"INTEGER",
    "PCT_TOTAL":"REAL","PRIORIDADE":"TEXT",
}


def ler_gpkg(gpkg_path):
    conn = sqlite3.connect(gpkg_path)
    conn.row_factory = sqlite3.Row
    rows = conn.execute("SELECT * FROM nucleos_enriquecido").fetchall()
    conn.close()
    nucleos = []
    for row in rows:
        d = {}
        for k in row.keys():
            ku = k.upper()
            if ku in ("GEOM","GEOMETRY","FID"):
                continue
            d[ku] = row[k]
        for f in ("LIG_AGUA","LIG_ESG","LIG_TOTAL","DOMIC"):
            d[f] = int(d.get(f) or 0)
        nucleos.append(d)
    log.info("GPKG: %d nucleos (%d ativos)" % (
        len(nucleos), sum(1 for n in nucleos if n["LIG_TOTAL"] > 0)))
    return nucleos


def calcular(nucleos):
    for n in nucleos:
        la = float(n["LIG_AGUA"])
        le = float(n["LIG_ESG"])
        lt = la + le
        ea = la * P["m_por_lig"]
        ee = le * P["m_por_lig"]
        et = ea + ee
        txt = (str(n.get("SETOR","")) + " " + str(n.get("NOME",""))).upper()
        tipo, dif, coef = ("Urbano", 2, 1.10)
        for k, v in TERRENO.items():
            if k in txt:
                tipo, dif, coef = v
                break
        mr  = et * coef
        ve  = mr * P["larg_vala"] * P["prof_vala"]
        vr  = ve * 0.72
        npv = max(1, round(et / P["fator_pv"])) if et > 0 else 0
        ap  = mr * 1.20
        ca   = ea  * P["tubo_dn200"]
        ces  = ee  * P["tubo_dn200"]
        cev  = ve  * P["escav_m3"]
        cre  = vr  * P["reat_m3"]
        cpv  = npv * P["pv_un"]
        cra  = la  * P["ramal_ag"]
        cres = le  * P["ramal_es"]
        cki  = lt  * P["caixa_insp"] * 0.5
        cpav = ap * P["pct_cim"] * P["pavim_cim_m2"] + ap * P["pct_cbuq"] * P["pavim_cbuq_m2"]
        cfix = P["mobiliz"]
        sub  = ca+ces+cev+cre+cpv+cra+cres+cki+cpav+cfix
        bdi  = sub * P["bdi"]
        tot  = sub + bdi
        dias = mr / P["prod_m_dia"] if mr > 0 else 0.0
        eq30 = math.ceil(dias / 30) if dias > 0 else 0
        if   lt == 0 or dias == 0:     urg = "Sem dados"; cor = "AAAAAA"
        elif dias <= P["urg_baixo"]:   urg = "Baixo";     cor = "00C853"
        elif dias <= P["urg_medio"]:   urg = "Medio";     cor = "FFD600"
        elif dias <= P["urg_alto"]:    urg = "Alto";      cor = "FF6D00"
        else:                          urg = "Critico";   cor = "D50000"
        n.update({
            "TIPO_TER":tipo,"DIFIC":dif,"COEF":round(coef,2),
            "EXT_AG_M":round(ea,1),"EXT_ES_M":round(ee,1),"EXT_TOT_M":round(et,1),
            "METR_REAL":round(mr,1),"VOL_ESCAV":round(ve,1),"VOL_REAT":round(vr,1),
            "N_PVS":npv,"AREA_PAV":round(ap,1),
            "C_RED_AG":round(ca,2),"C_RED_ES":round(ces,2),"C_ESCAV":round(cev,2),
            "C_REAT":round(cre,2),"C_PVS":round(cpv,2),"C_RAM_AG":round(cra,2),
            "C_RAM_ES":round(cres,2),"C_CAIXA":round(cki,2),"C_PAVIM":round(cpav,2),
            "C_FIXO":round(cfix,2),"C_SUBTOTAL":round(sub,2),"C_BDI":round(bdi,2),
            "C_TOTAL":round(tot,2),"C_POR_M":round(tot/mr if mr>0 else 0,2),
            "C_POR_LIG":round(tot/lt if lt>0 else 0,2),
            "EFICIENCIA":round(lt/tot*1000 if tot>0 else 0,4),
            "DIAS_NEC":round(dias,1),"SEMANAS":round(dias/5,1),
            "MESES":round(dias/P["du_mes"],1),"EQ_30D":eq30,
            "URGENCIA":urg,"COR_HM":"#"+cor,"COR_HM_HEX":cor,
        })
    return nucleos


def rankings(nucleos):
    ativos = [n for n in nucleos if n["LIG_TOTAL"] > 0]
    tc = sum(n["C_TOTAL"] for n in ativos)
    al = sum(n["LIG_TOTAL"] for n in ativos) / max(len(ativos), 1)
    ae = sum(n["EFICIENCIA"] for n in ativos) / max(len(ativos), 1)
    by_c = sorted(ativos, key=lambda x: -x["C_TOTAL"])
    by_l = sorted(ativos, key=lambda x: -x["LIG_TOTAL"])
    by_t = sorted(ativos, key=lambda x: -x["DIAS_NEC"])
    rk_c = {n["TAG"]:i+1 for i,n in enumerate(by_c)}
    rk_l = {n["TAG"]:i+1 for i,n in enumerate(by_l)}
    rk_t = {n["TAG"]:i+1 for i,n in enumerate(by_t)}
    cur = P["dt_inicio"]
    for n in by_l:
        n["DATA_INI"] = cur.strftime("%d/%m/%Y")
        cur += datetime.timedelta(days=max(1, int(n["DIAS_NEC"])))
        n["DATA_FIM"] = cur.strftime("%d/%m/%Y")
    for n in nucleos:
        t = n["TAG"]
        n["RK_CUSTO"] = rk_c.get(t,0)
        n["RK_LIG"]   = rk_l.get(t,0)
        n["RK_TEMPO"] = rk_t.get(t,0)
        n["PCT_TOTAL"]= round(n["C_TOTAL"]/tc*100,3) if tc>0 else 0
        if not n.get("DATA_INI"):
            n["DATA_INI"] = ""
            n["DATA_FIM"] = ""
        lt = n["LIG_TOTAL"]; ef = n["EFICIENCIA"]
        if   ef>ae    and lt>al:    n["PRIORIDADE"]="Alta"
        elif ef>ae/2  or  lt>al/2:  n["PRIORIDADE"]="Media"
        elif lt>0:                  n["PRIORIDADE"]="Baixa"
        else:                       n["PRIORIDADE"]="Sem dados"
    return nucleos


def gravar_gpkg(nucleos, gpkg_path):
    conn = sqlite3.connect(gpkg_path)
    c = conn.cursor()
    c.execute(
        "SELECT name FROM sqlite_master "
        "WHERE type='trigger' AND tbl_name='nucleos_enriquecido' AND name LIKE 'rtree%'"
    )
    for (nm,) in c.fetchall():
        c.execute('DROP TRIGGER IF EXISTS "%s"' % nm)
    c.execute("PRAGMA table_info(nucleos_enriquecido)")
    existentes = {r[1].upper() for r in c.fetchall()}
    for campo in CAMPOS:
        if campo not in existentes:
            c.execute("ALTER TABLE nucleos_enriquecido ADD COLUMN %s %s" % (campo, TIPOS[campo]))
    set_sql = ", ".join("%s=?" % f for f in CAMPOS)
    sql = "UPDATE nucleos_enriquecido SET %s WHERE TAG=?" % set_sql
    ok = 0
    for n in nucleos:
        vals = [n.get(f) for f in CAMPOS] + [n["TAG"]]
        c.execute(sql, vals)
        ok += c.rowcount
    conn.commit()
    conn.close()
    log.info("GPKG: %d/%d gravados" % (ok, len(nucleos)))


def salvar_csv(nucleos, path):
    import csv
    campos = ["TAG","NOME","SETOR","LIG_AGUA","LIG_ESG","LIG_TOTAL","DOMIC","MUNICIPIO"] + CAMPOS
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=campos, extrasaction="ignore")
        w.writeheader()
        w.writerows(nucleos)
    log.info("CSV: %s" % path)


def salvar_qml(path):
    cats = [
        ("Sem dados","170,170,170,255","Sem dados"),
        ("Baixo","0,200,83,255","Baixo (<=30d)"),
        ("Medio","255,214,0,255","Medio (31-90d)"),
        ("Alto","255,109,0,255","Alto (91-180d)"),
        ("Critico","213,0,0,255","Critico (>180d)"),
    ]
    cat_xml = ""
    sym_xml = ""
    for i,(val,cor,label) in enumerate(cats):
        cat_xml += '    <category value="%s" label="%s" symbol="%d" render="true"/>\n' % (val,label,i)
        sym_xml += (
            '    <symbol name="%d" type="marker" alpha="1">\n'
            '      <layer class="SimpleMarker">\n'
            '        <prop k="color" v="%s"/>\n'
            '        <prop k="outline_color" v="80,80,80,255"/>\n'
            '        <prop k="outline_width" v="0.3"/>\n'
            '        <prop k="size" v="5"/>\n'
            '        <prop k="size_unit" v="MM"/>\n'
            '        <prop k="name" v="circle"/>\n'
            '      </layer>\n'
            '    </symbol>\n'
        ) % (i, cor)
    qml = (
        '<!DOCTYPE qgis PUBLIC "http://mrcc.com/qgis.dtd" "SYSTEM">\n'
        '<qgis version="3.0" styleCategories="AllStyleCategories">\n'
        '  <renderer-v2 type="categorizedSymbol" attr="URGENCIA">\n'
        '    <categories>\n%s    </categories>\n'
        '    <symbols>\n%s    </symbols>\n'
        '  </renderer-v2>\n'
        '  <labeling type="simple">\n'
        '    <settings>\n'
        '      <text-style fieldName="TAG" fontSize="7" fontFamily="Arial" textColor="0,0,0,255"/>\n'
        '      <placement placement="0"/>\n'
        '      <rendering scaleVisibility="1" scaleMin="1" scaleMax="50000"/>\n'
        '    </settings>\n'
        '  </labeling>\n'
        '</qgis>\n'
    ) % (cat_xml, sym_xml)
    with open(path, "w", encoding="utf-8") as f:
        f.write(qml)
    log.info("QML: %s" % path)


def carregar_qgis(gpkg_path, qml_path):
    try:
        from qgis.core import (QgsProject, QgsVectorLayer,
            QgsCategorizedSymbolRenderer, QgsMarkerSymbol, QgsRendererCategory)
    except ImportError:
        log.info("Sem QGIS (modo standalone)")
        return
    proj = QgsProject.instance()
    for lyr in list(proj.mapLayersByName("nucleos_enriquecido")):
        proj.removeMapLayer(lyr.id())
    uri = "%s|layername=nucleos_enriquecido" % gpkg_path
    lyr = QgsVectorLayer(uri, "nucleos_enriquecido", "ogr")
    if not lyr.isValid():
        log.error("Camada invalida: %s" % uri)
        return
    cats_def = [
        ("Sem dados","#AAAAAA","Sem dados"),("Baixo","#00C853","Baixo"),
        ("Medio","#FFD600","Medio"),("Alto","#FF6D00","Alto"),("Critico","#D50000","Critico"),
    ]
    cats = []
    for val, cor, label in cats_def:
        sym = QgsMarkerSymbol.createSimple({
            "name":"circle","color":cor,"outline_color":"#444",
            "outline_width":"0.3","size":"5","size_unit":"MM",
        })
        cats.append(QgsRendererCategory(val, sym, label, render=True))
    lyr.setRenderer(QgsCategorizedSymbolRenderer("URGENCIA", cats))
    if os.path.exists(qml_path):
        ok_qml, msg_qml = lyr.loadNamedStyle(qml_path)
        if ok_qml:
            log.info("QML aplicado com sucesso: %s" % qml_path)
        else:
            log.warning("QML nao aplicado: %s" % msg_qml)
    proj.addMapLayer(lyr)
    lyr.triggerRepaint()
    try:
        if iface:
            iface.layerTreeView().refreshLayerSymbology(lyr.id())
    except Exception:
        pass
    log.info("QGIS: %d feicoes carregadas" % lyr.featureCount())


def main():
    log.info("=" * 60)
    log.info("  sabesp_santos.py v6.0 — SE LIGA NA REDE Santos SP")
    log.info("=" * 60)
    base = Path(PASTA)
    if not base.exists():
        try:
            base = Path(__file__).resolve().parent
        except NameError:
            base = Path.cwd()
        log.warning("PASTA nao encontrada, usando: %s" % base)
    log.info("  Pasta : %s" % base)
    gpkg = None
    for nome in [GPKG, "ox_nucleos.gpkg", "ox nucleos.gpkg"]:
        p = base / nome
        if p.exists():
            gpkg = str(p)
            break
    if not gpkg:
        candidatos = list(base.glob("*.gpkg"))
        if candidatos:
            gpkg = str(candidatos[0])
    if not gpkg:
        log.error("Nenhum .gpkg encontrado em: %s" % base)
        return None
    log.info("  GPKG  : %s" % gpkg)
    nucleos = ler_gpkg(gpkg)
    nucleos = calcular(nucleos)
    nucleos = rankings(nucleos)
    ativos = [n for n in nucleos if n["LIG_TOTAL"] > 0]
    log.info("  Ativos   : %d" % len(ativos))
    log.info("  Ligacoes : %s" % "{:,}".format(sum(n["LIG_TOTAL"] for n in ativos)))
    log.info("  Custo    : R$ %s" % "{:,.0f}".format(sum(n["C_TOTAL"] for n in ativos)))
    gravar_gpkg(nucleos, gpkg)
    salvar_csv(nucleos, str(base / "nucleos_enriquecido.csv"))
    qml_path = str(base / "nucleos_heatmap.qml")
    salvar_qml(qml_path)
    carregar_qgis(gpkg, qml_path)
    log.info("=" * 60)
    log.info("  CONCLUIDO!")
    log.info("  GPKG : %s" % gpkg)
    log.info("  CSV  : %s" % str(base / "nucleos_enriquecido.csv"))
    log.info("  QML  : %s" % qml_path)
    log.info("=" * 60)
    return nucleos

if __name__ == "__main__":
    main()
