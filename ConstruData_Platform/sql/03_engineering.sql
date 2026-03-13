-- ============================================================
-- TASK 3/10 — SQL Engenharia (Civil 3D dynamics)
-- Depende de: 02_core.sql (projects + profiles)
-- Execute APÓS 02_core.sql
-- ============================================================

-- ──────────────────────────────────────────────
-- 1. FILES  (arquivos do projeto — DXF, DWG, XLSX…)
-- Simula o conceito de "Drawing Set" do Civil 3D
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS files (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id    UUID        NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  uploaded_by   UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  file_name     TEXT        NOT NULL,
  file_type     TEXT        NOT NULL
                CHECK (file_type IN ('dxf','dwg','xlsx','csv','pdf','ifc','gpkg','geojson','lisp','other')),
  file_path     TEXT,                          -- path no Supabase Storage
  file_size_kb  INTEGER,
  version       INTEGER     NOT NULL DEFAULT 1,
  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,
  -- JSONB flexível para metadados Civil 3D / GIS
  metadata      JSONB       NOT NULL DEFAULT '{}'::JSONB,
  -- Exemplos de metadata:
  -- {"layers":["ES-001","AG-001"], "coordinate_system":"SIRGAS2000/UTM23S",
  --  "entity_count":342, "trecho_count":87, "pv_count":45,
  --  "bounding_box":{"xmin":357000,"ymin":7348000,"xmax":368000,"ymax":7354000}}
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  files                IS 'Arquivos do projeto (DXF, DWG, XLSX, etc.) com metadados Civil 3D';
COMMENT ON COLUMN files.metadata       IS 'JSONB livre: camadas, SRC, contagens, bbox, atributos Civil 3D';
COMMENT ON COLUMN files.version        IS 'Versão do arquivo (histórico de revisões)';

-- ──────────────────────────────────────────────
-- 2. FILE_RELATIONSHIPS  (XREFs e dependências)
-- Simula o mecanismo de External References do AutoCAD
-- Ex: planta_geral.dxf → perfil_001.dxf (XREF)
--     planta_geral.dxf → tabela_quantitativos.xlsx (origem dos dados)
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS file_relationships (
  id              UUID  PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_file_id  UUID  NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  child_file_id   UUID  NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  rel_type        TEXT  NOT NULL DEFAULT 'xref'
                  CHECK (rel_type IN ('xref','data_source','exports_to','references','overlay')),
  description     TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT no_self_ref CHECK (parent_file_id <> child_file_id),
  CONSTRAINT unique_rel  UNIQUE (parent_file_id, child_file_id, rel_type)
);

COMMENT ON TABLE  file_relationships          IS 'Dependências entre arquivos (XREFs, fontes de dados)';
COMMENT ON COLUMN file_relationships.rel_type IS 'xref | data_source | exports_to | references | overlay';

-- ──────────────────────────────────────────────
-- 3. PLANNING_TASKS  (cronograma / CPM)
-- Compatível com lógica CPM existente em cronograma_cpm.py
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS planning_tasks (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      UUID        NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  parent_task_id  UUID        REFERENCES planning_tasks(id) ON DELETE SET NULL,
  task_name       TEXT        NOT NULL,
  task_code       TEXT,                        -- ex: "1.2.3"
  task_type       TEXT        DEFAULT 'work'
                  CHECK (task_type IN ('work','milestone','summary','phase')),
  -- Dimensionamento
  nucleo_tag      TEXT,                        -- referência ao núcleo SABESP
  num_equipes     INTEGER     DEFAULT 1,
  produtividade   NUMERIC(6,2) DEFAULT 6.0,   -- m/DU por equipe
  -- Datas
  start_date      DATE        NOT NULL,
  end_date        DATE        NOT NULL,
  du              INTEGER     GENERATED ALWAYS AS
                  (EXTRACT(EPOCH FROM (end_date::TIMESTAMP - start_date::TIMESTAMP)) / 86400)::INTEGER STORED,
  -- Progresso
  progress        NUMERIC(5,2) DEFAULT 0
                  CHECK (progress BETWEEN 0 AND 100),
  -- Financeiro
  valor_previsto  NUMERIC(15,2) DEFAULT 0,
  valor_realizado NUMERIC(15,2) DEFAULT 0,
  -- CPM
  es INTEGER, ef INTEGER,                      -- Early Start / Early Finish (dias)
  ls INTEGER, lf INTEGER,                      -- Late Start / Late Finish
  folga INTEGER GENERATED ALWAYS AS
                (CASE WHEN ls IS NOT NULL AND es IS NOT NULL THEN ls - es ELSE NULL END) STORED,
  caminho_critico BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  planning_tasks              IS 'Tarefas de cronograma com suporte a CPM e hierarquia WBS';
COMMENT ON COLUMN planning_tasks.folga        IS 'Folga total CPM = LS - ES (calculado automaticamente)';

-- ──────────────────────────────────────────────
-- 4. TEAM_ALLOCATIONS  (dimensionamento de equipes)
-- Espelha a lógica de sabesp_sistema_completo.py
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS team_allocations (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id       UUID        NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  task_id          UUID        REFERENCES planning_tasks(id) ON DELETE SET NULL,
  engineer_name    TEXT        NOT NULL,
  team_number      INTEGER     NOT NULL,
  role             TEXT        DEFAULT 'Encanador'
                   CHECK (role IN ('Encarregado','Encanador','Servente','Operador','Topógrafo','Engenheiro','Mestre')),
  -- Horas e alocação
  hours_week       NUMERIC(5,2) DEFAULT 44.0,
  allocation_pct   NUMERIC(5,2) DEFAULT 100.0
                   CHECK (allocation_pct BETWEEN 0 AND 100),
  -- Período
  start_date       DATE,
  end_date         DATE,
  -- Produtividade
  prod_m_dia       NUMERIC(6,2) DEFAULT 6.0,
  nucleo_tag       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  team_allocations            IS 'Alocação de equipes por tarefa / núcleo';
COMMENT ON COLUMN team_allocations.hours_week IS 'Carga horária semanal (padrão CLT: 44h)';

-- ──────────────────────────────────────────────
-- 5. ÍNDICES
-- ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_files_project        ON files(project_id);
CREATE INDEX IF NOT EXISTS idx_files_type           ON files(file_type);
CREATE INDEX IF NOT EXISTS idx_files_metadata       ON files USING gin(metadata);
CREATE INDEX IF NOT EXISTS idx_file_rel_parent      ON file_relationships(parent_file_id);
CREATE INDEX IF NOT EXISTS idx_file_rel_child       ON file_relationships(child_file_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project        ON planning_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_dates          ON planning_tasks(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_tasks_critico        ON planning_tasks(caminho_critico);
CREATE INDEX IF NOT EXISTS idx_team_project         ON team_allocations(project_id);
CREATE INDEX IF NOT EXISTS idx_team_nucleo          ON team_allocations(nucleo_tag);

-- ──────────────────────────────────────────────
-- 6. TRIGGERS updated_at
-- ──────────────────────────────────────────────
CREATE OR REPLACE TRIGGER trg_files_updated_at
  BEFORE UPDATE ON files
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON planning_tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_team_updated_at
  BEFORE UPDATE ON team_allocations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ──────────────────────────────────────────────
-- 7. VIEW útil: dependências de arquivos (árvore XREF)
-- ──────────────────────────────────────────────
CREATE OR REPLACE VIEW file_dependency_tree AS
  WITH RECURSIVE tree AS (
    SELECT
      fr.parent_file_id, fr.child_file_id, fr.rel_type,
      fp.file_name AS parent_name, fc.file_name AS child_name,
      1 AS depth
    FROM file_relationships fr
    JOIN files fp ON fp.id = fr.parent_file_id
    JOIN files fc ON fc.id = fr.child_file_id
    UNION ALL
    SELECT
      fr.parent_file_id, fr.child_file_id, fr.rel_type,
      fp.file_name, fc.file_name,
      t.depth + 1
    FROM file_relationships fr
    JOIN files fp ON fp.id = fr.parent_file_id
    JOIN files fc ON fc.id = fr.child_file_id
    JOIN tree t ON t.child_file_id = fr.parent_file_id
    WHERE t.depth < 10
  )
  SELECT * FROM tree;

COMMENT ON VIEW file_dependency_tree IS 'Árvore recursiva de dependências entre arquivos (XREF tree)';
