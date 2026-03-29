"""
Script para criar serviço no Render via API - VERSÃO CORRETA
"""
import requests
import json
import time

API_KEY = "rnd_BGxknDVdYI6E8u2KOHGhcuMrQW8Z"
BASE_URL = "https://api.render.com/v1"
HEADERS = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

# Payload com buildCommand no nível superior
payload = {
    "ownerId": "tea-d6q6iqhaae7s739qulvg",
    "name": "construdatamax-api-v2",
    "type": "web_service",
    "region": "oregon",
    "plan": "starter",
    "autoDeploy": "yes",
    "repo": "https://github.com/NeryFelipe2/ConstruData_Project",
    "branch": "main",
    "buildCommand": "pip install -r backend/requirements.txt",
    "startCommand": "cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT",
    "serviceDetails": {
        "type": "web_service",
        "runtime": "python",
        "healthCheckPath": "/health",
        "envVars": [
            {"key": "PYTHON_VERSION", "value": "3.11"},
            {"key": "UPLOAD_DIR", "value": "/tmp/uploads"}
        ],
        "envSpecificDetails": {
            "pythonVersion": "3.11",
            "pipCache": "true"
        }
    }
}

print("="*60)
print("RENDER DEPLOY - CONSTRUDATAMAX API V2")
print("="*60)
print(f"\nPayload:\n{json.dumps(payload, indent=2)}")

response = requests.post(f"{BASE_URL}/services", headers=HEADERS, json=payload)

print(f"\nStatus: {response.status_code}")
print(f"Response:\n{response.text}")

if response.status_code in [200, 201]:
    service = response.json()
    print(f"\n{'='*60}")
    print("✅ SERVIÇO CRIADO COM SUCESSO!")
    print(f"{'='*60}")
    
    if 'service' in service:
        svc = service['service']
        print(f"  Name: {svc.get('name', 'N/A')}")
        print(f"  ID: {svc.get('id', 'N/A')}")
        print(f"  URL: {svc.get('url', 'N/A')}")
        print(f"  Dashboard: {svc.get('dashboardUrl', 'N/A')}")
        
        service_id = svc.get('id')
        service_url = svc.get('url')
        
        # Aguardar deploy
        print(f"\n{'='*60}")
        print("AGUARDANDO DEPLOY (até 10 minutos)...")
        print(f"{'='*60}")
        
        for i in range(20):
            time.sleep(30)
            
            deploy_response = requests.get(f"{BASE_URL}/services/{service_id}/deploys", headers=HEADERS)
            if deploy_response.status_code == 200:
                deploys = deploy_response.json()
                if deploys:
                    latest = deploys[0]
                    status = latest.get('status', 'unknown')
                    print(f"  [{(i+1)*30}s] Status: {status}")
                    
                    if status == 'live':
                        print(f"\n{'='*60}")
                        print("✅ DEPLOY CONCLUÍDO!")
                        print(f"{'='*60}")
                        print(f"  URL: {service_url}")
                        print(f"\nTestar endpoints:")
                        print(f"  curl {service_url}/health")
                        print(f"  curl {service_url}/")
                        print(f"  curl {service_url}/docs")
                        break
                    elif status in ['failed', 'cancelled']:
                        print(f"\n❌ Deploy falhou: {latest.get('cause', 'Unknown')}")
                        break
        else:
            print(f"\n⏳ Tempo limite. Acompanhe em: {svc.get('dashboardUrl')}")
    else:
        print(f"Response: {json.dumps(service, indent=2)}")
else:
    print(f"\n❌ Erro {response.status_code}")
