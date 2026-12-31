-- JosTEL Migration 0005:
-- Remove Development Mode table, policies, indexes, and Realtime publication.
-- Does not touch any user, attendance, booking, or payroll data.

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime DROP TABLE public.development_mode_sessions;
EXCEPTION
  WHEN undefined_object THEN NULL;
  WHEN undefined_table THEN NULL;
END $$;

DROP POLICY IF EXISTS dev_mode_select_active_policy ON public.development_mode_sessions;
DROP POLICY IF EXISTS dev_mode_insert_admin_policy ON public.development_mode_sessions;
DROP POLICY IF EXISTS dev_mode_update_admin_policy ON public.development_mode_sessions;

DROP INDEX IF EXISTS public.dev_mode_single_active_uidx;
DROP INDEX IF EXISTS public.dev_mode_sessions_range_idx;

DROP TABLE IF EXISTS public.development_mode_sessions;
