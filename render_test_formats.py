"""
Script para criar serviço no Render via API - Testando formatos
"""
import requests
import json

API_KEY = "rnd_BGxknDVdYI6E8u2KOHGhcuMrQW8Z"
BASE_URL = "https://api.render.com/v1"
HEADERS = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

# Formato alternativo 1: Usando ownerId
payload1 = {
    "ownerId": "tea-d6q6iqhaae7s739qulvg",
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
    }
}

# Formato alternativo 2: Mais simples
payload2 = {
    "name": "construdatamax-api-v2",
    "type": "web",
    "region": "oregon",
    "plan": "starter",
    "buildCommand": "pip install -r backend/requirements.txt",
    "startCommand": "cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT",
    "healthCheckPath": "/health",
    "autoDeploy": "yes",
    "repo": "https://github.com/NeryFelipe2/ConstruData_Project",
    "branch": "main"
}

# Formato alternativo 3: Minimalista
payload3 = {
    "name": "construdatamax-api-v2",
    "type": "web",
    "region": "oregon",
    "plan": "starter",
    "buildCommand": "pip install -r backend/requirements.txt",
    "startCommand": "cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT",
    "repo": {
        "url": "https://github.com/NeryFelipe2/ConstruData_Project",
        "branch": "main"
    }
}

for i, payload in enumerate([payload1, payload2, payload3], 1):
    print(f"\n{'='*60}")
    print(f"TESTANDO FORMATO {i}")
    print(f"{'='*60}")
    print(f"Payload: {json.dumps(payload, indent=2)}")
    
    response = requests.post(f"{BASE_URL}/services", headers=HEADERS, json=payload)
    
    print(f"\nStatus: {response.status_code}")
    print(f"Response: {response.text[:300]}")
    
    if response.status_code in [200, 201]:
        print(f"\n✅ SUCESSO!")
        print(f"Response completo: {response.text}")
        break
    else:
        print(f"\n❌ Erro {response.status_code}")
