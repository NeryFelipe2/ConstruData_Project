#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PLANEJAMENTO DE NUCLEOS - SABESP SANTOS SP
Script PyQGIS v3.0 FINAL

USO NO QGIS:
    exec(open(r'C:/Users/felip/Documents/Santos_SABESP/nucleos_planejamento_qgis.py').read())
    main()

USO STANDALONE:
    python3 nucleos_planejamento_qgis.py
"""

# ====== CONFIGURE AQUI ======
PASTA_PROJETO    = r"C:/Users/felip/Documents/Santos_SABESP"
ARQUIVO_GEOJSON  = "AREAS_IRREGULARES_ENRIQUECIDO.geojson"
ARQUIVO_GPKG     = "ox_nucleos.gpkg"
NOME_CAMADA_QGIS = "OX_GESTAO_AREAS_IRREGULARES_areas"
GERAR_SHP_POR_NUCLEO = True
# ============================

import datetime, json, logging, math, os, sys
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")
log = logging.getLogger("nucleos")

CONFIG = {
    "metros_por_ligacao": 6.0, "prod_equipe_m_dia": 6.0,
    "prod_ligacao_equipe_dia": 4.0, "dias_uteis_mes": 22, "equipes_por_nucleo": 1,
    "custo_tubo_dn200": 200.12, "custo_tubo_dn300": 260.00,
    "custo_escavacao_m3": 30.78, "custo_reaterro_m3": 19.98,
    "custo_pv_un": 3078.00, "custo_ramal_esgoto": 850.00, "custo_ramal_agua": 650.00,
    "custo_pavim_cimentado_m2": 89.00, "custo_pavim_cbuq_m2": 156.00,
    "custo_fixo_mobilizacao": 5000.00, "bdi_pct": 0.25,
    "largura_vala": 0.75, "prof_media_vala": 1.75, "fator_pv_rede": 16.0,
    "pct_cimentado": 0.87, "pct_cbuq": 0.13,
    "urgencia_baixo": 30, "urgencia_medio": 90, "urgencia_alto": 180,
    "cor_sem_dados": "AAAAAA", "cor_baixo": "00C853", "cor_medio": "FFD600",
    "cor_alto": "FF6D00", "cor_critico": "D50000",
    "data_inicio": datetime.date(2026, 3, 16),
    "output_shp": "nucleos_enriquecido.shp",
    "output_csv": "nucleos_enriquecido.csv",
    "output_qml": "nucleos_heatmap.qml",
    "output_md":  "relatorio_tecnico.md",
}

TERRENO_CLASSIFICACAO = {
    "MORRO": ("Montanhoso", 5, 1.40), "MONTE": ("Montanhoso", 5, 1.40),
    "PENHA": ("Montanhoso", 4, 1.35), "CRUZEIRO": ("Montanhoso", 4, 1.30),
    "DIQUE": ("Alagado/Dique", 4, 1.30), "PALAFITA": ("Alagado/Dique", 4, 1.30),
    "PANTANAL": ("Alagado/Dique", 3, 1.25), "NOROESTE": ("Urbano Denso", 3, 1.15),
    "ALEMOA": ("Urbano Denso", 3, 1.15), "LESTE": ("Urbano Misto", 2, 1.10),
    "SAO BENTO": ("Urbano Misto", 2, 1.05), "PROGRESSO": ("Urbano Misto", 2, 1.05),
    "CANELEIRA": ("Urbano", 2, 1.08), "MARAPE": ("Montanhoso", 4, 1.30),
}
TERRENO_PADRAO = ("Urbano", 2, 1.10)


def classificar_terreno(setor, nome):
    t = (str(setor) + " " + str(nome)).upper()
    for p, c in TERRENO_CLASSIFICACAO.items():
        if p in t:
            return c
    return TERRENO_PADRAO


def calcular_nucleo(tag, nome, setor, agua, esgoto, domic, cfg):
    la = float(agua or 0)
    le = float(esgoto or 0)
    lt = la + le
    ea = la * cfg["metros_por_ligacao"]
    ee = le * cfg["metros_por_ligacao"]
    et = ea + ee
    tipo, dif, coef = classificar_terreno(setor, nome)
    mr = et * coef
    ve = mr * cfg["largura_vala"] * cfg["prof_media_vala"]
    vr = ve * 0.72
    npv = max(1, round(et / cfg["fator_pv_rede"])) if et > 0 else 0
    ap = mr * 1.20
    ac = ap * cfg["pct_cimentado"]
    ab = ap * cfg["pct_cbuq"]
    c = cfg
    ca = ea * c["custo_tubo_dn200"]
    ces = ee * c["custo_tubo_dn200"]
    cev = ve * c["custo_escavacao_m3"]
    cre = vr * c["custo_reaterro_m3"]
    cpv = npv * c["custo_pv_un"]
    cra = la * c["custo_ramal_agua"]
    cres = le * c["custo_ramal_esgoto"]
    cpav = ac * c["custo_pavim_cimentado_m2"] + ab * c["custo_pavim_cbuq_m2"]
    cfix = c["custo_fixo_mobilizacao"]
    sub = ca + ces + cev + cre + cpv + cra + cres + cpav + cfix
    bdi = sub * c["bdi_pct"]
    tot = sub + bdi
    cpm = tot / mr if mr > 0 else 0
    cpl = tot / lt if lt > 0 else 0
    ef = (lt / tot * 1000) if tot > 0 else 0
    dias = mr / c["prod_equipe_m_dia"] if c["prod_equipe_m_dia"] > 0 and mr > 0 else 0
    sem = dias / 5
    mes = dias / c["dias_uteis_mes"]
    eq30 = math.ceil(dias / 30) if dias > 0 else 0
    if lt == 0 or dias == 0:
        urg = "Sem dados"
        cor = c["cor_sem_dados"]
    elif dias <= c["urgencia_baixo"]:
        urg = "Baixo"
        cor = c["cor_baixo"]
    elif dias <= c["urgencia_medio"]:
        urg = "Medio"
        cor = c["cor_medio"]
    elif dias <= c["urgencia_alto"]:
        urg = "Alto"
        cor = c["cor_alto"]
    else:
        urg = "Critico"
        cor = c["cor_critico"]
    return {
        "TAG": str(tag), "NOME": str(nome), "SETOR": str(setor),
        "LIG_AGUA": int(la), "LIG_ESG": int(le), "LIG_TOTAL": int(lt), "DOMIC": int(domic or 0),
        "EXT_AG_M": round(ea, 1), "EXT_ES_M": round(ee, 1), "EXT_TOT_M": round(et, 1),
        "TIPO_TER": tipo, "DIFIC": dif, "COEF": round(coef, 2), "METR_REAL": round(mr, 1),
        "VOL_ESCAV": round(ve, 1), "VOL_REAT": round(vr, 1), "N_PVS": npv, "AREA_PAV": round(ap, 1),
        "C_RED_AG": round(ca, 2), "C_RED_ES": round(ces, 2), "C_ESCAV": round(cev, 2),
        "C_REAT": round(cre, 2), "C_PVS": round(cpv, 2), "C_RAM_AG": round(cra, 2),
        "C_RAM_ES": round(cres, 2), "C_PAVIM": round(cpav, 2), "C_FIXO": round(cfix, 2),
        "C_SUBTOTAL": round(sub, 2), "C_BDI": round(bdi, 2), "C_TOTAL": round(tot, 2),
        "C_POR_M": round(cpm, 2), "C_POR_LIG": round(cpl, 2), "EFICIENCIA": round(ef, 4),
        "DIAS_NEC": round(dias, 1), "SEMANAS": round(sem, 1), "MESES": round(mes, 1),
        "EQ_30D": eq30, "URGENCIA": urg, "COR_HM": "#" + cor, "COR_HM_HEX": cor,
    }


def enriquecer_nucleos(geojson_path, cfg):
    log.info("Lendo GeoJSON: %s" % geojson_path)
    with open(geojson_path, encoding="utf-8") as f:
        gj = json.load(f)
    nucleos = []
    vistos = set()
    for feat in gj.get("features", []):
        p = feat.get("properties", {})
        tag = str(p.get("TAG", "")).strip()
        if not tag or tag in vistos:
            continue
        vistos.add(tag)
        n = calcular_nucleo(
            tag, p.get("NOME", p.get("NUCLEOSBSP", "")),
            p.get("SETOR_ABST", ""), p.get("AGUA_REGULARIZAR", 0),
            p.get("ESGOTO_REGULARIZAR", 0), p.get("DOMIC_SBSP", 0), cfg)
        n["MUNICIPIO"] = p.get("MUNICIPIO", "")
        n["_geom"] = feat.get("geometry")
        nucleos.append(n)
    log.info("  %d nucleos carregados" % len(nucleos))
    return nucleos


def adicionar_rankings(nucleos, cfg):
    ativos = [n for n in nucleos if n["LIG_TOTAL"] > 0]
    rk_c = {n["TAG"]: i + 1 for i, n in enumerate(sorted(ativos, key=lambda x: -x["C_TOTAL"]))}
    rk_l = {n["TAG"]: i + 1 for i, n in enumerate(sorted(ativos, key=lambda x: -x["LIG_TOTAL"]))}
    rk_t = {n["TAG"]: i + 1 for i, n in enumerate(sorted(ativos, key=lambda x: -x["DIAS_NEC"]))}
    tc = sum(n["C_TOTAL"] for n in ativos)
    al = sum(n["LIG_TOTAL"] for n in ativos) / len(ativos) if ativos else 1
    ae = sum(n["EFICIENCIA"] for n in ativos) / len(ativos) if ativos else 1
    cur = cfg["data_inicio"]
    for n in sorted(ativos, key=lambda x: -x["LIG_TOTAL"]):
        n["DATA_INI"] = cur.strftime("%d/%m/%Y")
        cur += datetime.timedelta(days=max(1, int(n["DIAS_NEC"])))
        n["DATA_FIM"] = cur.strftime("%d/%m/%Y")
    for n in nucleos:
        t = n["TAG"]
        n["RK_CUSTO"] = rk_c.get(t, 0)
        n["RK_LIG"] = rk_l.get(t, 0)
        n["RK_TEMPO"] = rk_t.get(t, 0)
        n["PCT_TOTAL"] = round(n["C_TOTAL"] / tc * 100, 3) if tc > 0 else 0
        if not n.get("DATA_INI"):
            n["DATA_INI"] = ""
            n["DATA_FIM"] = ""
        if n["EFICIENCIA"] > ae and n["LIG_TOTAL"] > al:
            n["PRIORIDADE"] = "Alta"
        elif n["EFICIENCIA"] > ae / 2 or n["LIG_TOTAL"] > al / 2:
            n["PRIORIDADE"] = "Media"
        elif n["LIG_TOTAL"] > 0:
            n["PRIORIDADE"] = "Baixa"
        else:
            n["PRIORIDADE"] = "Sem dados"
    return nucleos


def exportar_csv(nucleos, caminho):
    import csv
    campos = [k for k in nucleos[0].keys() if not k.startswith("_")]
    with open(caminho, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=campos)
        w.writeheader()
        for n in nucleos:
            w.writerow({k: n[k] for k in campos})
    log.info("CSV exportado: %s  (%d linhas)" % (caminho, len(nucleos)))


def exportar_shp_geopandas(nucleos, caminho):
    try:
        import geopandas as gpd
        import pandas as pd
        from shapely.geometry import shape
    except ImportError:
        log.warning("geopandas nao instalado - SHP ignorado")
        return
    records = []
    for n in nucleos:
        rec = {k: v for k, v in n.items() if not k.startswith("_")}
        geom = None
        if n.get("_geom"):
            try:
                geom = shape(n["_geom"])
            except Exception:
                pass
        rec["geometry"] = geom
        records.append(rec)
    gdf = gpd.GeoDataFrame(pd.DataFrame(records), geometry="geometry", crs="EPSG:4326")
    gdf.to_file(caminho, encoding="utf-8")
    log.info("Shapefile exportado: %s" % caminho)


def exportar_shps_por_nucleo(nucleos, base_dir):
    try:
        import geopandas as gpd
        import pandas as pd
        from shapely.geometry import shape
    except ImportError:
        log.warning("geopandas nao instalado - SHPs individuais ignorados")
        return
    pasta = Path(base_dir) / "shps_por_nucleo"
    pasta.mkdir(exist_ok=True)
    ok = 0
    for n in nucleos:
        if not n.get("_geom"):
            continue
        try:
            rec = {k: v for k, v in n.items() if not k.startswith("_")}
            rec["geometry"] = shape(n["_geom"])
            gdf = gpd.GeoDataFrame([rec], geometry="geometry", crs="EPSG:4326")
            fp = str(pasta / ("nucleo_" + n["TAG"] + ".shp"))
            gdf.to_file(fp, encoding="utf-8")
            ok += 1
        except Exception as e:
            log.warning("SHP %s falhou: %s" % (n["TAG"], e))
    log.info("SHPs individuais: %d arquivos em %s" % (ok, pasta))


def gerar_qml(caminho, cfg):
    cats = [
        ("Sem dados", cfg["cor_sem_dados"], "Sem dados (0 ligacoes)"),
        ("Baixo",     cfg["cor_baixo"],     "Baixo (ate %d dias)" % cfg["urgencia_baixo"]),
        ("Medio",     cfg["cor_medio"],     "Medio (%d-%d dias)" % (cfg["urgencia_baixo"]+1, cfg["urgencia_medio"])),
        ("Alto",      cfg["cor_alto"],      "Alto (%d-%d dias)" % (cfg["urgencia_medio"]+1, cfg["urgencia_alto"])),
        ("Critico",   cfg["cor_critico"],   "Critico (>%d dias)" % cfg["urgencia_alto"]),
    ]

    def h2r(h):
        return "%d,%d,%d,200" % (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

    lines = ['<!DOCTYPE qgis PUBLIC \'http://mrcc.com/qgis.dtd\' \'SYSTEM\'>',
             '<qgis version="3.28" styleCategories="Symbology">',
             '  <renderer-v2 type="categorizedSymbol" attr="URGENCIA" enableorderby="0" forceraster="0" symbollevels="0" referencescale="-1">',
             '    <categories>']
    for i, (v, h, l) in enumerate(cats):
        lines.append('      <category render="true" value="%s" label="%s" symbol="%d" uuid="{%s}"/>' % (v, l, i, v))
    lines.append('    </categories>')
    lines.append('    <symbols>')
    for i, (v, h, l) in enumerate(cats):
        rgba = h2r(h)
        lines.append('      <symbol type="fill" alpha="1" name="%d" force_rhr="0" clip_to_extent="1">' % i)
        lines.append('        <layer locked="0" enabled="1" pass="0" class="SimpleFill">')
        lines.append('          <prop v="%s" k="color"/>' % rgba)
        lines.append('          <prop v="35,35,35,255" k="outline_color"/>')
        lines.append('          <prop v="solid" k="outline_style"/>')
        lines.append('          <prop v="0.26" k="outline_width"/>')
        lines.append('          <prop v="MM" k="outline_width_unit"/>')
        lines.append('          <prop v="solid" k="style"/>')
        lines.append('        </layer>')
        lines.append('      </symbol>')
    lines.append('    </symbols>')
    lines.append('  </renderer-v2>')
    lines.append('</qgis>')

    with open(caminho, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    log.info("QML gerado: %s" % caminho)


def gerar_relatorio(nucleos, caminho, cfg):
    ativos = [n for n in nucleos if n["LIG_TOTAL"] > 0]
    if not ativos:
        return
    tl = sum(n["LIG_TOTAL"] for n in ativos)
    tr = sum(n["EXT_TOT_M"] for n in ativos)
    tc = sum(n["C_TOTAL"] for n in ativos)
    td = sum(n["DIAS_NEC"] for n in ativos)
    pu = {}
    for n in ativos:
        pu.setdefault(n["URGENCIA"], []).append(n)
    t5c = sorted(ativos, key=lambda x: -x["C_TOTAL"])[:5]
    t5t = sorted(ativos, key=lambda x: -x["DIAS_NEC"])[:5]
    t5l = sorted(ativos, key=lambda x: -x["LIG_TOTAL"])[:5]
    agora = datetime.datetime.now().strftime("%d/%m/%Y %H:%M")
    ls = [
        "# RELATORIO TECNICO - Planejamento SABESP Santos SP",
        "**Gerado:** %s | **BDI:** %.0f%% | **Prod.:** %.1f m/eq/dia" % (agora, cfg["bdi_pct"]*100, cfg["prod_equipe_m_dia"]),
        "",
        "## 1. RESUMO EXECUTIVO",
        "| Indicador | Valor |", "|---|---|",
        "| Nucleos mapeados | %d |" % len(nucleos),
        "| Nucleos ativos | %d |" % len(ativos),
        "| Total lig. agua | %s |" % "{:,}".format(sum(n["LIG_AGUA"] for n in ativos)),
        "| Total lig. esgoto | %s |" % "{:,}".format(sum(n["LIG_ESG"] for n in ativos)),
        "| **TOTAL LIGACOES** | **%s** |" % "{:,}".format(tl),
        "| Extensao rede | %s m |" % "{:,.0f}".format(tr),
        "| **CUSTO TOTAL** | **R$ %s** |" % "{:,.2f}".format(tc),
        "| Total dias-equipe | %s |" % "{:,.0f}".format(td),
        "| Equipes p/ 1 ano | %d |" % math.ceil(td/220),
        "",
        "## 2. MAPA DE CALOR",
        "| Nivel | Criterio | Nucleos | Ligacoes | Custo |", "|---|---|---|---|---|",
    ]
    for nivel, crit in [
        ("Critico",   ">%d dias" % cfg["urgencia_alto"]),
        ("Alto",      "%d-%d dias" % (cfg["urgencia_medio"]+1, cfg["urgencia_alto"])),
        ("Medio",     "%d-%d dias" % (cfg["urgencia_baixo"]+1, cfg["urgencia_medio"])),
        ("Baixo",     "<=%d dias" % cfg["urgencia_baixo"]),
        ("Sem dados", "0 lig"),
    ]:
        g = pu.get(nivel, [])
        ls.append("| %s | %s | %d | %s | R$ %s |" % (
            nivel, crit, len(g),
            "{:,}".format(sum(n["LIG_TOTAL"] for n in g)),
            "{:,.0f}".format(sum(n["C_TOTAL"] for n in g))))
    ls += ["", "## 3. TOP 5 - CUSTO",
           "| # | TAG | Nome | Ligacoes | Custo | Urgencia |", "|---|---|---|---|---|---|"]
    for i, n in enumerate(t5c, 1):
        ls.append("| %d | %s | %s | %s | R$ %s | %s |" % (
            i, n["TAG"], n["NOME"][:35],
            "{:,}".format(n["LIG_TOTAL"]),
            "{:,.0f}".format(n["C_TOTAL"]), n["URGENCIA"]))
    ls += ["", "## 4. TOP 5 - PRAZO",
           "| # | TAG | Nome | Dias | Meses |", "|---|---|---|---|---|"]
    for i, n in enumerate(t5t, 1):
        ls.append("| %d | %s | %s | %s | %.1f |" % (
            i, n["TAG"], n["NOME"][:35],
            "{:,.0f}".format(n["DIAS_NEC"]), n["MESES"]))
    ls += ["", "## 5. TOP 5 - LIGACOES",
           "| # | TAG | Nome | Agua | Esgoto | Total |", "|---|---|---|---|---|---|"]
    for i, n in enumerate(t5l, 1):
        ls.append("| %d | %s | %s | %s | %s | %s |" % (
            i, n["TAG"], n["NOME"][:35],
            "{:,}".format(n["LIG_AGUA"]),
            "{:,}".format(n["LIG_ESG"]),
            "{:,}".format(n["LIG_TOTAL"])))
    with open(caminho, "w", encoding="utf-8") as f:
        f.write("\n".join(ls))
    log.info("Relatorio gerado: %s" % caminho)


def _fix_iface():
    global iface
    try:
        from qgis.utils import iface as _i
        iface = _i
        return True
    except Exception:
        return False


def _fix_plugin():
    try:
        import qgis.utils as qu
        for pname in list(getattr(qu, "plugins", {}).keys()):
            if "openpointsurvey" in pname.lower() or "qgiscommons" in pname.lower():
                try:
                    qu.unloadPlugin(pname)
                except Exception:
                    pass
    except Exception:
        pass


def _localizar_gpkg(base_dir):
    for nome in [ARQUIVO_GPKG, ARQUIVO_GPKG.replace("_", " "), "ox nucleos.gpkg", "ox_nucleos.gpkg"]:
        p = Path(base_dir) / nome
        if p.exists():
            return str(p)
    for f in Path(base_dir).glob("*.gpkg"):
        return str(f)
    return None


def _aplicar_estilo(layer, base_dir):
    qml = str(Path(base_dir) / CONFIG["output_qml"])
    if Path(qml).exists():
        ok, _ = layer.loadNamedStyle(qml)
        if ok:
            layer.triggerRepaint()
            log.info("Estilo QML aplicado OK")
        else:
            log.warning("QML encontrado mas nao aplicado")
    else:
        log.warning("QML nao encontrado: %s" % qml)


def _exportar_para_gpkg(base_dir):
    try:
        from qgis.core import QgsVectorFileWriter, QgsCoordinateTransformContext, QgsVectorLayer
        shp_path = str(Path(base_dir) / CONFIG["output_shp"])
        shp_layer = QgsVectorLayer(shp_path, "tmp_enriched", "ogr")
        if not shp_layer.isValid():
            log.warning("SHP invalido para export GPKG")
            return
        gpkg = _localizar_gpkg(base_dir)
        if not gpkg:
            log.warning("GPKG nao encontrado")
            return
        opts = QgsVectorFileWriter.SaveVectorOptions()
        opts.driverName = "GPKG"
        opts.layerName = "nucleos_enriquecido"
        opts.actionOnExistingFile = QgsVectorFileWriter.CreateOrOverwriteLayer
        err = QgsVectorFileWriter.writeAsVectorFormatV3(
            shp_layer, gpkg, QgsCoordinateTransformContext(), opts)
        if err[0] == 0:
            log.info("GPKG exportado: %s -> camada 'nucleos_enriquecido'" % gpkg)
        else:
            log.warning("GPKG export: %s" % err[1])
    except Exception as e:
        log.warning("GPKG export falhou: %s" % e)


def aplicar_no_qgis(nucleos, nome_camada=None):
    try:
        from PyQt5.QtCore import QVariant
        from qgis.core import QgsField, QgsProject, QgsVectorLayer
    except ImportError:
        log.error("PyQGIS nao disponivel - execute dentro do QGIS")
        return

    _fix_iface()
    _fix_plugin()
    base_dir = Path(PASTA_PROJETO)
    idx = {n["TAG"]: n for n in nucleos}

    CAMPOS = {
        "LIG_AGUA": QVariant.Int, "LIG_ESG": QVariant.Int, "LIG_TOTAL": QVariant.Int,
        "EXT_TOT_M": QVariant.Double, "TIPO_TER": QVariant.String, "DIFIC": QVariant.Int,
        "COEF": QVariant.Double, "METR_REAL": QVariant.Double, "C_TOTAL": QVariant.Double,
        "C_POR_M": QVariant.Double, "C_POR_LIG": QVariant.Double,
        "DIAS_NEC": QVariant.Double, "SEMANAS": QVariant.Double, "MESES": QVariant.Double,
        "EQ_30D": QVariant.Int, "URGENCIA": QVariant.String, "COR_HM": QVariant.String,
        "PRIORIDADE": QVariant.String, "RK_CUSTO": QVariant.Int,
        "RK_LIG": QVariant.Int, "PCT_TOTAL": QVariant.Double,
        "DATA_INI": QVariant.String, "DATA_FIM": QVariant.String,
    }

    # Localizar camada alvo
    layer = None
    if nome_camada:
        ls = QgsProject.instance().mapLayersByName(nome_camada)
        if ls:
            layer = ls[0]
    if not layer:
        for nm in [NOME_CAMADA_QGIS,
                   "OX_GESTAO_AREAS_IRREGULARES_areas",
                   "OX_GEST\u00c3O_\u00c1REAS_IRREGULARES_areas"]:
            ls2 = QgsProject.instance().mapLayersByName(nm)
            if ls2:
                layer = ls2[0]
                break
    if not layer:
        for l in QgsProject.instance().mapLayers().values():
            if l.type() == 0 and l.fields().indexFromName("TAG") >= 0:
                layer = l
                log.info("Camada detectada automaticamente: %s" % l.name())
                break
    if not layer:
        _fix_iface()
        if "iface" in globals() and iface:
            layer = iface.activeLayer()

    # ESTRATEGIA 1: editar camada existente
    if layer:
        log.info("Camada alvo: %s  (%d features)" % (layer.name(), layer.featureCount()))
        try:
            layer.startEditing()
            exist = {f.name() for f in layer.fields()}
            novos = [QgsField(n, t) for n, t in CAMPOS.items() if n not in exist]
            if novos:
                layer.dataProvider().addAttributes(novos)
                layer.updateFields()
                log.info("  %d campos adicionados" % len(novos))
            for feat in layer.getFeatures():
                try:
                    tag = str(feat.attribute("TAG")).strip()
                    if tag not in idx:
                        continue
                    n = idx[tag]
                    changes = {}
                    for campo in CAMPOS:
                        fi = layer.fields().indexFromName(campo)
                        if fi >= 0 and campo in n:
                            changes[fi] = n[campo]
                    if changes:
                        layer.changeAttributeValues(feat.id(), changes)
                except Exception as e:
                    log.warning("feat %s: %s" % (feat.id(), e))
            layer.commitChanges()
            log.info("ESTRATEGIA 1 OK - atributos aplicados na camada existente")
            _aplicar_estilo(layer, base_dir)
            _exportar_para_gpkg(base_dir)
            return
        except Exception as e:
            try:
                layer.rollBack()
            except Exception:
                pass
            log.warning("Estrategia 1 falhou: %s  -> Estrategia 2" % e)

    # ESTRATEGIA 2: nova camada a partir do SHP
    shp = str(base_dir / CONFIG["output_shp"])
    nova = QgsVectorLayer(shp, "Nucleos_Planejamento", "ogr")
    if not nova.isValid():
        log.error("SHP invalido para Estrategia 2")
        return
    QgsProject.instance().addMapLayer(nova)
    log.info("Camada Nucleos_Planejamento adicionada (%d features)" % nova.featureCount())
    _aplicar_estilo(nova, base_dir)
    _exportar_para_gpkg(base_dir)


def main():
    log.info("=" * 60)
    log.info("PLANEJAMENTO DE NUCLEOS - SABESP SANTOS SP  v3.0")
    log.info("=" * 60)

    base_dir = Path(PASTA_PROJETO)
    geojson = base_dir / ARQUIVO_GEOJSON
    if not geojson.exists():
        try:
            geojson = Path(__file__).parent / ARQUIVO_GEOJSON
        except Exception:
            geojson = Path.cwd() / ARQUIVO_GEOJSON
    if not geojson.exists():
        log.error("GeoJSON nao encontrado: %s" % geojson)
        return

    nucleos = enriquecer_nucleos(str(geojson), CONFIG)
    nucleos = adicionar_rankings(nucleos, CONFIG)
    ativos = [n for n in nucleos if n["LIG_TOTAL"] > 0]
    log.info("  Nucleos ativos: %d" % len(ativos))
    log.info("  Total ligacoes: %s" % "{:,}".format(sum(n["LIG_TOTAL"] for n in ativos)))
    log.info("  Custo total:    R$ %s" % "{:,.0f}".format(sum(n["C_TOTAL"] for n in ativos)))

    exportar_csv(nucleos, str(base_dir / CONFIG["output_csv"]))
    exportar_shp_geopandas(nucleos, str(base_dir / CONFIG["output_shp"]))
    if GERAR_SHP_POR_NUCLEO:
        exportar_shps_por_nucleo(nucleos, base_dir)
    gerar_qml(str(base_dir / CONFIG["output_qml"]), CONFIG)
    gerar_relatorio(nucleos, str(base_dir / CONFIG["output_md"]), CONFIG)

    try:
        import qgis
        log.info("QGIS detectado - aplicando na camada...")
        aplicar_no_qgis(nucleos, NOME_CAMADA_QGIS)
    except ImportError:
        log.info("Modo standalone - QGIS nao disponivel")

    log.info("=" * 60)
    log.info("CONCLUIDO!")
    log.info("  CSV:       %s" % (base_dir / CONFIG["output_csv"]))
    log.info("  QML:       %s" % (base_dir / CONFIG["output_qml"]))
    log.info("  Relatorio: %s" % (base_dir / CONFIG["output_md"]))
    log.info("=" * 60)
    return nucleos


if __name__ == "__main__":
    main()
