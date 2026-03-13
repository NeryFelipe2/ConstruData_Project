"""
ConstruData v16 - Backend Principal
Executa o backend completo atual.
"""

import os
import sys

backend_root = os.path.dirname(__file__)
project_root = os.path.dirname(backend_root)

if project_root not in sys.path:
    sys.path.insert(0, project_root)
if backend_root not in sys.path:
    sys.path.insert(0, backend_root)

print("=" * 60)
print("CONSTRUDATA v16 - BACKEND")
print("=" * 60)

try:
    from backend import construdata_backend as cdb

    app = getattr(cdb, "app", None)
    initialize_backend = getattr(cdb, "initialize_backend", None)

    if app is None:
        raise ImportError("backend.construdata_backend.app nao encontrado")

    print("[OK] Backend carregado com sucesso!")
    print("[OK] Porta: 5001")
    print(
        "[OK] Endpoints: /api/upload, /api/hidraulica, /api/quantitativos, /api/sinapi..."
    )
    print("=" * 60)
    print("Iniciando servidor...")
    print("=" * 60)

    if callable(initialize_backend):
        initialize_backend()

    app.run(debug=False, port=5001, host="127.0.0.1", use_reloader=False)

except Exception as e:
    print(f"[ERRO] Falha ao importar backend.construdata_backend: {e}")
    print()
    print("Iniciando backend minimo...")

    from flask import Flask, jsonify

    app = Flask(__name__)

    @app.route("/api/hello")
    def hello():
        return jsonify(status="online", message="Backend minimo")

    @app.route("/api/upload", methods=["POST"])
    def upload():
        return jsonify(error="Backend minimo - use backend/construdata_backend.py"), 501

    app.run(debug=False, port=5001, host="127.0.0.1", use_reloader=False)
