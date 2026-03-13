# Relatorio Tecnico - SABESP Santos - Pre-Projeto de Redes

## 1. Resumo executivo
- Nucleos reais processados: 83
- Ligacoes consideradas no cenario de projeto: 1000
- Boosters estimados: 8
- Elevatorias estimadas: 34

## 2. Quantitativos principais
- Rede de agua por diametro: {"50": 25142.883, "60": 3183.222}
- Rede de esgoto por diametro: {"100": 5459.848, "150": 3216.22, "200": 2527.458, "250": 36554.073}
- Ramais agua: 37130.591 m
- Ramais esgoto: 65053.336 m
- Escavacao: 770683.725 m3

## 3. Hidraulica
- Pressao minima de agua: 23.0 mca
- Pressao maxima de agua: 60.0 mca
- Velocidade minima de agua: 0.0 m/s
- Velocidade maxima de agua: 2.8742 m/s
- Velocidade minima de esgoto: 0.6635 m/s
- Velocidade maxima de esgoto: 3.006 m/s

## 4. Altimetria
- Cota maxima estimada: 100.239 m
- Cota minima estimada: 12.793 m
- Maior desnivel: 87.446 m

## 5. Validacoes
- Todas as ligacoes conectadas: True
- Razao de profundidades dentro do limite: 0.925
- Razao de pressoes adequadas: 1.0
- Razao de velocidades de agua adequadas: 0.3469
- Razao de velocidades de esgoto adequadas: 1.0
- Conflitos espaciais identificados: 187

## 6. Observacao metodologica
- O modelo altimetrico foi estimado a partir da distribuicao espacial e do tipo de terreno, pois nao ha MDT local versionado nesta pasta.
- O caminhamento foi aproximado por grafo espacial k-nearest e arvore de minimo custo, usando as polylines reais de area para limitar a ocupacao.