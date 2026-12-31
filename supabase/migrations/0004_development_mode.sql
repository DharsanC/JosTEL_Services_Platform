-- JosTEL Migration 0004:
-- Development Mode sessions & RLS enforcement (Admin-only toggle, readable by active users for Realtime alert & time accounting)

CREATE TABLE IF NOT EXISTS public.development_mode_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  started_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ended_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dev_mode_end_after_start CHECK (ended_at IS NULL OR ended_at >= started_at)
);

-- Ensure at most one active Development Mode session at a time
CREATE UNIQUE INDEX IF NOT EXISTS dev_mode_single_active_uidx
  ON public.development_mode_sessions ((ended_at IS NULL))
  WHERE ended_at IS NULL;

CREATE INDEX IF NOT EXISTS dev_mode_sessions_range_idx
  ON public.development_mode_sessions (started_at DESC, ended_at DESC);

ALTER TABLE public.development_mode_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS dev_mode_select_active_policy ON public.development_mode_sessions;
CREATE POLICY dev_mode_select_active_policy ON public.development_mode_sessions
  FOR SELECT
  USING (public.is_active_user());

DROP POLICY IF EXISTS dev_mode_insert_admin_policy ON public.development_mode_sessions;
CREATE POLICY dev_mode_insert_admin_policy ON public.development_mode_sessions
  FOR INSERT
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'admin'
  );

DROP POLICY IF EXISTS dev_mode_update_admin_policy ON public.development_mode_sessions;
CREATE POLICY dev_mode_update_admin_policy ON public.development_mode_sessions
  FOR UPDATE
  USING (
    public.is_active_user()
    AND public.current_user_role() = 'admin'
  )
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'admin'
  );

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.development_mode_sessions;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
