"""
Script para criar serviço no Render via API - COM SERVICE DETAILS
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

payload = {
    "ownerId": "tea-d6q6iqhaae7s739qulvg",
    "name": "construdatamax-api-v2",
    "type": "web_service",
    "region": "oregon",
    "plan": "starter",
    "autoDeploy": "yes",
    "repo": "https://github.com/NeryFelipe2/ConstruData_Project",
    "branch": "main",
    "serviceDetails": {
        "type": "web_service",
        "buildCommand": "pip install -r backend/requirements.txt",
        "startCommand": "cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT",
        "healthCheckPath": "/health",
        "envVars": [
            {"key": "PYTHON_VERSION", "value": "3.11"},
            {"key": "UPLOAD_DIR", "value": "/tmp/uploads"}
        ]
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
    else:
        print(f"Response: {json.dumps(service, indent=2)}")
else:
    print(f"\n❌ Erro {response.status_code}")
