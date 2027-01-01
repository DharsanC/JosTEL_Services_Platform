-- JosTEL Migration 0002:
-- 1. One Squaddie per work & No double booking of a Squaddie (DB-level exclusion constraints)
-- 2. Cancelled status + atomic cancel_service_request RPC & updated accept_service_request RPC
-- 3. Co-Ordinator Work Hour Salary setting (app_settings) with RLS

-- 1a. Allow 'Cancelled' status and track cancelled_at + legacy_exempt
ALTER TABLE public.service_requests
  DROP CONSTRAINT IF EXISTS service_requests_status_check;

ALTER TABLE public.service_requests
  ADD CONSTRAINT service_requests_status_check CHECK (
    status IN (
      'Pending',
      'Rejected',
      'Cancelled',
      'Scheduled',
      'Pending Task',
      'In Progress',
      'Awaiting Confirmation',
      'Completed'
    )
  );

ALTER TABLE public.service_requests
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS legacy_exempt boolean NOT NULL DEFAULT false;

-- 1b. Mark pre-existing conflicting rows as legacy_exempt = true without deleting any data
WITH ordered AS (
  SELECT
    id,
    faculty_id,
    squaddie_id,
    service_type,
    request_date,
    tsrange(('2000-01-01'::date + start_time), ('2000-01-01'::date + end_time)) AS slot,
    created_at
  FROM public.service_requests
  WHERE status NOT IN ('Rejected', 'Cancelled')
),
conflicts AS (
  SELECT DISTINCT o2.id
  FROM ordered o1
  JOIN ordered o2
    ON o1.id <> o2.id
   AND o1.request_date = o2.request_date
   AND o1.slot && o2.slot
   AND (o1.created_at < o2.created_at OR (o1.created_at = o2.created_at AND o1.id < o2.id))
   AND (
     o1.squaddie_id = o2.squaddie_id
     OR (o1.faculty_id = o2.faculty_id AND o1.service_type = o2.service_type)
   )
)
UPDATE public.service_requests sr
SET legacy_exempt = true
FROM conflicts c
WHERE sr.id = c.id;

-- 1c. Exclusion constraints for Rule 1.1 (one Squaddie per work) and Rule 1.2 (no double booking)
ALTER TABLE public.service_requests
  DROP CONSTRAINT IF EXISTS no_overlapping_accepted_tasks;

ALTER TABLE public.service_requests
  DROP CONSTRAINT IF EXISTS no_duplicate_faculty_work_booking;

ALTER TABLE public.service_requests
  ADD CONSTRAINT no_duplicate_faculty_work_booking
  EXCLUDE USING gist (
    faculty_id WITH =,
    service_type WITH =,
    request_date WITH =,
    tsrange(
      ('2000-01-01'::date + start_time),
      ('2000-01-01'::date + end_time)
    ) WITH &&
  )
  WHERE (status NOT IN ('Rejected', 'Cancelled') AND legacy_exempt = false);

ALTER TABLE public.service_requests
  DROP CONSTRAINT IF EXISTS no_overlapping_squaddie_bookings;

ALTER TABLE public.service_requests
  ADD CONSTRAINT no_overlapping_squaddie_bookings
  EXCLUDE USING gist (
    squaddie_id WITH =,
    request_date WITH =,
    tsrange(
      ('2000-01-01'::date + start_time),
      ('2000-01-01'::date + end_time)
    ) WITH &&
  )
  WHERE (status NOT IN ('Rejected', 'Cancelled') AND legacy_exempt = false);

-- 2a. Update accept_service_request RPC with clear Cancelled message
CREATE OR REPLACE FUNCTION public.accept_service_request(
  p_request_id uuid,
  p_today_ist date
)
RETURNS public.service_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.service_requests;
  v_new_status text;
  v_squaddie_name text;
BEGIN
  IF NOT public.is_active_user() OR public.current_user_role() <> 'squaddie' THEN
    RAISE EXCEPTION 'Only active Squaddies can accept requests';
  END IF;

  SELECT * INTO v_req
  FROM public.service_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service request not found';
  END IF;

  IF v_req.squaddie_id <> auth.uid() THEN
    RAISE EXCEPTION 'You are not assigned to this request';
  END IF;

  IF v_req.status = 'Cancelled' THEN
    RAISE EXCEPTION 'This request was already removed by the Faculty.';
  END IF;

  IF v_req.status <> 'Pending' THEN
    RAISE EXCEPTION 'Only Pending requests can be accepted (current status: %)', v_req.status;
  END IF;

  IF v_req.request_date > p_today_ist THEN
    v_new_status := 'Scheduled';
  ELSE
    v_new_status := 'Pending Task';
  END IF;

  UPDATE public.service_requests
  SET status = v_new_status,
      accepted_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  SELECT COALESCE(full_name, username) INTO v_squaddie_name
  FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.notifications (recipient_id, sender_id, request_id, type, title, message)
  VALUES (
    v_req.faculty_id,
    auth.uid(),
    v_req.id,
    'request_accepted',
    'Request Accepted',
    format('%s accepted your %s request for %s.', v_squaddie_name, v_req.title, to_char(v_req.request_date, 'DD/MM/YYYY'))
  );

  RETURN v_req;
END;
$$;

-- 2b. Atomic RPC: Faculty cancels/removes a Pending request
CREATE OR REPLACE FUNCTION public.cancel_service_request(
  p_request_id uuid
)
RETURNS public.service_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.service_requests;
BEGIN
  IF NOT public.is_active_user() OR public.current_user_role() <> 'faculty' THEN
    RAISE EXCEPTION 'Only active Faculty can remove requests';
  END IF;

  SELECT * INTO v_req
  FROM public.service_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service request not found';
  END IF;

  IF v_req.faculty_id <> auth.uid() THEN
    RAISE EXCEPTION 'You can only remove your own requests';
  END IF;

  IF v_req.status = 'Cancelled' THEN
    RAISE EXCEPTION 'This request has already been removed.';
  END IF;

  IF v_req.status <> 'Pending' THEN
    RAISE EXCEPTION 'Cannot remove: the Squaddie has already accepted or processed this request (status: %).', v_req.status;
  END IF;

  UPDATE public.service_requests
  SET status = 'Cancelled',
      cancelled_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  -- Clean up unread creation notifications for this cancelled request
  DELETE FROM public.notifications
  WHERE request_id = v_req.id AND type = 'request_created';

  RETURN v_req;
END;
$$;

-- 3. App Settings (Work Hour Salary for Co-Ordinator)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id text PRIMARY KEY DEFAULT 'default',
  hourly_rate numeric(10,2) NOT NULL DEFAULT 50 CHECK (hourly_rate > 0),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id, hourly_rate)
VALUES ('default', 50)
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS app_settings_set_updated_at ON public.app_settings;
CREATE TRIGGER app_settings_set_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_settings_select_policy ON public.app_settings;
CREATE POLICY app_settings_select_policy ON public.app_settings
  FOR SELECT
  USING (
    public.is_active_user()
    AND public.current_user_role() IN ('admin', 'coordinator')
  );

DROP POLICY IF EXISTS app_settings_insert_coordinator_policy ON public.app_settings;
CREATE POLICY app_settings_insert_coordinator_policy ON public.app_settings
  FOR INSERT
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'coordinator'
  );

DROP POLICY IF EXISTS app_settings_update_coordinator_policy ON public.app_settings;
CREATE POLICY app_settings_update_coordinator_policy ON public.app_settings
  FOR UPDATE
  USING (
    public.is_active_user()
    AND public.current_user_role() = 'coordinator'
  )
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'coordinator'
  );

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
