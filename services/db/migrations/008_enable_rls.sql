-- ============================================================================
-- 008_enable_rls.sql — Activa Row Level Security en todas las tablas de public
-- ============================================================================
-- Por qué: la anon key (NEXT_PUBLIC_SUPABASE_ANON_KEY) es pública. Sin RLS,
-- cualquiera puede leer o escribir por PostgREST, incluida user_skills_progress,
-- cuyo is_completed = TRUE dispara pagos en engine/payout_manager.py.
--
-- Efecto:
--   * anon/authenticated: solo LECTURA en las tablas públicas listadas abajo.
--   * Ninguna escritura con la anon key. Las escrituras deben ir por el backend
--     (FastAPI con DATABASE_URL, o service role en el servidor), que no se ve
--     afectado: el dueño de las tablas y la service role ignoran RLS.
--   * escrow_*, agent_*, user_skill_profiles, hackathon_applications: sin acceso anon.
--
-- OJO: app/actions/hackathons.ts (applyToHackathonAction) escribe en
-- user_skills_progress con la anon key. Tras esta migración devolverá
-- "No se pudo registrar el hito" hasta moverlo al backend con verificación de wallet.
-- ============================================================================

-- 1. RLS en todas las tablas del esquema public
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- 2. Quitar políticas abiertas (USING (true) para ALL / INSERT / UPDATE)
DROP POLICY IF EXISTS "Users can manage their own roadmaps"       ON user_roadmaps;
DROP POLICY IF EXISTS "Users can manage their own roadmap steps"  ON roadmap_steps;
DROP POLICY IF EXISTS "Allow public insert access to user_roadmaps"  ON user_roadmaps;
DROP POLICY IF EXISTS "Allow public insert access to roadmap_steps"  ON roadmap_steps;
DROP POLICY IF EXISTS "Allow public update access to roadmap_steps"  ON roadmap_steps;

-- 3. Lectura pública solo donde el frontend la necesita
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'hackathons', 'skill_demands', 'market_trends', 'user_achievements',
    'user_skills_progress', 'user_roadmaps', 'roadmap_steps'
  ] LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM pg_policies
         WHERE schemaname = 'public' AND tablename = tbl AND cmd = 'SELECT'
       ) THEN
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
        'public_read_' || tbl, tbl
      );
    END IF;
  END LOOP;
END $$;

-- Verificación: debe devolver 0 filas
-- SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity;
