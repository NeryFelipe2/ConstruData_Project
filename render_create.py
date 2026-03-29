"""
Script para criar serviço no Render via API - Formato Correto
"""
import requests
import json

API_KEY = "rnd_BGxknDVdYI6E8u2KOHGhcuMrQW8Z"
BASE_URL = "https://api.render.com/v1"
HEADERS = {
    "Authorization": f"Bearer {API_KEY}",
    "Content-Type": "application/json"
}

# Formato correto baseado na documentação do Render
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

print("=== CRIANDO SERVIÇO WEB ===")
print(f"Payload:\n{json.dumps(payload, indent=2)}")

response = requests.post(f"{BASE_URL}/services", headers=HEADERS, json=payload)

print(f"\nStatus: {response.status_code}")
print(f"Response:\n{response.text}")

if response.status_code in [200, 201]:
    service = response.json()
    print(f"\n✅ Serviço criado!")
    print(f"Response completo: {json.dumps(service, indent=2)}")
else:
    print(f"\n❌ Erro {response.status_code}")
