# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  SABESP — Extrator DXF com Decodificação ACIS Binary                       ║
║  Versão: 1.0  |  Data: 2026-03-14                                          ║
║  Autor: Felipe Nery + Claude (Anthropic)                                    ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  O QUE FAZ:                                                                  ║
║  1. Lê DXF exportado do Civil 3D / ProSaneamento                           ║
║  2. Extrai INSERTs (caixas/PVs) dos layers PONTOS-*                        ║
║  3. Extrai LWPOLYLINEs (tubos) do layer TUBO_PVC                           ║
║  4. Decodifica 3DSOLIDs (ACIS binary) para extrair cotas 3D                ║
║  5. Correlaciona tudo por proximidade XY                                    ║
║  6. Gera CSV (separador ;) e XLSX formatado                                ║
║                                                                              ║
║  DEPENDÊNCIAS:                                                               ║
║    pip install ezdxf openpyxl                                                ║
║                                                                              ║
║  USO STANDALONE:                                                             ║
║    python extrair_dxf_acis.py Drawing18.dxf                                 ║
║    python extrair_dxf_acis.py Drawing18.dxf --json   (retorna JSON stdout)  ║
║    python extrair_dxf_acis.py Drawing18.dxf --csv-only                      ║
║                                                                              ║
║  USO COMO MÓDULO (backend):                                                  ║
║    from extrair_dxf_acis import ExtratorDXF                                 ║
║    ext = ExtratorDXF()                                                       ║
║    resultado = ext.processar('/caminho/arquivo.dxf')                        ║
║    # resultado = {                                                           ║
║    #   'trechos': [...],  'caixas': [...],  'resumo': {...},                ║
║    #   'csv_path': '...', 'xlsx_path': '...'                                ║
║    # }                                                                       ║
║                                                                              ║
║  ARQUITETURA ACIS — COMO FUNCIONA A EXTRAÇÃO DE COTAS:                      ║
║                                                                              ║
║  O Civil 3D armazena a geometria 3D dos PVs e tubos como 3DSOLIDs          ║
║  (formato ACIS/SAT binário proprietário da Spatial Corp).                   ║
║                                                                              ║
║  Categorias por tamanho:                                                     ║
║    6191 bytes → PVs (caixas de inspeção) — contém coordenadas UTM          ║
║                 Dentro do binário, tripletas (X, Y, Z) como float64         ║
║                 aparecem em offsets variáveis. Filtramos por:               ║
║                   X ∈ [357000, 376000]  (UTM zona 23S — Santos)             ║
║                   Y ∈ [7349000, 7356000]                                    ║
║                   Z ∈ [-50, 200]                                             ║
║                 O menor Z = cota de fundo (geratriz inferior)               ║
║                 O maior Z = cota de terreno (topo do PV)                    ║
║                                                                              ║
║    2144 bytes → Tubos — contém Z relativo em offsets fixos:                 ║
║                 offset 682  → Z inferior (geratriz inferior do tubo)        ║
║                 offset 1001 → Z superior (geratriz superior do tubo)        ║
║                 Não contém XY absoluto — vinculação por sequência           ║
║                                                                              ║
║    2125 bytes → Outros elementos (tampões, conexões)                        ║
║                                                                              ║
║  LIMITAÇÕES:                                                                 ║
║  - Cotas dependem da presença de 3DSOLIDs no DXF (nem todo DXF tem)        ║
║  - Solids pequenos (tubos) não têm XY → vinculação limitada                ║
║  - Para 100% das cotas, usar LISP no Civil 3D (EXTRAI_REDE)                ║
║                                                                              ║
║  CONFIGURAÇÃO DE COORDENADAS:                                                ║
║  - Ajustar UTM_X_MIN/MAX e UTM_Y_MIN/MAX para outros municípios            ║
║  - Santos/SP (SIRGAS 2000 UTM 23S): X~358-375k, Y~7349-7355k              ║
║                                                                              ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import struct
import math
import json
import csv
import sys
import os
from pathlib import Path
from datetime import datetime
from dataclasses import dataclass, field, asdict
from typing import Optional

# ══════════════════════════════════════════════════════════════════════════════
#  CONFIGURAÇÃO — AJUSTAR PARA OUTROS MUNICÍPIOS
# ══════════════════════════════════════════════════════════════════════════════

# Limites UTM para filtrar coordenadas dentro do ACIS binário
# Santos/SP — SIRGAS 2000 UTM Zona 23S (EPSG:31983)
UTM_X_MIN = 357000.0
UTM_X_MAX = 376000.0
UTM_Y_MIN = 7349000.0
UTM_Y_MAX = 7356000.0
UTM_Z_MIN = -50.0
UTM_Z_MAX = 200.0

# Tamanhos conhecidos de 3DSOLIDs ACIS (Civil 3D / ProSaneamento)
ACIS_SIZE_PV    = 6191   # PV (caixa de inspeção) — contém UTM
ACIS_SIZE_TUBO  = 2144   # Tubo — Z em offsets fixos
ACIS_SIZE_OUTRO = 2125   # Tampão/conexão

# Offsets binários para Z nos solids de tubo (2144 bytes)
TUBO_Z_BOT_OFFSET = 682   # float64 — geratriz inferior
TUBO_Z_TOP_OFFSET = 1001  # float64 — geratriz superior

# Layers padrão para detecção de entidades
LAYERS_CAIXA  = ['PONTOS', 'CAIXA', 'PV', 'POCO', 'MANHOLE', 'STRC']
LAYERS_TUBO   = ['TUBO_PVC', 'TUBO', 'PIPE', 'ESGOTO', 'C-SSWR-PIPE', 'C-STRM-PIPE']

# Tolerância máxima de distância XY para vincular entidades (metros)
MAX_DIST_PV_SOLID  = 5.0   # 3DSOLID → caixa INSERT
MAX_DIST_TUBO_PV   = 8.0   # ponta do tubo → caixa mais próxima

# DN padrão quando não identificado
DN_DEFAULT_MM = 150


# ══════════════════════════════════════════════════════════════════════════════
#  DATACLASSES
# ══════════════════════════════════════════════════════════════════════════════

@dataclass
class Caixa:
    nome: str = ''
    layer: str = ''
    block: str = ''
    x: float = 0.0
    y: float = 0.0
    z_fundo: Optional[float] = None
    z_topo: Optional[float] = None
    prof: Optional[float] = None

    def to_dict(self):
        return {k: v for k, v in asdict(self).items()}


@dataclass
class Trecho:
    id: str = ''
    montante: str = ''
    jusante: str = ''
    extensao_m: float = 0.0
    dn_mm: int = DN_DEFAULT_MM
    declividade: Optional[float] = None
    cota_ter_m: Optional[float] = None
    cota_ter_j: Optional[float] = None
    cota_col_m: Optional[float] = None
    cota_col_j: Optional[float] = None
    prof_m: Optional[float] = None
    prof_j: Optional[float] = None
    x_montante: float = 0.0
    y_montante: float = 0.0
    x_jusante: float = 0.0
    y_jusante: float = 0.0

    def to_dict(self):
        return {k: v for k, v in asdict(self).items()}

    def to_csv_row(self):
        def fmt(v):
            if v is None:
                return ''
            if isinstance(v, float):
                return f'{v:.6f}'.rstrip('0').rstrip('.')
            return str(v)
        return {
            'ID': self.id,
            'Montante': self.montante,
            'Jusante': self.jusante,
            'Extensao_m': fmt(self.extensao_m),
            'DN_mm': str(self.dn_mm),
            'Declividade': fmt(self.declividade),
            'CotaTerM': fmt(self.cota_ter_m),
            'CotaTerJ': fmt(self.cota_ter_j),
            'CotaColM': fmt(self.cota_col_m),
            'CotaColJ': fmt(self.cota_col_j),
            'ProfM': fmt(self.prof_m),
            'ProfJ': fmt(self.prof_j),
            'X_Montante': fmt(self.x_montante),
            'Y_Montante': fmt(self.y_montante),
            'X_Jusante': fmt(self.x_jusante),
            'Y_Jusante': fmt(self.y_jusante),
        }


# ══════════════════════════════════════════════════════════════════════════════
#  UTILIDADES
# ══════════════════════════════════════════════════════════════════════════════

def dist2d(x1, y1, x2, y2):
    return math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)


def find_nearest(x, y, items, max_dist):
    """Retorna (índice, distância) do item mais próximo, ou (None, inf)."""
    best_d, best_i = max_dist, None
    for j, item in enumerate(items):
        d = dist2d(x, y, item.x, item.y)
        if d < best_d:
            best_d, best_i = d, j
    return best_i, best_d


def match_layer(layer_name, patterns):
    """Verifica se o layer contém algum dos padrões (case-insensitive)."""
    up = layer_name.upper()
    return any(p.upper() in up for p in patterns)


# ══════════════════════════════════════════════════════════════════════════════
#  DECODIFICADOR ACIS BINARY
# ══════════════════════════════════════════════════════════════════════════════

class ACISDecoder:
    """
    Decodifica dados 3D de 3DSOLIDs no formato ACIS binário.

    O ACIS (de Spatial Corp / Dassault Systèmes) é o kernel geométrico
    usado pelo Civil 3D para representar sólidos 3D. O formato binário
    não é documentado publicamente, mas as coordenadas aparecem como
    sequências de float64 (IEEE 754 double) em posições previsíveis.
    """

    @staticmethod
    def extrair_coords_utm(data: bytes) -> list:
        """
        Busca tripletas (X, Y, Z) float64 dentro do binário ACIS
        que estejam dentro dos limites UTM configurados.

        Retorna lista de (x, y, z).
        """
        coords = []
        if not data or len(data) < 24:
            return coords

        for offset in range(0, len(data) - 24, 8):
            try:
                x = struct.unpack('<d', data[offset:offset + 8])[0]
                if UTM_X_MIN < x < UTM_X_MAX:
                    y = struct.unpack('<d', data[offset + 8:offset + 16])[0]
                    if UTM_Y_MIN < y < UTM_Y_MAX:
                        z = struct.unpack('<d', data[offset + 16:offset + 24])[0]
                        if UTM_Z_MIN < z < UTM_Z_MAX:
                            coords.append((x, y, z))
            except struct.error:
                continue

        return coords

    @staticmethod
    def extrair_z_tubo(data: bytes) -> tuple:
        """
        Extrai Z inferior e Z superior de um 3DSOLID de tubo (2144 bytes).
        Offsets determinados empiricamente por análise de padrão binário.

        Retorna (z_bot, z_top) ou (None, None) se falhar.
        """
        if not data or len(data) < TUBO_Z_TOP_OFFSET + 8:
            return None, None

        try:
            z_bot = struct.unpack('<d', data[TUBO_Z_BOT_OFFSET:TUBO_Z_BOT_OFFSET + 8])[0]
            z_top = struct.unpack('<d', data[TUBO_Z_TOP_OFFSET:TUBO_Z_TOP_OFFSET + 8])[0]
            # Sanidade: Z deve estar em faixa razoável
            if UTM_Z_MIN < z_bot < UTM_Z_MAX and UTM_Z_MIN < z_top < UTM_Z_MAX:
                return round(z_bot, 4), round(z_top, 4)
        except struct.error:
            pass

        return None, None


# ══════════════════════════════════════════════════════════════════════════════
#  EXTRATOR PRINCIPAL
# ══════════════════════════════════════════════════════════════════════════════

class ExtratorDXF:
    """
    Extrai rede de esgoto de um DXF do Civil 3D / ProSaneamento,
    incluindo cotas 3D decodificadas do binário ACIS.

    Uso:
        ext = ExtratorDXF()
        resultado = ext.processar('Drawing18.dxf')
    """

    def __init__(self, config=None):
        """
        config: dict opcional com overrides de configuração:
            {
                'utm_x_min': float, 'utm_x_max': float,
                'utm_y_min': float, 'utm_y_max': float,
                'max_dist_pv_solid': float,
                'max_dist_tubo_pv': float,
                'dn_default': int,
                'layers_caixa': list[str],
                'layers_tubo': list[str],
            }
        """
        self.config = config or {}
        self.log_entries = []
        self.decoder = ACISDecoder()

        # Aplicar config
        global UTM_X_MIN, UTM_X_MAX, UTM_Y_MIN, UTM_Y_MAX
        global MAX_DIST_PV_SOLID, MAX_DIST_TUBO_PV, DN_DEFAULT_MM
        if 'utm_x_min' in self.config: UTM_X_MIN = self.config['utm_x_min']
        if 'utm_x_max' in self.config: UTM_X_MAX = self.config['utm_x_max']
        if 'utm_y_min' in self.config: UTM_Y_MIN = self.config['utm_y_min']
        if 'utm_y_max' in self.config: UTM_Y_MAX = self.config['utm_y_max']
        if 'max_dist_pv_solid' in self.config: MAX_DIST_PV_SOLID = self.config['max_dist_pv_solid']
        if 'max_dist_tubo_pv' in self.config: MAX_DIST_TUBO_PV = self.config['max_dist_tubo_pv']
        if 'dn_default' in self.config: DN_DEFAULT_MM = self.config['dn_default']

    def _log(self, level, msg):
        ts = datetime.now().strftime('%H:%M:%S')
        self.log_entries.append({'ts': ts, 'level': level, 'msg': msg})
        sym = {'INFO': 'ℹ', 'WARN': '⚠', 'ERRO': '✖', 'OK': '✔'}
        print(f"  {sym.get(level, '>')} [{level}] {msg}", file=sys.stderr)

    # ── Passo 1: Extrair caixas ──────────────────────────────────────────
    def _extrair_caixas(self, msp) -> list:
        """Extrai INSERTs nos layers de caixa/PV."""
        caixas = []
        layers_cx = self.config.get('layers_caixa', LAYERS_CAIXA)

        for ent in msp.query('INSERT'):
            layer = ent.dxf.layer
            if match_layer(layer, layers_cx):
                cx = Caixa(
                    layer=layer,
                    block=ent.dxf.name,
                    x=ent.dxf.insert.x,
                    y=ent.dxf.insert.y,
                )
                caixas.append(cx)

        # Numerar
        for i, cx in enumerate(caixas):
            cx.nome = f"PV-{i + 1:03d}"

        self._log('INFO', f"Caixas extraídas: {len(caixas)}")
        return caixas

    # ── Passo 2: Extrair tubos ───────────────────────────────────────────
    def _extrair_tubos(self, msp) -> list:
        """Extrai LWPOLYLINEs nos layers de tubo."""
        tubos = []
        layers_tb = self.config.get('layers_tubo', LAYERS_TUBO)

        for ent in msp.query('LWPOLYLINE'):
            if match_layer(ent.dxf.layer, layers_tb):
                pts = [(p[0], p[1]) for p in ent.get_points(format='xy')]
                if len(pts) >= 2:
                    ext = sum(math.dist(pts[j], pts[j + 1]) for j in range(len(pts) - 1))
                    tubos.append({
                        'x_ini': pts[0][0], 'y_ini': pts[0][1],
                        'x_fim': pts[-1][0], 'y_fim': pts[-1][1],
                        'extensao': ext,
                    })

        self._log('INFO', f"Tubos extraídos: {len(tubos)}")
        return tubos

    # ── Passo 3: Decodificar 3DSOLIDs ───────────────────────────────────
    def _extrair_cotas_acis(self, msp) -> list:
        """
        Decodifica 3DSOLIDs grandes (PVs) para extrair coordenadas 3D.
        Retorna lista de dicts com {x, y, z_fundo, z_topo}.
        """
        pvs_3d = []
        stats = {'total': 0, 'pv': 0, 'tubo': 0, 'outro': 0}

        for ent in msp.query('3DSOLID'):
            data = ent.acis_data
            if not data:
                continue

            stats['total'] += 1
            sz = len(data)

            if sz == ACIS_SIZE_PV:
                stats['pv'] += 1
                coords = self.decoder.extrair_coords_utm(data)
                if coords:
                    xs = [c[0] for c in coords]
                    ys = [c[1] for c in coords]
                    zs = [c[2] for c in coords]
                    pvs_3d.append({
                        'x': sum(xs) / len(xs),
                        'y': sum(ys) / len(ys),
                        'z_fundo': min(zs),
                        'z_topo': max(zs),
                    })
            elif sz == ACIS_SIZE_TUBO:
                stats['tubo'] += 1
            else:
                stats['outro'] += 1

        self._log('INFO', f"3DSOLIDs: {stats['total']} total "
                          f"(PV={stats['pv']}, tubo={stats['tubo']}, outro={stats['outro']})")
        self._log('OK', f"PVs com coordenadas 3D extraídas: {len(pvs_3d)}")
        return pvs_3d

    # ── Passo 4: Vincular cotas às caixas ────────────────────────────────
    def _vincular_cotas(self, caixas, pvs_3d):
        """Atribui cotas dos 3DSOLIDs às caixas por proximidade XY."""
        vinculadas = 0
        for cx in caixas:
            best_d = MAX_DIST_PV_SOLID
            for pv in pvs_3d:
                d = dist2d(cx.x, cx.y, pv['x'], pv['y'])
                if d < best_d:
                    best_d = d
                    cx.z_fundo = round(pv['z_fundo'], 3)
                    cx.z_topo = round(pv['z_topo'], 3)
                    cx.prof = round(pv['z_topo'] - pv['z_fundo'], 3)

            if cx.z_fundo is not None:
                vinculadas += 1

        self._log('OK', f"Caixas com cota: {vinculadas}/{len(caixas)} "
                        f"({100 * vinculadas / max(len(caixas), 1):.0f}%)")

    # ── Passo 5: Montar trechos ──────────────────────────────────────────
    def _montar_trechos(self, tubos, caixas) -> list:
        """Conecta tubos às caixas mais próximas e monta os trechos."""
        trechos = []

        for i, tubo in enumerate(tubos):
            idx_m, d_m = find_nearest(tubo['x_ini'], tubo['y_ini'], caixas, MAX_DIST_TUBO_PV)
            idx_j, d_j = find_nearest(tubo['x_fim'], tubo['y_fim'], caixas, MAX_DIST_TUBO_PV)

            cx_m = caixas[idx_m] if idx_m is not None else None
            cx_j = caixas[idx_j] if idx_j is not None else None

            t = Trecho(
                id=f'T-{i + 1:03d}',
                montante=cx_m.nome if cx_m else f'?-M{i + 1}',
                jusante=cx_j.nome if cx_j else f'?-J{i + 1}',
                extensao_m=round(tubo['extensao'], 2),
                dn_mm=DN_DEFAULT_MM,
                x_montante=round(tubo['x_ini'], 3),
                y_montante=round(tubo['y_ini'], 3),
                x_jusante=round(tubo['x_fim'], 3),
                y_jusante=round(tubo['y_fim'], 3),
            )

            # Cotas
            if cx_m and cx_m.z_topo is not None:
                t.cota_ter_m = cx_m.z_topo
                t.cota_col_m = cx_m.z_fundo
                t.prof_m = cx_m.prof
            if cx_j and cx_j.z_topo is not None:
                t.cota_ter_j = cx_j.z_topo
                t.cota_col_j = cx_j.z_fundo
                t.prof_j = cx_j.prof

            # Declividade
            if t.cota_col_m is not None and t.cota_col_j is not None and t.extensao_m > 0:
                t.declividade = round((t.cota_col_m - t.cota_col_j) / t.extensao_m, 6)

            trechos.append(t)

        com_decliv = sum(1 for t in trechos if t.declividade is not None)
        self._log('OK', f"Trechos montados: {len(trechos)} ({com_decliv} com declividade)")
        return trechos

    # ── Exportar CSV ─────────────────────────────────────────────────────
    def _exportar_csv(self, trechos, caminho):
        """Gera CSV com separador ; compatível com importador_dwg_dxf_v5.py."""
        cols = [
            'ID', 'Montante', 'Jusante', 'Extensao_m', 'DN_mm', 'Declividade',
            'CotaTerM', 'CotaTerJ', 'CotaColM', 'CotaColJ', 'ProfM', 'ProfJ',
            'X_Montante', 'Y_Montante', 'X_Jusante', 'Y_Jusante',
        ]
        with open(caminho, 'w', newline='', encoding='utf-8') as f:
            w = csv.DictWriter(f, fieldnames=cols, delimiter=';', extrasaction='ignore')
            w.writeheader()
            for t in trechos:
                w.writerow(t.to_csv_row())

        self._log('OK', f"CSV salvo: {caminho}")

    # ── Exportar XLSX ────────────────────────────────────────────────────
    def _exportar_xlsx(self, trechos, caixas, resumo, caminho):
        """Gera Excel formatado com 3 abas: Trechos, Caixas_PV, Resumo."""
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

        wb = Workbook()
        hfont = Font(name='Arial', bold=True, size=10, color='FFFFFF')
        hfill = PatternFill('solid', fgColor='1F4E79')
        dfont = Font(name='Arial', size=9)
        nfont = Font(name='Arial', size=9, color='000080')
        ok_fill = PatternFill('solid', fgColor='E2EFDA')
        warn_fill = PatternFill('solid', fgColor='FFF2CC')
        thin = Side(style='thin', color='B4C6E7')
        brd = Border(left=thin, right=thin, top=thin, bottom=thin)
        center = Alignment(horizontal='center', wrap_text=True)

        # ── Aba Trechos ──────────────────────────────────────────────────
        ws = wb.active
        ws.title = "Trechos"
        headers = [
            'ID', 'Montante', 'Jusante', 'Extensão (m)', 'DN (mm)',
            'Declividade (m/m)', 'Cota Terreno M', 'Cota Terreno J',
            'Cota Coletor M', 'Cota Coletor J', 'Profund. M (m)',
            'Profund. J (m)', 'X Montante', 'Y Montante',
            'X Jusante', 'Y Jusante', 'Status',
        ]

        for c, h in enumerate(headers, 1):
            cell = ws.cell(row=1, column=c, value=h)
            cell.font, cell.fill, cell.alignment, cell.border = hfont, hfill, center, brd

        for r, t in enumerate(trechos, 2):
            has_cotas = t.cota_col_m is not None and t.cota_col_j is not None
            status = 'OK' if has_cotas else 'SEM COTA'
            vals = [
                t.id, t.montante, t.jusante, t.extensao_m, t.dn_mm,
                t.declividade, t.cota_ter_m, t.cota_ter_j,
                t.cota_col_m, t.cota_col_j, t.prof_m, t.prof_j,
                t.x_montante, t.y_montante, t.x_jusante, t.y_jusante,
                status,
            ]
            for c, v in enumerate(vals, 1):
                cell = ws.cell(row=r, column=c, value=v)
                cell.font = dfont if isinstance(v, str) else nfont
                cell.border = brd
                if isinstance(v, float) and c in (6, 7, 8, 9, 10):
                    cell.number_format = '0.000'
                elif isinstance(v, float):
                    cell.number_format = '0.00'
                if c == 17:
                    cell.fill = ok_fill if status == 'OK' else warn_fill
                    cell.font = Font(name='Arial', size=9, bold=True,
                                     color='006100' if status == 'OK' else 'BF8F00')

        ws.auto_filter.ref = f"A1:Q{len(trechos) + 1}"
        ws.freeze_panes = 'A2'
        for c, w in enumerate([8, 10, 10, 10, 8, 14, 12, 12, 12, 12, 12, 12, 14, 16, 14, 16, 12], 1):
            ws.column_dimensions[chr(64 + c) if c <= 26 else 'A' + chr(64 + c - 26)].width = w

        # ── Aba Caixas ───────────────────────────────────────────────────
        ws2 = wb.create_sheet("Caixas_PV")
        pv_h = ['Nome', 'Layer', 'X', 'Y', 'Cota Terreno', 'Cota Fundo', 'Profundidade (m)', 'Status']
        for c, h in enumerate(pv_h, 1):
            cell = ws2.cell(row=1, column=c, value=h)
            cell.font, cell.fill, cell.alignment, cell.border = hfont, hfill, center, brd

        for r, cx in enumerate(caixas, 2):
            status = 'OK' if cx.z_fundo is not None else 'SEM COTA'
            vals = [cx.nome, cx.layer, round(cx.x, 3), round(cx.y, 3),
                    cx.z_topo, cx.z_fundo, cx.prof, status]
            for c, v in enumerate(vals, 1):
                cell = ws2.cell(row=r, column=c, value=v)
                cell.font = dfont if isinstance(v, str) else nfont
                cell.border = brd
                if c == 8:
                    cell.fill = ok_fill if status == 'OK' else warn_fill

        ws2.auto_filter.ref = f"A1:H{len(caixas) + 1}"
        ws2.freeze_panes = 'A2'
        for c, w in zip(range(1, 9), [10, 28, 14, 16, 12, 12, 14, 12]):
            ws2.column_dimensions[chr(64 + c)].width = w

        # ── Aba Resumo ───────────────────────────────────────────────────
        ws3 = wb.create_sheet("Resumo")
        ws3.sheet_properties.tabColor = '1F4E79'
        ws3['A1'] = f'EXTRAÇÃO DXF — {resumo["arquivo"]}'
        ws3['A1'].font = Font(name='Arial', bold=True, size=14, color='1F4E79')
        ws3['A2'] = 'SABESP — Rede de Esgoto Sanitário'
        ws3['A2'].font = Font(name='Arial', size=10, italic=True, color='666666')

        dados = [
            ('', ''),
            ('GEOMETRIA', ''),
            ('Total de trechos', resumo['n_trechos']),
            ('Total de caixas', resumo['n_caixas']),
            ('Extensão total (m)', f"{resumo['extensao_total']:.1f}"),
            ('', ''),
            ('COTAS (ACIS 3D)', ''),
            ('PVs com coords 3D', resumo['n_pvs_3d']),
            ('Caixas com cota', f"{resumo['caixas_com_cota']}/{resumo['n_caixas']}"),
            ('Trechos com declividade', f"{resumo['trechos_com_decliv']}/{resumo['n_trechos']}"),
            ('', ''),
            ('ENTIDADES DXF', ''),
            ('INSERT (caixas)', resumo['n_inserts']),
            ('LWPOLYLINE (tubos)', resumo['n_polylines']),
            ('3DSOLID total', resumo['n_solids']),
        ]
        for r, (label, val) in enumerate(dados, 4):
            ws3.cell(row=r, column=1, value=label).font = Font(name='Arial', bold=True if not val else False, size=11)
            ws3.cell(row=r, column=2, value=val).font = Font(name='Arial', size=11)
        ws3.column_dimensions['A'].width = 35
        ws3.column_dimensions['B'].width = 50

        wb.save(caminho)
        self._log('OK', f"XLSX salvo: {caminho}")

    # ══════════════════════════════════════════════════════════════════════
    #  MÉTODO PRINCIPAL
    # ══════════════════════════════════════════════════════════════════════

    def processar(self, caminho_dxf, dir_saida=None):
        """
        Processa um arquivo DXF e retorna dict com todos os dados.

        Args:
            caminho_dxf: caminho do arquivo .dxf
            dir_saida: diretório para salvar CSV/XLSX (None = mesmo dir do DXF)

        Returns:
            {
                'trechos':  [Trecho, ...],
                'caixas':   [Caixa, ...],
                'resumo':   {...},
                'csv_path': str,
                'xlsx_path': str,
                'log': [...]
            }
        """
        import ezdxf

        path = Path(caminho_dxf)
        if not path.exists():
            raise FileNotFoundError(f"Arquivo não encontrado: {caminho_dxf}")

        if dir_saida is None:
            dir_saida = path.parent

        base = path.stem
        self._log('INFO', f"Processando: {path.name} ({path.stat().st_size // 1024} KB)")

        # Abrir DXF
        doc = ezdxf.readfile(str(path))
        msp = doc.modelspace()

        # Contagem de entidades
        from collections import Counter
        ent_types = Counter(e.dxftype() for e in msp)
        self._log('INFO', f"Entidades: {dict(ent_types.most_common(10))}")

        # Passos de extração
        caixas = self._extrair_caixas(msp)
        tubos = self._extrair_tubos(msp)
        pvs_3d = self._extrair_cotas_acis(msp)
        self._vincular_cotas(caixas, pvs_3d)
        trechos = self._montar_trechos(tubos, caixas)

        # Resumo
        resumo = {
            'arquivo': path.name,
            'n_trechos': len(trechos),
            'n_caixas': len(caixas),
            'extensao_total': round(sum(t.extensao_m for t in trechos), 1),
            'n_pvs_3d': len(pvs_3d),
            'caixas_com_cota': sum(1 for c in caixas if c.z_fundo is not None),
            'trechos_com_decliv': sum(1 for t in trechos if t.declividade is not None),
            'trechos_com_cota_m': sum(1 for t in trechos if t.cota_col_m is not None),
            'trechos_com_cota_j': sum(1 for t in trechos if t.cota_col_j is not None),
            'n_inserts': ent_types.get('INSERT', 0),
            'n_polylines': ent_types.get('LWPOLYLINE', 0),
            'n_solids': ent_types.get('3DSOLID', 0),
        }

        self._log('INFO', f"{'═' * 50}")
        self._log('OK', f"EXTRAÇÃO COMPLETA: {resumo['n_trechos']} trechos, "
                        f"{resumo['caixas_com_cota']}/{resumo['n_caixas']} caixas com cota, "
                        f"{resumo['extensao_total']}m")

        # Exportar
        csv_path = str(Path(dir_saida) / f'{base}_rede.csv')
        xlsx_path = str(Path(dir_saida) / f'{base}_rede.xlsx')
        self._exportar_csv(trechos, csv_path)
        self._exportar_xlsx(trechos, caixas, resumo, xlsx_path)

        return {
            'trechos': [t.to_dict() for t in trechos],
            'caixas': [c.to_dict() for c in caixas],
            'resumo': resumo,
            'csv_path': csv_path,
            'xlsx_path': xlsx_path,
            'log': self.log_entries,
        }

    def processar_para_json(self, caminho_dxf):
        """Processa e retorna tudo como JSON string (para API/backend)."""
        import tempfile
        resultado = self.processar(caminho_dxf, dir_saida=tempfile.gettempdir())
        return json.dumps(resultado, ensure_ascii=False, indent=2, default=str)


# ══════════════════════════════════════════════════════════════════════════════
#  CLI
# ══════════════════════════════════════════════════════════════════════════════

def main():
    import argparse
    parser = argparse.ArgumentParser(
        description='SABESP — Extrator DXF com decodificação ACIS binary',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Exemplos:
  python extrair_dxf_acis.py Drawing18.dxf
  python extrair_dxf_acis.py Drawing18.dxf --json
  python extrair_dxf_acis.py Drawing18.dxf --output /tmp/saidas
  python extrair_dxf_acis.py Drawing18.dxf --config config.json
        """
    )
    parser.add_argument('dxf', help='Arquivo DXF de entrada')
    parser.add_argument('--json', action='store_true', help='Saída JSON em stdout')
    parser.add_argument('--csv-only', action='store_true', help='Gera apenas CSV (sem XLSX)')
    parser.add_argument('--output', '-o', help='Diretório de saída')
    parser.add_argument('--config', '-c', help='Arquivo JSON de configuração')

    args = parser.parse_args()

    # Carregar config
    config = {}
    if args.config:
        with open(args.config) as f:
            raw = json.load(f)
            # Mapear campos do config_exemplo.json se presente
            config_map = {
                'utm_x_min': raw.get('utm_x_min'),
                'utm_x_max': raw.get('utm_x_max'),
                'utm_y_min': raw.get('utm_y_min'),
                'utm_y_max': raw.get('utm_y_max'),
            }
            config = {k: v for k, v in config_map.items() if v is not None}

    ext = ExtratorDXF(config=config)

    if args.json:
        print(ext.processar_para_json(args.dxf))
    else:
        resultado = ext.processar(args.dxf, dir_saida=args.output or '.')
        print(f"\n{'═' * 60}")
        print(f"Arquivos gerados:")
        print(f"  CSV:  {resultado['csv_path']}")
        print(f"  XLSX: {resultado['xlsx_path']}")
        print(f"{'═' * 60}")


if __name__ == '__main__':
    main()
