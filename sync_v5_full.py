import os
import re
import shutil

# --- CONFIGURAÇÃO DE CAMINHOS ---
SOURCE_DIR = r"C:\Users\felip\Downloads\NOVA NS Versao 5"
TARGET_DIR = r"C:\Users\felip\Downloads\CONSTRUDATAMAX"

FILES_TO_SYNC = [
    {"src": "motor_lean_lps.py",       "dest": "backend/motors/motor_lean_lps.py"},
    {"src": "motor_status_ns.py",      "dest": "backend/motors/motor_status_ns.py"},
    {"src": "motor_parametrico.py",    "dest": "backend/motors/motor_parametrico.py"},
    {"src": "motor_perdas.py",         "dest": "backend/motors/motor_perdas.py"},
    {"src": "gerar_cadastro_nts292.py", "dest": "backend/generators/gerar_cadastro_nts292.py"},
]

def sync_and_fix_imports():
    print("="*60)
    print("CONSTRUDATAMAX - SINCRONIZACAO DE MOTORES V5")
    print("="*60)

    for item in FILES_TO_SYNC:
        src_path = os.path.join(SOURCE_DIR, item["src"])
        dest_path = os.path.join(TARGET_DIR, item["dest"])

        if not os.path.exists(src_path):
            print(f"ERRO: Arquivo {item['src']} nao encontrado na V5.")
            continue

        print(f"Sincronizando: {item['src']} -> {item['dest']}...")

        # Lê o conteúdo original
        with open(src_path, "r", encoding="utf-8") as f:
            content = f.read()

        # AJUSTE DE IMPORTS: 'from motor_...' -> 'from motors.motor_...'
        # Isso garante que o backend FastAPI encontre os arquivos corretamente
        new_content = re.sub(r'from (motor_[a-z_]+)', r'from motors.\1', content)

        # Ajuste específico para o generator (que está em outra subpasta)
        if "gerar_cadastro" in item["src"]:
             new_content = re.sub(r'from motor_', r'from motors.motor_', new_content)

        # Garante que a pasta de destino existe
        os.makedirs(os.path.dirname(dest_path), exist_ok=True)

        with open(dest_path, "w", encoding="utf-8") as f:
            f.write(new_content)

        print(f"OK: {os.path.getsize(dest_path)} bytes gravados.")

    print("\nSincronizacao concluida!")

if __name__ == "__main__":
    sync_and_fix_imports()
