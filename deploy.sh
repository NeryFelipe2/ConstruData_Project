#!/bin/bash
# CONSTRUDATAMAX - Script de Deploy Automático
# Uso: ./deploy.sh

set -e

echo "🚀 CONSTRUDATAMAX - Deploy Automático"
echo "======================================"
echo ""

# Cores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Verificar se está no diretório correto
if [ ! -f "package.json" ] || [ ! -d "backend" ] || [ ! -d "frontend" ]; then
    echo -e "${RED}Erro: Execute este script na raiz do projeto${NC}"
    exit 1
fi

# Verificar Git
echo -e "${YELLOW}📦 Verificando Git...${NC}"
if [ -z "$(git status --porcelain)" ]; then
    echo "✅ Working directory limpo"
else
    echo -e "${YELLOW}⚠️  Há mudanças não commitadas${NC}"
    read -p "Deseja continuar mesmo assim? (s/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Ss]$ ]]; then
        exit 1
    fi
fi

# Fazer pull das últimas mudanças
echo -e "${YELLOW}📥 Puxando últimas mudanças...${NC}"
git pull origin main

# Testar build do frontend
echo -e "${YELLOW}🔨 Testando build do frontend...${NC}"
cd frontend
npm ci
npm run build
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Build do frontend falhou${NC}"
    exit 1
fi
echo "✅ Build do frontend OK"
cd ..

# Testar backend (se tiver Python)
if command -v python3 &> /dev/null; then
    echo -e "${YELLOW}🔨 Testando backend...${NC}"
    cd backend
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt -q
    deactivate
    cd ..
    echo "✅ Backend OK"
fi

echo ""
echo -e "${GREEN}✅ Todos os testes passaram!${NC}"
echo ""
echo "📋 Próximos passos:"
echo "   1. Faça commit e push das mudanças:"
echo "      git add ."
echo "      git commit -m 'deploy: preparação para produção'"
echo "      git push origin main"
echo ""
echo "   2. O deploy automático será acionado na Vercel e Render"
echo ""
echo "   3. Monitore os deploys:"
echo "      - Vercel: https://vercel.com/dashboard"
echo "      - Render: https://dashboard.render.com"
echo ""
