"""
Script para criar serviço no Render via API - Versão Corrigida
"""
import os
import requests
import time
import json

# Configuração
API_KEY = "rnd_BGxknDVdYI6E8u2KOHGhcuMrQW8Z"
BASE_URL = "https://api.render.com/v1"
HEADERS = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

def list_services():
    """Listar todos os serviços"""
    print("\n=== LISTANDO SERVIÇOS ===")
    response = requests.get(f"{BASE_URL}/services", headers=HEADERS)
    
    if response.status_code == 200:
        data = response.json()
        services = []
        
        for item in data:
            if 'service' in item:
                svc = item['service']
                services.append(svc)
                print(f"  - {svc['name']} ({svc['id']})")
                print(f"    URL: {svc.get('url', 'N/A')}")
                print(f"    Dashboard: {svc.get('dashboardUrl', 'N/A')}")
                print(f"    Branch: {svc.get('branch', 'N/A')}")
                print(f"    Auto Deploy: {svc.get('autoDeploy', 'N/A')}")
        
        return services
    else:
        print(f"Erro: {response.status_code} - {response.text}")
        return []

def get_service(service_id):
    """Obter detalhes de um serviço"""
    print(f"\n=== DETALHES DO SERVIÇO {service_id} ===")
    response = requests.get(f"{BASE_URL}/services/{service_id}", headers=HEADERS)
    
    if response.status_code == 200:
        svc = response.json()
        print(f"  Name: {svc.get('name', 'N/A')}")
        print(f"  URL: {svc.get('url', 'N/A')}")
        print(f"  Repo: {svc.get('repoUrl', 'N/A')}")
        print(f"  Branch: {svc.get('branch', 'N/A')}")
        print(f"  Start Command: {svc.get('startCommand', 'N/A')}")
        print(f"  Build Command: {svc.get('buildCommand', 'N/A')}")
        return svc
    else:
        print(f"Erro: {response.status_code}")
        return None

def create_web_service():
    """Criar novo serviço web"""
    print("\n=== CRIANDO SERVIÇO WEB ===")
    
    payload = {
        "name": "construdatamax-api-v2",
        "type": "web",
        "region": "oregon",
        "plan": "starter",
        "buildCommand": "pip install -r backend/requirements.txt",
        "startCommand": "cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT",
        "healthCheckPath": "/health",
        "autoDeploy": "yes",
        "repo": {
            "url": "https://github.com/NeryFelipe2/ConstruData_Project",
            "branch": "main"
        },
        "envVars": [
            {"key": "PYTHON_VERSION", "value": "3.11"},
            {"key": "UPLOAD_DIR", "value": "/tmp/uploads"}
        ]
    }
    
    response = requests.post(f"{BASE_URL}/services", headers=HEADERS, json=payload)
    
    print(f"Status: {response.status_code}")
    
    if response.status_code in [200, 201]:
        service = response.json()
        print(f"✅ Serviço criado!")
        if 'service' in service:
            svc = service['service']
            print(f"   Name: {svc.get('name', 'N/A')}")
            print(f"   ID: {svc.get('id', 'N/A')}")
            print(f"   URL: {svc.get('url', 'N/A')}")
            print(f"   Dashboard: {svc.get('dashboardUrl', 'N/A')}")
            return svc
        else:
            print(f"   Response: {json.dumps(service, indent=2)}")
            return service
    else:
        print(f"❌ Erro: {response.text}")
        return None

def check_deploy(service_id):
    """Verificar deploys"""
    print(f"\n=== DEPLOYS DO SERVIÇO {service_id} ===")
    response = requests.get(f"{BASE_URL}/services/{service_id}/deploys", headers=HEADERS)
    
    if response.status_code == 200:
        deploys = response.json()
        for d in deploys[:3]:
            print(f"  - {d.get('id', 'N/A')}: {d.get('status', 'N/A')} ({d.get('createdAt', 'N/A')})")
        return deploys
    return []

def main():
    print("=" * 60)
    print("RENDER DEPLOY - CONSTRUDATAMAX API")
    print("=" * 60)
    
    # 1. Listar serviços existentes
    services = list_services()
    
    # 2. Verificar serviço atual
    existing = [s for s in services if 'construdata' in s['name'].lower()]
    if existing:
        print("\n=== SERVIÇO EXISTENTE ===")
        for svc in existing:
            print(f"  Serviço: {svc['name']}")
            print(f"  ID: {svc['id']}")
            print(f"  URL: {svc.get('url', 'N/A')}")
            
            # Obter detalhes completos
            get_service(svc['id'])
            
            # Verificar deploys
            check_deploy(svc['id'])
    
    # 3. Opção de criar novo serviço
    print("\n" + "=" * 60)
    print("OPCOES:")
    print("  1. Criar novo serviço (construdatamax-api-v2)")
    print("  2. Apenas listar serviços existentes")
    print("=" * 60)
    
    # Criar novo serviço automaticamente
    print("\nCriando novo serviço...")
    service = create_web_service()
    
    if service:
        print("\n✅ SERVIÇO CRIADO COM SUCESSO!")
        print(f"   URL: {service.get('url', 'N/A')}")
        print(f"   Dashboard: {service.get('dashboardUrl', 'N/A')}")
        print(f"\nAcompanhe o deploy em:")
        print(f"   {service.get('dashboardUrl', 'https://dashboard.render.com')}")
        print(f"\nTestar após deploy:")
        print(f"   curl {service.get('url', '')}/health")
    else:
        print("\n❌ Falha ao criar serviço")
        print("\nAcesse o dashboard para configurar manualmente:")
        print("   https://dashboard.render.com")

if __name__ == "__main__":
    main()
