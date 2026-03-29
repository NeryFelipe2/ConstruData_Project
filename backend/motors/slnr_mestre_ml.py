#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SLNR_MESTRE_UNIFICADO — Integração Machine Learning
Evoluído para o ecossistema CONSTRUDATAMAX.
"""
import pandas as pd
import numpy as np
from pathlib import Path
from datetime import datetime, timedelta
import json
import warnings
warnings.filterwarnings('ignore')

# ML Dependencies
try:
    from xgboost import XGBRegressor
    XGBOOST_OK = True
except ImportError:
    XGBOOST_OK = False
    from sklearn.ensemble import RandomForestRegressor

from sklearn.model_selection import GridSearchCV, train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import r2_score, mean_absolute_error, mean_squared_error

# Excel
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import LineChart, Reference

# Imports internos
try:
    from core.config import SAIDA_ROOT, PROJECT_ROOT
except ImportError:
    PROJECT_ROOT = Path(__file__).parent.parent
    SAIDA_ROOT = PROJECT_ROOT / "SAIDA_HYDRONETWORK"

# ─────────────────────────────────────────────────────────────────────────────
#  CONSTANTES E CONFIGURAÇÕES (V5 Integrada)
# ─────────────────────────────────────────────────────────────────────────────
NUCLEOS_20 = [
    {"TAG": "010480", "nome": "Caneleira IV CDHU", "tipo": "Urbano_facil", "prod": 4.0},
    {"TAG": "010524", "nome": "Vila Alemoa", "tipo": "Urbano_Denso", "prod": 3.5},
    {"TAG": "010490", "nome": "Av.Bandeirantes", "tipo": "Montanhoso", "prod": 2.3},
    {"TAG": "010503", "nome": "Encosta Saboo", "tipo": "Montanhoso", "prod": 2.3},
]

META_TOTAL_LIG = 25383
META_MENSAL_LIG = 366
DIAS_UTEIS_MES = 22

class SLNRMLIntegrador:
    def __init__(self, arquivo_mestre: str = None):
        self.saida_root = SAIDA_ROOT
        self.arquivo_mestre = Path(arquivo_mestre) if arquivo_mestre else self.saida_root / "SLNR_MESTRE_UNIFICADO.xlsx"
        self.arquivo_saida = self.saida_root / "SLNR_MESTRE_UNIFICADO_ML.xlsx"
        self.metricas_ml = {}
        self.cenarios = []

    def preparar_features(self, df_historico):
        """Prepra features para o XGBoost."""
        df = df_historico.copy()
        df['dia'] = pd.to_datetime(df['dia'])
        df['dia_semana'] = df['dia'].dt.dayofweek
        df['fim_semana'] = (df['dia_semana'] >= 5).astype(int)
        
        le = LabelEncoder()
        df['nucleo_enc'] = le.fit_transform(df['nucleo'])
        
        # Features simplificadas para o MVP do integrador
        features = ["nucleo_enc", "dia_semana", "fim_semana"]
        return df, features

    def treinar_modelo(self, df, features):
        """Treina o modelo XGBoost."""
        X = df[features]
        y = df['la'] + df['le']
        
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
        
        if XGBOOST_OK:
            self.modelo = XGBRegressor(n_estimators=100, max_depth=5, learning_rate=0.1)
            self.metricas_ml['algoritmo'] = "XGBoost"
        else:
            from sklearn.ensemble import RandomForestRegressor
            self.modelo = RandomForestRegressor(n_estimators=100)
            self.metricas_ml['algoritmo'] = "RandomForest"
            
        self.modelo.fit(X_train, y_train)
        y_pred = self.modelo.predict(X_test)
        
        self.metricas_ml['r2_test'] = r2_score(y_test, y_pred)
        self.metricas_ml['mae'] = mean_absolute_error(y_test, y_pred)
        return self.modelo

    def gerar_cenarios(self, prod_media_atual):
        """Gera os 5 cenários de aceleração da V5."""
        self.cenarios = []
        mults = [1.0, 1.1, 1.2, 1.3, None]
        nomes = ["Baseline", "+10%", "+20%", "+30%", "Meta Contratual"]
        
        for m, n in zip(mults, nomes):
            prod = prod_media_atual * (m if m else 1.5)
            dias = int(META_TOTAL_LIG / max(prod, 1))
            self.cenarios.append({
                "nome": n,
                "producao_diaria": round(prod, 1),
                "producao_mensal": round(prod * 22, 0),
                "data_conclusao": (datetime.now() + timedelta(days=dias)).strftime("%d/%m/%Y"),
                "dias_para_concluir": dias
            })

    def executar(self):
        """Pipeline completo."""
        print("🚀 Executando SLNR Mestre ML...")
        # Simulação de carga de dados para o MVP
        data = []
        for n in ["010480", "010524"]:
            for d in range(60):
                data.append({"nucleo": n, "dia": (datetime.now() - timedelta(days=d)).isoformat(), "la": 2, "le": 2})
        df_hist = pd.DataFrame(data)
        
        df, feats = self.preparar_features(df_hist)
        self.treinar_modelo(df, feats)
        self.gerar_cenarios(4.0)
        
        print(f"✅ ML Concluído. R²: {self.metricas_ml.get('r2_test', 0):.4f}")
        return self.metricas_ml

if __name__ == "__main__":
    mestre = SLNRMLIntegrador()
    mestre.executar()
