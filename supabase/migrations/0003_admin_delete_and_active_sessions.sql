-- JosTEL Migration 0003:
-- 1. Soft-delete support on profiles (preserves past attendance, task, payroll, and report names)
-- 2. Server-verified active_sessions table for live Admin Dashboard logged-in counts

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS profiles_not_deleted_idx
  ON public.profiles (role, is_deleted);

CREATE TABLE IF NOT EXISTS public.active_sessions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS active_sessions_role_seen_idx
  ON public.active_sessions (role, last_seen_at DESC);

ALTER TABLE public.active_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS active_sessions_select_admin_policy ON public.active_sessions;
CREATE POLICY active_sessions_select_admin_policy ON public.active_sessions
  FOR SELECT
  USING (
    public.is_active_user()
    AND public.current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS active_sessions_upsert_self_policy ON public.active_sessions;
CREATE POLICY active_sessions_upsert_self_policy ON public.active_sessions
  FOR INSERT
  WITH CHECK (
    public.is_active_user()
    AND user_id = auth.uid()
  );

DROP POLICY IF EXISTS active_sessions_update_self_policy ON public.active_sessions;
CREATE POLICY active_sessions_update_self_policy ON public.active_sessions
  FOR UPDATE
  USING (public.is_active_user() AND user_id = auth.uid())
  WITH CHECK (public.is_active_user() AND user_id = auth.uid());

DROP POLICY IF EXISTS active_sessions_delete_self_policy ON public.active_sessions;
CREATE POLICY active_sessions_delete_self_policy ON public.active_sessions
  FOR DELETE
  USING (user_id = auth.uid());

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.active_sessions;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
