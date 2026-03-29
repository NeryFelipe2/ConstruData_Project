import sys
import os

# Caminho para o backend
sys.path.append(os.path.abspath("backend"))

try:
    from motors.motor_lean_lps import gerar_relatorio_lean_lps
    from motors.motor_status_ns import transitar
    from motors.motor_parametrico import PipeNetwork
    from motors.motor_perdas import gerar_relatorio_perdas
    from generators.gerar_cadastro_nts292 import gerar_cadastro_nts292

    print("✅ Motor Lean LPS: OK")
    print("✅ Motor Status NS: OK")
    print("✅ Motor Paramétrico: OK")
    print("✅ Motor Perdas: OK")
    print("✅ Gerador NTS 292: OK")
    
    print("\n[V5 INTEGRATION] ALL ENGINES LOADED SUCCESSFULLY!")
except ImportError as e:
    print(f"❌ Erro de Importação: {e}")
except Exception as e:
    print(f"❌ Erro Inesperado: {e}")
