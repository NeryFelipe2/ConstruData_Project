"""Stub parser for DWG/DXF/CSV used by ConstruData.

This file is a lightweight placeholder; replace it with the full
implementation from the original `importador_dwg_dxf_v5.py` when available.
"""

from pathlib import Path

class ImportadorUniversal:
    """Interface compatible com o original."""
    def __init__(self, log=None):
        # simple logger substitute
        class _Log:
            def info(self, msg): print(f"[INFO] {msg}")
            def ok(self, msg): print(f"[OK] {msg}")
        self.log = log or _Log()

    def importar(self, caminho: str):
        """Dummy implementation: retorna lista vazia e loga o caminho."""
        self.log.info(f"Importando arquivo {caminho}")
        return []

# função utilitária para salvar LISP
LISP_V5 = """;; placeholder LISP file"""

def salvar_lisp_v5(pasta_saida='.'): 
    caminho = Path(pasta_saida) / 'extrair_prosaneamento_placeholder.lsp'
    with open(caminho, 'w', encoding='utf-8') as f:
        f.write(LISP_V5)
    return str(caminho)
