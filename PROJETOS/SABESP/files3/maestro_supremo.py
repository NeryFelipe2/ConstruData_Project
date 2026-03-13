#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
🚀 MAESTRO SUPREMO - Gerenciador Master de Engenharia de Saneamento
Integra: QEsg, QWater, InfraInnovator, Civil3D Tools, QGIS, ProjectLibre
Interface: HTML super intuitiva via Flask
Tudo automático: Instalações, downloads, execuções
"""

import os
import sys
import json
import subprocess
import threading
import logging
from pathlib import Path
from datetime import datetime
import shutil
import platform

# Flask
try:
    from flask import Flask, render_template_string, jsonify, request
    from flask_cors import CORS
except ImportError:
    print("❌ Flask não está instalado!")
    print("Instale com: pip install --break-system-packages flask flask-cors")
    sys.exit(1)

# ============================================================================
# CONFIGURAÇÃO
# ============================================================================

app = Flask(__name__)
CORS(app)

# Diretórios
BASE_DIR = Path(__file__).parent
REPO_DIR = BASE_DIR / "repositorios"
LOGS_DIR = BASE_DIR / "logs"
REPO_DIR.mkdir(exist_ok=True)
LOGS_DIR.mkdir(exist_ok=True)

# Logging
logger = logging.getLogger("MAESTRO")
logger.setLevel(logging.DEBUG)
handler = logging.FileHandler(LOGS_DIR / f"maestro_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log")
handler.setFormatter(logging.Formatter('%(asctime)s - %(levelname)s - %(message)s'))
logger.addHandler(handler)
logger.addHandler(logging.StreamHandler())

# Buffer de mensagens para o frontend
mensagens = []
lock = threading.Lock()

# ============================================================================
# REPOSITÓRIOS
# ============================================================================

REPOS = {
    "qesg": {
        "nome": "QEsg - Qualidade de Esgotos",
        "url": "https://github.com/jorgealmerio/QEsg.git",
        "descricao": "Ferramentas de análise de qualidade de esgotos",
        "status": "nao_instalado"
    },
    "qwater": {
        "nome": "QWater - Qualidade de Água",
        "url": "https://github.com/jorgealmerio/QWater.git",
        "descricao": "Ferramentas de qualidade de água",
        "status": "nao_instalado"
    },
    "infrainnovator": {
        "nome": "InfraInnovator",
        "url": "https://github.com/warpath363/InfraInnovator.git",
        "descricao": "Inovação em infraestrutura",
        "status": "nao_instalado"
    },
    "civil3d_pro": {
        "nome": "Civil3D Design Pro",
        "url": "https://github.com/teadymel338/civil3d-design-pro.git",
        "descricao": "Ferramentas avançadas para Civil 3D",
        "status": "nao_instalado"
    },
    "civil3d_start": {
        "nome": "Civil 3D 2026 - Start to Finish",
        "url": "https://github.com/PacktPublishing/Autodesk-Civil-3D-2026-from-Start-to-Finish---Second-edition.git",
        "descricao": "Guia completo Civil 3D 2026",
        "status": "nao_instalado"
    },
    "civil3d_tools": {
        "nome": "Civil3D Tools",
        "url": "https://github.com/shtirlitsDva/Autocad-Civil3d-Tools.git",
        "descricao": "Ferramentas profissionais Civil 3D",
        "status": "nao_instalado"
    },
    "geoai": {
        "nome": "GeoAI",
        "url": "https://github.com/opengeos/geoai.git",
        "descricao": "IA para processamento geoespacial",
        "status": "nao_instalado"
    },
    "samgeo": {
        "nome": "SAM GEO Plugin QGIS",
        "url": "https://github.com/opengeos/qgis-samgeo-plugin.git",
        "descricao": "Plugin QGIS com Segment Anything Model",
        "status": "nao_instalado"
    },
    "divya": {
        "nome": "Divya",
        "url": "https://github.com/lofi2307/Divya.git",
        "descricao": "Ferramentas de análise",
        "status": "nao_instalado"
    },
    "qgis": {
        "nome": "QGIS Core",
        "url": "https://github.com/qgis/QGIS.git",
        "descricao": "QGIS - SIG de código aberto",
        "status": "nao_instalado"
    },
    "projectlibre": {
        "nome": "ProjectLibre",
        "url": "https://github.com/smartqubit/projectlibre.git",
        "descricao": "Gerenciador de projetos open-source",
        "status": "nao_instalado"
    }
}

# ============================================================================
# FUNÇÕES AUXILIARES
# ============================================================================

def log(msg, nivel="INFO"):
    """Log com envio para frontend"""
    print(f"[{nivel}] {msg}")
    logger.log(getattr(logging, nivel), msg)
    
    with lock:
        mensagens.append({
            "timestamp": datetime.now().isoformat(),
            "nivel": nivel,
            "mensagem": msg
        })
        # Mantém apenas últimas 1000 mensagens
        if len(mensagens) > 1000:
            mensagens.pop(0)

def verificar_python():
    """Verifica versão do Python"""
    versao = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    log(f"✓ Python {versao} detectado", "INFO")
    return versao

def executar_comando(cmd, cwd=None):
    """Executa comando shell"""
    try:
        resultado = subprocess.run(
            cmd,
            shell=True,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=300
        )
        return resultado.returncode == 0, resultado.stdout, resultado.stderr
    except Exception as e:
        return False, "", str(e)

def clonar_repositorio(nome_repo, url):
    """Clone um repositório Git"""
    caminho = REPO_DIR / nome_repo
    
    if caminho.exists():
        log(f"⚠️ {nome_repo} já existe, pulando clone", "WARNING")
        return True, str(caminho)
    
    log(f"📥 Clonando {nome_repo}...", "INFO")
    cmd = f'git clone "{url}" "{str(caminho)}"'
    
    sucesso, stdout, stderr = executar_comando(cmd)
    
    if sucesso:
        log(f"✓ {nome_repo} clonado com sucesso", "SUCCESS")
        return True, str(caminho)
    else:
        log(f"❌ Erro ao clonar {nome_repo}: {stderr}", "ERROR")
        return False, None

def instalar_dependencias_repo(nome_repo, caminho):
    """Instala dependências de um repo (se houver requirements.txt)"""
    req_file = Path(caminho) / "requirements.txt"
    
    if not req_file.exists():
        log(f"⚠️ Sem requirements.txt em {nome_repo}", "WARNING")
        return True
    
    log(f"📦 Instalando dependências de {nome_repo}...", "INFO")
    cmd = f'pip install --break-system-packages -r "{str(req_file)}"'
    
    sucesso, stdout, stderr = executar_comando(cmd, cwd=caminho)
    
    if sucesso:
        log(f"✓ Dependências de {nome_repo} instaladas", "SUCCESS")
        return True
    else:
        log(f"⚠️ Algumas dependências de {nome_repo} podem não ter instalado", "WARNING")
        return True  # Continua mesmo se falhar

def instalar_pacote_pip(nome_pacote):
    """Instala pacote via pip"""
    log(f"📦 Instalando {nome_pacote}...", "INFO")
    cmd = f'pip install --break-system-packages {nome_pacote}'
    
    sucesso, stdout, stderr = executar_comando(cmd)
    
    if sucesso:
        log(f"✓ {nome_pacote} instalado", "SUCCESS")
        return True
    else:
        log(f"❌ Erro ao instalar {nome_pacote}: {stderr}", "ERROR")
        return False

# ============================================================================
# ROTAS FLASK
# ============================================================================

@app.route('/')
def index():
    """Página principal"""
    return render_template_string(HTML_DASHBOARD)

@app.route('/api/status')
def api_status():
    """Status do sistema"""
    return jsonify({
        "python": verificar_python(),
        "platform": platform.system(),
        "repos_dir": str(REPO_DIR),
        "total_repos": len(REPOS),
        "repos_instalados": sum(1 for r in REPOS.values() if r["status"] == "instalado")
    })

@app.route('/api/repos')
def api_repos():
    """Lista de repositórios"""
    # Verifica status de cada repo
    for nome, info in REPOS.items():
        caminho = REPO_DIR / nome
        if caminho.exists():
            REPOS[nome]["status"] = "instalado"
        else:
            REPOS[nome]["status"] = "nao_instalado"
    
    return jsonify(REPOS)

@app.route('/api/logs')
def api_logs():
    """Retorna logs"""
    with lock:
        return jsonify({"logs": mensagens[-100:]})  # Últimos 100

@app.route('/api/instalar-python', methods=['POST'])
def instalar_python():
    """Verifica/instala Python"""
    log("✓ Python já está instalado", "SUCCESS")
    return jsonify({"sucesso": True, "msg": f"Python {verificar_python()}"})

@app.route('/api/clonar-repo', methods=['POST'])
def clonar_repo():
    """Clona repositório"""
    data = request.json
    nome = data.get("nome")
    
    if nome not in REPOS:
        return jsonify({"sucesso": False, "erro": "Repo desconhecido"}), 400
    
    repo_info = REPOS[nome]
    
    def task():
        sucesso, caminho = clonar_repositorio(nome, repo_info["url"])
        if sucesso:
            instalar_dependencias_repo(nome, caminho)
            REPOS[nome]["status"] = "instalado"
            log(f"✓ {repo_info['nome']} pronto para uso!", "SUCCESS")
    
    # Executa em thread separada
    thread = threading.Thread(target=task)
    thread.daemon = True
    thread.start()
    
    return jsonify({"sucesso": True, "msg": f"Começando download de {repo_info['nome']}..."})

@app.route('/api/instalar-dependencias-globais', methods=['POST'])
def instalar_dependencias_globais():
    """Instala dependências principais globalmente"""
    pacotes = [
        "pandas",
        "openpyxl",
        "plotly",
        "PyYAML",
        "Flask",
        "Flask-CORS",
        "requests",
        "numpy",
        "scipy",
        "scikit-learn",
        "geopandas",
        "shapely",
        "fiona",
        "rasterio",
        "gdal",
        "qgis"
    ]
    
    def task():
        for pacote in pacotes:
            instalar_pacote_pip(pacote)
    
    thread = threading.Thread(target=task)
    thread.daemon = True
    thread.start()
    
    return jsonify({"sucesso": True, "msg": "Instalação de dependências iniciada..."})

@app.route('/api/clonar-tudo', methods=['POST'])
def clonar_tudo():
    """Clona TODOS os repositórios"""
    def task():
        log("🚀 INICIANDO CLONE DE TODOS OS REPOSITÓRIOS!", "INFO")
        total = len(REPOS)
        contador = 0
        
        for nome, info in REPOS.items():
            contador += 1
            log(f"[{contador}/{total}] Processando {info['nome']}...", "INFO")
            sucesso, caminho = clonar_repositorio(nome, info["url"])
            
            if sucesso:
                instalar_dependencias_repo(nome, caminho)
                REPOS[nome]["status"] = "instalado"
            
            # Pequena pausa entre downloads
            import time
            time.sleep(1)
        
        log(f"✅ TODOS OS REPOSITÓRIOS FORAM PROCESSADOS!", "SUCCESS")
    
    thread = threading.Thread(target=task)
    thread.daemon = True
    thread.start()
    
    return jsonify({"sucesso": True, "msg": "Clone de todos os repos iniciado! Aguarde..."})

@app.route('/api/limpar-tudo', methods=['POST'])
def limpar_tudo():
    """Deleta todos os repos baixados"""
    try:
        if REPO_DIR.exists():
            shutil.rmtree(REPO_DIR)
        REPO_DIR.mkdir(exist_ok=True)
        
        for nome in REPOS:
            REPOS[nome]["status"] = "nao_instalado"
        
        log("✓ Repositórios deletados", "INFO")
        return jsonify({"sucesso": True, "msg": "Tudo limpo!"})
    except Exception as e:
        log(f"❌ Erro ao limpar: {str(e)}", "ERROR")
        return jsonify({"sucesso": False, "erro": str(e)}), 500

# ============================================================================
# HTML DASHBOARD (ULTRA INTUITIVO!)
# ============================================================================

HTML_DASHBOARD = """
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>🚀 MAESTRO SUPREMO - Master Control</title>
    
    <script src="https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.26.0/plotly.min.js"></script>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
            color: #333;
        }
        
        .container {
            max-width: 1800px;
            margin: 0 auto;
        }
        
        header {
            background: white;
            padding: 30px;
            border-radius: 15px;
            margin-bottom: 30px;
            box-shadow: 0 8px 32px rgba(0,0,0,0.2);
            border-left: 8px solid #667eea;
        }
        
        h1 {
            color: #1f4788;
            font-size: 3em;
            margin-bottom: 10px;
        }
        
        .subtitle {
            color: #666;
            font-size: 1.2em;
            margin-bottom: 20px;
        }
        
        .stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
        }
        
        .stat-card {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 10px;
            text-align: center;
        }
        
        .stat-label {
            font-size: 0.9em;
            opacity: 0.9;
        }
        
        .stat-value {
            font-size: 2.5em;
            font-weight: bold;
            margin-top: 10px;
        }
        
        .button-group {
            display: flex;
            gap: 15px;
            margin-top: 30px;
            flex-wrap: wrap;
        }
        
        button {
            padding: 15px 30px;
            border: none;
            border-radius: 8px;
            font-size: 1.1em;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s;
            box-shadow: 0 4px 15px rgba(0,0,0,0.2);
        }
        
        .btn-primary {
            background: #667eea;
            color: white;
        }
        
        .btn-primary:hover {
            background: #5568d3;
            transform: translateY(-3px);
            box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4);
        }
        
        .btn-success {
            background: #27ae60;
            color: white;
        }
        
        .btn-success:hover {
            background: #229954;
            transform: translateY(-3px);
        }
        
        .btn-danger {
            background: #e74c3c;
            color: white;
        }
        
        .btn-danger:hover {
            background: #c0392b;
            transform: translateY(-3px);
        }
        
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
            border-left: 5px solid #667eea;
        }
        
        h2 {
            color: #1f4788;
            margin-bottom: 20px;
            font-size: 1.8em;
        }
        
        .repos-grid {
            display: grid;
            gap: 15px;
        }
        
        .repo-card {
            background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
            padding: 20px;
            border-radius: 8px;
            border-left: 4px solid #667eea;
            transition: all 0.3s;
        }
        
        .repo-card:hover {
            transform: translateX(5px);
            box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }
        
        .repo-card.instalado {
            border-left-color: #27ae60;
            background: linear-gradient(135deg, #d4edda 0%, #c3e6cb 100%);
        }
        
        .repo-nome {
            font-weight: 600;
            color: #1f4788;
            margin-bottom: 5px;
        }
        
        .repo-desc {
            font-size: 0.9em;
            color: #666;
            margin-bottom: 10px;
        }
        
        .repo-status {
            display: inline-block;
            padding: 5px 12px;
            border-radius: 20px;
            font-size: 0.85em;
            font-weight: 600;
            margin-bottom: 10px;
        }
        
        .status-instalado {
            background: #27ae60;
            color: white;
        }
        
        .status-nao-instalado {
            background: #e74c3c;
            color: white;
        }
        
        .repo-btn {
            padding: 8px 15px;
            font-size: 0.9em;
            margin-top: 10px;
        }
        
        .logs {
            background: #1a1a1a;
            color: #00ff00;
            padding: 20px;
            border-radius: 8px;
            font-family: 'Courier New', monospace;
            font-size: 0.85em;
            max-height: 400px;
            overflow-y: auto;
            line-height: 1.5;
        }
        
        .log-entry {
            margin-bottom: 5px;
            padding: 3px 0;
        }
        
        .log-success {
            color: #00ff00;
        }
        
        .log-error {
            color: #ff4444;
        }
        
        .log-warning {
            color: #ffaa00;
        }
        
        .log-info {
            color: #44aaff;
        }
        
        .loading {
            display: none;
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0,0,0,0.9);
            padding: 40px;
            border-radius: 15px;
            text-align: center;
            color: white;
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
        
        @media (max-width: 1200px) {
            .content {
                grid-template-columns: 1fr;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <h1>🚀 MAESTRO SUPREMO</h1>
            <p class="subtitle">Master Control Center - Integração Total de Ferramentas de Engenharia</p>
            
            <div class="stats">
                <div class="stat-card">
                    <div class="stat-label">Repositórios Total</div>
                    <div class="stat-value" id="totalRepos">0</div>
                </div>
                <div class="stat-card">
                    <div class="stat-label">Instalados</div>
                    <div class="stat-value" id="reposInstalados">0</div>
                </div>
                <div class="stat-card">
                    <div class="stat-label">Python</div>
                    <div class="stat-value" id="pythonVersion">--</div>
                </div>
                <div class="stat-card">
                    <div class="stat-label">Sistema</div>
                    <div class="stat-value" id="systemInfo">--</div>
                </div>
            </div>
            
            <div class="button-group">
                <button class="btn-success" onclick="clonarTudo()">
                    🚀 CLONAR TUDO (Todos os Repos)
                </button>
                <button class="btn-primary" onclick="instalarDependencias()">
                    📦 Instalar Dependências Globais
                </button>
                <button class="btn-danger" onclick="limparTudo()">
                    🗑️ Limpar Tudo
                </button>
                <button class="btn-primary" onclick="atualizarStatus()">
                    🔄 Atualizar Status
                </button>
            </div>
        </header>
        
        <div class="content">
            <!-- REPOSITÓRIOS -->
            <div class="card">
                <h2>📂 Repositórios</h2>
                <div class="repos-grid" id="reposContainer">
                    <p>Carregando...</p>
                </div>
            </div>
            
            <!-- LOGS -->
            <div class="card">
                <h2>📝 Logs em Tempo Real</h2>
                <div class="logs" id="logsContainer">
                    <div class="log-entry log-info">Aguardando atividades...</div>
                </div>
            </div>
        </div>
    </div>
    
    <div class="loading" id="loading">
        <div class="spinner"></div>
        <p>Processando...</p>
        <p id="loadingMsg">Aguarde um momento</p>
    </div>
    
    <script>
        // ====================================================================
        // FUNÇÕES
        // ====================================================================
        
        async function carregarStatus() {
            try {
                const res = await fetch('/api/status');
                const data = await res.json();
                
                document.getElementById('pythonVersion').textContent = data.python;
                document.getElementById('systemInfo').textContent = data.platform;
            } catch (e) {
                console.error('Erro ao carregar status:', e);
            }
        }
        
        async function carregarRepos() {
            try {
                const res = await fetch('/api/repos');
                const repos = await res.json();
                
                document.getElementById('totalRepos').textContent = Object.keys(repos).length;
                
                const instalados = Object.values(repos).filter(r => r.status === 'instalado').length;
                document.getElementById('reposInstalados').textContent = instalados;
                
                const html = Object.entries(repos).map(([chave, repo]) => `
                    <div class="repo-card ${repo.status === 'instalado' ? 'instalado' : ''}">
                        <div class="repo-nome">📦 ${repo.nome}</div>
                        <div class="repo-desc">${repo.descricao}</div>
                        <div>
                            <span class="repo-status ${repo.status === 'instalado' ? 'status-instalado' : 'status-nao-instalado'}">
                                ${repo.status === 'instalado' ? '✓ Instalado' : '⊘ Não instalado'}
                            </span>
                        </div>
                        <button class="btn-primary repo-btn" onclick="clonarRepo('${chave}')">
                            ${repo.status === 'instalado' ? '✓ Instalado' : '⬇️ Instalar'}
                        </button>
                    </div>
                `).join('');
                
                document.getElementById('reposContainer').innerHTML = html;
            } catch (e) {
                console.error('Erro ao carregar repos:', e);
            }
        }
        
        async function carregarLogs() {
            try {
                const res = await fetch('/api/logs');
                const data = await res.json();
                const logsContainer = document.getElementById('logsContainer');
                
                const html = data.logs.map(log => `
                    <div class="log-entry log-${log.nivel.toLowerCase()}">
                        <strong>${log.timestamp.split('T')[1].split('.')[0]}</strong> [${log.nivel}] ${log.mensagem}
                    </div>
                `).join('');
                
                logsContainer.innerHTML = html;
                logsContainer.scrollTop = logsContainer.scrollHeight;
            } catch (e) {
                console.error('Erro ao carregar logs:', e);
            }
        }
        
        async function clonarRepo(nome) {
            try {
                const res = await fetch('/api/clonar-repo', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ nome: nome })
                });
                
                const data = await res.json();
                if (data.sucesso) {
                    mostrarLoading(data.msg);
                    setTimeout(() => {
                        carregarRepos();
                        carregarLogs();
                    }, 2000);
                }
            } catch (e) {
                alert('Erro: ' + e.message);
            }
        }
        
        async function clonarTudo() {
            if (!confirm('🚀 CLONAR TODOS OS 11 REPOSITÓRIOS?\n\nIsso pode levar vários minutos!')) {
                return;
            }
            
            try {
                mostrarLoading('Iniciando download de todos os repositórios...');
                
                const res = await fetch('/api/clonar-tudo', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                
                const data = await res.json();
                
                // Atualiza a cada 3 segundos
                const interval = setInterval(() => {
                    carregarRepos();
                    carregarLogs();
                }, 3000);
                
                // Para após 30 minutos
                setTimeout(() => {
                    clearInterval(interval);
                    ocultarLoading();
                    alert('✓ Download concluído!');
                    carregarRepos();
                }, 30 * 60 * 1000);
            } catch (e) {
                alert('Erro: ' + e.message);
                ocultarLoading();
            }
        }
        
        async function instalarDependencias() {
            if (!confirm('📦 Instalar todas as dependências globais?\n\nIsso pode levar alguns minutos!')) {
                return;
            }
            
            try {
                mostrarLoading('Instalando dependências globais...');
                
                const res = await fetch('/api/instalar-dependencias-globais', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                
                const data = await res.json();
                
                // Atualiza logs a cada 2 segundos
                const interval = setInterval(() => {
                    carregarLogs();
                }, 2000);
                
                // Para após 20 minutos
                setTimeout(() => {
                    clearInterval(interval);
                    ocultarLoading();
                    alert('✓ Dependências instaladas!');
                }, 20 * 60 * 1000);
            } catch (e) {
                alert('Erro: ' + e.message);
                ocultarLoading();
            }
        }
        
        async function limparTudo() {
            if (!confirm('🗑️ DELETAR TODOS OS REPOSITÓRIOS?\n\nIsso não pode ser desfeito!')) {
                return;
            }
            
            if (!confirm('Tem certeza? Digite "SIM" pra confirmar...')) {
                return;
            }
            
            try {
                mostrarLoading('Limpando tudo...');
                
                const res = await fetch('/api/limpar-tudo', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' }
                });
                
                const data = await res.json();
                
                if (data.sucesso) {
                    ocultarLoading();
                    alert('✓ Tudo foi deletado!');
                    carregarRepos();
                    carregarLogs();
                }
            } catch (e) {
                alert('Erro: ' + e.message);
                ocultarLoading();
            }
        }
        
        async function atualizarStatus() {
            mostrarLoading('Atualizando status...');
            await carregarStatus();
            await carregarRepos();
            await carregarLogs();
            setTimeout(ocultarLoading, 1000);
        }
        
        function mostrarLoading(msg) {
            document.getElementById('loading').style.display = 'block';
            document.getElementById('loadingMsg').textContent = msg || 'Aguarde um momento';
        }
        
        function ocultarLoading() {
            document.getElementById('loading').style.display = 'none';
        }
        
        // ====================================================================
        // INICIALIZAÇÃO
        // ====================================================================
        
        window.addEventListener('load', () => {
            carregarStatus();
            carregarRepos();
            carregarLogs();
            
            // Atualiza logs a cada 2 segundos
            setInterval(carregarLogs, 2000);
        });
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
    ║                    🚀 MAESTRO SUPREMO - INICIANDO                        ║
    ║                                                                            ║
    ║    Abra seu navegador em: http://localhost:5000                          ║
    ║                                                                            ║
    ║    Recursos:                                                              ║
    ║      ✓ Clona todos os 11 repositórios                                   ║
    ║      ✓ Instala todas as dependências                                    ║
    ║      ✓ Interface super intuitiva                                         ║
    ║      ✓ Logs em tempo real                                               ║
    ║      ✓ Botões de controle total                                         ║
    ║                                                                            ║
    ╚════════════════════════════════════════════════════════════════════════════╝
    """)
    
    log("✓ MAESTRO SUPREMO iniciando...")
    verificar_python()
    
    print("\n🌐 Abrindo navegador em http://localhost:5000\n")
    
    # Tenta abrir no navegador automaticamente
    import webbrowser
    try:
        webbrowser.open('http://localhost:5000')
    except:
        pass
    
    # Inicia servidor Flask
    app.run(host='0.0.0.0', port=5000, debug=False, use_reloader=False)
