-- ============================================================
-- TASK 4/10 — SQL Security (RLS)
-- Depende de: 02_core.sql + 03_engineering.sql
-- Execute APÓS ambos os scripts anteriores
-- ============================================================

-- ──────────────────────────────────────────────
-- NOTA DE RISCO:
-- As políticas marcadas com [TEMP] são abertas (sem auth)
-- para facilitar testes iniciais.
-- ANTES do deploy em produção, substitua pelas políticas
-- marcadas [PROD] que exigem autenticação.
-- ──────────────────────────────────────────────

-- ──────────────────────────────────────────────
-- 1. HABILITAR RLS em todas as tabelas
-- ──────────────────────────────────────────────
ALTER TABLE profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects         ENABLE ROW LEVEL SECURITY;
ALTER TABLE files            ENABLE ROW LEVEL SECURITY;
ALTER TABLE file_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE planning_tasks   ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_allocations ENABLE ROW LEVEL SECURITY;

-- ──────────────────────────────────────────────
-- 2. REMOVER políticas antigas (idempotente)
-- ──────────────────────────────────────────────
DO $$ BEGIN
  DROP POLICY IF EXISTS "temp_open_select"   ON profiles;
  DROP POLICY IF EXISTS "temp_open_all"      ON profiles;
  DROP POLICY IF EXISTS "temp_open_select"   ON projects;
  DROP POLICY IF EXISTS "temp_open_all"      ON projects;
  DROP POLICY IF EXISTS "temp_open_select"   ON files;
  DROP POLICY IF EXISTS "temp_open_all"      ON files;
  DROP POLICY IF EXISTS "temp_open_all"      ON file_relationships;
  DROP POLICY IF EXISTS "temp_open_all"      ON planning_tasks;
  DROP POLICY IF EXISTS "temp_open_all"      ON team_allocations;
END $$;

-- ──────────────────────────────────────────────
-- 3. POLÍTICAS [TEMP] — Abertas para testes
-- ⚠ RISCO: qualquer pessoa com a anon key pode ler/escrever
-- Remova estas e ative as [PROD] antes do deploy público
-- ──────────────────────────────────────────────

-- profiles
CREATE POLICY "temp_open_select" ON profiles
  FOR SELECT USING (true);                         -- [TEMP] leitura aberta
CREATE POLICY "temp_open_all" ON profiles
  FOR ALL USING (true) WITH CHECK (true);          -- [TEMP] escrita aberta

-- projects
CREATE POLICY "temp_open_select" ON projects
  FOR SELECT USING (true);
CREATE POLICY "temp_open_all" ON projects
  FOR ALL USING (true) WITH CHECK (true);

-- files
CREATE POLICY "temp_open_select" ON files
  FOR SELECT USING (true);
CREATE POLICY "temp_open_all" ON files
  FOR ALL USING (true) WITH CHECK (true);

-- file_relationships
CREATE POLICY "temp_open_all" ON file_relationships
  FOR ALL USING (true) WITH CHECK (true);

-- planning_tasks
CREATE POLICY "temp_open_all" ON planning_tasks
  FOR ALL USING (true) WITH CHECK (true);

-- team_allocations
CREATE POLICY "temp_open_all" ON team_allocations
  FOR ALL USING (true) WITH CHECK (true);

-- ──────────────────────────────────────────────
-- 4. POLÍTICAS [PROD] — Comentadas (ative em produção)
-- Descomente e remova as [TEMP] antes do deploy
-- ──────────────────────────────────────────────

/*
-- profiles: usuário vê/edita apenas o próprio perfil
CREATE POLICY "prod_profile_select" ON profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "prod_profile_update" ON profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- projects: usuário autenticado vê todos; só owner pode editar
CREATE POLICY "prod_projects_select" ON projects
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "prod_projects_insert" ON projects
  FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "prod_projects_update" ON projects
  FOR UPDATE USING (auth.uid() = owner_id);
CREATE POLICY "prod_projects_delete" ON projects
  FOR DELETE USING (auth.uid() = owner_id);

-- files: leitura para autenticados, escrita para quem fez upload
CREATE POLICY "prod_files_select" ON files
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "prod_files_insert" ON files
  FOR INSERT WITH CHECK (auth.uid() = uploaded_by);
CREATE POLICY "prod_files_modify" ON files
  FOR UPDATE USING (auth.uid() = uploaded_by);
CREATE POLICY "prod_files_delete" ON files
  FOR DELETE USING (auth.uid() = uploaded_by);

-- planning_tasks e team_allocations: autenticados lêem/escrevem
CREATE POLICY "prod_tasks_all" ON planning_tasks
  FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
CREATE POLICY "prod_team_all" ON team_allocations
  FOR ALL USING (auth.role() = 'authenticated') WITH CHECK (auth.role() = 'authenticated');
*/

-- ──────────────────────────────────────────────
-- 5. FUNÇÃO update_updated_at_column
-- (já criada no 02_core.sql — recriada aqui para garantia)
-- ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ──────────────────────────────────────────────
-- 6. CHECKLIST pós-execução
-- ──────────────────────────────────────────────
-- Execute esta query para confirmar que RLS está ativo:
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('profiles','projects','files','file_relationships','planning_tasks','team_allocations');

-- Resultado esperado: rowsecurity = true em todas as linhas
