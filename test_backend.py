import os
import sys

sys.path.insert(0, os.path.abspath("."))
sys.path.insert(0, os.path.abspath("backend"))

try:
    from backend.construdata_backend import app

    print("OK")
except Exception as e:
    print(f"ERRO: {e}")
