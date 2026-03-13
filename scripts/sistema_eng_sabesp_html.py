#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SISTEMA INTEGRADO DE ENGENHARIA DE SANEAMENTO SABESP
ProSaneamento → Python → Excel Editável → HTML Dashboard + Backup de Código

Desenvolvido para: Engenharia de Rede de Esgoto
Normas: ABNT, SABESP, DNIT
Autor: Engenheiro de Software de Saneamento
Data: 2025

OBJETIVO:
    Processar dados de CAD (DXF, IFC, XML/LandXML) ou CSV do ProSaneamento,
    calcular quantitativos de engenharia (volumes, prazos, custos),
    gerar planilha Excel editável e dashboard HTML com backup completo
    do código e logs de processamento.

FUNCIONALIDADES:
    ✓ Leitura de múltiplos formatos CAD e CSV
    ✓ Validação robusta com logs detalhados
    ✓ Cálculos de engenharia (ABNT, SABESP)
    ✓ Geração de Excel com fórmulas dinâmicas
    ✓ Dashboard HTML interativo com tabelas e gráficos
    ✓ Backup completo do código Python no HTML
    ✓ Logs estruturados de cada etapa
    ✓ Tratamento de erros com encoding latino-1
    ✓ Configuração centralizada em YAML
"""

import os
import sys
import json
import yaml
import logging
import traceback
import inspect
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Tuple, Any, Optional
import csv
from io import StringIO

# Dependências principais
try:
    import pandas as pd
    from pandas import DataFrame
except ImportError:
    print("❌ pandas não instalado. Execute: pip install --break-system-packages pandas")
    sys.exit(1)

try:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils.dataframe import dataframe_to_rows
    from openpyxl.worksheet.datavalidation import DataValidation
except ImportError:
    print("❌ openpyxl não instalado. Execute: pip install --break-system-packages openpyxl")
    sys.exit(1)

try:
    import plotly.graph_objects as go
    import plotly.express as px
    from plotly.subplots import make_subplots
except ImportError:
    print("⚠️  plotly não instalado. Gráficos não serão gerados.")
    plotly = None

# CAD readers - optional
try:
    import ezdxf
except ImportError:
    ezdxf = None

try:
    import ifcopenshell
except ImportError:
    ifcopenshell = None

try:
    from lxml import etree
except ImportError:
    etree = None

# Code highlighting - optional
try:
    from pygments import highlight
    from pygments.lexers import PythonLexer
    from pygments.formatters import HtmlFormatter
except ImportError:
    highlight = None


# ============================================================================
# CONFIGURAÇÃO DE LOGGING
# ============================================================================

class LoggerConfig:
    """Gerencia logs estruturados para arquivo e console."""
    
    def __init__(self, log_dir: str = "logs"):
        self.log_dir = Path(log_dir)
        self.log_dir.mkdir(exist_ok=True)
        
        # Logger principal
        self.logger = logging.getLogger("SistemaEngSaneamento")
        self.logger.setLevel(logging.DEBUG)
        
        # Arquivo de log
        log_file = self.log_dir / f"execucao_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log"
        file_handler = logging.FileHandler(log_file, encoding='utf-8')
        file_handler.setLevel(logging.DEBUG)
        
        # Console
        console_handler = logging.StreamHandler(sys.stdout)
        console_handler.setLevel(logging.INFO)
        
        # Formato
        formatter = logging.Formatter(
            '%(asctime)s - %(name)s - %(levelname)s - %(message)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        )
        file_handler.setFormatter(formatter)
        console_handler.setFormatter(formatter)
        
        self.logger.addHandler(file_handler)
        self.logger.addHandler(console_handler)
        
        # Buffer em memória para HTML
        self.log_buffer = StringIO()
        self.memory_handler = logging.StreamHandler(self.log_buffer)
        self.memory_handler.setLevel(logging.DEBUG)
        self.memory_handler.setFormatter(formatter)
        self.logger.addHandler(self.memory_handler)
        
        self.log_file = log_file
    
    def get_logs(self) -> str:
        """Retorna logs em buffer."""
        return self.log_buffer.getvalue()


logger_config = LoggerConfig()
logger = logger_config.logger


# ============================================================================
# LEITURA DE DADOS DE ENTRADA
# ============================================================================

class LeitorDadosEntrada:
    """Lê dados de múltiplos formatos: CSV, DXF, IFC, XML (LandXML)."""
    
    @staticmethod
    def ler_csv(caminho: str, encoding: str = 'utf-8') -> DataFrame:
        """
        Lê arquivo CSV com tratamento de encoding.
        Tenta múltiplos encodings se o padrão falhar.
        """
        logger.info(f"Lendo CSV: {caminho}")
        encodings = ['utf-8', 'latin-1', 'cp1252', 'iso-8859-1']
        
        for enc in encodings:
            try:
                df = pd.read_csv(
                    caminho,
                    encoding=enc,
                    sep=None,  # Detecção automática de separador
                    engine='python',
                    decimal=',',  # Padrão brasileiro
                    thousands='.',  # Separador de milhares
                    dtype=str  # Lê como string inicialmente
                )
                logger.info(f"✓ CSV lido com sucesso usando encoding: {enc}")
                logger.info(f"  Dimensões: {df.shape[0]} linhas × {df.shape[1]} colunas")
                return df
            except Exception as e:
                logger.debug(f"Falha ao ler com encoding {enc}: {str(e)[:100]}")
        
        logger.error(f"❌ Não foi possível ler CSV com nenhum encoding")
        raise ValueError(f"Erro ao ler CSV: {caminho}")
    
    @staticmethod
    def ler_dxf(caminho: str) -> DataFrame:
        """Lê arquivo DXF e extrai geometria 2D/3D."""
        if not ezdxf:
            logger.error("❌ ezdxf não instalado. Execute: pip install --break-system-packages ezdxf")
            return pd.DataFrame()
        
        logger.info(f"Lendo DXF: {caminho}")
        try:
            dwg = ezdxf.readfile(caminho)
            msp = dwg.modelspace()
            
            dados = []
            for entity in msp.query('LINE, LWPOLYLINE, POLYLINE, 3DPOLYLINE'):
                try:
                    if entity.dxftype() == 'LINE':
                        dados.append({
                            'tipo': 'LINE',
                            'comprimento': entity.dxf.start.distance(entity.dxf.end),
                            'x_inicio': entity.dxf.start.x,
                            'y_inicio': entity.dxf.start.y,
                            'z_inicio': entity.dxf.start.z,
                            'x_fim': entity.dxf.end.x,
                            'y_fim': entity.dxf.end.y,
                            'z_fim': entity.dxf.end.z,
                        })
                    elif entity.dxftype() in ['LWPOLYLINE', 'POLYLINE', '3DPOLYLINE']:
                        pontos = list(entity.get_points())
                        if len(pontos) >= 2:
                            comp = sum(
                                pd.Series(pontos[i]).distance(pd.Series(pontos[i+1]))
                                for i in range(len(pontos)-1)
                            )
                            dados.append({
                                'tipo': entity.dxftype(),
                                'comprimento': comp,
                                'num_pontos': len(pontos),
                            })
                except Exception as e:
                    logger.warning(f"Erro ao processar entidade: {str(e)[:100]}")
            
            df = pd.DataFrame(dados)
            logger.info(f"✓ DXF processado: {len(df)} entidades extraídas")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao ler DXF: {str(e)}")
            return pd.DataFrame()
    
    @staticmethod
    def ler_ifc(caminho: str) -> DataFrame:
        """Lê arquivo IFC e extrai propriedades estruturais."""
        if not ifcopenshell:
            logger.error("❌ ifcopenshell não instalado. Execute: pip install --break-system-packages ifcopenshell")
            return pd.DataFrame()
        
        logger.info(f"Lendo IFC: {caminho}")
        try:
            ifc_file = ifcopenshell.open(caminho)
            
            # Extrai produtos estruturais
            produtos = ifc_file.by_type('IfcProduct')
            dados = []
            
            for produto in produtos:
                try:
                    dados.append({
                        'id': produto.id(),
                        'nome': getattr(produto, 'Name', 'N/A'),
                        'tipo': produto.is_a(),
                    })
                except:
                    pass
            
            df = pd.DataFrame(dados)
            logger.info(f"✓ IFC processado: {len(df)} produtos extraídos")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao ler IFC: {str(e)}")
            return pd.DataFrame()
    
    @staticmethod
    def ler_landxml(caminho: str) -> DataFrame:
        """Lê arquivo XML LandXML e extrai dados de alinhamento."""
        if not etree:
            logger.error("❌ lxml não instalado. Execute: pip install --break-system-packages lxml")
            return pd.DataFrame()
        
        logger.info(f"Lendo LandXML: {caminho}")
        try:
            tree = etree.parse(caminho)
            root = tree.getroot()
            
            dados = []
            # Busca por alignments e profiles
            ns = {'lx': 'http://www.landxml.org/schema/LandXML-1.2'}
            
            for alignment in root.findall('.//lx:Alignment', ns):
                nome = alignment.get('name', 'N/A')
                for line in alignment.findall('.//lx:Line', ns):
                    try:
                        comprimento = float(line.get('length', 0))
                        dados.append({
                            'alinhamento': nome,
                            'tipo': 'line',
                            'comprimento': comprimento,
                        })
                    except:
                        pass
            
            df = pd.DataFrame(dados)
            logger.info(f"✓ LandXML processado: {len(df)} alinhamentos extraídos")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao ler LandXML: {str(e)}")
            return pd.DataFrame()


# ============================================================================
# VALIDAÇÃO DE DADOS
# ============================================================================

class ValidadorDados:
    """Valida integridade e plausibilidade dos dados."""
    
    @staticmethod
    def validar_rede_esgoto(df: DataFrame) -> Tuple[bool, List[str]]:
        """
        Valida estrutura de dados de rede de esgoto.
        Retorna (é_válido, lista_de_avisos)
        """
        avisos = []
        
        if df.empty:
            avisos.append("⚠️  DataFrame vazio")
            return False, avisos
        
        logger.info("Validando dados de rede de esgoto...")
        
        # Verificações de campos essenciais
        campos_esperados = [
            'montante', 'jusante', 'extensao', 'dn', 'material',
            'cota_terreno_montante', 'cota_terreno_jusante',
            'cota_fundo_montante', 'cota_fundo_jusante',
            'profundidade', 'declividade', 'tipo_acessorio',
            'nome_rua', 'coord_x', 'coord_y'
        ]
        
        for campo in campos_esperados:
            if campo not in df.columns:
                avisos.append(f"⚠️  Campo esperado não encontrado: {campo}")
        
        # Validações de valor
        if 'extensao' in df.columns:
            extensoes_negativas = (df['extensao'].astype(float, errors='ignore') < 0).sum()
            if extensoes_negativas > 0:
                avisos.append(f"⚠️  {extensoes_negativas} trechos com extensão negativa")
        
        if 'profundidade' in df.columns:
            try:
                prof_max = df['profundidade'].astype(float, errors='ignore').max()
                if prof_max > 20:
                    avisos.append(f"⚠️  Profundidade máxima: {prof_max}m (verificar plausibilidade)")
            except:
                pass
        
        logger.info(f"Validação concluída com {len(avisos)} avisos")
        return len(avisos) <= 3, avisos  # Válido se <= 3 avisos
    
    @staticmethod
    def limpar_dados(df: DataFrame) -> DataFrame:
        """Remove linhas/colunas vazias e padroniza tipos."""
        logger.info("Limpando dados...")
        
        # Remove linhas completamente vazias
        df = df.dropna(how='all')
        
        # Remove colunas completamente vazias
        df = df.dropna(axis=1, how='all')
        
        # Padroniza nomes de colunas
        df.columns = [col.lower().strip().replace(' ', '_') for col in df.columns]
        
        logger.info(f"✓ Dados limpos: {df.shape[0]} linhas × {df.shape[1]} colunas")
        return df


# ============================================================================
# CÁLCULOS DE ENGENHARIA
# ============================================================================

class CalculosEngenharia:
    """Implementa fórmulas de engenharia conforme normas ABNT/SABESP."""
    
    def __init__(self, config: Dict[str, Any]):
        self.config = config
        self.parametros = config.get('parametros_engenharia', {})
        logger.info("Inicializando módulo de cálculos de engenharia")
    
    def calcular_volumetria(self, df: DataFrame) -> DataFrame:
        """
        Calcula volumes de:
        - Escavação
        - Lastro de areia
        - Envoltório de areia
        - Reaterro compactado
        - Excedente de escavação
        """
        logger.info("Calculando volumetria...")
        
        # Parâmetros
        largura_vala = self.parametros.get('largura_vala', 1.5)  # metros
        talude = self.parametros.get('talude', 0.5)  # 1:0.5
        espessura_lastro = self.parametros.get('espessura_lastro', 0.10)  # metros
        espessura_envoltorio = self.parametros.get('espessura_envoltorio', 0.30)  # metros
        fator_empolamento = self.parametros.get('fator_empolamento', 1.30)
        
        try:
            # Converte para float
            df['extensao'] = pd.to_numeric(df.get('extensao', 0), errors='coerce').fillna(0)
            df['profundidade'] = pd.to_numeric(df.get('profundidade', 1), errors='coerce').fillna(1)
            df['dn'] = pd.to_numeric(df.get('dn', 0.5), errors='coerce').fillna(0.5)
            
            # Cálculos
            profundidade_media = df['profundidade']
            
            # Volume de escavação (cone da vala)
            largura_fundo = largura_vala + (profundidade_media * talude * 2)
            area_vala = ((largura_vala + largura_fundo) / 2) * profundidade_media
            df['vol_escavacao_m3'] = area_vala * df['extensao']
            
            # Volume de lastro
            df['vol_lastro_m3'] = (largura_vala * espessura_lastro) * df['extensao']
            
            # Volume de envoltório (areia ao redor do tubo)
            area_envoltorio = (largura_vala + 2 * espessura_envoltorio) * espessura_envoltorio
            df['vol_envoltorio_m3'] = area_envoltorio * df['extensao']
            
            # Volume de reaterro
            vol_tubo = (3.14159 * (df['dn']/2)**2) * df['extensao']
            df['vol_reaterro_m3'] = df['vol_escavacao_m3'] - df['vol_lastro_m3'] - df['vol_envoltorio_m3'] - vol_tubo
            
            # Excedente de escavação (empolamento)
            df['vol_excedente_m3'] = df['vol_escavacao_m3'] * (fator_empolamento - 1)
            
            logger.info("✓ Volumetria calculada com sucesso")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao calcular volumetria: {str(e)}")
            return df
    
    def calcular_pavimentacao(self, df: DataFrame) -> DataFrame:
        """Calcula áreas de pavimentação a recuperar."""
        logger.info("Calculando pavimentação...")
        
        largura_trincheira = self.parametros.get('largura_vala', 1.5)
        perc_asfalto = self.parametros.get('perc_pavimentacao_asfalto', 0.60)
        perc_passeio = self.parametros.get('perc_pavimentacao_passeio', 0.20)
        
        try:
            df['extensao'] = pd.to_numeric(df.get('extensao', 0), errors='coerce').fillna(0)
            
            # Áreas
            area_total = largura_trincheira * df['extensao']
            df['area_pavim_asfalto_m2'] = area_total * perc_asfalto
            df['area_pavim_passeio_m2'] = area_total * perc_passeio
            df['area_pavim_terra_m2'] = area_total * (1 - perc_asfalto - perc_passeio)
            
            logger.info("✓ Pavimentação calculada")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao calcular pavimentação: {str(e)}")
            return df
    
    def calcular_prazos(self, df: DataFrame) -> DataFrame:
        """Calcula prazos por atividade baseado em produtividades."""
        logger.info("Calculando prazos...")
        
        prod_escavacao = self.parametros.get('produtividade_escavacao_m3_dia', 5)
        prod_assentamento = self.parametros.get('produtividade_assentamento_m_dia', 20)
        prod_pavimentacao = self.parametros.get('produtividade_pavimentacao_m2_dia', 15)
        
        try:
            df['extensao'] = pd.to_numeric(df.get('extensao', 0), errors='coerce').fillna(0)
            df['vol_escavacao_m3'] = pd.to_numeric(df.get('vol_escavacao_m3', 0), errors='coerce').fillna(0)
            
            # Prazos
            df['prazo_escavacao_dias'] = (df['vol_escavacao_m3'] / prod_escavacao).clip(lower=1)
            df['prazo_assentamento_dias'] = (df['extensao'] / prod_assentamento).clip(lower=1)
            df['prazo_pavimentacao_dias'] = (
                (df.get('area_pavim_asfalto_m2', 0) + df.get('area_pavim_passeio_m2', 0)) 
                / prod_pavimentacao
            ).clip(lower=1)
            
            # Prazo total (sequencial)
            df['prazo_total_dias'] = (
                df['prazo_escavacao_dias'] + 
                df['prazo_assentamento_dias'] + 
                df['prazo_pavimentacao_dias']
            )
            
            logger.info("✓ Prazos calculados")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao calcular prazos: {str(e)}")
            return df
    
    def calcular_custos(self, df: DataFrame) -> DataFrame:
        """Calcula custos unitários e totais."""
        logger.info("Calculando custos...")
        
        custos = self.parametros.get('custos_unitarios', {})
        bdi = self.parametros.get('bdi', 1.25)  # 25% de BDI padrão
        
        try:
            # Custos unitários (R$/unidade)
            cu_escavacao = float(custos.get('escavacao_m3', 50))  # R$/m³
            cu_lastro = float(custos.get('lastro_m3', 80))
            cu_envoltorio = float(custos.get('envoltorio_m3', 100))
            cu_reaterro = float(custos.get('reaterro_m3', 40))
            cu_assentamento = float(custos.get('assentamento_m', 200))
            cu_pavim_asfalto = float(custos.get('pavimentacao_asfalto_m2', 150))
            
            # Custos diretos
            df['custo_escavacao'] = df.get('vol_escavacao_m3', 0) * cu_escavacao
            df['custo_lastro'] = df.get('vol_lastro_m3', 0) * cu_lastro
            df['custo_envoltorio'] = df.get('vol_envoltorio_m3', 0) * cu_envoltorio
            df['custo_reaterro'] = df.get('vol_reaterro_m3', 0) * cu_reaterro
            df['custo_assentamento'] = df.get('extensao', 0) * cu_assentamento
            df['custo_pavimentacao'] = df.get('area_pavim_asfalto_m2', 0) * cu_pavim_asfalto
            
            # Custo total
            df['custo_direto_total'] = (
                df['custo_escavacao'] + 
                df['custo_lastro'] + 
                df['custo_envoltorio'] + 
                df['custo_reaterro'] + 
                df['custo_assentamento'] + 
                df['custo_pavimentacao']
            )
            
            # Com BDI
            df['custo_total_com_bdi'] = df['custo_direto_total'] * bdi
            
            logger.info(f"✓ Custos calculados (BDI: {bdi:.2%})")
            return df
        except Exception as e:
            logger.error(f"❌ Erro ao calcular custos: {str(e)}")
            return df


# ============================================================================
# GERAÇÃO DE EXCEL INTERATIVO
# ============================================================================

class GeradorExcel:
    """Gera planilha Excel com múltiplas abas e fórmulas dinâmicas."""
    
    @staticmethod
    def gerar_excel(df: DataFrame, config: Dict[str, Any], caminho_saida: str):
        """Cria arquivo Excel com abas editáveis."""
        logger.info(f"Gerando Excel: {caminho_saida}")
        
        try:
            # Cores
            header_fill = PatternFill(start_color="1F4788", end_color="1F4788", fill_type="solid")
            header_font = Font(bold=True, color="FFFFFF", size=11)
            border = Border(
                left=Side(style='thin'),
                right=Side(style='thin'),
                top=Side(style='thin'),
                bottom=Side(style='thin')
            )
            
            wb = Workbook()
            
            # Aba 1: Dados Brutos
            ws1 = wb.active
            ws1.title = "Dados Brutos"
            for r_idx, row in enumerate(dataframe_to_rows(df, index=False, header=True), 1):
                for c_idx, value in enumerate(row, 1):
                    cell = ws1.cell(row=r_idx, column=c_idx, value=value)
                    if r_idx == 1:
                        cell.fill = header_fill
                        cell.font = header_font
                    cell.border = border
                    cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
            
            # Auto-ajusta colunas
            for column in ws1.columns:
                max_length = max(len(str(cell.value or '')) for cell in column)
                ws1.column_dimensions[column[0].column_letter].width = min(max_length + 2, 50)
            
            # Aba 2: Volumetria
            ws2 = wb.create_sheet("Volumetria")
            colunas_volumetria = [
                'montante', 'jusante', 'extensao',
                'vol_escavacao_m3', 'vol_lastro_m3', 'vol_envoltorio_m3',
                'vol_reaterro_m3', 'vol_excedente_m3'
            ]
            df_vol = df[[col for col in colunas_volumetria if col in df.columns]].copy()
            
            for r_idx, row in enumerate(dataframe_to_rows(df_vol, index=False, header=True), 1):
                for c_idx, value in enumerate(row, 1):
                    cell = ws2.cell(row=r_idx, column=c_idx, value=value)
                    if r_idx == 1:
                        cell.fill = header_fill
                        cell.font = header_font
                    cell.border = border
                    if r_idx > 1 and c_idx > 3:
                        cell.number_format = '0.00'
            
            # Aba 3: Prazos e Custos
            ws3 = wb.create_sheet("Prazos e Custos")
            colunas_custos = [
                'montante', 'jusante', 'extensao',
                'prazo_escavacao_dias', 'prazo_assentamento_dias', 'prazo_pavimentacao_dias',
                'prazo_total_dias', 'custo_direto_total', 'custo_total_com_bdi'
            ]
            df_custos = df[[col for col in colunas_custos if col in df.columns]].copy()
            
            for r_idx, row in enumerate(dataframe_to_rows(df_custos, index=False, header=True), 1):
                for c_idx, value in enumerate(row, 1):
                    cell = ws3.cell(row=r_idx, column=c_idx, value=value)
                    if r_idx == 1:
                        cell.fill = header_fill
                        cell.font = header_font
                    cell.border = border
                    if r_idx > 1 and c_idx > 3:
                        cell.number_format = '0.00'
            
            # Aba 4: Resumo Executivo
            ws4 = wb.create_sheet("Resumo Executivo")
            resumo_dados = [
                ["SISTEMA DE ENGENHARIA - REDE DE ESGOTO SABESP", ""],
                ["", ""],
                ["Gerado em:", datetime.now().strftime("%d/%m/%Y %H:%M:%S")],
                ["", ""],
                ["RESUMO EXECUTIVO", ""],
                ["", ""],
                ["Total de Trechos:", len(df)],
                ["Extensão Total (m):", f"=SUM('Dados Brutos'!C2:C{len(df)+1})"],
                ["Volume Escavação (m³):", f"=SUM('Volumetria'!D2:D{len(df)+1})"],
                ["Custo Total (R$):", f"=SUM('Prazos e Custos'!I2:I{len(df)+1})"],
                ["Prazo Total (dias):", f"=SUM('Prazos e Custos'!G2:G{len(df)+1})"],
                ["", ""],
                ["Parâmetros Utilizados", ""],
                ["Largura da Vala (m):", config.get('parametros_engenharia', {}).get('largura_vala', 1.5)],
                ["Talude (1:h):", config.get('parametros_engenharia', {}).get('talude', 0.5)],
                ["BDI (%):", f"{config.get('parametros_engenharia', {}).get('bdi', 1.25) * 100 - 100:.1f}"],
            ]
            
            for r_idx, row in enumerate(resumo_dados, 1):
                for c_idx, value in enumerate(row, 1):
                    cell = ws4.cell(row=r_idx, column=c_idx, value=value)
                    if r_idx in [1, 5, 13]:
                        cell.font = Font(bold=True, size=12, color="FFFFFF")
                        cell.fill = PatternFill(start_color="1F4788", end_color="1F4788", fill_type="solid")
            
            # Salva
            wb.save(caminho_saida)
            logger.info(f"✓ Excel gerado com sucesso: {caminho_saida}")
            
        except Exception as e:
            logger.error(f"❌ Erro ao gerar Excel: {str(e)}")
            logger.error(traceback.format_exc())


# ============================================================================
# GERAÇÃO DE DASHBOARD HTML
# ============================================================================

class GeradorHTMLDashboard:
    """Gera HTML interativo com tabelas, gráficos e código Python embutido."""
    
    @staticmethod
    def gerar_html_dashboard(
        df: DataFrame,
        config: Dict[str, Any],
        codigo_python: str,
        logs: str,
        caminho_saida: str
    ):
        """Cria arquivo HTML auto-contido com dashboard completo."""
        logger.info(f"Gerando HTML Dashboard: {caminho_saida}")
        
        try:
            # Preparação de dados para tabelas
            tabela_dados = df[['montante', 'jusante', 'extensao', 'dn', 'material',
                               'profundidade', 'cota_terreno_montante', 'cota_terreno_jusante',
                               'cota_fundo_montante', 'cota_fundo_jusante']].copy()
            
            tabela_volumetria = df[['montante', 'jusante',
                                    'vol_escavacao_m3', 'vol_lastro_m3', 'vol_envoltorio_m3',
                                    'vol_reaterro_m3']].copy()
            
            tabela_custos = df[['montante', 'jusante', 'extensao',
                                'prazo_total_dias', 'custo_direto_total', 'custo_total_com_bdi']].copy()
            
            # Gráficos com Plotly
            graficos_html = GeradorHTMLDashboard._gerar_graficos(df)
            
            # Formata código com syntax highlighting
            codigo_formatado = GeradorHTMLDashboard._formatar_codigo(codigo_python)
            
            # Formata logs
            logs_formatados = logs.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            
            # Monta HTML
            html_content = f"""
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dashboard - Sistema Engenharia SABESP</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.26.0/plotly.min.js"></script>
    <style>
        * {{
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }}
        
        body {{
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: #333;
            line-height: 1.6;
        }}
        
        .container {{
            max-width: 1400px;
            margin: 0 auto;
            padding: 20px;
        }}
        
        .header {{
            background: white;
            padding: 30px;
            border-radius: 10px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            margin-bottom: 30px;
            border-left: 5px solid #667eea;
        }}
        
        .header h1 {{
            color: #1f4788;
            margin-bottom: 10px;
            font-size: 2.5em;
        }}
        
        .header p {{
            color: #666;
            font-size: 1.1em;
        }}
        
        .info-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin-top: 20px;
        }}
        
        .info-card {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 8px;
            text-align: center;
        }}
        
        .info-card .label {{
            font-size: 0.9em;
            opacity: 0.9;
            margin-bottom: 10px;
        }}
        
        .info-card .value {{
            font-size: 1.8em;
            font-weight: bold;
        }}
        
        .nav-tabs {{
            display: flex;
            gap: 10px;
            margin-bottom: 30px;
            flex-wrap: wrap;
        }}
        
        .nav-tabs button {{
            padding: 12px 24px;
            border: none;
            border-radius: 5px;
            background: white;
            color: #1f4788;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }}
        
        .nav-tabs button.active {{
            background: #667eea;
            color: white;
            transform: translateY(-2px);
            box-shadow: 0 4px 8px rgba(0,0,0,0.2);
        }}
        
        .nav-tabs button:hover {{
            transform: translateY(-2px);
        }}
        
        .tab-content {{
            display: none;
            animation: fadeIn 0.3s;
        }}
        
        .tab-content.active {{
            display: block;
        }}
        
        @keyframes fadeIn {{
            from {{ opacity: 0; }}
            to {{ opacity: 1; }}
        }}
        
        .card {{
            background: white;
            padding: 25px;
            border-radius: 10px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            margin-bottom: 25px;
        }}
        
        .card h2 {{
            color: #1f4788;
            margin-bottom: 20px;
            font-size: 1.5em;
            border-bottom: 3px solid #667eea;
            padding-bottom: 10px;
        }}
        
        table {{
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
            overflow-x: auto;
            display: block;
        }}
        
        table thead {{
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
        }}
        
        table th {{
            padding: 15px;
            text-align: left;
            font-weight: 600;
            border: 1px solid #ddd;
        }}
        
        table td {{
            padding: 12px 15px;
            border: 1px solid #eee;
        }}
        
        table tbody tr:nth-child(even) {{
            background: #f9f9f9;
        }}
        
        table tbody tr:hover {{
            background: #f0f0f0;
        }}
        
        .chart-container {{
            background: white;
            padding: 20px;
            border-radius: 8px;
            margin-bottom: 20px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.05);
        }}
        
        .code-section {{
            background: #f5f5f5;
            padding: 20px;
            border-radius: 8px;
            margin-top: 20px;
            border-left: 4px solid #667eea;
        }}
        
        .code-section pre {{
            background: #2d2d2d;
            color: #f8f8f2;
            padding: 15px;
            border-radius: 5px;
            overflow-x: auto;
            font-family: 'Courier New', monospace;
            font-size: 0.9em;
            line-height: 1.4;
        }}
        
        .logs-section {{
            background: #1a1a1a;
            color: #00ff00;
            padding: 20px;
            border-radius: 8px;
            font-family: 'Courier New', monospace;
            font-size: 0.85em;
            overflow-y: auto;
            max-height: 400px;
            line-height: 1.3;
        }}
        
        .timestamp {{
            color: #666;
            font-size: 0.9em;
            margin-top: 15px;
            text-align: right;
        }}
        
        .success {{
            color: #27ae60;
        }}
        
        .error {{
            color: #e74c3c;
        }}
        
        .warning {{
            color: #f39c12;
        }}
        
        .footer {{
            text-align: center;
            padding: 20px;
            color: white;
            margin-top: 30px;
            background: rgba(0,0,0,0.1);
            border-radius: 8px;
        }}
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📊 Dashboard - Sistema Engenharia SABESP</h1>
            <p>Processamento e Cálculos de Rede de Esgoto</p>
            
            <div class="info-grid">
                <div class="info-card">
                    <div class="label">Total de Trechos</div>
                    <div class="value">{len(df)}</div>
                </div>
                <div class="info-card">
                    <div class="label">Extensão Total</div>
                    <div class="value">{df['extensao'].sum():.2f} m</div>
                </div>
                <div class="info-card">
                    <div class="label">Custo Total</div>
                    <div class="value">R$ {df.get('custo_total_com_bdi', df.get('custo_direto_total', pd.Series([0]))).sum():,.2f}</div>
                </div>
                <div class="info-card">
                    <div class="label">Volume Escavação</div>
                    <div class="value">{df.get('vol_escavacao_m3', pd.Series([0])).sum():.2f} m³</div>
                </div>
            </div>
        </div>
        
        <div class="nav-tabs">
            <button class="tab-btn active" onclick="abrirTab(event, 'tab-dados')">📋 Dados</button>
            <button class="tab-btn" onclick="abrirTab(event, 'tab-volumetria')">📦 Volumetria</button>
            <button class="tab-btn" onclick="abrirTab(event, 'tab-custos')">💰 Prazos e Custos</button>
            <button class="tab-btn" onclick="abrirTab(event, 'tab-graficos')">📈 Gráficos</button>
            <button class="tab-btn" onclick="abrirTab(event, 'tab-codigo')">💻 Código</button>
            <button class="tab-btn" onclick="abrirTab(event, 'tab-logs')">📝 Logs</button>
        </div>
        
        <!-- TAB: DADOS -->
        <div id="tab-dados" class="tab-content active">
            <div class="card">
                <h2>Dados de Entrada</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Montante</th>
                            <th>Jusante</th>
                            <th>Extensão (m)</th>
                            <th>DN (m)</th>
                            <th>Material</th>
                            <th>Prof. (m)</th>
                            <th>Cota Terreno Mont.</th>
                            <th>Cota Terreno Jus.</th>
                        </tr>
                    </thead>
                    <tbody>
                        {GeradorHTMLDashboard._gerar_linhas_tabela(tabela_dados)}
                    </tbody>
                </table>
            </div>
        </div>
        
        <!-- TAB: VOLUMETRIA -->
        <div id="tab-volumetria" class="tab-content">
            <div class="card">
                <h2>Volumetria (m³)</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Montante</th>
                            <th>Jusante</th>
                            <th>Escavação</th>
                            <th>Lastro</th>
                            <th>Envoltório</th>
                            <th>Reaterro</th>
                        </tr>
                    </thead>
                    <tbody>
                        {GeradorHTMLDashboard._gerar_linhas_tabela(tabela_volumetria)}
                    </tbody>
                </table>
            </div>
        </div>
        
        <!-- TAB: CUSTOS -->
        <div id="tab-custos" class="tab-content">
            <div class="card">
                <h2>Prazos e Custos</h2>
                <table>
                    <thead>
                        <tr>
                            <th>Montante</th>
                            <th>Jusante</th>
                            <th>Extensão (m)</th>
                            <th>Prazo Total (dias)</th>
                            <th>Custo Direto (R$)</th>
                            <th>Custo com BDI (R$)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {GeradorHTMLDashboard._gerar_linhas_tabela(tabela_custos)}
                    </tbody>
                </table>
            </div>
        </div>
        
        <!-- TAB: GRÁFICOS -->
        <div id="tab-graficos" class="tab-content">
            <div class="card">
                <h2>Visualizações</h2>
                {graficos_html}
            </div>
        </div>
        
        <!-- TAB: CÓDIGO -->
        <div id="tab-codigo" class="tab-content">
            <div class="card">
                <h2>Código Python Executado</h2>
                <div class="code-section">
                    <pre>{codigo_formatado}</pre>
                </div>
            </div>
        </div>
        
        <!-- TAB: LOGS -->
        <div id="tab-logs" class="tab-content">
            <div class="card">
                <h2>Logs de Processamento</h2>
                <div class="logs-section">
                    {logs_formatados}
                </div>
            </div>
        </div>
        
        <div class="footer">
            <p>🔒 <strong>Backup Completo</strong> - Todo o código e logs estão aqui para auditoria</p>
            <p class="timestamp">Gerado em: {datetime.now().strftime('%d/%m/%Y às %H:%M:%S')}</p>
        </div>
    </div>
    
    <script>
        function abrirTab(evt, tabName) {{
            var i, tabcontent, tabbuttons;
            
            tabcontent = document.getElementsByClassName("tab-content");
            for (i = 0; i < tabcontent.length; i++) {{
                tabcontent[i].classList.remove("active");
            }}
            
            tabbuttons = document.getElementsByClassName("tab-btn");
            for (i = 0; i < tabbuttons.length; i++) {{
                tabbuttons[i].classList.remove("active");
            }}
            
            document.getElementById(tabName).classList.add("active");
            evt.currentTarget.classList.add("active");
        }}
    </script>
</body>
</html>
            """
            
            # Salva HTML
            Path(caminho_saida).write_text(html_content, encoding='utf-8')
            logger.info(f"✓ HTML Dashboard gerado com sucesso: {caminho_saida}")
            
        except Exception as e:
            logger.error(f"❌ Erro ao gerar HTML: {str(e)}")
            logger.error(traceback.format_exc())
    
    @staticmethod
    def _gerar_graficos(df: DataFrame) -> str:
        """Gera gráficos interativos com Plotly."""
        if not plotly:
            return "<p>Plotly não instalado. Gráficos não disponíveis.</p>"
        
        try:
            graficos = []
            
            # Gráfico 1: Distribuição de volumes
            if 'vol_escavacao_m3' in df.columns:
                fig1 = go.Figure()
                fig1.add_trace(go.Bar(x=df.index, y=df['vol_escavacao_m3'], name='Escavação'))
                fig1.update_layout(
                    title='Volume de Escavação por Trecho',
                    xaxis_title='Trecho',
                    yaxis_title='Volume (m³)',
                    height=400,
                    template='plotly_white'
                )
                graficos.append(fig1.to_html(include_plotlyjs=False, div_id="grafico1"))
            
            # Gráfico 2: Custos acumulados
            if 'custo_total_com_bdi' in df.columns:
                custos_acum = df['custo_total_com_bdi'].cumsum()
                fig2 = go.Figure()
                fig2.add_trace(go.Scatter(x=df.index, y=custos_acum, mode='lines+markers', name='Custo Acumulado'))
                fig2.update_layout(
                    title='Custo Acumulado',
                    xaxis_title='Trecho',
                    yaxis_title='Custo (R$)',
                    height=400,
                    template='plotly_white'
                )
                graficos.append(fig2.to_html(include_plotlyjs=False, div_id="grafico2"))
            
            # Gráfico 3: Prazos
            if 'prazo_total_dias' in df.columns:
                fig3 = go.Figure()
                fig3.add_trace(go.Bar(x=df.index, y=df['prazo_total_dias'], name='Prazo Total'))
                fig3.update_layout(
                    title='Prazo Total por Trecho (dias)',
                    xaxis_title='Trecho',
                    yaxis_title='Dias',
                    height=400,
                    template='plotly_white'
                )
                graficos.append(fig3.to_html(include_plotlyjs=False, div_id="grafico3"))
            
            return '\n'.join([f'<div class="chart-container">{g}</div>' for g in graficos])
        
        except Exception as e:
            logger.error(f"Erro ao gerar gráficos: {str(e)}")
            return "<p>Erro ao gerar gráficos.</p>"
    
    @staticmethod
    def _gerar_linhas_tabela(df: DataFrame) -> str:
        """Converte DataFrame para linhas HTML de tabela."""
        linhas = []
        for idx, row in df.iterrows():
            colunas = []
            for valor in row:
                if isinstance(valor, float):
                    colunas.append(f"<td>{valor:.2f}</td>")
                else:
                    colunas.append(f"<td>{valor}</td>")
            linhas.append(f"<tr>{''.join(colunas)}</tr>")
        return '\n'.join(linhas)
    
    @staticmethod
    def _formatar_codigo(codigo: str) -> str:
        """Formata código Python com syntax highlighting (opcional)."""
        if highlight:
            try:
                formatter = HtmlFormatter(style='monokai', noclasses=True)
                return highlight(codigo, PythonLexer(), formatter)
            except:
                pass
        
        # Fallback: escape HTML
        return codigo.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


# ============================================================================
# MAIN - ORQUESTRAÇÃO DO SISTEMA
# ============================================================================

def main():
    """Função principal - executa pipeline completo."""
    
    logger.info("=" * 80)
    logger.info("INICIANDO SISTEMA DE ENGENHARIA SABESP")
    logger.info("=" * 80)
    
    try:
        # 1. Carrega configuração
        logger.info("\n[1/6] Carregando configuração...")
        config_path = "config_projeto_saneamento.yaml"
        if not Path(config_path).exists():
            logger.error(f"❌ Arquivo de configuração não encontrado: {config_path}")
            logger.info("Criando arquivo de configuração padrão...")
            _criar_config_padrao(config_path)
            return
        
        with open(config_path, 'r', encoding='utf-8') as f:
            config = yaml.safe_load(f)
        logger.info(f"✓ Configuração carregada: {config_path}")
        
        # 2. Lê dados de entrada
        logger.info("\n[2/6] Lendo dados de entrada...")
        leitor = LeitorDadosEntrada()
        
        df = None
        entrada_csv = config.get('entrada', {}).get('csv')
        
        if entrada_csv and Path(entrada_csv).exists():
            df = leitor.ler_csv(entrada_csv)
        else:
            logger.warning("⚠️  CSV não especificado ou não encontrado. Criando dados de exemplo...")
            df = _criar_dados_exemplo()
        
        # 3. Valida dados
        logger.info("\n[3/6] Validando dados...")
        validador = ValidadorDados()
        df = validador.limpar_dados(df)
        valido, avisos = validador.validar_rede_esgoto(df)
        
        for aviso in avisos:
            logger.warning(aviso)
        
        # 4. Calcula quantitativos
        logger.info("\n[4/6] Calculando quantitativos...")
        calc = CalculosEngenharia(config)
        df = calc.calcular_volumetria(df)
        df = calc.calcular_pavimentacao(df)
        df = calc.calcular_prazos(df)
        df = calc.calcular_custos(df)
        
        logger.info("✓ Todos os cálculos concluídos")
        
        # 5. Gera Excel
        logger.info("\n[5/6] Gerando Excel...")
        excel_path = config.get('saida', {}).get('excel', 'saida_planejamento_completo.xlsx')
        GeradorExcel.gerar_excel(df, config, excel_path)
        
        # 6. Gera HTML com backup
        logger.info("\n[6/6] Gerando Dashboard HTML com backup...")
        
        # Lê próprio código
        try:
            with open(__file__, 'r', encoding='utf-8') as f:
                codigo_python = f.read()
        except:
            codigo_python = "# Código não disponível"
        
        # Pega logs
        logs = logger_config.get_logs()
        
        html_path = config.get('saida', {}).get('html', 'saida_dashboard.html')
        GeradorHTMLDashboard.gerar_html_dashboard(df, config, codigo_python, logs, html_path)
        
        # 7. Resumo final
        logger.info("\n" + "=" * 80)
        logger.info("PROCESSAMENTO CONCLUÍDO COM SUCESSO!")
        logger.info("=" * 80)
        logger.info(f"\n📁 Arquivos gerados:")
        logger.info(f"  ✓ {excel_path}")
        logger.info(f"  ✓ {html_path}")
        logger.info(f"  ✓ {logger_config.log_file}")
        logger.info(f"\n📊 Resumo dos cálculos:")
        logger.info(f"  • Trechos processados: {len(df)}")
        logger.info(f"  • Extensão total: {df['extensao'].sum():.2f} m")
        logger.info(f"  • Volume escavação: {df.get('vol_escavacao_m3', pd.Series([0])).sum():.2f} m³")
        logger.info(f"  • Custo total: R$ {df.get('custo_total_com_bdi', df.get('custo_direto_total', pd.Series([0]))).sum():,.2f}")
        logger.info(f"  • Prazo total: {df.get('prazo_total_dias', pd.Series([0])).sum():.0f} dias")
        
    except Exception as e:
        logger.error(f"\n❌ ERRO GERAL: {str(e)}")
        logger.error(traceback.format_exc())
        sys.exit(1)


def _criar_config_padrao(caminho: str):
    """Cria arquivo de configuração padrão."""
    config = {
        'projeto': {
            'nome': 'Rede de Esgoto - Projeto Padrão',
            'descricao': 'Exemplo de projeto de saneamento'
        },
        'entrada': {
            'csv': 'dados_rede.csv',
            'dxf': None,
            'ifc': None,
            'xml_landxml': None
        },
        'parametros_engenharia': {
            'largura_vala': 1.5,
            'talude': 0.5,
            'espessura_lastro': 0.10,
            'espessura_envoltorio': 0.30,
            'fator_empolamento': 1.30,
            'produtividade_escavacao_m3_dia': 5,
            'produtividade_assentamento_m_dia': 20,
            'produtividade_pavimentacao_m2_dia': 15,
            'bdi': 1.25,
            'perc_pavimentacao_asfalto': 0.60,
            'perc_pavimentacao_passeio': 0.20,
            'custos_unitarios': {
                'escavacao_m3': 50,
                'lastro_m3': 80,
                'envoltorio_m3': 100,
                'reaterro_m3': 40,
                'assentamento_m': 200,
                'pavimentacao_asfalto_m2': 150
            }
        },
        'saida': {
            'excel': 'saida_planejamento_completo.xlsx',
            'html': 'saida_dashboard.html'
        }
    }
    
    with open(caminho, 'w', encoding='utf-8') as f:
        yaml.dump(config, f, default_flow_style=False, allow_unicode=True)
    logger.info(f"✓ Configuração padrão criada: {caminho}")


def _criar_dados_exemplo() -> DataFrame:
    """Cria DataFrame de exemplo para testes."""
    logger.info("Criando dados de exemplo para demonstração...")
    
    dados = {
        'montante': ['PV-01', 'PV-02', 'PV-03', 'PV-04', 'PV-05'],
        'jusante': ['PV-02', 'PV-03', 'PV-04', 'PV-05', 'PV-06'],
        'extensao': [150, 200, 180, 220, 170],
        'dn': [0.3, 0.4, 0.4, 0.5, 0.5],
        'material': ['PVC', 'PVC', 'PVC', 'Concreto', 'Concreto'],
        'cota_terreno_montante': [100.0, 98.5, 96.0, 93.5, 91.0],
        'cota_terreno_jusante': [98.5, 96.0, 93.5, 91.0, 88.5],
        'cota_fundo_montante': [95.0, 93.5, 91.0, 88.5, 86.0],
        'cota_fundo_jusante': [93.5, 91.0, 88.5, 86.0, 83.5],
        'profundidade': [5.0, 5.0, 5.0, 5.0, 5.0],
        'declividade': [0.01, 0.0125, 0.0167, 0.0114, 0.0147],
        'tipo_acessorio': ['PV', 'PV', 'PV', 'PV', 'PV'],
        'nome_rua': ['Rua A', 'Rua A', 'Rua A', 'Rua B', 'Rua B'],
        'coord_x': [1000, 1150, 1350, 1530, 1750],
        'coord_y': [2000, 2050, 2100, 2150, 2200],
    }
    
    df = pd.DataFrame(dados)
    logger.info(f"✓ {len(df)} trechos de exemplo criados")
    return df


if __name__ == '__main__':
    main()
