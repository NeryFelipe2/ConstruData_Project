from flask import request, jsonify
from werkzeug.utils import secure_filename
import os

from . import importer_bp
from backend.engines.construdata_backend import parse_dxf_prosaneamento, log

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'uploads')
if not os.path.exists(UPLOAD_DIR):
    os.makedirs(UPLOAD_DIR, exist_ok=True)


@importer_bp.route('/api/importar', methods=['POST'])
def importar_dxf():
    """Recebe um arquivo DXF via form-data e retorna o JSON parseado."""
    if 'file' not in request.files:
        return jsonify({'error': 'Nenhum arquivo enviado'}), 400
    f = request.files['file']
    filename = secure_filename(f.filename)
    path = os.path.join(UPLOAD_DIR, filename)
    f.save(path)
    try:
        with open(path, 'r', encoding='utf-8', errors='ignore') as fh:
            content = fh.read()
        result = parse_dxf_prosaneamento(content)
        return jsonify(result)
    except Exception as e:
        log(f"Erro ao parsear DXF: {e}", nivel="ERROR")
        return jsonify({'error': str(e)}), 500
