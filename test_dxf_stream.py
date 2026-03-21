#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Teste do DXF Stream Parser com arquivo real
"""
import sys
import time
from pathlib import Path

# Adicionar backend ao path
backend_path = Path(__file__).parent / "backend"
sys.path.insert(0, str(backend_path))

from engines.dxf_stream_parser import parse_dxf_stream, ParseProgress

def test_dxf_stream(file_path: str):
    """Testa o parser DXF stream com um arquivo real."""
    
    print("=" * 70)
    print("🧪 TESTE DXF STREAM PARSER")
    print("=" * 70)
    
    file = Path(file_path)
    if not file.exists():
        print(f"❌ Arquivo não encontrado: {file}")
        return
    
    size_mb = file.stat().st_size / 1024 / 1024
    print(f"📁 Arquivo: {file.name}")
    print(f"📏 Tamanho: {size_mb:.2f} MB")
    print("=" * 70)
    print()
    
    start_time = time.time()
    last_progress = 0
    
    for progress, result in parse_dxf_stream(
        file_path=str(file),
        use_parallel=True,
    ):
        # Mostrar progresso apenas quando mudar significativamente
        if progress.percent >= last_progress + 10 or progress.message != "":
            bar_len = int(progress.percent / 2)
            bar = "█" * bar_len + "░" * (50 - bar_len)
            print(f"\r[{bar}] {progress.percent:5.1f}% | "
                  f"PVs: {progress.pvs_found:4d} | "
                  f"Tubos: {progress.tubos_found:4d} | "
                  f"{progress.elapsed_seconds:5.1f}s | "
                  f"{progress.message}", 
                  end="", flush=True)
            last_progress = progress.percent
        
        if result:
            elapsed = time.time() - start_time
            
            print()
            print()
            print("=" * 70)
            print("✅ RESULTADOS")
            print("=" * 70)
            print(f"⏱️  Tempo total: {elapsed:.2f} segundos")
            print(f"📊 PVs encontrados: {len(result.pvs)}")
            print(f"📊 Tubos encontrados: {len(result.tubos)}")
            print(f"📊 Layers: {len(result.layers)}")
            print(f"📊 Erros: {len(result.errors)}")
            
            if result.errors:
                print()
                print("⚠️  Erros encontrados:")
                for err in result.errors[:5]:
                    print(f"   - {err[:100]}")
            
            # Calcular performance
            if elapsed > 0:
                mb_per_sec = size_mb / elapsed
                print()
                print(f"🚀 Performance: {mb_per_sec:.2f} MB/segundo")
                
                # Estimativa para 27km
                if size_mb > 0:
                    ratio_27km = 27 / (len(result.tubos) / 10) if len(result.tubos) > 0 else 1
                    estimated_time = elapsed * ratio_27km
                    print(f"📈 Estimativa para 27km: ~{estimated_time:.0f} segundos")
            
            print("=" * 70)
            
            # Mostrar amostra de trechos
            if result.tubos:
                print()
                print("📋 Amostra de tubos (primeiros 5):")
                for i, tubo in enumerate(result.tubos[:5]):
                    print(f"   {i+1}. Handle: {tubo.handle}, Ext: {tubo.ext:.2f}m, DN: {tubo.dn}")
            
            return result
    
    print("❌ Parse falhou sem resultado")
    return None


if __name__ == "__main__":
    # Testar com arquivo real
    test_file = r"c:\Users\felip\Downloads\ConstruData_Project\ACAD-Drawing18.dxf"
    
    if len(sys.argv) > 1:
        test_file = sys.argv[1]
    
    test_dxf_stream(test_file)
