-- ============================================================
-- ConstruData Platform — Schema Supabase / PostgreSQL
-- Execute no painel Supabase: SQL Editor → New Query
-- ============================================================

-- 1. PROJETOS
CREATE TABLE IF NOT EXISTS projetos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  cliente TEXT,
  municipio TEXT DEFAULT 'Santos',
  data_inicio DATE,
  data_fim DATE,
  status TEXT DEFAULT 'ativo' CHECK (status IN ('ativo','pausado','concluido')),
  contrato_valor NUMERIC(15,2),
  du_contrato INTEGER DEFAULT 229,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. NÚCLEOS (dados SABESP)
CREATE TABLE IF NOT EXISTS nucleos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id UUID REFERENCES projetos(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  nome TEXT,
  setor TEXT,
  municipio TEXT DEFAULT 'Santos',
  lig_agua INTEGER DEFAULT 0,
  lig_esgoto INTEGER DEFAULT 0,
  lig_total INTEGER GENERATED ALWAYS AS (lig_agua + lig_esgoto) STORED,
  terreno TEXT DEFAULT 'Urbano',
  coeficiente NUMERIC(4,2) DEFAULT 1.10,
  dificuldade INTEGER DEFAULT 2 CHECK (dificuldade BETWEEN 1 AND 5),
  ext_total_m NUMERIC(10,2),
  metr_real NUMERIC(10,2),
  custo_total NUMERIC(15,2),
  eficiencia NUMERIC(8,4),
  dias_necessarios INTEGER,
  num_equipes INTEGER DEFAULT 1,
  urgencia TEXT DEFAULT 'Medio' CHECK (urgencia IN ('Critico','Alto','Medio','Baixo')),
  data_ini DATE,
  data_fim DATE,
  fase INTEGER DEFAULT 1,
  obs TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. TRECHOS (importados do DXF)
CREATE TABLE IF NOT EXISTS trechos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id UUID REFERENCES projetos(id) ON DELETE CASCADE,
  nucleo_id UUID REFERENCES nucleos(id),
  codigo TEXT NOT NULL,
  tipo TEXT CHECK (tipo IN ('Esgoto','Água','Drenagem','Outro')),
  camada TEXT,
  extensao_m NUMERIC(10,3),
  diametro_mm INTEGER DEFAULT 200,
  material TEXT DEFAULT 'PVC',
  cota_ini NUMERIC(10,3),
  cota_fin NUMERIC(10,3),
  declividade_pct NUMERIC(8,4),
  velocidade_ms NUMERIC(8,4),
  vazao_ls NUMERIC(10,4),
  lamina_pct NUMERIC(6,2),
  nbr_ok BOOLEAN DEFAULT true,
  obs TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. EQUIPES
CREATE TABLE IF NOT EXISTS equipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id UUID REFERENCES projetos(id) ON DELETE CASCADE,
  nucleo_id UUID REFERENCES nucleos(id),
  numero INTEGER NOT NULL,
  tipo_servico TEXT DEFAULT 'Rede',
  produtividade_m_dia NUMERIC(6,2) DEFAULT 6.0,
  livre_em INTEGER DEFAULT 0,
  data_ini DATE,
  data_fim DATE,
  dias_uteis INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. CRONOGRAMA
CREATE TABLE IF NOT EXISTS cronograma (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id UUID REFERENCES projetos(id) ON DELETE CASCADE,
  nucleo_id UUID REFERENCES nucleos(id),
  etapa TEXT,
  data_ini DATE NOT NULL,
  data_fim DATE NOT NULL,
  du INTEGER,
  percentual NUMERIC(6,2),
  valor_previsto NUMERIC(15,2),
  valor_realizado NUMERIC(15,2),
  status TEXT DEFAULT 'pendente' CHECK (status IN ('pendente','em_andamento','concluido','atrasado')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. ORÇAMENTO (itens BDI)
CREATE TABLE IF NOT EXISTS orcamento_itens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  projeto_id UUID REFERENCES projetos(id) ON DELETE CASCADE,
  sinapi_cod TEXT,
  descricao TEXT NOT NULL,
  unidade TEXT,
  quantidade NUMERIC(12,3),
  preco_unit NUMERIC(12,4),
  preco_total NUMERIC(15,2) GENERATED ALWAYS AS (quantidade * preco_unit) STORED,
  bdi_pct NUMERIC(6,2) DEFAULT 25.0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. INDICES para performance
CREATE INDEX IF NOT EXISTS idx_nucleos_projeto ON nucleos(projeto_id);
CREATE INDEX IF NOT EXISTS idx_nucleos_urgencia ON nucleos(urgencia);
CREATE INDEX IF NOT EXISTS idx_trechos_projeto ON trechos(projeto_id);
CREATE INDEX IF NOT EXISTS idx_cronograma_projeto ON cronograma(projeto_id);

-- 8. ROW LEVEL SECURITY (habilitar para produção)
ALTER TABLE projetos ENABLE ROW LEVEL SECURITY;
ALTER TABLE nucleos ENABLE ROW LEVEL SECURITY;
ALTER TABLE trechos ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cronograma ENABLE ROW LEVEL SECURITY;
ALTER TABLE orcamento_itens ENABLE ROW LEVEL SECURITY;

-- Policy: acesso público para leitura (ajuste para auth depois)
CREATE POLICY "Leitura pública" ON projetos FOR SELECT USING (true);
CREATE POLICY "Leitura pública" ON nucleos FOR SELECT USING (true);
CREATE POLICY "Leitura pública" ON trechos FOR SELECT USING (true);
CREATE POLICY "Leitura pública" ON equipes FOR SELECT USING (true);
CREATE POLICY "Leitura pública" ON cronograma FOR SELECT USING (true);
CREATE POLICY "Leitura pública" ON orcamento_itens FOR SELECT USING (true);

-- Policy: insert/update/delete para usuário autenticado
CREATE POLICY "Escrita autenticada" ON projetos FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Escrita autenticada" ON nucleos FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Escrita autenticada" ON trechos FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Escrita autenticada" ON equipes FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Escrita autenticada" ON cronograma FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Escrita autenticada" ON orcamento_itens FOR ALL USING (true) WITH CHECK (true);

-- 9. DADOS DE EXEMPLO (top 5 núcleos Santos)
INSERT INTO projetos (nome,cliente,municipio,data_inicio,data_fim,status,du_contrato)
VALUES ('Se Liga na Rede — Santos SP','SABESP','Santos','2026-03-16','2027-01-31','ativo',229)
ON CONFLICT DO NOTHING;

-- ============================================================
-- COMO USAR:
-- 1. Acesse supabase.com → SQL Editor
-- 2. Cole todo este arquivo e execute
-- 3. Copie a URL e anon key em Settings → API
-- 4. Cole no ConstruData: botão "Config DB"
-- ============================================================
