import subprocess
import os
import sys
import time

def start_backend():
    print("🚀 Iniciando Backend FastAPI (Porta 8000)...")
    backend_dir = os.path.join(os.getcwd(), "backend")
    # Usa python main.py se existir, caso contrario uvicorn
    if os.path.exists(os.path.join(backend_dir, "main.py")):
        return subprocess.Popen([sys.executable, "main.py"], cwd=backend_dir)
    else:
        return subprocess.Popen(["uvicorn", "main:app", "--reload"], cwd=backend_dir)

def start_frontend():
    print("🎨 Iniciando Frontend Palantir (Vite)...")
    frontend_dir = os.path.join(os.getcwd(), "frontend")
    # Usa npm run dev
    return subprocess.Popen(["npm", "run", "dev"], cwd=frontend_dir, shell=True)

if __name__ == "__main__":
    print("="*60)
    print("🧊 CONSTRUDATAMAX - SISTEMA DE GESTÃO 360 (V5 ENGINES)")
    print("="*60)
    
    try:
        p_back = start_backend()
        time.sleep(2) # Espera backend subir
        p_front = start_frontend()
        
        print("\n✅ Sistema Operacional!")
        print("🔗 Frontend: http://localhost:5173")
        print("🔗 Backend API: http://localhost:8000")
        print("\n Pressione Ctrl+C para encerrar ambos.")
        
        while True:
            time.sleep(1)
            if p_back.poll() is not None:
                print("⚠️ Backend encerrou inesperadamente.")
                break
            if p_front.poll() is not None:
                print("⚠️ Frontend encerrou inesperadamente.")
                break
                
    except KeyboardInterrupt:
        print("\n🛑 Encerrando sistema...")
        p_back.terminate()
        p_front.terminate()
        print("Volte sempre!")
