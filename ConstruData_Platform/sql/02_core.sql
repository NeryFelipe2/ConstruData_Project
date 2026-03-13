-- ============================================================
-- TASK 2/10 — SQL Core
-- Execute no Supabase: SQL Editor → New Query → Run
-- ============================================================

-- ──────────────────────────────────────────────
-- 1. PROFILES  (usuários da plataforma)
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  id          UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL UNIQUE,
  full_name   TEXT,
  role        TEXT        NOT NULL DEFAULT 'viewer'
              CHECK (role IN ('admin','engineer','viewer')),
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  profiles              IS 'Perfis de usuário vinculados ao Auth do Supabase';
COMMENT ON COLUMN profiles.role        IS 'admin | engineer | viewer';

-- ──────────────────────────────────────────────
-- 2. PROJECTS  (obras / contratos)
-- ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS projects (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT        NOT NULL,
  sabesp_unit   TEXT,                          -- ex: "Santos Norte", "Santos Sul"
  contract_id   TEXT        UNIQUE,            -- número do contrato SABESP
  status        TEXT        NOT NULL DEFAULT 'planning'
                CHECK (status IN ('planning','active','paused','completed','cancelled')),
  owner_id      UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  start_date    DATE,
  end_date      DATE,
  du_contract   INTEGER     DEFAULT 229,       -- dias úteis contratuais
  budget_total  NUMERIC(15,2),
  description   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  projects             IS 'Projetos/obras gerenciados pela plataforma';
COMMENT ON COLUMN projects.sabesp_unit IS 'Unidade SABESP responsável (ex: Santos Norte)';
COMMENT ON COLUMN projects.du_contract IS 'Dias úteis do prazo contratual';

-- ──────────────────────────────────────────────
-- 3. ÍNDICES
-- ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_projects_status   ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_owner    ON projects(owner_id);
CREATE INDEX IF NOT EXISTS idx_projects_contract ON projects(contract_id);

-- ──────────────────────────────────────────────
-- 4. TRIGGER: atualiza updated_at automaticamente
-- ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ──────────────────────────────────────────────
-- 5. AUTO-CRIAR PROFILE após novo registro Auth
-- ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
