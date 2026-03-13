#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════╗
║  PLANEJAMENTO DE MEDIÇÃO E LIGAÇÃO — NÚCLEOS SANTOS SP · SABESP     ║
║  Script PyQGIS + Standalone (geopandas/shapely)                     ║
║  Versão: 2.1  |  Data: 2026-03  |  Encoding: UTF-8                  ║
╚══════════════════════════════════════════════════════════════════════╝

MODO DE USO:
  1) No QGIS — Console Python (copie e cole ou use o botão "Run Script"):
       exec(open(r'C:/caminho/para/nucleos_planejamento_qgis.py').read())

  2) Standalone (sem QGIS):
       python3 nucleos_planejamento_qgis.py

ATENÇÃO — CONFIGURE O CAMINHO ABAIXO antes de executar:
  Ajuste a variável SCRIPT_DIR e INPUT_GEOJSON na seção CONFIG.
"""

# ══════════════════════════════════════════════════════════════════════════════
# ▶▶ CONFIGURE AQUI — caminhos para os seus arquivos ◀◀
# ══════════════════════════════════════════════════════════════════════════════
# Pasta onde estão os arquivos de entrada e onde serão salvos os resultados.
# Use barras normais (/) ou dupla barra invertida (\\) no Windows.
# Exemplos:
#   PASTA_PROJETO = r'C:/Users/felip/Documents/Santos_SABESP'
#   PASTA_PROJETO = r'D:/GIS/Santos'
PASTA_PROJETO = r'C:/Users/felip/Documents/Santos_SABESP'

# Nome do arquivo GeoJSON de núcleos (deve estar em PASTA_PROJETO)
ARQUIVO_GEOJSON = 'AREAS_IRREGULARES_ENRIQUECIDO.geojson'

# Nome do arquivo GPKG (para join/estilo QGIS)
ARQUIVO_GPKG = 'ox_nucleos.gpkg'
# ══════════════════════════════════════════════════════════════════════════════

import os, sys, math, json, datetime, logging
from pathlib import Path

# ─── LOGGING ──────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    datefmt='%H:%M:%S'
)
log = logging.getLogger('nucleos')

# ─── Resolve pasta do projeto ─────────────────────────────────────────────────
def _resolver_pasta():
    """Determina a pasta base — funciona no QGIS (exec), standalone e linha de cmd."""
    try:
        p = Path(PASTA_PROJETO)
        if not p.exists():
            p.mkdir(parents=True, exist_ok=True)
            log.warning(f'Pasta criada: {p}')
        return p
    except Exception:
        pass
    try:
        return Path(__file__).parent
    except NameError:
        pass
    return Path.cwd()

# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 1: CONFIGURAÇÃO — altere aqui os parâmetros do projeto
# ══════════════════════════════════════════════════════════════════════════════
CONFIG = {
    # ── Arquivos de entrada ──────────────────────────────────────────────────
    'input_gpkg':    ARQUIVO_GPKG,
    'input_geojson': ARQUIVO_GEOJSON,
    'layer_areas':   'OX_GESTÃO_ÁREAS_IRREGULARES_areas',
    'layer_pts':     'OX_GESTÃO_ÁREAS_IRREGULARES_pts',

    # ── Arquivos de saída ────────────────────────────────────────────────────
    'output_shp':    'nucleos_enriquecido.shp',
    'output_csv':    'nucleos_enriquecido.csv',
    'output_qml':    'nucleos_heatmap.qml',
    'output_md':     'relatorio_tecnico.md',
    'output_xlsx':   'plano_completo.xlsx',

    # ── Parâmetros de estimativa de rede ────────────────────────────────────
    'metros_por_ligacao':       6.0,   # metros de rede por ligação (água ou esgoto)

    # ── Produtividade ────────────────────────────────────────────────────────
    'prod_equipe_m_dia':        6.0,   # metros/equipe/dia — assentamento rede
    'prod_ligacao_equipe_dia':  4.0,   # ligações/equipe/dia — ramais domiciliares
    'dias_uteis_mes':           22,
    'equipes_por_nucleo':       1,     # pode ajustar por núcleo

    # ── Custos unitários (SINAPI 2026) ───────────────────────────────────────
    'custo_tubo_dn200':         200.12,  # R$/m
    'custo_tubo_dn300':         260.00,  # R$/m
    'custo_escavacao_m3':        30.78,  # R$/m³
    'custo_reaterro_m3':         19.98,  # R$/m³
    'custo_pv_un':             3078.00,  # R$/un
    'custo_ramal_esgoto':       850.00,  # R$/un
    'custo_ramal_agua':         650.00,  # R$/un
    'custo_pavim_cimentado_m2':  89.00,  # R$/m²
    'custo_pavim_cbuq_m2':      156.00,  # R$/m²
    'custo_fixo_mobilizacao':  5000.00,  # R$ por núcleo
    'bdi_pct':                   0.25,   # 25%

    # ── Geometria de vala ────────────────────────────────────────────────────
    'largura_vala':              0.75,   # m
    'prof_media_vala':           1.75,   # m
    'fator_pv_rede':            16.0,    # 1 PV a cada 16m de rede
    'pct_cimentado':             0.87,
    'pct_cbuq':                  0.13,

    # ── Limites de urgência (dias) ───────────────────────────────────────────
    'urgencia_baixo':            30,
    'urgencia_medio':            90,
    'urgencia_alto':            180,
    # acima de 180 = Crítico

    # ── Cores do mapa de calor (hex sem #) ──────────────────────────────────
    'cor_sem_dados':  'AAAAAA',
    'cor_baixo':      '00C853',
    'cor_medio':      'FFD600',
    'cor_alto':       'FF6D00',
    'cor_critico':    'D50000',

    # ── Data de início do projeto ────────────────────────────────────────────
    'data_inicio':    datetime.date(2026, 3, 16),
}

# ── Classificação de terreno por setor ─────────────────────────────────────
TERRENO_CLASSIFICACAO = {
    'MORRO':       ('Montanhoso',    5, 1.40),
    'MONTE':       ('Montanhoso',    5, 1.40),
    'PENHA':       ('Montanhoso',    4, 1.35),
    'CRUZEIRO':    ('Montanhoso',    4, 1.30),
    'DIQUE':       ('Alagado/Dique', 4, 1.30),
    'PALAFITA':    ('Alagado/Dique', 4, 1.30),
    'PANTANAL':    ('Alagado/Dique', 3, 1.25),
    'NOROESTE':    ('Urbano Denso',  3, 1.15),
    'ALEMOA':      ('Urbano Denso',  3, 1.15),
    'LESTE':       ('Urbano Misto',  2, 1.10),
    'SAO BENTO':   ('Urbano Misto',  2, 1.05),
    'PROGRESSO':   ('Urbano Misto',  2, 1.05),
    'CANELEIRA':   ('Urbano',        2, 1.08),
    'MARAPE':      ('Montanhoso',    4, 1.30),
}
TERRENO_PADRAO = ('Urbano', 2, 1.10)

# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 2: FUNÇÕES AUXILIARES
# ══════════════════════════════════════════════════════════════════════════════

def classificar_terreno(setor: str, nome: str) -> tuple:
    """Retorna (tipo_terreno, dificuldade, coef_terreno) baseado no setor/nome."""
    texto = (str(setor) + ' ' + str(nome)).upper()
    for palavra, classificacao in TERRENO_CLASSIFICACAO.items():
        if palavra in texto:
            return classificacao
    return TERRENO_PADRAO


def calcular_nucleo(tag: str, nome: str, setor: str, agua: float,
                    esgoto: float, domic: float, cfg: dict) -> dict:
    """
    Calcula todos os atributos de planejamento para um núcleo.

    Parâmetros
    ----------
    tag    : Código identificador do núcleo
    nome   : Nome do núcleo
    setor  : Setor SABESP (ex: ST-CRUZEIRO)
    agua   : Ligações de água a regularizar
    esgoto : Ligações de esgoto a regularizar
    domic  : Total de domicílios SABESP
    cfg    : Dicionário CONFIG

    Retorna
    -------
    dict com todos os campos calculados
    """
    lig_agua   = float(agua or 0)
    lig_esgoto = float(esgoto or 0)
    lig_total  = lig_agua + lig_esgoto

    # ── 1. REDE ESTIMADA (6m/ligação) ────────────────────────────────────────
    ext_agua   = lig_agua   * cfg['metros_por_ligacao']
    ext_esgoto = lig_esgoto * cfg['metros_por_ligacao']
    ext_total  = ext_agua + ext_esgoto

    # ── 2. MEDIÇÃO / TRECHO ───────────────────────────────────────────────────
    tipo_ter, dific, coef = classificar_terreno(setor, nome)
    metragem_real = ext_total * coef

    # Volumes de escavação
    vol_escav = metragem_real * cfg['largura_vala'] * cfg['prof_media_vala']
    vol_reat  = vol_escav * 0.72

    # PVs
    n_pvs = max(1, round(ext_total / cfg['fator_pv_rede'])) if ext_total > 0 else 0

    # Pavimentação
    area_pav      = metragem_real * 1.20
    area_pav_cim  = area_pav * cfg['pct_cimentado']
    area_pav_cbu  = area_pav * cfg['pct_cbuq']

    # ── 3. CUSTOS ─────────────────────────────────────────────────────────────
    c = cfg
    custo_rede_ag  = ext_agua   * c['custo_tubo_dn200']
    custo_rede_es  = ext_esgoto * c['custo_tubo_dn200']
    custo_escav    = vol_escav  * c['custo_escavacao_m3']
    custo_reat     = vol_reat   * c['custo_reaterro_m3']
    custo_pvs      = n_pvs      * c['custo_pv_un']
    custo_ram_ag   = lig_agua   * c['custo_ramal_agua']
    custo_ram_es   = lig_esgoto * c['custo_ramal_esgoto']
    custo_pavim    = area_pav_cim * c['custo_pavim_cimentado_m2'] + \
                     area_pav_cbu * c['custo_pavim_cbuq_m2']
    custo_fixo     = c['custo_fixo_mobilizacao']

    subtotal   = (custo_rede_ag + custo_rede_es + custo_escav + custo_reat +
                  custo_pvs + custo_ram_ag + custo_ram_es + custo_pavim + custo_fixo)
    custo_bdi  = subtotal * c['bdi_pct']
    custo_total = subtotal + custo_bdi

    custo_por_m   = custo_total / metragem_real if metragem_real > 0 else 0
    custo_por_lig = custo_total / lig_total     if lig_total     > 0 else 0
    eficiencia    = (lig_total / custo_total * 1000) if custo_total > 0 else 0

    # ── 4. TEMPO DE EXECUÇÃO (mapa de calor) ─────────────────────────────────
    prod_dia = c['prod_equipe_m_dia'] * c['equipes_por_nucleo']
    dias     = metragem_real / prod_dia if prod_dia > 0 and metragem_real > 0 else 0
    semanas  = dias / 5
    meses    = dias / c['dias_uteis_mes']

    equipes_30d = math.ceil(dias / 30) if dias > 0 else 0

    # ── 5. CLASSIFICAÇÃO URGÊNCIA ─────────────────────────────────────────────
    if lig_total == 0 or dias == 0:
        urgencia  = 'Sem dados'
        cor_hm    = c['cor_sem_dados']
        prioridade = 'Sem dados'
    elif dias <= c['urgencia_baixo']:
        urgencia  = 'Baixo'
        cor_hm    = c['cor_baixo']
    elif dias <= c['urgencia_medio']:
        urgencia  = 'Médio'
        cor_hm    = c['cor_medio']
    elif dias <= c['urgencia_alto']:
        urgencia  = 'Alto'
        cor_hm    = c['cor_alto']
    else:
        urgencia  = 'Crítico'
        cor_hm    = c['cor_critico']

    return {
        # Identificação
        'tag':          str(tag),
        'nome':         str(nome)[:60],
        'setor':        str(setor),
        # Ligações
        'lig_agua':     int(lig_agua),
        'lig_esgoto':   int(lig_esgoto),
        'lig_total':    int(lig_total),
        'domic':        int(domic or 0),
        # Rede estimada (6m/lig)
        'ext_ag_m':     round(ext_agua,   1),
        'ext_es_m':     round(ext_esgoto, 1),
        'ext_tot_m':    round(ext_total,  1),
        # Medição / trecho
        'tipo_ter':     tipo_ter,
        'dific':        dific,
        'coef':         round(coef, 2),
        'metr_real':    round(metragem_real, 1),
        'vol_escav':    round(vol_escav, 1),
        'vol_reat':     round(vol_reat, 1),
        'n_pvs':        n_pvs,
        'area_pav':     round(area_pav, 1),
        # Custos (R$)
        'c_red_ag':     round(custo_rede_ag, 2),
        'c_red_es':     round(custo_rede_es, 2),
        'c_escav':      round(custo_escav, 2),
        'c_reat':       round(custo_reat, 2),
        'c_pvs':        round(custo_pvs, 2),
        'c_ram_ag':     round(custo_ram_ag, 2),
        'c_ram_es':     round(custo_ram_es, 2),
        'c_pavim':      round(custo_pavim, 2),
        'c_fixo':       round(custo_fixo, 2),
        'c_subtotal':   round(subtotal, 2),
        'c_bdi':        round(custo_bdi, 2),
        'c_total':      round(custo_total, 2),
        'c_por_m':      round(custo_por_m, 2),
        'c_por_lig':    round(custo_por_lig, 2),
        'eficiencia':   round(eficiencia, 4),
        # Mapa de calor / tempo
        'dias_nec':     round(dias, 1),
        'semanas':      round(semanas, 1),
        'meses':        round(meses, 1),
        'eq_30d':       equipes_30d,
        'urgencia':     urgencia,
        'cor_hm':       '#' + cor_hm,
        'cor_hm_hex':   cor_hm,
    }


def enriquecer_nucleos(geojson_path: str, cfg: dict) -> list:
    """Lê o GeoJSON de núcleos e retorna lista de dicionários enriquecidos."""
    import json
    log.info(f'Lendo GeoJSON: {geojson_path}')
    with open(geojson_path, encoding='utf-8') as f:
        gj = json.load(f)

    nucleos = []
    vistos  = set()
    for feat in gj.get('features', []):
        p   = feat.get('properties', {})
        tag = str(p.get('TAG', '')).strip()
        if not tag or tag in vistos:
            continue
        vistos.add(tag)

        resultado = calcular_nucleo(
            tag    = tag,
            nome   = p.get('NOME', p.get('NUCLEOSBSP', '')),
            setor  = p.get('SETOR_ABST', ''),
            agua   = p.get('AGUA_REGULARIZAR', 0),
            esgoto = p.get('ESGOTO_REGULARIZAR', 0),
            domic  = p.get('DOMIC_SBSP', 0),
            cfg    = cfg,
        )
        resultado['municipio'] = p.get('MUNICIPIO', '')
        resultado['geom']      = feat.get('geometry')  # preservar geometria
        nucleos.append(resultado)

    log.info(f'  {len(nucleos)} núcleos carregados')
    return nucleos


def adicionar_rankings(nucleos: list) -> list:
    """Adiciona colunas de ranking e comparativo."""
    ativos = [n for n in nucleos if n['lig_total'] > 0]

    # Rankings
    por_custo = sorted(ativos, key=lambda x: -x['c_total'])
    por_lig   = sorted(ativos, key=lambda x: -x['lig_total'])
    por_tempo = sorted(ativos, key=lambda x: -x['dias_nec'])

    rk_custo = {n['tag']: i+1 for i, n in enumerate(por_custo)}
    rk_lig   = {n['tag']: i+1 for i, n in enumerate(por_lig)}
    rk_tempo = {n['tag']: i+1 for i, n in enumerate(por_tempo)}

    total_custo = sum(n['c_total'] for n in ativos)
    avg_lig     = sum(n['lig_total'] for n in ativos) / len(ativos) if ativos else 1
    avg_ef      = sum(n['eficiencia'] for n in ativos) / len(ativos) if ativos else 1

    for n in nucleos:
        tag = n['tag']
        n['rk_custo']    = rk_custo.get(tag, 0)
        n['rk_lig']      = rk_lig.get(tag, 0)
        n['rk_tempo']    = rk_tempo.get(tag, 0)
        n['pct_total']   = round(n['c_total'] / total_custo * 100, 3) if total_custo > 0 else 0
        # Prioridade
        if n['eficiencia'] > avg_ef and n['lig_total'] > avg_lig:
            n['prioridade'] = 'Alta'
        elif n['eficiencia'] > avg_ef / 2 or n['lig_total'] > avg_lig / 2:
            n['prioridade'] = 'Média'
        elif n['lig_total'] > 0:
            n['prioridade'] = 'Baixa'
        else:
            n['prioridade'] = 'Sem dados'

    return nucleos


# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 3: EXPORTAÇÃO SHAPEFILE / CSV (modo standalone com geopandas)
# ══════════════════════════════════════════════════════════════════════════════

def exportar_csv(nucleos: list, caminho: str):
    """Exporta CSV compatível com QGIS (sem coluna geom)."""
    import csv
    if not nucleos:
        return
    campos = [k for k in nucleos[0].keys() if k not in ('geom',)]
    with open(caminho, 'w', newline='', encoding='utf-8-sig') as f:
        writer = csv.DictWriter(f, fieldnames=campos)
        writer.writeheader()
        for n in nucleos:
            linha = {k: n[k] for k in campos}
            writer.writerow(linha)
    log.info(f'CSV exportado: {caminho}  ({len(nucleos)} linhas)')


def exportar_shp_geopandas(nucleos: list, caminho: str):
    """
    Exporta Shapefile usando geopandas (requer geopandas instalado).
    Os pontos são extraídos da geometria GeoJSON dos núcleos.
    """
    try:
        import geopandas as gpd
        from shapely.geometry import shape
        import pandas as pd
    except ImportError:
        log.warning('geopandas não instalado — exportando apenas CSV')
        return

    records = []
    for n in nucleos:
        rec  = {k: v for k, v in n.items() if k != 'geom'}
        geom = None
        if n.get('geom'):
            try:
                geom = shape(n['geom'])
            except Exception:
                pass
        rec['geometry'] = geom
        records.append(rec)

    df  = pd.DataFrame(records)
    gdf = gpd.GeoDataFrame(df, geometry='geometry', crs='EPSG:4326')
    gdf.to_file(caminho, encoding='utf-8')
    log.info(f'Shapefile exportado: {caminho}')


# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 4: QGIS — ADICIONAR ATRIBUTOS À CAMADA ATIVA
# ══════════════════════════════════════════════════════════════════════════════

def aplicar_no_qgis(nucleos: list, nome_camada: str = None):
    """
    Estrategia dupla:
      1) Tenta editar camada ativa se for editavel (startEditing OK)
      2) Se somente leitura (GPKG locked, WMS, etc.),
         carrega nucleos_enriquecido.shp como nova camada com estilo QML.
    """
    try:
        from qgis.core import (QgsProject, QgsVectorLayer, QgsField, QgsVectorFileWriter)
        from PyQt5.QtCore import QVariant
    except ImportError:
        log.error('PyQGIS nao disponivel — execute dentro do QGIS')
        return

    base_dir = _resolver_pasta()
    idx_nucleos = {n['tag']: n for n in nucleos}

    campos_tipos = {
        'lig_agua':  QVariant.Int,    'lig_esgoto': QVariant.Int,
        'lig_total': QVariant.Int,    'ext_ag_m':   QVariant.Double,
        'ext_es_m':  QVariant.Double, 'ext_tot_m':  QVariant.Double,
        'tipo_ter':  QVariant.String, 'dific':      QVariant.Int,
        'coef':      QVariant.Double, 'metr_real':  QVariant.Double,
        'c_total':   QVariant.Double, 'c_por_m':    QVariant.Double,
        'c_por_lig': QVariant.Double, 'dias_nec':   QVariant.Double,
        'semanas':   QVariant.Double, 'meses':      QVariant.Double,
        'eq_30d':    QVariant.Int,    'urgencia':   QVariant.String,
        'cor_hm':    QVariant.String, 'prioridade': QVariant.String,
        'rk_custo':  QVariant.Int,    'rk_lig':     QVariant.Int,
        'pct_total': QVariant.Double,
    }

    # Obtém camada de referência
    if nome_camada:
        layers = QgsProject.instance().mapLayersByName(nome_camada)
        ref_layer = layers[0] if layers else None
    else:
        ref_layer = iface.activeLayer()

    if ref_layer:
        log.info(f'Camada de referencia: {ref_layer.name()}  ({ref_layer.featureCount()} features)')

    # ── ESTRATEGIA 1: editar camada existente ─────────────────────────────
    if ref_layer and ref_layer.isEditable() or (ref_layer and ref_layer.startEditing()):
        try:
            campos_existentes = {f.name() for f in ref_layer.fields()}
            novos = [QgsField(nome, tipo) for nome, tipo in campos_tipos.items()
                     if nome not in campos_existentes]
            if novos:
                ref_layer.dataProvider().addAttributes(novos)
                ref_layer.updateFields()
                log.info(f'  {len(novos)} campos adicionados')

            for feature in ref_layer.getFeatures():
                try:
                    tag = str(feature["TAGS"] or "").strip()
                except Exception:
                    tag = ""
                nucleo = idx_nucleos.get(tag)
                if not nucleo:
                    continue
                for campo in campos_tipos:
                    if campo in nucleo:
                        feature[campo] = nucleo[campo]
                ref_layer.updateFeature(feature)

            ref_layer.commitChanges()
            log.info("ESTRATEGIA 1 OK — atributos aplicados na camada existente")
            _aplicar_estilo(ref_layer, base_dir)
            return
        except Exception as e:
            log.warning(f"Estrategia 1 falhou: {e}")
            try:
                ref_layer.rollBack()
            except Exception:
                pass

    # ── ESTRATEGIA 2: nova camada a partir do SHP gerado ──────────────────
    log.info("ESTRATEGIA 2 — carregando SHP gerado como nova camada...")
    shp_path = str(base_dir / CONFIG["output_shp"])
    if not os.path.exists(shp_path):
        log.error(f"SHP nao encontrado: {shp_path}")
        log.error("Execute main() primeiro para gerar o SHP.")
        return

    nova = QgsVectorLayer(shp_path, "Nucleos_Planejamento", "ogr")
    if not nova.isValid():
        log.error(f"Falha ao carregar: {shp_path}")
        return

    QgsProject.instance().addMapLayer(nova)
    log.info(f"✓ Camada adicionada: Nucleos_Planejamento  ({nova.featureCount()} features)")
    _aplicar_estilo(nova, base_dir)


def _aplicar_estilo(layer, base_dir):
    """Aplica QML e repinta a camada."""
    qml_path = str(base_dir / CONFIG["output_qml"])
    if os.path.exists(qml_path):
        layer.loadNamedStyle(qml_path)
        layer.triggerRepaint()
        try:
            iface.layerTreeView().refreshLayerSymbology(layer.id())
        except Exception:
            pass
        log.info(f"✓ Estilo QML aplicado: {qml_path}")
    else:
        log.warning(f"QML nao encontrado: {qml_path}")


def gerar_qml(caminho: str, cfg: dict):
    """
    Gera arquivo QML para QGIS com simbologia categorizada por urgência.
    Cada categoria recebe uma cor do mapa de calor.
    """
    categorias = [
        ('Sem dados', cfg['cor_sem_dados'], '170,170,170,255', 'Sem dados (0 ligações)'),
        ('Baixo',     cfg['cor_baixo'],     '0,200,83,255',    f"Baixo (≤{cfg['urgencia_baixo']} dias)"),
        ('Médio',     cfg['cor_medio'],     '255,214,0,255',   f"Médio ({cfg['urgencia_baixo']+1}-{cfg['urgencia_medio']} dias)"),
        ('Alto',      cfg['cor_alto'],      '255,109,0,255',   f"Alto ({cfg['urgencia_medio']+1}-{cfg['urgencia_alto']} dias)"),
        ('Crítico',   cfg['cor_critico'],   '213,0,0,255',     f"Crítico (>{cfg['urgencia_alto']} dias)"),
    ]

    def hex2rgba(h):
        r = int(h[0:2],16); g = int(h[2:4],16); b = int(h[4:6],16)
        return f'{r},{g},{b},180'

    cats_xml = ''
    for valor, hex_cor, _, label in categorias:
        rgba = hex2rgba(hex_cor)
        cats_xml += f'''
    <category render="true" value="{valor}" label="{label}" symbol="0" uuid="{{{valor}}}"/>'''

    syms_xml = ''
    for i, (valor, hex_cor, _, _) in enumerate(categorias):
        rgba = hex2rgba(hex_cor)
        syms_xml += f'''
    <symbol name="{i}" force_rhr="0" clip_to_extent="1" alpha="0.85" type="fill" frame_rate="10" is_animated="0">
      <data_defined_properties>
        <Option type="Map"/>
      </data_defined_properties>
      <layer enabled="1" locked="0" class="SimpleFill" pass="0" id="">
        <Option type="Map">
          <Option name="border_width_map_unit_scale" value="3x:0,0,0,0,0,0" type="QString"/>
          <Option name="color" value="{rgba}" type="QString"/>
          <Option name="joinstyle" value="miter" type="QString"/>
          <Option name="offset" value="0,0" type="QString"/>
          <Option name="offset_map_unit_scale" value="3x:0,0,0,0,0,0" type="QString"/>
          <Option name="offset_unit" value="MM" type="QString"/>
          <Option name="outline_color" value="35,35,35,255" type="QString"/>
          <Option name="outline_style" value="solid" type="QString"/>
          <Option name="outline_width" value="0.26" type="QString"/>
          <Option name="outline_width_unit" value="MM" type="QString"/>
          <Option name="style" value="solid" type="QString"/>
        </Option>
      </layer>
    </symbol>'''

    # Mapeamento categoria → símbolo
    cat_sym_xml = ''
    for i, (valor, _, _, _) in enumerate(categorias):
        cat_sym_xml += f'\n    <catmap value="{valor}" symbol="{i}"/>'

    qml = f'''<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>
<qgis version="3.28" styleCategories="Symbology|Labeling">
  <renderer-v2 type="categorizedSymbol" attr="urgencia" enableorderby="0" forceraster="0" symbollevels="0" referencescale="-1">
    <categories>{cats_xml}
    </categories>
    <symbols>{syms_xml}
    </symbols>
    <source-symbol>
      <symbol name="0" force_rhr="0" clip_to_extent="1" alpha="1" type="fill" frame_rate="10" is_animated="0">
        <data_defined_properties><Option type="Map"/></data_defined_properties>
        <layer enabled="1" locked="0" class="SimpleFill" pass="0" id="">
          <Option type="Map">
            <Option name="color" value="125,139,143,255" type="QString"/>
            <Option name="style" value="solid" type="QString"/>
            <Option name="outline_style" value="solid" type="QString"/>
            <Option name="outline_width" value="0.26" type="QString"/>
          </Option>
        </layer>
      </symbol>
    </source-symbol>
    <rotation/>
    <sizescale/>
  </renderer-v2>
  <labeling type="simple">
    <settings calloutType="simple">
      <text-style fontSize="8" fontFamily="Arial" textColor="0,0,0,255"
                  fieldName="tag || '\\n' || lig_total || ' lig'" isExpression="1">
        <text-buffer bufferEnabled="1" bufferColor="255,255,255,200" bufferSize="1"/>
      </text-style>
      <placement predefinedPositionOrder="TR,TL,BR,BL,R,L,TSR,BSR"
                 placement="0" centroidInside="0" dist="0" offsetType="0"/>
      <rendering fontMinPixelSize="3" drawLabels="1" scaleVisibility="1"
                 minScale="1" maxScale="50000"/>
    </settings>
  </labeling>
</qgis>'''

    with open(caminho, 'w', encoding='utf-8') as f:
        f.write(qml)
    log.info(f'QML gerado: {caminho}')


# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 6: RELATÓRIO TÉCNICO EM MARKDOWN
# ══════════════════════════════════════════════════════════════════════════════

def gerar_relatorio(nucleos: list, caminho: str, cfg: dict):
    """Gera relatório técnico executivo em Markdown."""
    ativos   = [n for n in nucleos if n['lig_total'] > 0]
    if not ativos:
        log.warning('Nenhum núcleo ativo para gerar relatório')
        return

    total_lig   = sum(n['lig_total'] for n in ativos)
    total_rede  = sum(n['ext_tot_m'] for n in ativos)
    total_custo = sum(n['c_total']   for n in ativos)
    total_dias  = sum(n['dias_nec']  for n in ativos)

    por_urgencia = {}
    for n in ativos:
        por_urgencia.setdefault(n['urgencia'], []).append(n)

    top5_custo = sorted(ativos, key=lambda x: -x['c_total'])[:5]
    top5_tempo = sorted(ativos, key=lambda x: -x['dias_nec'])[:5]
    top5_lig   = sorted(ativos, key=lambda x: -x['lig_total'])[:5]

    agora = datetime.datetime.now().strftime('%d/%m/%Y %H:%M')

    linhas = [
        f'# 📋 RELATÓRIO TÉCNICO — Planejamento de Ligações SABESP Santos SP',
        f'',
        f'**Gerado em:** {agora}  ',
        f'**Produtividade:** {cfg["prod_equipe_m_dia"]} m/equipe/dia  ',
        f'**Estimativa rede:** {cfg["metros_por_ligacao"]} m por ligação  ',
        f'**BDI:** {cfg["bdi_pct"]*100:.0f}%  ',
        f'',
        f'---',
        f'',
        f'## 1. RESUMO EXECUTIVO',
        f'',
        f'| Indicador | Valor |',
        f'|---|---|',
        f'| Núcleos mapeados | {len(nucleos)} |',
        f'| Núcleos com obra pendente | {len(ativos)} |',
        f'| **Total ligações água** | **{sum(n["lig_agua"] for n in ativos):,}** |',
        f'| **Total ligações esgoto** | **{sum(n["lig_esgoto"] for n in ativos):,}** |',
        f'| **Total ligações GERAL** | **{total_lig:,}** |',
        f'| Extensão total de rede | {total_rede:,.0f} m |',
        f'| **Custo total estimado** | **R$ {total_custo:,.2f}** |',
        f'| Total dias-equipe necessários | {total_dias:,.0f} |',
        f'| Equipes simultâneas para 1 ano | {math.ceil(total_dias/220)} |',
        f'',
        f'---',
        f'',
        f'## 2. DISTRIBUIÇÃO DO MAPA DE CALOR',
        f'',
        f'| Nível | Critério | Núcleos | Ligações | Custo (R$) |',
        f'|---|---|---|---|---|',
    ]

    for nivel, criterio, cor in [
        ('🔴 Crítico', f'>{cfg["urgencia_alto"]} dias', 'D50000'),
        ('🟠 Alto',    f'{cfg["urgencia_medio"]+1}-{cfg["urgencia_alto"]} dias', 'FF6D00'),
        ('🟡 Médio',   f'{cfg["urgencia_baixo"]+1}-{cfg["urgencia_medio"]} dias', 'FFD600'),
        ('🟢 Baixo',   f'≤{cfg["urgencia_baixo"]} dias', '00C853'),
        ('⬜ Sem dados','0 ligações','AAAAAA'),
    ]:
        urg_key = nivel.split(' ',1)[1].strip()
        grupo   = por_urgencia.get(urg_key, [])
        n_lig   = sum(x['lig_total'] for x in grupo)
        n_cust  = sum(x['c_total']   for x in grupo)
        linhas.append(f'| {nivel} | {criterio} | {len(grupo)} | {n_lig:,} | R$ {n_cust:,.0f} |')

    linhas += [
        f'',
        f'---',
        f'',
        f'## 3. TOP 5 — MAIOR CUSTO',
        f'',
        f'| # | TAG | Nome | Ligações | Custo Total | Urgência |',
        f'|---|---|---|---|---|---|',
    ]
    for i, n in enumerate(top5_custo, 1):
        linhas.append(f'| {i} | {n["tag"]} | {n["nome"][:35]} | {n["lig_total"]:,} | R$ {n["c_total"]:,.0f} | {n["urgencia"]} |')

    linhas += [
        f'',
        f'## 4. TOP 5 — MAIOR PRAZO DE EXECUÇÃO',
        f'',
        f'| # | TAG | Nome | Dias | Meses | Urgência |',
        f'|---|---|---|---|---|---|',
    ]
    for i, n in enumerate(top5_tempo, 1):
        linhas.append(f'| {i} | {n["tag"]} | {n["nome"][:35]} | {n["dias_nec"]:,.0f} | {n["meses"]:.1f} | {n["urgencia"]} |')

    linhas += [
        f'',
        f'## 5. TOP 5 — MAIOR VOLUME DE LIGAÇÕES',
        f'',
        f'| # | TAG | Nome | Lig. Água | Lig. Esgoto | Total | Prioridade |',
        f'|---|---|---|---|---|---|---|',
    ]
    for i, n in enumerate(top5_lig, 1):
        linhas.append(f'| {i} | {n["tag"]} | {n["nome"][:35]} | {n["lig_agua"]:,} | {n["lig_esgoto"]:,} | {n["lig_total"]:,} | {n["prioridade"]} |')

    linhas += [
        f'',
        f'---',
        f'',
        f'## 6. GANTT SIMPLIFICADO (ASCII) — 12 Maiores',
        f'',
        f'```',
        f'Núcleo                         | Semanas (cada █ = 5 dias)',
        f'-------------------------------|' + '-'*40,
    ]
    for n in sorted(ativos, key=lambda x: -x['lig_total'])[:12]:
        blocos = min(40, int(n['semanas']))
        barra  = '█' * blocos + '░' * max(0, 40 - blocos)
        nome_fmt = n['nome'][:30].ljust(30)
        linhas.append(f'{nome_fmt} | {barra} {n["semanas"]:.0f}sem')

    linhas += [
        f'```',
        f'',
        f'---',
        f'',
        f'## 7. PREMISSAS UTILIZADAS',
        f'',
        f'| Parâmetro | Valor | Unidade |',
        f'|---|---|---|',
        f'| Metros de rede por ligação | {cfg["metros_por_ligacao"]} | m/lig |',
        f'| Produtividade equipe/dia | {cfg["prod_equipe_m_dia"]} | m/eq/dia |',
        f'| BDI | {cfg["bdi_pct"]*100:.0f} | % |',
        f'| Tubo PVC DN200 | R$ {cfg["custo_tubo_dn200"]:.2f} | R$/m |',
        f'| PV Aduela 2M | R$ {cfg["custo_pv_un"]:.2f} | R$/un |',
        f'| Ramal esgoto | R$ {cfg["custo_ramal_esgoto"]:.2f} | R$/un |',
        f'| Dias úteis/mês | {cfg["dias_uteis_mes"]} | d |',
        f'',
        f'---',
        f'*Relatório gerado automaticamente por nucleos_planejamento_qgis.py*',
    ]

    with open(caminho, 'w', encoding='utf-8') as f:
        f.write('\n'.join(linhas))
    log.info(f'Relatório gerado: {caminho}')


# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 7: GERAÇÃO DO EXCEL (openpyxl — standalone)
# ══════════════════════════════════════════════════════════════════════════════

def gerar_excel_standalone(nucleos: list, caminho: str, cfg: dict):
    """
    Gera o Excel completo com 8 abas.
    Separado do script principal para não depender do QGIS.
    O Excel completo já foi gerado pelo processo anterior.
    Esta função cria uma versão simplificada se necessário.
    """
    try:
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
        from openpyxl.utils import get_column_letter
    except ImportError:
        log.warning('openpyxl não instalado — ignorando exportação Excel')
        return

    log.info(f'Gerando Excel simplificado: {caminho}')
    wb  = openpyxl.Workbook()
    ws  = wb.active
    ws.title = 'TODOS_NUCLEOS'

    campos_export = [
        ('TAG','tag'),('NOME','nome'),('SETOR','setor'),
        ('LIG_AGUA','lig_agua'),('LIG_ESG','lig_esgoto'),('LIG_TOTAL','lig_total'),
        ('EXT_REDE_AG_M','ext_ag_m'),('EXT_REDE_ES_M','ext_es_m'),('EXT_TOTAL_M','ext_tot_m'),
        ('TIPO_TERRENO','tipo_ter'),('DIFIC','dific'),('COEF_TERRENO','coef'),
        ('METR_REAL_M','metr_real'),('VOL_ESCAV_M3','vol_escav'),
        ('CUSTO_REDE_AG','c_red_ag'),('CUSTO_REDE_ES','c_red_es'),
        ('CUSTO_ESCAV','c_escav'),('CUSTO_PVs','c_pvs'),
        ('CUSTO_RAMAIS_AG','c_ram_ag'),('CUSTO_RAMAIS_ES','c_ram_es'),
        ('CUSTO_PAVIM','c_pavim'),('CUSTO_FIXO','c_fixo'),
        ('CUSTO_TOTAL','c_total'),('CUSTO_POR_M','c_por_m'),('CUSTO_POR_LIG','c_por_lig'),
        ('EFICIENCIA','eficiencia'),('RANK_CUSTO','rk_custo'),('RANK_LIG','rk_lig'),
        ('DIAS_NEC','dias_nec'),('SEMANAS','semanas'),('MESES','meses'),
        ('EQ_P30D','eq_30d'),('URGENCIA','urgencia'),('COR_HEX','cor_hm'),
        ('PRIORIDADE','prioridade'),('PCT_TOTAL','pct_total'),
    ]

    # Cabeçalho
    for ci, (hdr, _) in enumerate(campos_export, 1):
        c = ws.cell(row=1, column=ci, value=hdr)
        c.fill  = PatternFill('solid', start_color='1F3864')
        c.font  = Font(bold=True, color='FFFFFF', name='Arial', size=9)
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)

    # Dados
    for ri, n in enumerate(sorted(nucleos, key=lambda x: -x['lig_total']), 2):
        for ci, (_, campo) in enumerate(campos_export, 1):
            ws.cell(row=ri, column=ci, value=n.get(campo, ''))

    wb.save(caminho)
    log.info(f'Excel gerado: {caminho}')


# ══════════════════════════════════════════════════════════════════════════════
# SEÇÃO 8: PONTO DE ENTRADA PRINCIPAL
# ══════════════════════════════════════════════════════════════════════════════

def main():
    """Ponto de entrada principal — detecta modo QGIS ou standalone."""
    log.info('='*60)
    log.info('PLANEJAMENTO DE NÚCLEOS — SABESP SANTOS SP')
    log.info('='*60)

    base_dir = _resolver_pasta()
    log.info(f'Pasta do projeto: {base_dir}')

    geojson = base_dir / CONFIG['input_geojson']


    if not geojson.exists():
        log.error(f"GeoJSON nao encontrado: {geojson}")
        log.error(f"Verifique PASTA_PROJETO: {PASTA_PROJETO}")
        log.error(f"Arquivo esperado: {ARQUIVO_GEOJSON}")
        return

    # 1. Carrega e calcula
    nucleos  = enriquecer_nucleos(str(geojson), CONFIG)
    nucleos  = adicionar_rankings(nucleos)

    ativos = [n for n in nucleos if n['lig_total'] > 0]
    log.info(f'  Núcleos ativos: {len(ativos)}')
    log.info(f'  Total ligações: {sum(n["lig_total"] for n in ativos):,}')
    log.info(f'  Custo total:    R$ {sum(n["c_total"] for n in ativos):,.0f}')

    # 2. Exporta CSV (sempre)
    csv_path = base_dir / CONFIG['output_csv']
    exportar_csv(nucleos, str(csv_path))

    # 3. Exporta SHP (se geopandas disponível)
    shp_path = base_dir / CONFIG['output_shp']
    exportar_shp_geopandas(nucleos, str(shp_path))

    # 4. Gera QML
    qml_path = base_dir / CONFIG['output_qml']
    gerar_qml(str(qml_path), CONFIG)

    # 5. Gera relatório
    md_path = base_dir / CONFIG['output_md']
    gerar_relatorio(nucleos, str(md_path), CONFIG)

    # 6. Tenta aplicar no QGIS se disponível
    try:
        import qgis
        log.info('QGIS detectado — aplicando atributos à camada ativa...')
        aplicar_no_qgis(nucleos)
    except ImportError:
        log.info('Modo standalone (sem QGIS)')
        xlsx_path = base_dir / CONFIG['output_xlsx']
        if not xlsx_path.exists():
            gerar_excel_standalone(nucleos, str(xlsx_path), CONFIG)

    log.info('='*60)
    log.info('CONCLUÍDO ✓')
    log.info(f'  CSV:      {csv_path}')
    log.info(f'  QML:      {qml_path}')
    log.info(f'  Relatório:{md_path}')
    log.info('='*60)

    return nucleos  # útil quando executado no Console QGIS


if __name__ == '__main__':
    main()
