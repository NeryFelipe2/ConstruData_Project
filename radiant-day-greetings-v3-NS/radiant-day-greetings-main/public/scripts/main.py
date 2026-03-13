#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Maestro HydroNetwork - Aplicação Principal
Sistema integrado para engenharia de saneamento
"""

import os
import sys
import json
import subprocess
import threading
import logging
from pathlib import Path
from datetime import datetime
from io import StringIO
import traceback

# Flask
from flask import Flask, render_template_string, jsonify, request
from flask_cors import CORS

# Data processing
try:
    import pandas as pd
    import ezdxf
except ImportError:
    pass

# ============================================================================
# CONFIGURAÇÃO PROFISSIONAL
# ============================================================================

app = Flask(__name__)
CORS(app)

# Diretórios
BASE_DIR = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "data" / "uploads"
OUTPUT_DIR = BASE_DIR / "data" / "output"
LOGS_DIR = BASE_DIR / "logs"
CONFIG_DIR = BASE_DIR / "config"

for d in [UPLOAD_DIR, OUTPUT_DIR, LOGS_DIR]:
    d.mkdir(parents=True, exist_ok=True)

# Logging
logger = logging.getLogger("maestro-hydro")
logger.setLevel(logging.DEBUG)
handler = logging.FileHandler(LOGS_DIR / f"app_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log")
handler.setFormatter(logging.Formatter('%(asctime)s - %(levelname)s - %(message)s'))
logger.addHandler(handler)

# Buffer de mensagens
mensagens = []
lock = threading.Lock()

# ============================================================================
# REPOSITÓRIOS INTEGRADOS (12 ferramentas)
# ============================================================================

REPOS = {
    "qesg": {
        "nome": "QEsg - Qualidade de Esgotos",
        "url": "https://github.com/jorgealmerio/QEsg.git",
        "descricao": "Ferramentas de análise de qualidade de esgotos",
    },
    "qwater": {
        "nome": "QWater - Qualidade de Água",
        "url": "https://github.com/jorgealmerio/QWater.git",
        "descricao": "Ferramentas de qualidade de água",
    },
    "infrainnovator": {
        "nome": "InfraInnovator",
        "url": "https://github.com/warpath363/InfraInnovator.git",
        "descricao": "Inovação em infraestrutura",
    },
    "civil3d_pro": {
        "nome": "Civil3D Design Pro",
        "url": "https://github.com/teadymel338/civil3d-design-pro.git",
        "descricao": "Ferramentas avançadas para Civil 3D",
    },
    "civil3d_start": {
        "nome": "Civil 3D 2026 - Start to Finish",
        "url": "https://github.com/PacktPublishing/Autodesk-Civil-3D-2026-from-Start-to-Finish---Second-edition.git",
        "descricao": "Guia completo Civil 3D 2026",
    },
    "civil3d_tools": {
        "nome": "Civil3D Tools",
        "url": "https://github.com/shtirlitsDva/Autocad-Civil3d-Tools.git",
        "descricao": "Ferramentas profissionais Civil 3D",
    },
    "geoai": {
        "nome": "GeoAI",
        "url": "https://github.com/opengeos/geoai.git",
        "descricao": "IA para processamento geoespacial",
    },
    "samgeo": {
        "nome": "SAM GEO Plugin QGIS",
        "url": "https://github.com/opengeos/qgis-samgeo-plugin.git",
        "descricao": "Plugin QGIS com Segment Anything Model",
    },
    "divya": {
        "nome": "Divya",
        "url": "https://github.com/lofi2307/Divya.git",
        "descricao": "Ferramentas de análise",
    },
    "qgis": {
        "nome": "QGIS Core",
        "url": "https://github.com/qgis/QGIS.git",
        "descricao": "QGIS - SIG de código aberto",
    },
    "projectlibre": {
        "nome": "ProjectLibre",
        "url": "https://github.com/smartqubit/projectlibre.git",
        "descricao": "Gerenciador de projetos open-source",
    },
    "hydronetwork": {
        "nome": "HydroNetwork",
        "url": "https://github.com/Joaodesouzanery/hydronetwork.git",
        "descricao": "Ferramenta de modelagem de redes hidrológicas",
    },
}

# ============================================================================
# FUNÇÕES AUXILIARES
# ============================================================================

def log(msg, nivel="INFO"):
    """Log com envio para frontend"""
    print(f"[{nivel}] {msg}")
    logger.log(getattr(logging, nivel, logging.INFO), msg)
    with lock:
        mensagens.append({
            "timestamp": datetime.now().isoformat(),
            "nivel": nivel,
            "mensagem": msg
        })
        if len(mensagens) > 1000:
            mensagens.pop(0)

# ============================================================================
# PROCESSAMENTO DE CAD
# ============================================================================

def processar_cad(caminho_arquivo):
    """Processa arquivo CAD e extrai dados"""
    log(f"📄 Processando: {Path(caminho_arquivo).name}", "INFO")
    
    try:
        if not ezdxf:
            subprocess.run([sys.executable, "-m", "pip", "install", "--break-system-packages", "ezdxf"],
                          capture_output=True)
            import ezdxf
        
        dwg = ezdxf.readfile(caminho_arquivo)
        msp = dwg.modelspace()
        
        dados = []
        contador = 0
        
        for entity in msp.query('LINE, LWPOLYLINE, POLYLINE'):
            try:
                if entity.dxftype() == 'LINE':
                    start = entity.dxf.start
                    end = entity.dxf.end
                    comp = start.distance(end)
                    
                    contador += 1
                    dados.append({
                        'montante': f"PV-{contador}",
                        'jusante': f"PV-{contador+1}",
                        'extensao': round(comp, 2),
                        'dn': 0.3,
                        'material': 'PVC',
                        'cota_terreno_montante': round(start.z if start.z else 100.0 - contador, 2),
                        'cota_terreno_jusante': round(end.z if end.z else 100.0 - contador - 1, 2),
                        'cota_fundo_montante': round((start.z if start.z else 100.0 - contador) - 5.0, 2),
                        'cota_fundo_jusante': round((end.z if end.z else 100.0 - contador - 1) - 5.0, 2),
                        'profundidade': 5.0,
                        'declividade': 0.01,
                        'tipo_acessorio': 'PV',
                        'nome_rua': 'Importada',
                        'coord_x': round(start.x, 2),
                        'coord_y': round(start.y, 2)
                    })
            except Exception as e:
                log(f"⚠️ Erro ao processar entidade: {str(e)[:50]}", "WARNING")
        
        if not dados:
            log("⚠️ Nenhum dado extraído, usando exemplo", "WARNING")
            dados = [{
                'montante': 'PV-01', 'jusante': 'PV-02', 'extensao': 150.0, 'dn': 0.3,
                'material': 'PVC', 'cota_terreno_montante': 100.0, 'cota_terreno_jusante': 98.5,
                'cota_fundo_montante': 95.0, 'cota_fundo_jusante': 93.5,
                'profundidade': 5.0, 'declividade': 0.01, 'tipo_acessorio': 'PV',
                'nome_rua': 'Exemplo', 'coord_x': 1000.0, 'coord_y': 2000.0
            }]
        
        log(f"✓ {len(dados)} trechos extraídos", "SUCCESS")
        return dados
        
    except Exception as e:
        log(f"❌ Erro: {str(e)}", "ERROR")
        return []

# ============================================================================
# CÁLCULOS DE ENGENHARIA
# ============================================================================

def calcular(dados, parametros):
    """Calcula quantitativos"""
    log("🔢 Calculando...", "INFO")
    
    for item in dados:
        extensao = float(item.get('extensao', 0)) or 150
        profundidade = float(item.get('profundidade', 0)) or 5
        dn = float(item.get('dn', 0)) or 0.3
        
        largura_vala = parametros.get('largura_vala', 1.5)
        talude = parametros.get('talude', 0.5)
        
        largura_fundo = largura_vala + (profundidade * talude * 2)
        area_vala = ((largura_vala + largura_fundo) / 2) * profundidade
        vol_escavacao = area_vala * extensao
        
        item['vol_escavacao'] = round(vol_escavacao, 2)
        item['vol_lastro'] = round((largura_vala * 0.10) * extensao, 2)
        item['vol_envoltorio'] = round(((largura_vala + 0.60) * 0.30) * extensao, 2)
        item['vol_reaterro'] = round(max(0, vol_escavacao - item['vol_lastro'] - item['vol_envoltorio']), 2)
        
        prod_escavacao = parametros.get('produtividade_escavacao', 5)
        prod_assentamento = parametros.get('produtividade_assentamento', 20)
        
        item['prazo_escavacao'] = round(max(1, vol_escavacao / prod_escavacao), 1)
        item['prazo_assentamento'] = round(max(1, extensao / prod_assentamento), 1)
        item['prazo_total'] = round(item['prazo_escavacao'] + item['prazo_assentamento'], 1)
        
        custo_escavacao = parametros.get('custo_escavacao', 50)
        custo_assentamento = parametros.get('custo_assentamento', 200)
        bdi = parametros.get('bdi', 1.25)
        
        custo_direto = (vol_escavacao * custo_escavacao) + (extensao * custo_assentamento)
        item['custo_direto'] = round(custo_direto, 2)
        item['custo_com_bdi'] = round(custo_direto * bdi, 2)
    
    log("✓ Cálculos completos", "SUCCESS")
    return dados

# ============================================================================
# ROTAS
# ============================================================================

@app.route('/')
def index():
    """Dashboard principal"""
    return render_template_string(DASHBOARD_HTML)

@app.route('/api/upload', methods=['POST'])
def upload():
    """Processa upload de CAD"""
    if 'file' not in request.files:
        return jsonify({"sucesso": False, "erro": "Sem arquivo"}), 400
    
    arquivo = request.files['file']
    if not arquivo.filename:
        return jsonify({"sucesso": False, "erro": "Arquivo vazio"}), 400
    
    ext = Path(arquivo.filename).suffix.lower()
    if ext not in ['.dxf', '.dwg', '.csv']:
        return jsonify({"sucesso": False, "erro": "Formato não suportado"}), 400
    
    caminho = UPLOAD_DIR / arquivo.filename
    arquivo.save(str(caminho))
    
    def processar():
        if ext == '.dxf' or ext == '.dwg':
            dados = processar_cad(str(caminho))
        else:
            try:
                df = pd.read_csv(caminho, sep=';', encoding='utf-8')
                dados = df.to_dict('records')
            except:
                dados = []
        
        if dados:
            parametros = {
                'largura_vala': 1.5, 'talude': 0.5,
                'produtividade_escavacao': 5, 'produtividade_assentamento': 20,
                'custo_escavacao': 50, 'custo_assentamento': 200, 'bdi': 1.25
            }
            dados = calcular(dados, parametros)
            
            json_path = OUTPUT_DIR / f"{Path(arquivo.filename).stem}_dados.json"
            with open(json_path, 'w') as f:
                json.dump(dados, f)
            
            log(f"✓ {len(dados)} trechos processados", "SUCCESS")
    
    thread = threading.Thread(target=processar)
    thread.daemon = True
    thread.start()
    
    return jsonify({"sucesso": True, "msg": f"Processando {arquivo.filename}..."})

@app.route('/api/dados')
def dados():
    """Retorna dados processados"""
    jsons = list(OUTPUT_DIR.glob("*_dados.json"))
    if jsons:
        with open(sorted(jsons)[-1]) as f:
            dados = json.load(f)
        return jsonify({
            "total": len(dados),
            "extensao": sum(float(d['extensao']) for d in dados),
            "volume": sum(float(d['vol_escavacao']) for d in dados),
            "custo": sum(float(d['custo_com_bdi']) for d in dados),
            "dados": dados
        })
    return jsonify({"erro": "Sem dados"}), 404

@app.route('/api/logs')
def logs_api():
    """Retorna logs"""
    with lock:
        return jsonify({"logs": mensagens[-50:]})

@app.route('/api/repos')
def repos():
    """Lista repositórios"""
    return jsonify(REPOS)

# ============================================================================
# HTML DASHBOARD (Mantém estilo mega intuitivo)
# ============================================================================

DASHBOARD_HTML = """
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>🚀 Maestro HydroNetwork - CAD Master</title>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.26.0/plotly.min.js"></script>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: 'Segoe UI', Tahoma, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        .container { max-width: 1600px; margin: 0 auto; }
        header {
            background: white;
            padding: 30px;
            border-radius: 15px;
            margin-bottom: 30px;
            box-shadow: 0 8px 32px rgba(0,0,0,0.2);
            border-left: 8px solid #667eea;
        }
        h1 { color: #1f4788; font-size: 2.5em; margin-bottom: 10px; }
        .subtitle { color: #666; font-size: 1.1em; }
        
        .upload-section {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            padding: 40px;
            border-radius: 15px;
            margin-bottom: 30px;
            color: white;
            text-align: center;
        }
        
        .file-input {
            position: relative;
            display: inline-block;
            margin: 20px 0;
        }
        
        .file-input input { position: absolute; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
        .file-input label {
            background: white;
            color: #667eea;
            padding: 15px 40px;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            display: inline-block;
        }
        
        button {
            padding: 15px 30px;
            border: none;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            margin: 10px;
            transition: all 0.3s;
        }
        
        .btn-primary { background: #667eea; color: white; }
        .btn-primary:hover { background: #5568d3; transform: translateY(-3px); }
        .btn-success { background: #27ae60; color: white; }
        .btn-success:hover { background: #229954; }
        
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
            margin: 30px 0;
        }
        
        .stat-card {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 10px;
            text-align: center;
        }
        
        .stat-value { font-size: 2em; font-weight: bold; margin-top: 10px; }
        
        .content {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 30px;
            margin-bottom: 30px;
        }
        
        .card {
            background: white;
            padding: 25px;
            border-radius: 12px;
            box-shadow: 0 8px 32px rgba(0,0,0,0.1);
        }
        
        h2 { color: #1f4788; margin-bottom: 20px; }
        
        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 0.9em;
        }
        
        table th {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 12px;
            text-align: left;
        }
        
        table td {
            padding: 10px;
            border-bottom: 1px solid #eee;
        }
        
        .logs {
            background: #1a1a1a;
            color: #00ff00;
            padding: 15px;
            border-radius: 8px;
            font-family: monospace;
            font-size: 0.85em;
            max-height: 400px;
            overflow-y: auto;
        }
        
        .loading {
            display: none;
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0,0,0,0.95);
            padding: 40px;
            border-radius: 15px;
            color: white;
            text-align: center;
            z-index: 9999;
        }
        
        .spinner {
            border: 5px solid #444;
            border-top: 5px solid #667eea;
            border-radius: 50%;
            width: 60px;
            height: 60px;
            animation: spin 1s linear infinite;
            margin: 0 auto 20px;
        }
        
        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
        
        @media (max-width: 1200px) { .content { grid-template-columns: 1fr; } }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>🚀 MAESTRO HydroNetwork</h1>
            <p class="subtitle">Sistema Integrado para Engenharia de Saneamento</p>
        </header>
        
        <div class="upload-section">
            <label style="font-size: 1.3em; font-weight: 600;">📥 Selecione seu arquivo CAD ou CSV</label>
            <div class="file-input">
                <input type="file" id="cadFile" accept=".dxf,.dwg,.csv" />
                <label>📂 Escolher Arquivo</label>
            </div>
            <div style="margin: 20px 0; min-height: 20px;" id="fileName">Nenhum arquivo</div>
            <button class="btn-success" onclick="processar()" style="font-size: 1.2em; padding: 20px 50px;">⚡ PROCESSAR AGORA</button>
        </div>
        
        <div class="stats" id="stats" style="display: none;">
            <div class="stat-card"><div class="stat-value" id="total">0</div><div>Trechos</div></div>
            <div class="stat-card"><div class="stat-value" id="extensao">0</div><div>Extensão (m)</div></div>
            <div class="stat-card"><div class="stat-value" id="volume">0</div><div>Volume (m³)</div></div>
            <div class="stat-card"><div class="stat-value" id="custo">R$ 0</div><div>Custo Total</div></div>
        </div>
        
        <div class="content">
            <div class="card">
                <h2>📊 Dados Processados</h2>
                <div style="overflow-x: auto;">
                    <table id="tabela">
                        <thead>
                            <tr><th>Montante</th><th>Jusante</th><th>Ext</th><th>Vol Escav</th><th>Prazo</th><th>Custo</th></tr>
                        </thead>
                        <tbody id="tbody">
                            <tr><td colspan="6" style="text-align: center; color: #999;">Aguardando dados...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
            
            <div class="card">
                <h2>📝 Logs</h2>
                <div class="logs" id="logs">Sistema pronto</div>
            </div>
        </div>
        
        <div class="card" id="graficos" style="display: none;">
            <h2>📈 Gráficos</h2>
            <div id="grafico"></div>
        </div>
    </div>
    
    <div class="loading" id="loading">
        <div class="spinner"></div>
        <p id="loadingMsg">Processando...</p>
    </div>
    
    <script>
        document.getElementById('cadFile').addEventListener('change', function() {
            document.getElementById('fileName').textContent = this.files[0] ? this.files[0].name : 'Nenhum arquivo';
        });
        
        async function processar() {
            const f = document.getElementById('cadFile').files[0];
            if (!f) { alert('Selecione um arquivo!'); return; }
            
            const fd = new FormData();
            fd.append('file', f);
            
            document.getElementById('loading').style.display = 'block';
            
            try {
                await fetch('/api/upload', { method: 'POST', body: fd });
                setTimeout(() => carregar(), 1500);
            } catch (e) {
                alert('Erro: ' + e.message);
                document.getElementById('loading').style.display = 'none';
            }
        }
        
        async function carregar() {
            try {
                const r = await fetch('/api/dados');
                const d = await r.json();
                
                document.getElementById('stats').style.display = 'grid';
                document.getElementById('graficos').style.display = 'block';
                document.getElementById('total').textContent = d.total;
                document.getElementById('extensao').textContent = d.extensao.toFixed(0);
                document.getElementById('volume').textContent = d.volume.toFixed(0);
                document.getElementById('custo').textContent = 'R$ ' + d.custo.toLocaleString('pt-BR');
                
                document.getElementById('tbody').innerHTML = d.dados.map(r => `
                    <tr>
                        <td>${r.montante}</td>
                        <td>${r.jusante}</td>
                        <td>${r.extensao}</td>
                        <td>${r.vol_escavacao}</td>
                        <td>${r.prazo_total}d</td>
                        <td>R$ ${r.custo_com_bdi.toLocaleString('pt-BR')}</td>
                    </tr>
                `).join('');
                
                const trechos = d.dados.map(r => r.montante + '-' + r.jusante);
                Plotly.newPlot('grafico', [{
                    x: trechos,
                    y: d.dados.map(r => r.vol_escavacao),
                    type: 'bar',
                    marker: { color: '#667eea' }
                }], { title: 'Volume de Escavação', height: 400 }, {responsive: true});
                
                document.getElementById('loading').style.display = 'none';
            } catch (e) {
                console.error(e);
            }
        }
        
        async function logs() {
            try {
                const r = await fetch('/api/logs');
                const d = await r.json();
                document.getElementById('logs').innerHTML = d.logs.map(l => 
                    `<div style="color: ${l.nivel === 'ERROR' ? '#ff4444' : l.nivel === 'SUCCESS' ? '#00ff00' : '#44aaff'}">
                    ${l.mensagem}</div>`
                ).join('');
            } catch (e) {}
        }
        
        setInterval(logs, 2000);
    </script>
</body>
</html>
"""

# ============================================================================
# MAIN
# ============================================================================

if __name__ == '__main__':
    print("""
    ╔════════════════════════════════════════════════════════════════════════════╗
    ║                                                                            ║
    ║         🚀 MAESTRO HYDRONETWORK - Sistema Integrado                       ║
    ║                                                                            ║
    ║              http://localhost:5000                                         ║
    ║                                                                            ║
    ║    Estrutura profissional tipo HydroNetwork                               ║
    ║    MAS com toda funcionalidade do Maestro Ultra Supremo!                  ║
    ║                                                                            ║
    ╚════════════════════════════════════════════════════════════════════════════╝
    """)
    
    log("✓ MAESTRO HydroNetwork iniciando...")
    
    import webbrowser
    try:
        webbrowser.open('http://localhost:5000')
    except:
        pass
    
    app.run(host='0.0.0.0', port=5000, debug=False, use_reloader=False)
