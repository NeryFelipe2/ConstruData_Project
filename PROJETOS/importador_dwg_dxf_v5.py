# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  SABESP v5 — Módulo de Importação DWG / DXF / LandXML / IFC / CSV / SHP   ║
║  Compatível: Civil 3D 2018–2026, ProSaneamento, AutoCAD R12–2024           ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  ARQUITETURA DWG/DXF — COMO O CIVIL 3D ARMAZENA REDES DE ESGOTO:           ║
║                                                                              ║
║  ┌─ DWG (binário) ─────────────────────────────────────────────────────┐   ║
║  │  Civil 3D objects: AeccDbPipe, AeccDbStructure (não legíveis sem SDK)│   ║
║  │  → Para ler: exportar como DXF ou usar o LISP extrair_prosaneamento  │   ║
║  └─────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
║  ┌─ DXF exportado do Civil 3D ─────────────────────────────────────────┐   ║
║  │  Pipes → LWPOLYLINE/LINE nos layers:                                 │   ║
║  │    "C-SSWR-PIPE"  (esgoto sanitário — CADSIG/ABNT NBR 13133)        │   ║
║  │    "C-STRM-PIPE"  (drenagem pluvial)                                 │   ║
║  │    "C-WATR-PIPE"  (água)                                             │   ║
║  │    "ESGOTO", "TUBO", "REDE_ESGOTO" (nomes customizados SABESP)      │   ║
║  │  Structures → CIRCLE/INSERT no layer "C-SSWR-STRC"                  │   ║
║  │  Atributos → XData (grupos 1001-1070) OU blocos INSERT+ATTRIB        │   ║
║  │  ProSaneamento → INSERT com ATTRIB (MONTANTE, JUSANTE, EXTENSAO...)  │   ║
║  └─────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
║  ┌─ LandXML (.xml) ────────────────────────────────────────────────────┐   ║
║  │  <PipeNetwork> → <Pipe length="..." diameter="..." slope="...">      │   ║
║  │  Exportado via: Civil 3D → Output → Export LandXML                  │   ║
║  │  Limitação: NÃO exporta pressure pipes (apenas gravity)             │   ║
║  └─────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
║  ┌─ CSV ProSaneamento ─────────────────────────────────────────────────┐   ║
║  │  Gerado pelo LISP extrair_prosaneamento.lsp (EXTRAI_REDE)           │   ║
║  │  Colunas: Montante;Jusante;Extensão;Diâmetro;Declividade;...        │   ║
║  └─────────────────────────────────────────────────────────────────────┘   ║
║                                                                              ║
║  ┌─ Versões DWG suportadas ────────────────────────────────────────────┐   ║
║  │  AC1006=R10 AC1009=R12 AC1012=R13 AC1014=R14 AC1015=2000           │   ║
║  │  AC1018=2004 AC1021=2007 AC1024=2010 AC1027=2013                   │   ║
║  │  AC1032=2018 AC1035=2022 AC1037=2024 AC1038=2025 AC1040=2026       │   ║
║  └─────────────────────────────────────────────────────────────────────┘   ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import os, re, json, struct, math, csv, io, copy
from pathlib import Path
from datetime import datetime
import xml.etree.ElementTree as ET

# ══════════════════════════════════════════════════════════════════════════════
#  CONSTANTES GLOBAIS
# ══════════════════════════════════════════════════════════════════════════════

# Versões DWG (6 bytes do cabeçalho)
DWG_VERSOES = {
    b'AC1006': 'AutoCAD R10',
    b'AC1009': 'AutoCAD R12 / LT2',
    b'AC1012': 'AutoCAD R13',
    b'AC1014': 'AutoCAD R14',
    b'AC1015': 'AutoCAD 2000',
    b'AC1018': 'AutoCAD 2004',
    b'AC1021': 'AutoCAD 2007',
    b'AC1024': 'AutoCAD 2010',
    b'AC1027': 'AutoCAD 2013',
    b'AC1032': 'AutoCAD 2018',
    b'AC1035': 'AutoCAD 2022',
    b'AC1037': 'AutoCAD 2024',
    b'AC1038': 'AutoCAD 2025 / Civil 3D 2025',
    b'AC1040': 'AutoCAD 2026 / Civil 3D 2026',
}

# Layers padrão Civil 3D para redes de esgoto (NCS + SABESP)
LAYERS_ESGOTO = {
    # NCS (National CAD Standard) — padrão Autodesk
    'C-SSWR-PIPE'  : {'tipo': 'gravity',  'descr': 'Esgoto sanitário — tubo'},
    'C-SSWR-STRC'  : {'tipo': 'structure','descr': 'Esgoto sanitário — estrutura (PV)'},
    'C-SSWR'       : {'tipo': 'gravity',  'descr': 'Esgoto sanitário — geral'},
    'C-STRM-PIPE'  : {'tipo': 'storm',    'descr': 'Drenagem pluvial — tubo'},
    'C-STRM-STRC'  : {'tipo': 'structure','descr': 'Drenagem — estrutura'},
    'C-WATR-PIPE'  : {'tipo': 'pressure', 'descr': 'Água — tubo pressão'},
    # SABESP / ProSaneamento
    'ESGOTO'       : {'tipo': 'gravity',  'descr': 'Rede esgoto SABESP'},
    'REDE_ESGOTO'  : {'tipo': 'gravity',  'descr': 'Rede esgoto'},
    'TUBO_ESGOTO'  : {'tipo': 'gravity',  'descr': 'Tubo esgoto'},
    'TUBO'         : {'tipo': 'gravity',  'descr': 'Tubo genérico'},
    'TUBO_PVC'     : {'tipo': 'gravity',  'descr': 'Tubo PVC'},
    'PIPE'         : {'tipo': 'gravity',  'descr': 'Pipe genérico'},
    'PIPES'        : {'tipo': 'gravity',  'descr': 'Pipes'},
    'SEWER'        : {'tipo': 'gravity',  'descr': 'Sewer pipe'},
    'GRAVITY'      : {'tipo': 'gravity',  'descr': 'Gravity pipe'},
    'PV'           : {'tipo': 'structure','descr': 'Poço de visita'},
    'POCO'         : {'tipo': 'structure','descr': 'Poço de visita'},
    'MANHOLE'      : {'tipo': 'structure','descr': 'Poço de visita'},
}

# Mapeamento completo de colunas → campo interno
MAPA_COLUNAS = {
    # ProSaneamento PT
    'Montante'          : 'Montante',
    'Jusante'           : 'Jusante',
    'Extensão'          : 'Extensao_m',
    'Extensao'          : 'Extensao_m',
    'Extensao_m'        : 'Extensao_m',
    'ExtensÃ£o'         : 'Extensao_m',
    'Diâmetro'          : 'DN_mm',
    'Diametro'          : 'DN_mm',
    'DiÃ¢metro'         : 'DN_mm',
    'DN'                : 'DN_mm',
    'DN_mm'             : 'DN_mm',
    'Declividade'       : 'Declividade',
    'Cota_Ter_Montante' : 'CotaTerM',
    'Cota_Ter_Jusante'  : 'CotaTerJ',
    'Cota_Col_Montante' : 'CotaColM',
    'Cota_Col_Jusante'  : 'CotaColJ',
    'Prof_Montante'     : 'ProfM',
    'Prof_Jusante'      : 'ProfJ',
    'X_Montante'        : 'X',
    'Y_Montante'        : 'Y',
    # Civil 3D EN
    'Description'       : 'Descricao',
    'StartInvert'       : 'CotaColM',
    'EndInvert'         : 'CotaColJ',
    'StartDepth'        : 'ProfM',
    'EndDepth'          : 'ProfJ',
    'Length'            : 'Extensao_m',
    'Diameter'          : 'DN_mm',
    'Slope'             : 'Declividade',
    'InnerDiameter'     : 'DN_mm',
    'OuterDiameter'     : 'DN_mm',
    'StartStructure'    : 'Montante',
    'EndStructure'      : 'Jusante',
    'PipeName'          : 'Montante',
    # LandXML
    'name'              : 'Montante',
    'length'            : 'Extensao_m',
    'diameter'          : 'DN_mm',
    'slope'             : 'Declividade',
    'startInvert'       : 'CotaColM',
    'endInvert'         : 'CotaColJ',
    'startDepth'        : 'ProfM',
    'endDepth'          : 'ProfJ',
    # AutoCAD ATTRIB tags (ProSaneamento)
    'MONTANTE'   : 'Montante',
    'JUSANTE'    : 'Jusante',
    'EXTENSAO'   : 'Extensao_m',
    'COMP'       : 'Extensao_m',
    'DIAMETRO'   : 'DN_mm',
    'DECLIV'     : 'Declividade',
    'COTATERRM'  : 'CotaTerM',
    'COTATERRJ'  : 'CotaTerJ',
    'COTACOLM'   : 'CotaColM',
    'COTACOLJ'   : 'CotaColJ',
    'PROFM'      : 'ProfM',
    'PROFJ'      : 'ProfJ',
    'PROF_M'     : 'ProfM',
    'PROF_J'     : 'ProfJ',
}

CAMPOS_NUMERICOS = {
    'Extensao_m','DN_mm','Declividade',
    'CotaTerM','CotaTerJ','CotaColM','CotaColJ',
    'ProfM','ProfJ','X','Y'
}

DEFAULTS = {
    'ID':'', 'Montante':'TUBO_PVC', 'Jusante':'',
    'Extensao_m':0.0, 'DN_mm':200, 'Declividade':0.005,
    'CotaTerM':0.0, 'CotaTerJ':0.0,
    'CotaColM':0.0, 'CotaColJ':0.0,
    'ProfM':1.0, 'ProfJ':1.0,
    'X':0.0, 'Y':0.0
}

DN_VALIDOS_NBR = {100,150,200,250,300,350,400,500,600,800,1000,1200,1400,1600}


# ══════════════════════════════════════════════════════════════════════════════
#  LOG
# ══════════════════════════════════════════════════════════════════════════════
class Log:
    def __init__(self):
        self.entries = []

    def _add(self, level, msg):
        ts = datetime.now().strftime('%H:%M:%S')
        self.entries.append({'ts': ts, 'level': level, 'msg': msg})
        sym = {'INFO':'ℹ','WARN':'⚠','ERRO':'✖','OK':'✔','DEBUG':'·'}
        print(f"  {sym.get(level,'>')} [{level}] {msg}")

    def info(self, m):  self._add('INFO',  m)
    def warn(self, m):  self._add('WARN',  m)
    def erro(self, m):  self._add('ERRO',  m)
    def ok(self,   m):  self._add('OK',    m)
    def debug(self,m):  self._add('DEBUG', m)

    def html(self):
        cls = {'INFO':'log-info','WARN':'log-warn','ERRO':'log-err','OK':'log-ok','DEBUG':''}
        return '<br>\n'.join(
            f'<span class="{cls.get(e["level"],"")}"><b>[{e["ts"]}]</b> [{e["level"]:5}] {e["msg"]}</span>'
            for e in self.entries
        )

    def resumo(self):
        erros  = sum(1 for e in self.entries if e['level']=='ERRO')
        avisos = sum(1 for e in self.entries if e['level']=='WARN')
        oks    = sum(1 for e in self.entries if e['level']=='OK')
        return {'erros': erros, 'avisos': avisos, 'oks': oks, 'total': len(self.entries)}


# ══════════════════════════════════════════════════════════════════════════════
#  UTILIDADES
# ══════════════════════════════════════════════════════════════════════════════
def _vfloat(v, d=0.0):
    try:    return float(str(v).replace(',','.').strip())
    except: return d

def _vint(v, d=200):
    try:    return int(float(str(v).replace(',','.').strip()))
    except: return d

def _dist2d(p1, p2):
    return math.sqrt((p2[0]-p1[0])**2 + (p2[1]-p1[1])**2)

def _novo_trecho(n=0):
    t = copy.copy(DEFAULTS)
    if n: t['ID'] = f'OS-{n:04d}'
    return t

def _aplicar_campo(trecho, campo_orig, valor):
    """Mapeia campo e converte tipo"""
    campo = MAPA_COLUNAS.get(campo_orig, MAPA_COLUNAS.get(campo_orig.upper(), campo_orig))
    if campo not in DEFAULTS:
        return
    if campo in CAMPOS_NUMERICOS:
        trecho[campo] = _vfloat(valor, DEFAULTS[campo])
    else:
        trecho[campo] = str(valor).strip() if valor is not None else DEFAULTS[campo]


# ══════════════════════════════════════════════════════════════════════════════
#  DETECTOR DE FORMATO
# ══════════════════════════════════════════════════════════════════════════════
class DetectorFormato:
    """
    Identifica o formato de um arquivo CAD com base em:
    - Extensão do arquivo
    - Magic bytes (cabeçalho binário)
    - Conteúdo textual (primeiras linhas)
    """

    FORMATOS = {
        '.csv' : 'CSV_PROSANEAMENTO',
        '.txt' : 'CSV_PROSANEAMENTO',
        '.dxf' : 'DXF_AUTOCAD',
        '.dwg' : 'DWG_AUTOCAD',
        '.xml' : 'LANDXML',
        '.ifc' : 'IFC_BIM',
        '.shp' : 'SHP_ESRI',
        '.xlsx': 'EXCEL',
        '.xls' : 'EXCEL',
        '.stm' : 'STM_HYDRAFLOW',
        '.inp' : 'SWMM_EPA',
        '.ncf' : 'NCF_CIVILSITE',
    }

    @staticmethod
    def detectar(caminho):
        path = Path(caminho)
        if not path.exists():
            return None, f"Arquivo não encontrado: {caminho}"

        ext = path.suffix.lower()
        raw = open(path, 'rb').read(32)

        # Magic bytes
        if raw[:6] in DWG_VERSOES:
            versao = DWG_VERSOES[raw[:6]]
            return 'DWG_AUTOCAD', f"DWG binário — {versao}"

        if raw[:3] == b'AC1':
            return 'DWG_AUTOCAD', "DWG binário (versão desconhecida)"

        # DXF começa com "  0\n" ou "0\n"
        try:
            inicio = raw.decode('latin-1')
            if re.match(r'\s*0\s*\n', inicio):
                return 'DXF_AUTOCAD', "DXF AutoCAD (texto)"
        except: pass

        # XML / LandXML
        if raw[:5] in (b'<?xml', b'<Land', b'<land'):
            return 'LANDXML', "LandXML"
        try:
            if b'<?xml' in raw or b'LandXML' in raw:
                return 'LANDXML', "LandXML"
        except: pass

        # IFC STEP-21
        if raw[:4] == b'ISO-' or b'FILE_DESCRIPTION' in raw:
            return 'IFC_BIM', "IFC BIM (STEP-21)"

        # SHP magic
        if struct.unpack('>I', raw[:4])[0] == 9994:
            return 'SHP_ESRI', "Shapefile ESRI"

        # Excel
        if raw[:8] == b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1':
            return 'EXCEL', "Excel 97-2003 (.xls)"
        if raw[:4] == b'PK\x03\x04':
            return 'EXCEL', "Excel 2007+ (.xlsx)"

        # CSV / texto
        if ext in ('.csv', '.txt'):
            return 'CSV_PROSANEAMENTO', "CSV texto"

        return DetectorFormato.FORMATOS.get(ext, 'DESCONHECIDO'), f"Extensão {ext}"


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR CSV (ProSaneamento)
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorCSV:
    """
    Importa CSV gerado pelo ProSaneamento/Civil 3D
    - Detecta encoding automaticamente (cp1252, utf-8, latin-1)
    - Detecta separador (;  ,  \\t)
    - Mapeia colunas com ou sem acentos
    """
    ENCODINGS   = ['utf-8-sig', 'utf-8', 'cp1252', 'latin-1', 'iso-8859-1']
    SEPARADORES = [';', ',', '\t', '|']

    def __init__(self, log):
        self.log = log

    def _enc(self, path):
        raw = open(path, 'rb').read()
        if raw[:3] == b'\xef\xbb\xbf': return 'utf-8-sig'
        for e in self.ENCODINGS:
            try: raw.decode(e); return e
            except: pass
        return 'latin-1'

    def _sep(self, linha):
        return max(self.SEPARADORES, key=linha.count)

    def ler(self, caminho):
        path = Path(caminho)
        enc  = self._enc(path)
        self.log.info(f"CSV → encoding={enc} | {path.name}")

        with open(path, encoding=enc, errors='replace') as f:
            primeira = f.readline(); f.seek(0)
            sep = self._sep(primeira)
            reader = csv.DictReader(f, delimiter=sep)
            rows_raw = list(reader)

        self.log.info(f"  Colunas: {list(rows_raw[0].keys()) if rows_raw else '—'}")
        trechos = []
        for i, row in enumerate(rows_raw):
            t = _novo_trecho(i+1)
            for k, v in row.items():
                _aplicar_campo(t, k.strip().replace('\ufeff',''), v)
            trechos.append(t)

        self.log.ok(f"CSV importado: {len(trechos)} trechos")
        return trechos


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR DXF
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorDXF:
    """
    Parser DXF completo — sem dependências externas
    Suporta R12 até 2026

    Estratégia de extração (em ordem de prioridade):
    1. INSERT + ATTRIB  → formato ProSaneamento (MONTANTE, JUSANTE, EXTENSAO...)
    2. LWPOLYLINE/LINE  → pipes gráficos com XData ou layer
    3. Civil 3D XData   → grupos 1001 (APPID) com dados de pipe
    4. Layer-based      → detecta layers de esgoto por nome
    """

    def __init__(self, log):
        self.log = log

    # ── Parser base DXF ──────────────────────────────────────────────────────
    def _grupos(self, texto):
        """Converte DXF texto em lista [(codigo_int, valor_str)]"""
        g = []
        linhas = texto.replace('\r\n','\n').replace('\r','\n').split('\n')
        i = 0
        while i < len(linhas) - 1:
            try:
                cod = int(linhas[i].strip())
                val = linhas[i+1].strip()
                g.append((cod, val))
            except ValueError:
                pass
            i += 2
        return g

    def _enc(self, path):
        raw = open(path, 'rb').read()
        for e in ['utf-8','cp1252','latin-1']:
            try: raw.decode(e); return e, raw
            except: pass
        return 'latin-1', raw

    # ── Extrator principal ───────────────────────────────────────────────────
    def ler(self, caminho):
        path = Path(caminho)
        enc, raw = self._enc(path)
        texto = raw.decode(enc, errors='replace')
        self.log.info(f"DXF → {path.name} ({len(raw)//1024} KB) | enc={enc}")

        grupos = self._grupos(texto)
        self.log.info(f"  Grupos DXF: {len(grupos):,}")

        # Inventário de entidades
        tipos = {}
        for cod, val in grupos:
            if cod == 0: tipos[val.upper()] = tipos.get(val.upper(), 0) + 1
        self.log.info(f"  Entidades: {dict(list(sorted(tipos.items(), key=lambda x:-x[1])[:10]))}") 

        # Estratégia 1: INSERT + ATTRIB (ProSaneamento)
        trechos = self._extrair_inserts(grupos)
        if trechos:
            self.log.ok(f"  Estratégia 1 (INSERT+ATTRIB): {len(trechos)} trechos")
            return trechos

        # Estratégia 2: LWPOLYLINE / LINE com layer de esgoto
        trechos = self._extrair_polylines(grupos)
        if trechos:
            self.log.ok(f"  Estratégia 2 (POLYLINE/LINE): {len(trechos)} trechos")
            return trechos

        # Estratégia 3: Qualquer polilinha (último recurso)
        trechos = self._extrair_qualquer_polilinha(grupos)
        if trechos:
            self.log.warn(f"  Estratégia 3 (qualquer polilinha): {len(trechos)} — verifique resultado!")
            return trechos

        self.log.erro("Nenhum dado de rede encontrado no DXF")
        return []

    # ── Estratégia 1: INSERT + ATTRIB (ProSaneamento) ────────────────────────
    def _extrair_inserts(self, grupos):
        """
        Blocos INSERT com ATTRIB contendo tags do ProSaneamento.
        Estrutura DXF:
          (0, 'INSERT')
          (2, 'NOME_BLOCO')
          (10, X)  (20, Y)
          (0, 'ATTRIB')
            (2, 'TAG')
            (1, 'VALOR')
          ...
          (0, 'SEQEND')
        """
        trechos = []
        i = 0
        n = 0

        while i < len(grupos):
            cod, val = grupos[i]

            if cod == 0 and val.upper() == 'INSERT':
                t = _novo_trecho()
                i += 1

                while i < len(grupos):
                    c, v = grupos[i]
                    if c == 0:
                        if v.upper() == 'ATTRIB':
                            # Lê o ATTRIB completo
                            tag, valor = '', ''
                            i += 1
                            while i < len(grupos) and grupos[i][0] != 0:
                                ac, av = grupos[i]
                                if ac == 2:  tag   = av.strip().upper()
                                elif ac == 1: valor = av.strip()
                                i += 1
                            _aplicar_campo(t, tag, valor)
                            continue
                        else:
                            break   # próxima entidade
                    elif c == 10: t['X'] = _vfloat(v)
                    elif c == 20: t['Y'] = _vfloat(v)
                    elif c == 8:  t['_layer'] = v
                    i += 1

                # Só aceitar se tem algum campo útil de rede
                if t.get('Extensao_m', 0) > 0 or (t.get('Montante','') not in ('TUBO_PVC','')):
                    n += 1
                    t['ID'] = f'OS-{n:04d}'
                    trechos.append({k: v for k, v in t.items() if not k.startswith('_')})
            else:
                i += 1

        return trechos

    # ── Estratégia 2: LWPOLYLINE / LINE com layers de esgoto ─────────────────
    def _extrair_polylines(self, grupos):
        """
        Polilinhas nos layers padrão Civil 3D de esgoto.
        Tenta ler XData (1001...) para atributos adicionais.
        """
        trechos = []
        n = 0
        i = 0

        while i < len(grupos):
            cod, val = grupos[i]

            if cod == 0 and val.upper() in ('LWPOLYLINE', 'LINE', 'POLYLINE', '3DPOLYLINE'):
                tipo_ent = val.upper()
                layer = ''
                pontos = []
                x_cur = y_cur = 0.0
                xdata = {}
                i += 1

                while i < len(grupos) and grupos[i][0] != 0:
                    c, v = grupos[i]
                    if c == 8:    layer = v.upper()
                    elif c == 10: x_cur = _vfloat(v)
                    elif c == 20:
                        y_cur = _vfloat(v)
                        pontos.append((x_cur, y_cur))
                    elif c == 11:
                        if tipo_ent == 'LINE': x_cur = _vfloat(v)
                    elif c == 21:
                        if tipo_ent == 'LINE':
                            y_cur = _vfloat(v); pontos.append((x_cur, y_cur))
                    # XData Civil 3D
                    elif c == 1001: xdata['APPID'] = v
                    elif c == 1000: xdata['str'] = v
                    elif c == 1040: xdata.setdefault('floats', []).append(_vfloat(v))
                    elif c == 1070: xdata.setdefault('ints', []).append(_vint(v))
                    i += 1

                # Verifica se é layer de esgoto
                layer_info = LAYERS_ESGOTO.get(layer, None)
                if layer_info is None:
                    # Busca parcial no nome do layer
                    for lname, linfo in LAYERS_ESGOTO.items():
                        if lname in layer or layer in lname:
                            layer_info = linfo; break

                if layer_info is None and tipo_ent in ('LWPOLYLINE','LINE'):
                    # Aceitar qualquer polilinha se não há INSERT
                    layer_info = {'tipo': 'gravity', 'descr': 'Auto-detectado'}

                if layer_info:
                    comp = sum(_dist2d(pontos[j], pontos[j+1]) for j in range(len(pontos)-1))
                    if comp < 0.5: i += 1; continue

                    n += 1
                    t = _novo_trecho(n)
                    t['Extensao_m'] = round(comp, 3)
                    t['Montante']   = layer or f'LAYER-{n:04d}'
                    if pontos:
                        t['X'] = pontos[0][0]
                        t['Y'] = pontos[0][1]
                    # XData → tentar extrair DN e declividade
                    if xdata.get('ints'):
                        for v_int in xdata['ints']:
                            if 100 <= v_int <= 1600 and v_int in DN_VALIDOS_NBR:
                                t['DN_mm'] = v_int; break
                    if xdata.get('floats'):
                        for v_flt in xdata['floats']:
                            if 0.001 <= v_flt <= 0.5:
                                t['Declividade'] = v_flt; break

                    trechos.append(t)
            else:
                i += 1

        return trechos

    def _extrair_qualquer_polilinha(self, grupos):
        """Extrai toda polilinha com comprimento > 1m — último recurso"""
        trechos = []
        n = 0
        i = 0
        while i < len(grupos):
            cod, val = grupos[i]
            if cod == 0 and val.upper() in ('LWPOLYLINE', 'LINE'):
                pontos = []; x_cur = y_cur = 0.0; i += 1
                while i < len(grupos) and grupos[i][0] != 0:
                    c, v = grupos[i]
                    if c == 10: x_cur = _vfloat(v)
                    elif c == 20: y_cur = _vfloat(v); pontos.append((x_cur, y_cur))
                    elif c == 11: x_cur = _vfloat(v)
                    elif c == 21: y_cur = _vfloat(v); pontos.append((x_cur, y_cur))
                    i += 1
                comp = sum(_dist2d(pontos[j], pontos[j+1]) for j in range(len(pontos)-1))
                if comp >= 1.0:
                    n += 1
                    t = _novo_trecho(n)
                    t['Extensao_m'] = round(comp, 3)
                    if pontos: t['X'] = pontos[0][0]; t['Y'] = pontos[0][1]
                    trechos.append(t)
            else: i += 1
        return trechos


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR DWG (diagnóstico + guia de conversão)
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorDWG:
    """
    DWG é formato binário proprietário da Autodesk.
    Não é possível ler diretamente sem o SDK proprietário.
    Este módulo:
    1. Detecta a versão do DWG pelo cabeçalho
    2. Orienta o usuário sobre como converter para DXF
    3. Gera o LISP de extração automática para Civil 3D
    """

    def __init__(self, log):
        self.log = log

    def analisar(self, caminho):
        path = Path(caminho)
        raw  = open(path, 'rb').read()
        magic = raw[:6]
        versao = DWG_VERSOES.get(magic, f'Desconhecida ({magic})')

        self.log.info(f"DWG detectado: {versao}")
        self.log.info(f"Tamanho: {len(raw)//1024} KB")
        self.log.warn("DWG é binário proprietário — não é possível ler diretamente")
        self.log.info("═══ COMO CONVERTER PARA DXF ═══")
        self.log.info("Opção 1 (Recomendada) — Civil 3D / AutoCAD:")
        self.log.info("  File → Save As → DXF → 'AutoCAD 2018 DXF'")
        self.log.info("  OU: Load o LISP extrair_prosaneamento_v5.lsp → EXTRAI_REDE")
        self.log.info("Opção 2 — ODA File Converter (gratuito):")
        self.log.info("  https://www.opendesign.com/guestfiles/oda_file_converter")
        self.log.info("  Converte DWG → DXF em lote sem precisar do AutoCAD")
        self.log.info("Opção 3 — Teigha Batch Converter (open-source):")
        self.log.info("  Linha de comando: ODAFileConverter input.dwg . DXF R2018 0 1")

        return {
            'formato'   : 'DWG',
            'versao'    : versao,
            'tamanho_kb': len(raw) // 1024,
            'legivel'   : False,
            'instrucoes': [
                f"Versão DWG: {versao}",
                "Civil 3D: File → Save As → DXF",
                "Ou carregue o LISP: APPLOAD → extrair_prosaneamento_v5.lsp → EXTRAI_REDE",
                "ODA File Converter: https://www.opendesign.com/guestfiles/oda_file_converter",
            ]
        }


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR LANDXML
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorLandXML:
    """
    Parser LandXML — exportado do Civil 3D via Output → Export LandXML
    Namespace: http://www.landxml.org/schema/LandXML-1.2

    IMPORTANTE: Civil 3D só exporta gravity pipes para LandXML.
    Pressure pipes NÃO são exportados.

    Estrutura:
      <LandXML>
        <PipeNetworks>
          <PipeNetwork name="...">
            <Pipe name="..." length="..." diameter="..." slope="..."
                  startInvert="..." endInvert="..." startDepth="..." endDepth="...">
              <Center>Y X</Center>   (LandXML: Norte primeiro, depois Leste)
            </Pipe>
            <Struct name="..." ...>  (poços de visita)
          </PipeNetwork>
        </PipeNetworks>
      </LandXML>
    """

    NS = [
        'http://www.landxml.org/schema/LandXML-1.2',
        'http://www.landxml.org/schema/LandXML-1.1',
        'http://www.landxml.org/schema/LandXML-2.0',
        '',
    ]

    def __init__(self, log):
        self.log = log

    def _find(self, root, tag):
        for ns in self.NS:
            p = f'{{{ns}}}' if ns else ''
            r = root.findall(f'.//{p}{tag}')
            if r: return r
        return []

    def ler(self, caminho):
        path = Path(caminho)
        try:
            tree = ET.parse(path)
            root = tree.getroot()
        except ET.ParseError as e:
            self.log.erro(f"XML inválido: {e}"); return []

        self.log.info(f"LandXML → {path.name}")

        pipes = self._find(root, 'Pipe')
        self.log.info(f"  Pipes encontrados: {len(pipes)}")
        if not pipes:
            self.log.warn("  Nenhum <Pipe> — tentando <Alignment>")

        trechos = []
        n = 0

        for pipe in pipes:
            n += 1
            t = _novo_trecho(n)

            # Atributos do elemento <Pipe>
            for attr_orig, val in pipe.attrib.items():
                _aplicar_campo(t, attr_orig, val)

            # Coordenada <Center>
            for ns in self.NS:
                p = f'{{{ns}}}' if ns else ''
                center = pipe.find(f'{p}Center')
                if center is not None and center.text:
                    coords = center.text.strip().split()
                    if len(coords) >= 2:
                        try:
                            t['Y'] = _vfloat(coords[0])  # Norte
                            t['X'] = _vfloat(coords[1])  # Leste
                        except: pass
                    break

            if t['Extensao_m'] > 0:
                trechos.append(t)

        # Fallback: Alignments
        if not trechos:
            for aln in self._find(root, 'Alignment'):
                n += 1
                t = _novo_trecho(n)
                _aplicar_campo(t, 'name',   aln.get('name',''))
                _aplicar_campo(t, 'length', aln.get('length','0'))
                if t['Extensao_m'] > 0:
                    trechos.append(t)

        self.log.ok(f"LandXML importado: {len(trechos)} trechos")
        return trechos


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR IFC
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorIFC:
    """
    Parser IFC STEP-21 básico (sem ifcopenshell)
    Suporta IFC2x3, IFC4, IFC4x3

    Entidades:
      IfcPipeSegment     → segmento de tubo (esgoto, água)
      IfcPipeFitting     → conexão / fitting
      IfcFlowSegment     → segmento de fluxo genérico
      IfcDistributionFlowElement → elemento de distribuição

    Propriedades via IfcPropertySingleValue:
      NominalDiameter, InnerDiameter, OuterDiameter
      Length, OverallLength
      StartElevation, EndElevation
      StartDepth, EndDepth
    """

    ENTIDADES = {
        'IFCPIPESEGMENT', 'IFCPIPEFITTING', 'IFCFLOWSEGMENT',
        'IFCDISTRIBUTIONFLOWELEMENT', 'IFCDISTRIBUTIONELEMENT',
        'IFCDUCTSEGMENT', 'IFCFLOWMOVINGDEVICE',
    }

    def __init__(self, log):
        self.log = log

    def _parse_step(self, texto):
        ents = {}
        for linha in texto.split('\n'):
            linha = linha.strip()
            if not linha.startswith('#'): continue
            m = re.match(r'#(\d+)\s*=\s*(\w+)\s*\((.*)\)\s*;?$', linha)
            if m:
                eid = int(m.group(1))
                tipo = m.group(2).upper()
                ents[eid] = {'tipo': tipo, 'args': m.group(3)}
        return ents

    def ler(self, caminho):
        path = Path(caminho)
        raw = open(path, 'rb').read()
        try: texto = raw.decode('utf-8')
        except: texto = raw.decode('latin-1', errors='replace')

        self.log.info(f"IFC → {path.name} ({len(raw)//1024} KB)")
        ents = self._parse_step(texto)
        self.log.info(f"  Entidades STEP: {len(ents)}")

        # Coletar props de IfcPropertySingleValue
        props = {}  # eid → {'nome': val}
        for eid, e in ents.items():
            if e['tipo'] == 'IFCPROPERTYSINGLEVALUE':
                args = e['args']
                m_nome = re.search(r"'([^']+)'", args)
                m_val  = re.findall(r'[\d.]+', args)
                if m_nome and m_val:
                    props[eid] = {'nome': m_nome.group(1), 'val': _vfloat(m_val[0])}

        tubos = {eid: e for eid, e in ents.items() if e['tipo'] in self.ENTIDADES}
        self.log.info(f"  Tubos IFC: {len(tubos)}")

        trechos = []
        n = 0
        for eid, ent in tubos.items():
            n += 1
            t = _novo_trecho(n)
            t['Montante'] = f"{ent['tipo']}-{eid}"
            # Buscar props associadas (buscas heurísticas nos args)
            for pid, prop in props.items():
                nome = prop['nome'].upper()
                val  = prop['val']
                if 'DIAMETER' in nome and val > 0:
                    t['DN_mm'] = int(val * 1000) if val < 5 else int(val)
                elif 'LENGTH' in nome and val > 0:
                    t['Extensao_m'] = val
                elif 'DEPTH' in nome and 'START' in nome:
                    t['ProfM'] = val
                elif 'DEPTH' in nome and 'END' in nome:
                    t['ProfJ'] = val
            if t['Extensao_m'] == 0: t['Extensao_m'] = 10.0
            trechos.append(t)

        self.log.ok(f"IFC importado: {len(trechos)} elementos")
        return trechos


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR SHP
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorSHP:
    """
    Parser Shapefile ESRI nativo (sem geopandas)
    Lê .shp (geometria) + .dbf (atributos)

    Tipos de shape:
      1  = Point
      3  = PolyLine  ← trechos de rede
      5  = Polygon
      8  = MultiPoint
      11 = PointZ
      13 = PolyLineZ
    """

    def __init__(self, log):
        self.log = log

    def _ler_dbf(self, path_dbf):
        if not Path(path_dbf).exists(): return []
        regs = []
        try:
            with open(path_dbf, 'rb') as f:
                f.read(4)
                n_recs    = struct.unpack('<I', f.read(4))[0]
                hdr_size  = struct.unpack('<H', f.read(2))[0]
                rec_size  = struct.unpack('<H', f.read(2))[0]
                f.seek(32)
                campos = []
                while True:
                    raw = f.read(32)
                    if not raw or raw[0:1] == b'\r': break
                    nome = raw[:11].replace(b'\x00',b'').decode('latin-1','replace').strip()
                    tipo = chr(raw[11])
                    tam  = raw[16]
                    campos.append((nome, tipo, tam))
                f.seek(hdr_size)
                for _ in range(n_recs):
                    del_flag = f.read(1)
                    reg = {}
                    for nome, tipo, tam in campos:
                        raw_val = f.read(tam)
                        val = raw_val.decode('latin-1','replace').strip()
                        if tipo == 'N':
                            try: val = float(val) if '.' in val else int(val)
                            except: val = 0
                        reg[nome] = val
                    if del_flag != b'*': regs.append(reg)
        except Exception as e:
            self.log.warn(f"DBF erro: {e}")
        return regs

    def ler(self, caminho):
        path = Path(caminho)
        self.log.info(f"SHP → {path.name}")

        with open(path, 'rb') as f:
            f.seek(24)
            file_len  = struct.unpack('>I', f.read(4))[0] * 2
            f.seek(32)
            shape_type = struct.unpack('<I', f.read(4))[0]
            self.log.info(f"  Shape type: {shape_type}")
            geoms = []
            f.seek(100)
            while f.tell() < file_len:
                try:
                    struct.unpack('>I', f.read(4))[0]  # rec num
                    content_len = struct.unpack('>I', f.read(4))[0] * 2
                    stype = struct.unpack('<I', f.read(4))[0]
                    if stype in (3, 5, 13, 15):  # PolyLine / PolyLineZ
                        f.read(32)  # bbox
                        n_parts  = struct.unpack('<I', f.read(4))[0]
                        n_points = struct.unpack('<I', f.read(4))[0]
                        f.read(n_parts * 4)  # parts index
                        pts = [struct.unpack('<2d', f.read(16)) for _ in range(n_points)]
                        if stype in (13,15): f.read(n_points * 8)  # Z values
                        comp = sum(_dist2d(pts[j], pts[j+1]) for j in range(len(pts)-1))
                        geoms.append({'tipo':'linha','comp':round(comp,3),'x':pts[0][0],'y':pts[0][1]})
                    elif stype == 1:  # Point
                        x, y = struct.unpack('<2d', f.read(16))
                        geoms.append({'tipo':'ponto','x':x,'y':y})
                    else:
                        f.seek(content_len - 4, 1)
                except struct.error:
                    break

        dbf_regs = self._ler_dbf(path.with_suffix('.dbf'))
        self.log.info(f"  Geometrias: {len(geoms)} | DBF: {len(dbf_regs)}")

        trechos = []
        n = 0
        for i, g in enumerate(geoms):
            if g['tipo'] != 'linha' or g['comp'] < 0.5: continue
            n += 1
            t = _novo_trecho(n)
            t['Extensao_m'] = g['comp']
            t['X'] = g['x']; t['Y'] = g['y']
            if i < len(dbf_regs):
                for campo, val in dbf_regs[i].items():
                    _aplicar_campo(t, campo, val)
            trechos.append(t)

        self.log.ok(f"SHP importado: {len(trechos)} trechos")
        return trechos


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR EXCEL
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorExcel:
    def __init__(self, log):
        self.log = log

    def ler(self, caminho):
        try:
            import openpyxl
            wb = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
            ws = wb.active
            rows = list(ws.iter_rows(values_only=True))
            if not rows: return []
            header = [str(c or '').strip() for c in rows[0]]
            trechos = []
            for i, row in enumerate(rows[1:]):
                t = _novo_trecho(i+1)
                for col, val in zip(header, row):
                    if val is not None:
                        _aplicar_campo(t, col, str(val))
                if t['Extensao_m'] > 0: trechos.append(t)
            self.log.ok(f"Excel importado: {len(trechos)} trechos")
            return trechos
        except ImportError:
            self.log.erro("openpyxl não instalado: pip install openpyxl"); return []
        except Exception as e:
            self.log.erro(f"Excel erro: {e}"); return []


# ══════════════════════════════════════════════════════════════════════════════
#  VALIDADOR
# ══════════════════════════════════════════════════════════════════════════════
class Validador:
    """
    Valida e corrige dados importados conforme NBR 9649
    Gera relatório de problemas encontrados
    """
    def __init__(self, log):
        self.log = log

    def validar(self, trechos):
        stats = {'ext_zero':0,'dn_fix':0,'decl_fix':0,'prof_fix':0,'total':len(trechos)}

        for i, t in enumerate(trechos):
            # Extensão
            if _vfloat(t.get('Extensao_m',0)) <= 0:
                t['Extensao_m'] = 1.0; stats['ext_zero'] += 1

            # DN — arredondar para DN normalizado ABNT
            dn = _vint(t.get('DN_mm', 200))
            if dn not in DN_VALIDOS_NBR:
                # encontrar o mais próximo
                dn_corr = min(DN_VALIDOS_NBR, key=lambda x: abs(x-dn))
                t['DN_mm'] = dn_corr; stats['dn_fix'] += 1
            else:
                t['DN_mm'] = dn

            # Declividade mínima NBR 9649
            decl = _vfloat(t.get('Declividade', 0.005))
            if decl < 0.002:
                t['Declividade'] = 0.005; stats['decl_fix'] += 1

            # Profundidades
            for campo in ('ProfM', 'ProfJ'):
                if _vfloat(t.get(campo,0)) < 0.6:
                    t[campo] = 1.0; stats['prof_fix'] += 1

            # ID
            if not t.get('ID'): t['ID'] = f'OS-{i+1:04d}'

            # PV nomes automáticos
            if not t.get('Montante') or t['Montante'] in ('TUBO_PVC',''):
                t['Montante'] = f'PV-{i+1:04d}'
            if not t.get('Jusante'):
                t['Jusante'] = f'PV-{i+2:04d}'

        if stats['ext_zero']: self.log.warn(f"  {stats['ext_zero']} extensões zero → corrigido 1.0m")
        if stats['dn_fix']:   self.log.warn(f"  {stats['dn_fix']} DNs fora da norma → arredondado")
        if stats['decl_fix']: self.log.warn(f"  {stats['decl_fix']} declividades < 0.002 → 0.005")
        if stats['prof_fix']: self.log.warn(f"  {stats['prof_fix']} profundidades < 0.6m → 1.0m")
        self.log.ok(f"Validação concluída: {len(trechos)} trechos prontos")
        return trechos, stats


# ══════════════════════════════════════════════════════════════════════════════
#  IMPORTADOR UNIVERSAL (fachada principal)
# ══════════════════════════════════════════════════════════════════════════════
class ImportadorUniversal:
    """
    Ponto de entrada único.
    Detecta formato → aciona importador → valida → retorna trechos
    """

    def __init__(self):
        self.log        = Log()
        self._validador = Validador(self.log)

    def importar(self, caminho):
        """
        Importa qualquer arquivo suportado.
        Retorna lista de dicts com campos padronizados ou [] em caso de erro.
        """
        path = Path(caminho)
        if not path.exists():
            self.log.erro(f"Arquivo não encontrado: {caminho}")
            return []

        self.log.info(f"{'═'*56}")
        self.log.info(f"IMPORTANDO: {path.name}")
        self.log.info(f"Tamanho: {path.stat().st_size // 1024} KB")

        fmt, descr = DetectorFormato.detectar(caminho)
        self.log.info(f"Formato: {descr}")

        trechos = []

        if fmt == 'CSV_PROSANEAMENTO':
            trechos = ImportadorCSV(self.log).ler(caminho)

        elif fmt == 'DXF_AUTOCAD':
            trechos = ImportadorDXF(self.log).ler(caminho)

        elif fmt == 'DWG_AUTOCAD':
            info = ImportadorDWG(self.log).analisar(caminho)
            self.log.erro("DWG não pode ser lido diretamente. Veja instruções acima.")
            return []

        elif fmt == 'LANDXML':
            trechos = ImportadorLandXML(self.log).ler(caminho)

        elif fmt == 'IFC_BIM':
            trechos = ImportadorIFC(self.log).ler(caminho)

        elif fmt == 'SHP_ESRI':
            trechos = ImportadorSHP(self.log).ler(caminho)

        elif fmt == 'EXCEL':
            trechos = ImportadorExcel(self.log).ler(caminho)

        else:
            self.log.erro(f"Formato não suportado: {fmt}")
            return []

        if not trechos:
            self.log.erro("Nenhum trecho importado")
            return []

        trechos, stats = self._validador.validar(trechos)
        self.log.info(f"{'═'*56}")
        return trechos

    def formatos_suportados(self):
        return {
            '.csv' : 'CSV ProSaneamento (separado por ;)',
            '.txt' : 'CSV texto',
            '.dxf' : 'DXF AutoCAD / Civil 3D (INSERT+ATTRIB, LWPOLYLINE)',
            '.dwg' : 'DWG AutoCAD (diagnóstico + instruções de conversão)',
            '.xml' : 'LandXML Civil 3D (gravity pipes)',
            '.ifc' : 'IFC BIM (IfcPipeSegment, IfcFlowSegment)',
            '.shp' : 'Shapefile ESRI (PolyLine + DBF)',
            '.xlsx': 'Excel 2007+ (openpyxl)',
            '.xls' : 'Excel 97-2003 (openpyxl)',
        }

    def gerar_json_para_html(self, trechos, max_rows=100):
        return json.dumps(trechos[:max_rows], ensure_ascii=False, indent=2, default=str)


# ══════════════════════════════════════════════════════════════════════════════
#  GERADOR DO LISP V5 (para extrair direto do Civil 3D)
# ══════════════════════════════════════════════════════════════════════════════
LISP_V5 = r''';;; ============================================================
;;; extrair_prosaneamento_v5.lsp — SABESP Engineering Hub v5
;;; Extração robusta de rede de esgoto do Civil 3D / ProSaneamento
;;; Corrige: stringp T, atof nil, safe-str
;;; Comando: EXTRAI_REDE
;;; ============================================================

;; ── Funções seguras (corrigem erro "stringp T") ──────────────────────
(defun safe-str (v)
  (cond ((null v) "")
        ((eq v T)  "")
        ((numberp v) (rtos v 2 6))
        ((stringp v) (vl-string-trim " " v))
        (t "")))

(defun safe-atof (v / s)
  (setq s (safe-str v))
  (if (or (= s "") (= s " ")) 0.0 (atof s)))

(defun safe-atoi (v / s)
  (setq s (safe-str v))
  (if (or (= s "") (= s " ")) 0 (atoi s)))

(defun psa_atr (bloco tag / ent dados result)
  "Retorna valor de atributo — sempre string ou nil"
  (setq ent (entnext bloco))
  (setq result nil)
  (while (and ent
              (not (equal (cdr (assoc 0 (entget ent))) "SEQEND")))
    (setq dados (entget ent))
    (if (and (= (cdr (assoc 0 dados)) "ATTRIB")
             (= (strcase (cdr (assoc 2 dados))) (strcase tag)))
      (progn
        (setq result (cdr (assoc 1 dados)))
        (if (not (stringp result)) (setq result nil))
        (setq ent nil))
      (setq ent (entnext ent))))
  result)

(defun ph_comprimento (ent / dados pts soma p1 p2 i)
  (setq dados (entget ent) pts '() soma 0.0)
  (foreach par dados
    (if (= (car par) 10)
      (setq pts (append pts (list (cdr par))))))
  (setq i 0)
  (while (< i (- (length pts) 1))
    (setq p1 (nth i pts) p2 (nth (1+ i) pts))
    (setq soma (+ soma (distance p1 p2)))
    (setq i (1+ i)))
  soma)

;; ── Comando principal ────────────────────────────────────────────────
(defun c:EXTRAI_REDE ( / ss ent-list arq nome-arq n ent ent-data tipo
                         pvm pvj ext dn decl ctm ctj ccm ccj pm pj
                         pt xm ym sep linha)
  (setq sep ";")
  (setq nome-arq (getfiled "Salvar CSV da rede"
                            "C:\\PROJETOS\\SABESP\\01_ENTRADA\\"
                            "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))
  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "Montante" sep "Jusante" sep "Extensao" sep "Diametro" sep
            "Declividade" sep "Cota_Ter_Montante" sep "Cota_Ter_Jusante" sep
            "Cota_Col_Montante" sep "Cota_Col_Jusante" sep
            "Prof_Montante" sep "Prof_Jusante" sep "X_Montante" sep "Y_Montante")
    arq)
  (prompt "\nSelecione trechos (ENTER = todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" '((0 . "INSERT,LWPOLYLINE,LINE")))))
  (setq n 0)
  (if ss
    (repeat (sslength ss)
      (setq ent (ssname ss n))
      (setq ent-data (entget ent))
      (setq tipo (cdr (assoc 0 ent-data)))
      (cond
        ((= tipo "INSERT")
         (setq pvm  (safe-str (psa_atr ent "MONTANTE"))
               pvj  (safe-str (psa_atr ent "JUSANTE"))
               ext  (safe-str (psa_atr ent "EXTENSAO"))
               dn   (safe-str (psa_atr ent "DIAMETRO"))
               decl (safe-str (psa_atr ent "DECLIV"))
               ctm  (safe-str (psa_atr ent "COTATERRM"))
               ctj  (safe-str (psa_atr ent "COTATERRJ"))
               ccm  (safe-str (psa_atr ent "COTACOLM"))
               ccj  (safe-str (psa_atr ent "COTACOLJ"))
               pm   (safe-str (psa_atr ent "PROFM"))
               pj   (safe-str (psa_atr ent "PROFJ"))
               pt   (cdr (assoc 10 ent-data))
               xm   (if (listp pt) (rtos (car  pt) 2 3) "0")
               ym   (if (listp pt) (rtos (cadr pt) 2 3) "0")))
        ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
         (setq pvm  (cdr (assoc 8 ent-data))
               pvj  ""
               ext  (rtos (ph_comprimento ent) 2 3)
               dn   "200"
               decl "0.005"
               ctm "0" ctj "0" ccm "0" ccj "0"
               pm  "1.0" pj "1.0"
               pt  (cdr (assoc 10 ent-data))
               xm  (if (listp pt) (rtos (car  pt) 2 3) "0")
               ym  (if (listp pt) (rtos (cadr pt) 2 3) "0")))
        (T (setq pvm nil)))
      (if (and pvm (not (= (safe-str pvm) "")))
        (progn
          (setq linha
            (strcat (safe-str pvm) sep (safe-str pvj) sep
                    (safe-str ext) sep (safe-str dn)  sep
                    (safe-str decl) sep
                    (safe-str ctm) sep (safe-str ctj) sep
                    (safe-str ccm) sep (safe-str ccj) sep
                    (safe-str pm)  sep (safe-str pj)  sep
                    (safe-str xm)  sep (safe-str ym)))
          (write-line linha arq)))
      (setq n (1+ n))))
  (close arq)
  (prompt (strcat "\n✓ " (itoa n) " trechos → " nome-arq))
  (alert  (strcat "Concluído!\n" (itoa n) " trechos → " nome-arq))
  (princ))

(prompt "\n✓ extrair_prosaneamento_v5.lsp carregado. Comando: EXTRAI_REDE\n")
(princ)
'''

def salvar_lisp_v5(pasta_saida='.'):
    caminho = Path(pasta_saida) / 'extrair_prosaneamento_v5.lsp'
    with open(caminho, 'w', encoding='utf-8') as f:
        f.write(LISP_V5)
    return str(caminho)


# ══════════════════════════════════════════════════════════════════════════════
#  TESTE
# ══════════════════════════════════════════════════════════════════════════════
if __name__ == '__main__':
    imp = ImportadorUniversal()

    print("\n" + "═"*60)
    print("FORMATOS SUPORTADOS:")
    for ext, desc in imp.formatos_suportados().items():
        print(f"  {ext:8s} → {desc}")

    print("\n" + "═"*60)
    print("TESTE COM CSV PROSANEAMENTO:")
    trechos = imp.importar('/mnt/user-data/uploads/REDE_EXTRAIDO.csv')
    print(f"\n✓ {len(trechos)} trechos importados")
    if trechos:
        print(f"  Campos: {list(trechos[0].keys())}")
        print(f"  Primeiro trecho: {trechos[0]}")

    print("\n" + "═"*60)
    print("TESTE DWG (diagnóstico):")
    # Simular um arquivo DWG com magic bytes
    with open('/tmp/teste.dwg', 'wb') as f:
        f.write(b'AC1040' + b'\x00'*100)
    imp2 = ImportadorUniversal()
    result = imp2.importar('/tmp/teste.dwg')
    print(f"  Retornou: {len(result)} trechos (esperado: 0 — DWG binário)")

    print("\n" + "═"*60)
    print("GERANDO LISP v5:")
    p = salvar_lisp_v5('/tmp')
    print(f"  Salvo em: {p}")
    print(f"  Linhas:   {len(LISP_V5.splitlines())}")

    print("\n" + "═"*60)
    print("LOG COMPLETO:")
    for e in imp.log.entries:
        print(f"  [{e['level']:5s}] {e['msg']}")
