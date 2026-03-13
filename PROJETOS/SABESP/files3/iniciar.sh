#!/bin/bash

# MAESTRO SUPREMO - Inicializador para Mac/Linux
# Basta executar: ./iniciar.sh

clear

echo "
╔════════════════════════════════════════════════════════════════════════════╗
║                                                                            ║
║                  🚀🚀🚀 MAESTRO SUPREMO 🚀🚀🚀                          ║
║                                                                            ║
║                  Iniciando Master Control Center...                       ║
║                                                                            ║
╚════════════════════════════════════════════════════════════════════════════╝
"

# Verifica Python
if ! command -v python3 &> /dev/null; then
    echo "❌ ERRO: Python3 não encontrado!"
    echo ""
    echo "Instale com:"
    echo "  macOS: brew install python3"
    echo "  Ubuntu/Debian: sudo apt-get install python3"
    echo "  Fedora: sudo dnf install python3"
    exit 1
fi

echo "✓ Python detectado"

# Instala dependências
echo ""
echo "⏳ Instalando dependências..."
pip install --break-system-packages flask flask-cors requests gitpython >/dev/null 2>&1

if [ $? -ne 0 ]; then
    echo "⚠️  Aviso: Algumas dependências podem não ter instalado"
fi

echo "✓ Dependências prontas"

# Abre o navegador
echo ""
echo "✓ TUDO PRONTO!"
echo ""
echo "🌐 Abrindo http://localhost:5000"
echo "   Aguarde o navegador..."
echo ""
echo "Você verá:"
echo "  ✓ Dashboard super intuitivo"
echo "  ✓ 11 repositórios prontos"
echo "  ✓ Botão 'CLONAR TUDO'"
echo "  ✓ Logs em tempo real"
echo "  ✓ Tudo 100% visual"
echo ""
echo "Pressione CTRL+C para parar"
echo ""

# Abre o navegador (Mac/Linux)
sleep 3

if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    open http://localhost:5000 2>/dev/null || echo "Abra: http://localhost:5000"
else
    # Linux
    if command -v xdg-open &> /dev/null; then
        xdg-open http://localhost:5000 2>/dev/null
    elif command -v gnome-open &> /dev/null; then
        gnome-open http://localhost:5000 2>/dev/null
    elif command -v kde-open &> /dev/null; then
        kde-open http://localhost:5000 2>/dev/null
    else
        echo "Abra manualmente: http://localhost:5000"
    fi
fi

# Executa o maestro
python3 maestro_supremo.py
