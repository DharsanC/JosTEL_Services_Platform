-- JosTEL (Joseph's Technology Enhanced Learning)
-- Initial Database Schema, Constraints, RLS Policies, RPCs, and Realtime

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Enums
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'coordinator', 'faculty', 'squaddie');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 1. Profiles (mapped 1:1 to auth.users; internal_email bridges username login to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  internal_email text NOT NULL UNIQUE,
  role public.user_role NOT NULL,
  full_name text,
  dno text,
  department text,
  phone text,
  bio text,
  skills text[] NOT NULL DEFAULT '{}',
  preferred_tools text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Case-insensitive unique username index (supports spaces)
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
  ON public.profiles (lower(trim(username)));

CREATE INDEX IF NOT EXISTS profiles_role_active_idx
  ON public.profiles (role, is_active);

-- 2. Attendance Logs
CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squaddie_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attendance_date date NOT NULL,
  shift text,
  check_in_at timestamptz,
  check_out_at timestamptz,
  total_hours numeric(6,2),
  status text NOT NULL CHECK (status IN ('Present', 'Absent', 'Late')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_unique_squaddie_date UNIQUE (squaddie_id, attendance_date),
  CONSTRAINT attendance_checkout_after_checkin CHECK (
    check_out_at IS NULL OR check_in_at IS NULL OR check_out_at >= check_in_at
  )
);

CREATE INDEX IF NOT EXISTS attendance_date_idx ON public.attendance_logs (attendance_date DESC);
CREATE INDEX IF NOT EXISTS attendance_squaddie_date_idx ON public.attendance_logs (squaddie_id, attendance_date DESC);

-- 3. Absence Requests
CREATE TABLE IF NOT EXISTS public.absence_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squaddie_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  absence_date date NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Acknowledged')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS absence_requests_date_idx ON public.absence_requests (absence_date DESC);
CREATE INDEX IF NOT EXISTS absence_requests_squaddie_idx ON public.absence_requests (squaddie_id, created_at DESC);

-- 4. Service Requests
CREATE TABLE IF NOT EXISTS public.service_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  squaddie_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  service_type text NOT NULL CHECK (
    service_type IN ('Video Editing', 'Audio Editing', 'Simulation', 'Poster Making')
  ),
  title text NOT NULL,
  required_skill text,
  description text NOT NULL CHECK (char_length(trim(description)) > 0),
  request_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (
    status IN (
      'Pending',
      'Rejected',
      'Scheduled',
      'Pending Task',
      'In Progress',
      'Awaiting Confirmation',
      'Completed'
    )
  ),
  rejection_reason text,
  decline_reason text,
  accepted_at timestamptz,
  started_at timestamptz,
  completed_submitted_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_requests_valid_time CHECK (end_time > start_time)
);

-- Prevent a Squaddie from holding two accepted/active tasks with overlapping times on the same date
ALTER TABLE public.service_requests
  DROP CONSTRAINT IF EXISTS no_overlapping_accepted_tasks;

ALTER TABLE public.service_requests
  ADD CONSTRAINT no_overlapping_accepted_tasks
  EXCLUDE USING gist (
    squaddie_id WITH =,
    request_date WITH =,
    tsrange(
      ('2000-01-01'::date + start_time),
      ('2000-01-01'::date + end_time)
    ) WITH &&
  )
  WHERE (status IN ('Scheduled', 'Pending Task', 'In Progress', 'Awaiting Confirmation'));

CREATE INDEX IF NOT EXISTS service_requests_faculty_idx ON public.service_requests (faculty_id, created_at DESC);
CREATE INDEX IF NOT EXISTS service_requests_squaddie_idx ON public.service_requests (squaddie_id, request_date, start_time);
CREATE INDEX IF NOT EXISTS service_requests_status_idx ON public.service_requests (status, created_at DESC);

-- 5. Payroll Records (created strictly upon Faculty confirmation)
CREATE TABLE IF NOT EXISTS public.payroll_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES public.service_requests(id) ON DELETE RESTRICT,
  squaddie_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  faculty_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  work_title text NOT NULL,
  work_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  hours_worked numeric(6,2) NOT NULL CHECK (hours_worked > 0),
  confirmed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payroll_squaddie_date_idx ON public.payroll_records (squaddie_id, work_date DESC);
CREATE INDEX IF NOT EXISTS payroll_work_date_idx ON public.payroll_records (work_date DESC);

-- 6. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  request_id uuid REFERENCES public.service_requests(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_recipient_idx ON public.notifications (recipient_id, is_read, created_at DESC);

-- Updated-at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS attendance_set_updated_at ON public.attendance_logs;
CREATE TRIGGER attendance_set_updated_at
  BEFORE UPDATE ON public.attendance_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS service_requests_set_updated_at ON public.service_requests;
CREATE TRIGGER service_requests_set_updated_at
  BEFORE UPDATE ON public.service_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent non-service-role users from escalating role, is_active, or internal_email
CREATE OR REPLACE FUNCTION public.guard_profile_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND current_setting('role', true) <> 'service_role' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.internal_email IS DISTINCT FROM OLD.internal_email THEN
      RAISE EXCEPTION 'Cannot modify restricted profile fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_guard_immutable ON public.profiles;
CREATE TRIGGER profiles_guard_immutable
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_immutable_fields();

-- Helper functions for RLS (SECURITY DEFINER avoids recursive RLS evaluation)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_active = true
  );
$$;

-- Atomic RPC: Squaddie accepts a Pending request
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

-- Atomic RPC: Faculty confirms completion -> Completed + Payroll Record
CREATE OR REPLACE FUNCTION public.confirm_service_completion(
  p_request_id uuid
)
RETURNS public.service_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.service_requests;
  v_hours numeric(6,2);
  v_faculty_name text;
BEGIN
  IF NOT public.is_active_user() OR public.current_user_role() <> 'faculty' THEN
    RAISE EXCEPTION 'Only active Faculty can confirm completion';
  END IF;

  SELECT * INTO v_req
  FROM public.service_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service request not found';
  END IF;

  IF v_req.faculty_id <> auth.uid() THEN
    RAISE EXCEPTION 'Only the requesting Faculty can confirm this task';
  END IF;

  IF v_req.status <> 'Awaiting Confirmation' THEN
    RAISE EXCEPTION 'Task must be Awaiting Confirmation before it can be confirmed (current status: %)', v_req.status;
  END IF;

  UPDATE public.service_requests
  SET status = 'Completed',
      confirmed_at = now()
  WHERE id = p_request_id
  RETURNING * INTO v_req;

  v_hours := ROUND(EXTRACT(EPOCH FROM (v_req.end_time - v_req.start_time)) / 3600.0, 2);

  INSERT INTO public.payroll_records (
    request_id,
    squaddie_id,
    faculty_id,
    work_title,
    work_date,
    start_time,
    end_time,
    hours_worked,
    confirmed_by
  )
  VALUES (
    v_req.id,
    v_req.squaddie_id,
    v_req.faculty_id,
    v_req.title,
    v_req.request_date,
    v_req.start_time,
    v_req.end_time,
    v_hours,
    auth.uid()
  );

  SELECT COALESCE(full_name, username) INTO v_faculty_name
  FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.notifications (recipient_id, sender_id, request_id, type, title, message)
  VALUES (
    v_req.squaddie_id,
    auth.uid(),
    v_req.id,
    'completion_confirmed',
    'Work Confirmed',
    format('%s confirmed completion of %s. Payroll record created.', v_faculty_name, v_req.title)
  );

  RETURN v_req;
END;
$$;

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- RLS: profiles
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT
  USING (
    public.is_active_user() AND (
      is_active = true
      OR public.current_user_role() IN ('admin', 'coordinator')
      OR id = auth.uid()
    )
  );

DROP POLICY IF EXISTS profiles_update_self_policy ON public.profiles;
CREATE POLICY profiles_update_self_policy ON public.profiles
  FOR UPDATE
  USING (id = auth.uid() AND public.is_active_user())
  WITH CHECK (id = auth.uid() AND public.is_active_user());

-- RLS: attendance_logs
DROP POLICY IF EXISTS attendance_select_policy ON public.attendance_logs;
CREATE POLICY attendance_select_policy ON public.attendance_logs
  FOR SELECT
  USING (
    public.is_active_user() AND (
      public.current_user_role() IN ('admin', 'coordinator')
      OR squaddie_id = auth.uid()
      OR (public.current_user_role() = 'faculty' AND check_in_at IS NOT NULL AND check_out_at IS NULL)
    )
  );

DROP POLICY IF EXISTS attendance_insert_squaddie_policy ON public.attendance_logs;
CREATE POLICY attendance_insert_squaddie_policy ON public.attendance_logs
  FOR INSERT
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'squaddie'
    AND squaddie_id = auth.uid()
  );

DROP POLICY IF EXISTS attendance_update_squaddie_policy ON public.attendance_logs;
CREATE POLICY attendance_update_squaddie_policy ON public.attendance_logs
  FOR UPDATE
  USING (
    public.is_active_user()
    AND public.current_user_role() = 'squaddie'
    AND squaddie_id = auth.uid()
  )
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'squaddie'
    AND squaddie_id = auth.uid()
  );

-- RLS: absence_requests
DROP POLICY IF EXISTS absence_select_policy ON public.absence_requests;
CREATE POLICY absence_select_policy ON public.absence_requests
  FOR SELECT
  USING (
    public.is_active_user() AND (
      public.current_user_role() IN ('admin', 'coordinator')
      OR squaddie_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS absence_insert_squaddie_policy ON public.absence_requests;
CREATE POLICY absence_insert_squaddie_policy ON public.absence_requests
  FOR INSERT
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'squaddie'
    AND squaddie_id = auth.uid()
  );

DROP POLICY IF EXISTS absence_update_coordinator_policy ON public.absence_requests;
CREATE POLICY absence_update_coordinator_policy ON public.absence_requests
  FOR UPDATE
  USING (
    public.is_active_user()
    AND public.current_user_role() IN ('admin', 'coordinator')
  );

-- RLS: service_requests
DROP POLICY IF EXISTS service_requests_select_policy ON public.service_requests;
CREATE POLICY service_requests_select_policy ON public.service_requests
  FOR SELECT
  USING (
    public.is_active_user() AND (
      public.current_user_role() = 'admin'
      OR faculty_id = auth.uid()
      OR squaddie_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS service_requests_insert_faculty_policy ON public.service_requests;
CREATE POLICY service_requests_insert_faculty_policy ON public.service_requests
  FOR INSERT
  WITH CHECK (
    public.is_active_user()
    AND public.current_user_role() = 'faculty'
    AND faculty_id = auth.uid()
  );

DROP POLICY IF EXISTS service_requests_update_participants_policy ON public.service_requests;
CREATE POLICY service_requests_update_participants_policy ON public.service_requests
  FOR UPDATE
  USING (
    public.is_active_user() AND (
      faculty_id = auth.uid()
      OR squaddie_id = auth.uid()
    )
  );

-- RLS: payroll_records
DROP POLICY IF EXISTS payroll_select_policy ON public.payroll_records;
CREATE POLICY payroll_select_policy ON public.payroll_records
  FOR SELECT
  USING (
    public.is_active_user() AND (
      public.current_user_role() IN ('admin', 'coordinator')
      OR squaddie_id = auth.uid()
      OR faculty_id = auth.uid()
    )
  );

-- RLS: notifications
DROP POLICY IF EXISTS notifications_select_policy ON public.notifications;
CREATE POLICY notifications_select_policy ON public.notifications
  FOR SELECT
  USING (public.is_active_user() AND recipient_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_policy ON public.notifications;
CREATE POLICY notifications_update_policy ON public.notifications
  FOR UPDATE
  USING (public.is_active_user() AND recipient_id = auth.uid())
  WITH CHECK (public.is_active_user() AND recipient_id = auth.uid());

-- Realtime Publication
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_logs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.absence_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.service_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.payroll_records;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
