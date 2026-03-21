#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Teste do endpoint SSE /api/processar_dxf_stream
"""
import requests
import time
import json

BASE_URL = "http://localhost:5001"
DXF_FILE = r"c:\Users\felip\Downloads\ConstruData_Project\ACAD-Drawing18.dxf"

def test_sse_endpoint():
    print("=" * 70)
    print("🧪 TESTE ENDPOINT SSE /api/processar_dxf_stream")
    print("=" * 70)
    
    # Verificar se backend está online
    try:
        resp = requests.get(f"{BASE_URL}/api/logs", timeout=5)
        if resp.status_code == 200:
            print("✅ Backend online")
        else:
            print(f"❌ Backend retornou {resp.status_code}")
            return
    except Exception as e:
        print(f"❌ Erro ao conectar com backend: {e}")
        print("   Inicie o backend: cd backend && python main.py")
        return
    
    # Verificar arquivo
    try:
        file_size = os.path.getsize(DXF_FILE) / 1024 / 1024
        print(f"📁 Arquivo: {DXF_FILE.split('\\')[-1]}")
        print(f"📏 Tamanho: {file_size:.2f} MB")
    except Exception as e:
        print(f"❌ Arquivo não encontrado: {e}")
        return
    
    print()
    print("🚀 Iniciando upload...")
    print("=" * 70)
    
    start_time = time.time()
    
    try:
        # Fazer upload
        with open(DXF_FILE, 'rb') as f:
            files = {'file': (DXF_FILE.split('\\')[-1], f, 'application/dxf')}
            
            # Usar stream=True para receber SSE
            resp = requests.post(
                f"{BASE_URL}/api/processar_dxf_stream",
                files=files,
                stream=True,
                timeout=300
            )
            
            if resp.status_code != 200:
                print(f"❌ Erro HTTP {resp.status_code}: {resp.text}")
                return
            
            # Processar eventos SSE
            last_percent = 0
            buffer = ""
            
            for line in resp.iter_lines():
                if line:
                    line = line.decode('utf-8')
                    buffer += line + "\n"
                    
                    if line.startswith('event:'):
                        event = line.split(': ', 1)[1] if ': ' in line else ''
                    elif line.startswith('data:'):
                        data = line.split(': ', 1)[1] if ': ' in line else ''
                        
                        try:
                            parsed = json.loads(data)
                            
                            if event == 'progress':
                                percent = parsed.get('percent', 0)
                                if percent >= last_percent + 10:
                                    bar_len = int(percent / 2)
                                    bar = "█" * bar_len + "░" * (50 - bar_len)
                                    print(f"\r[{bar}] {percent:5.1f}% | "
                                          f"PVs: {parsed.get('pvs', 0):4d} | "
                                          f"Tubos: {parsed.get('tubos', 0):4d} | "
                                          f"{parsed.get('elapsed', 0):5.1f}s",
                                          end="", flush=True)
                                    last_percent = percent
                            
                            elif event == 'complete':
                                elapsed = time.time() - start_time
                                print()
                                print()
                                print("=" * 70)
                                print("✅ RESULTADOS DO ENDPOINT SSE")
                                print("=" * 70)
                                print(f"⏱️  Tempo total: {elapsed:.2f} segundos")
                                print(f"📊 Trechos: {len(parsed.get('trechos', []))}")
                                print(f"📊 PVs: {parsed.get('pv_count', 0)}")
                                print(f"📊 Tubos: {parsed.get('tubo_count', 0)}")
                                print(f"📊 Layers: {len(parsed.get('layers', []))}")
                                print(f"📊 Erros: {len(parsed.get('errors', []))}")
                                
                                if parsed.get('errors'):
                                    print()
                                    print("⚠️  Erros:")
                                    for err in parsed['errors'][:5]:
                                        print(f"   - {err[:100]}")
                                
                                # Mostrar amostra
                                trechos = parsed.get('trechos', [])
                                if trechos:
                                    print()
                                    print("📋 Amostra de trechos (primeiros 3):")
                                    for i, t in enumerate(trechos[:3]):
                                        print(f"   {i+1}. {t['montante']} → {t['jusante']}: "
                                              f"{t['extensao']:.2f}m, DN{t['dn']}")
                                
                                return parsed
                                
                            elif event == 'error':
                                print(f"\n❌ Erro: {parsed.get('erro', 'Desconhecido')}")
                                return None
                                
                        except json.JSONDecodeError as e:
                            print(f"⚠️  Erro ao parsear JSON: {e}")
                            continue
                            
    except requests.exceptions.Timeout:
        print("\n❌ Timeout (300s)")
    except Exception as e:
        print(f"\n❌ Erro: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    import os
    test_sse_endpoint()
