import requests
import sys

url = 'http://127.0.0.1:5001/api/upload'
file_path = r'C:\Users\felip\Desktop\Drawing18.dxf'

print(f"Testing upload of {file_path}...")

try:
    with open(file_path, 'rb') as f:
        files = {'file': f}
        response = requests.post(url, files=files, timeout=60)
        print(f'Status: {response.status_code}')
        if response.status_code == 200:
            data = response.json()
            print(f'OK: {data.get("ok")}')
            print(f'Tubos: {data.get("tubos")}')
            print(f'Extensão: {data.get("extensao_total")}')
        else:
            print(f'Error: {response.text[:500]}')
except Exception as e:
    print(f'Exception: {e}')
