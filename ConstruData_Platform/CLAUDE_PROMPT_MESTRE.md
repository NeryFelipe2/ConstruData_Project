# Prompt Mestre — ConstruData no Claude + VSCode

Cole este bloco no início de cada sessão com o Claude Code.

---

## CONTEXTO DO PROJETO

Você está desenvolvendo o **ConstruData** — sistema de gestão de engenharia civil com lógica semelhante ao AutoCAD Civil 3D, voltado para obras de saneamento no padrão SABESP/SANEPAR.

**Stack:**
- Frontend: HTML único (sem build) + Tailwind CSS CDN + Vanilla JS
- Banco: Supabase (PostgreSQL gratuito)
- Hospedagem: Vercel (static)
- Backend local opcional: Flask Python porta 5001

**Arquivos-chave:**
- `ConstruData_Platform/public/index.html` — app principal
- `backend/construdata_backend.py` — API Flask com 15+ endpoints
- `Santos_SABESP/` — lógica dimensionamento equipe e planejamento SABESP
- `ConstruData_v16_COMPLETO.html` — versão referência com todas as funcionalidades

**Padrões obrigatórios:**
- Normas: NBR 9649, ABNT NBR 12207, padrão SABESP EG-001
- BDI: Acórdão TCU 2622/2013
- Preços: SINAPI SP edição vigente
- Cálculo hidráulico: Manning-Strickler
- Exportação: Excel com 10 abas específicas

## REGRAS DE DESENVOLVIMENTO

1. **Tudo em um HTML** quando possível (facilita deploy e uso offline)
2. **Apenas CDNs** — sem npm, sem build steps no frontend
3. **Supabase** para persistência de dados (projetos, trechos, equipes, cronograma)
4. **Dark theme padrão** (#0f0f0f fundo, #1d6fce azul primário, #00e87a verde acento)
5. Toda lógica de cálculo deve ter **validação ABNT** visível na UI
6. Manter compatibilidade com **arquivos DXF do Civil 3D** (camadas, blocos, atributos)

## MÓDULOS DO SISTEMA

```
[1] Importação DXF/CAD    → parser de trechos, nós, cotas
[2] Hidráulica            → Manning + NBR 9649 + valida declividade
[3] Quantitativos         → volumes escavação, concreto, areia
[4] Equipe SABESP         → dimensionamento por tipo de serviço
[5] Cronograma            → dias úteis + CPM + produtividade
[6] BDI                   → planilha orçamentária TCU
[7] SINAPI                → tabela de preços SP 2025
[8] Exportação Excel      → 10 abas (trechos, hidráulica, quant, BDI...)
[9] Relatório PDF         → memorial descritivo automático
[10] Integração SABESP    → sync planejamento Santos + nucleos
```

## COMO PEDIR NOVAS FEATURES

Use o formato:
```
Task X/10: [Nome do módulo]
- O que precisa ser criado/modificado
- Onde fica no HTML (qual aba/seção)
- Dados que vêm do Supabase ou do arquivo importado
- Validações obrigatórias (ABNT/SABESP)
```

## PRÓXIMOS PASSOS (em ordem)

1. [ ] Criar schema SQL no Supabase (Task 2)
2. [ ] Criar `public/index.html` base com navegação por abas (Task 3)
3. [ ] Integrar parser DXF com Civil 3D layers (Task 4)
4. [ ] Portar lógica de dimensionamento de equipe do Santos_SABESP (Task 7)
5. [ ] Sincronizar planejamento SABESP (cronograma + equipes) (Task 8)

---

**Lembrete:** O objetivo é ter algo funcionando hoje no browser, localmente ou no Vercel.
