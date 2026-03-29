# Fluxograma do CONSTRUDATAMAX 🔄

O sistema opera como um pipeline de dados unificado, onde diferentes motores de extração alimentam um banco de dados central (SQLite) e uma interface reativa (Zustand).

```mermaid
graph TD
    %% Entradas
    subgraph "Camada de Entrada (Frontend)"
        A[Upload: DWG / DXF / LandXML / PDF] --> B{UploadZone.tsx}
        B -- "Processamento Paralelo" --> C[API /api/ns/importar]
    end

    %% Processamento de Orquestração
    subgraph "Orquestração (Backend - conprudata_pipeline.py)"
        C --> D{Tipo de Arquivo?}
        D -- ".dxf" --> E[dxf_stream_parser.py - Handles/XDATA]
        D -- ".landxml" --> F[ler_landxml.py]
        D -- ".dwg" --> G[ler_dwg_aec.py]
        
        %% Fallback de Segurança
        E -- "Sem metadados" --> H[ler_dxf_gdal.py v2 - Cluster Espacial]
        H -- "Camadas Erradas" --> I((CANCELADO - Proteção))
    end

    %% Consolidação e Persistência
    subgraph "Consolidação (Motores Legados)"
        E & F & G & H --> J[Padronização: pv_ini, pv_fim, dn_mm, ext_m]
        J --> K[bootstrap_database / database.py]
        K --> L[(SQLite: PVs / Trechos / NS)]
    end

    %% Visualização
    subgraph "Extração e Levantamento (Takeoff)"
        L --> M[Frontend: preConstrucaoStore.ts]
        M --> N[Visualização no Dashboard: Takeoff List]
        N --> O[Matching SINAPI / Preço Próprio]
        O --> P[Geração de Proposta / Cronograma]
    end

    %% Estilos
    style I fill:#f99,stroke:#333,stroke-width:2px
    style L fill:#9f9,stroke:#333,stroke-width:2px
    style J fill:#ff9,stroke:#333
```

### 🧱 Componentes Chave:

1.  **Prioridade de Precisão**: O sistema tenta primeiro os **XDATA/Handles** (metadados internos do AutoCAD). Se não encontrar, ele usa o motor espacial (clustering), mas com as travas da V5 para não inventar pontos.
2.  **Padronização Canônica**: Independente do motor, os dados são convertidos para o formato `(pv_ini, pv_fim, dn_mm, ext_m)` antes de irem para o banco.
3.  **Persistência Automática**: Ao importar um projeto, o backend já tenta inserir os dados nas tabelas do SQLite para que fiquem disponíveis no RDO e Notas de Serviço sem re-importar.

> [!TIP]
> Com essa estrutura, você pode importar um arquivo gigante de 20km de rede (via DXF Stream) e o sistema processa em segundos mantendo a conexão correta entre os PVs.
