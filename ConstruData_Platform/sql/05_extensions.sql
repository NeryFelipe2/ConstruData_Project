-- ================================================================
-- ConstruData Platform v2.0 — Tabelas de Extensão
-- Execute no Supabase SQL Editor: supabase.com → SQL Editor → New Query
-- ================================================================

-- ── RDOs (Relatórios Diários de Obra) ────────────────────────
CREATE TABLE IF NOT EXISTS rdos (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   UUID REFERENCES projects(id) ON DELETE CASCADE,
  data         DATE NOT NULL,
  equipe_number INTEGER,
  producao_m   NUMERIC(10,2) DEFAULT 0,
  ligacoes_dia INTEGER DEFAULT 0,
  observacoes  TEXT,
  clima        TEXT DEFAULT 'bom'
               CHECK (clima IN ('bom','nublado','chuva','parado')),
  spi          NUMERIC(6,4),
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ── Notas de Serviço ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notas_servico (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   UUID REFERENCES projects(id) ON DELETE CASCADE,
  ns_numero    TEXT NOT NULL,
  pv_inicial   TEXT,
  pv_final     TEXT,
  extensao_m   NUMERIC(10,2),
  diametro_mm  INTEGER,
  material     TEXT DEFAULT 'PVC',
  status       TEXT DEFAULT 'pendente'
               CHECK (status IN ('pendente','em_execucao','concluido','validado')),
  geom_json    JSONB,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ── LPS Tasks (Last Planner System) ──────────────────────────
CREATE TABLE IF NOT EXISTS lps_tasks (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id            UUID REFERENCES projects(id) ON DELETE CASCADE,
  semana_iso            TEXT NOT NULL,
  task_name             TEXT NOT NULL,
  responsavel           TEXT,
  comprometida          BOOLEAN DEFAULT FALSE,
  concluida             BOOLEAN DEFAULT FALSE,
  motivo_nao_conclusao  TEXT,
  ppc                   NUMERIC(5,2),
  created_at            TIMESTAMPTZ DEFAULT NOW()
);

-- ── Modelos IFC / BIM ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ifc_models (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id     UUID REFERENCES projects(id) ON DELETE CASCADE,
  file_name      TEXT NOT NULL,
  lod            TEXT DEFAULT 'LOD300',
  elementos_count INTEGER,
  parsed_data    JSONB DEFAULT '{}'::JSONB,
  created_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ── RLS ──────────────────────────────────────────────────────
ALTER TABLE rdos           ENABLE ROW LEVEL SECURITY;
ALTER TABLE notas_servico  ENABLE ROW LEVEL SECURITY;
ALTER TABLE lps_tasks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE ifc_models     ENABLE ROW LEVEL SECURITY;

-- Políticas abertas (dev) — substituir por auth.uid() em prod
CREATE POLICY "temp_open" ON rdos           FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "temp_open" ON notas_servico  FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "temp_open" ON lps_tasks      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "temp_open" ON ifc_models     FOR ALL USING (true) WITH CHECK (true);

-- ── Índices para performance ──────────────────────────────────
CREATE INDEX IF NOT EXISTS rdos_project_idx          ON rdos           (project_id, data DESC);
CREATE INDEX IF NOT EXISTS ns_project_status_idx     ON notas_servico  (project_id, status);
CREATE INDEX IF NOT EXISTS lps_project_semana_idx    ON lps_tasks      (project_id, semana_iso);
CREATE INDEX IF NOT EXISTS ifc_project_idx           ON ifc_models     (project_id);

-- ── Verificação ───────────────────────────────────────────────
-- SELECT count(*) FROM rdos;          -- deve retornar 0 (sem erro = OK)
-- SELECT count(*) FROM notas_servico; -- deve retornar 0 (sem erro = OK)
-- SELECT count(*) FROM lps_tasks;     -- deve retornar 0 (sem erro = OK)
-- SELECT count(*) FROM ifc_models;    -- deve retornar 0 (sem erro = OK)
