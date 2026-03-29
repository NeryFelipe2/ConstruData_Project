import sys
import os
import json
import httpx

# Adiciona o diretorio pai ao path para importar as engines se necessario
sys.path.append(os.path.join(os.getcwd(), ".."))

BASE_URL = "http://127.0.0.1:8000"

def test_health():
    print("--- Testando Health Check ---")
    try:
        r = httpx.get(f"{BASE_URL}/health")
        print(f"Status: {r.status_code}, Resp: {r.json()}")
    except Exception as e:
        print(f"Erro: {e} (O backend esta rodando?)")

def test_analytics_v5():
    print("\n--- Testando Motor Analytics (XGBoost V5) ---")
    payload = {
        "nucleo": "SUL",
        "delays": [{"trechoCode": "TR-001", "delayDays": 10}]
    }
    try:
        r = httpx.post(f"{BASE_URL}/api/ai/analytics", json=payload, timeout=30.0)
        print(f"Status: {r.status_code}")
        if r.status_code == 200:
            print("Sucesso! O motor V5 respondeu.")
            # print(json.dumps(r.json(), indent=2))
        else:
            print(f"Falha: {r.text}")
    except Exception as e:
        print(f"Erro ao conectar ao analytics: {e}")

def test_whatsapp_webhook():
    print("\n--- Testando Webhook WhatsApp (RDO V5) ---")
    # Simula o payload da Meta Cloud API
    payload = {
        "object": "whatsapp_business_account",
        "entry": [{
            "changes": [{
                "value": {
                    "messages": [{
                        "from": "5511999999999",
                        "text": {"body": "RDO SUL: Escavacao concluida no PV-01. Equipe ALFA."},
                        "timestamp": "1670000000"
                    }]
                }
            }]
        }]
    }
    try:
        r = httpx.post(f"{BASE_URL}/webhook/whatsapp", json=payload)
        print(f"Status Webhook: {r.status_code}")
        if r.status_code == 200:
            print("Webhook processado com sucesso pelo whatsapp_receiver.py")
    except Exception as e:
        print(f"Erro no webhook: {e}")

if __name__ == "__main__":
    print("REQUISITO: O backend FastAPI deve estar rodando em http://127.0.0.1:8000")
    test_health()
    test_analytics_v5()
    test_whatsapp_webhook()
