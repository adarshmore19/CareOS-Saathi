-- CareOS Saathi — Phase 2 Row Level Security (RLS) Policies for Elderly Care Management
--
-- Prerequisites: Run `alembic upgrade head` (including 20261216_0002) and Phase 1 RLS
-- (`20261215010000_phase1_rls_policies.sql`) before applying this migration.
--
-- Design Principles:
-- 1. Reuse Phase 1 SECURITY DEFINER predicates with `SET search_path = public, auth`.
-- 2. Enforce active relationship + permission levels (`VIEW_CARE`, `MANAGE_CARE`) on all care tables.
-- 3. `reminders` and notification creation are backend-managed (`authenticated` cannot insert/delete).
-- 4. `medication_logs` prevents forging another user's identity or system `MISSED` status directly.
-- 5. `care_tasks` limits assignment targets strictly to active care-circle members of the elder.

-- ---------------------------------------------------------------------------
-- Phase 2 Helper Functions (non-recursive RLS predicates)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_manage_elder_care(target_elder_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    public.is_elder_owner(target_elder_id)
    OR public.has_active_family_membership(
      target_elder_id,
      ARRAY['CARE_MANAGER', 'FULL_GUARDIAN']
    )
    OR EXISTS (
      SELECT 1
      FROM public.caretaker_assignments ca
      WHERE ca.elder_id = target_elder_id
        AND ca.caretaker_user_id = auth.uid()
        AND ca.status = 'ACTIVE'
        AND ca.permission_level = 'CARE_ASSISTANT'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_valid_elder_assignee(
  target_elder_id uuid,
  assignee_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT
    assignee_user_id IS NULL
    OR EXISTS (
      SELECT 1
      FROM public.elder_profiles ep
      WHERE ep.id = target_elder_id
        AND ep.user_id = assignee_user_id
    )
    OR EXISTS (
      SELECT 1
      FROM public.family_memberships fm
      WHERE fm.elder_id = target_elder_id
        AND fm.family_user_id = assignee_user_id
        AND fm.status = 'ACTIVE'
    )
    OR EXISTS (
      SELECT 1
      FROM public.caretaker_assignments ca
      WHERE ca.elder_id = target_elder_id
        AND ca.caretaker_user_id = assignee_user_id
        AND ca.status = 'ACTIVE'
    );
$$;

-- ---------------------------------------------------------------------------
-- Enable + Force RLS and Revoke Anonymous Access on All Phase 2 Tables
-- ---------------------------------------------------------------------------

ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.medication_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_schedules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.health_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_followups FORCE ROW LEVEL SECURITY;
ALTER TABLE public.care_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.medications FROM anon;
REVOKE ALL ON public.medication_schedules FROM anon;
REVOKE ALL ON public.medication_logs FROM anon;
REVOKE ALL ON public.appointments FROM anon;
REVOKE ALL ON public.health_followups FROM anon;
REVOKE ALL ON public.care_tasks FROM anon;
REVOKE ALL ON public.reminders FROM anon;
REVOKE ALL ON public.notifications FROM anon;

REVOKE INSERT, UPDATE, DELETE ON public.reminders FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.notifications FROM authenticated;
GRANT SELECT, UPDATE (read_at) ON public.notifications TO authenticated;

-- ---------------------------------------------------------------------------
-- medications
-- ---------------------------------------------------------------------------

CREATE POLICY medications_select_care_circle
ON public.medications
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

CREATE POLICY medications_insert_manage_care
ON public.medications
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND created_by_user_id = auth.uid()
);

CREATE POLICY medications_update_manage_care
ON public.medications
FOR UPDATE
TO authenticated
USING (public.can_manage_elder_care(elder_id))
WITH CHECK (public.can_manage_elder_care(elder_id));

-- ---------------------------------------------------------------------------
-- medication_schedules
-- ---------------------------------------------------------------------------

CREATE POLICY medication_schedules_select_care_circle
ON public.medication_schedules
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

CREATE POLICY medication_schedules_insert_manage_care
ON public.medication_schedules
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND created_by_user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.medications m
    WHERE m.id = medication_id
      AND m.elder_id = elder_id
  )
);

CREATE POLICY medication_schedules_update_manage_care
ON public.medication_schedules
FOR UPDATE
TO authenticated
USING (public.can_manage_elder_care(elder_id))
WITH CHECK (public.can_manage_elder_care(elder_id));

-- ---------------------------------------------------------------------------
-- medication_logs
-- ---------------------------------------------------------------------------

CREATE POLICY medication_logs_select_care_circle
ON public.medication_logs
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

CREATE POLICY medication_logs_insert_manage_care
ON public.medication_logs
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND status IN ('TAKEN', 'SKIPPED')
  AND recorded_by_user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.medications m
    WHERE m.id = medication_id
      AND m.elder_id = elder_id
  )
);

CREATE POLICY medication_logs_update_manage_care
ON public.medication_logs
FOR UPDATE
TO authenticated
USING (public.can_manage_elder_care(elder_id))
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND status IN ('TAKEN', 'SKIPPED')
  AND recorded_by_user_id = auth.uid()
);

-- ---------------------------------------------------------------------------
-- appointments
-- ---------------------------------------------------------------------------

CREATE POLICY appointments_select_care_circle
ON public.appointments
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

CREATE POLICY appointments_insert_manage_care
ON public.appointments
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND created_by_user_id = auth.uid()
);

CREATE POLICY appointments_update_manage_care
ON public.appointments
FOR UPDATE
TO authenticated
USING (public.can_manage_elder_care(elder_id))
WITH CHECK (public.can_manage_elder_care(elder_id));

-- ---------------------------------------------------------------------------
-- health_followups
-- ---------------------------------------------------------------------------

CREATE POLICY health_followups_select_care_circle
ON public.health_followups
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

CREATE POLICY health_followups_insert_manage_care
ON public.health_followups
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND created_by_user_id = auth.uid()
);

CREATE POLICY health_followups_update_manage_care
ON public.health_followups
FOR UPDATE
TO authenticated
USING (public.can_manage_elder_care(elder_id))
WITH CHECK (public.can_manage_elder_care(elder_id));

-- ---------------------------------------------------------------------------
-- care_tasks
-- ---------------------------------------------------------------------------

CREATE POLICY care_tasks_select_care_circle
ON public.care_tasks
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

CREATE POLICY care_tasks_insert_manage_care
ON public.care_tasks
FOR INSERT
TO authenticated
WITH CHECK (
  public.can_manage_elder_care(elder_id)
  AND created_by_user_id = auth.uid()
  AND public.is_valid_elder_assignee(elder_id, assigned_to_user_id)
);

CREATE POLICY care_tasks_update_manage_or_assignee
ON public.care_tasks
FOR UPDATE
TO authenticated
USING (
  public.can_manage_elder_care(elder_id)
  OR (public.can_access_elder(elder_id) AND assigned_to_user_id = auth.uid())
)
WITH CHECK (
  (
    public.can_manage_elder_care(elder_id)
    AND public.is_valid_elder_assignee(elder_id, assigned_to_user_id)
  )
  OR (
    public.can_access_elder(elder_id)
    AND assigned_to_user_id = auth.uid()
    AND status IN ('IN_PROGRESS', 'COMPLETED')
  )
);

-- ---------------------------------------------------------------------------
-- reminders (backend-managed scheduling/retry; readable by active care circle)
-- ---------------------------------------------------------------------------

CREATE POLICY reminders_select_care_circle
ON public.reminders
FOR SELECT
TO authenticated
USING (public.can_access_elder(elder_id));

-- ---------------------------------------------------------------------------
-- notifications (recipient-scoped and requires active elder access)
-- ---------------------------------------------------------------------------

CREATE POLICY notifications_select_recipient
ON public.notifications
FOR SELECT
TO authenticated
USING (
  recipient_user_id = auth.uid()
  AND public.can_access_elder(elder_id)
);

CREATE POLICY notifications_update_recipient_read
ON public.notifications
FOR UPDATE
TO authenticated
USING (
  recipient_user_id = auth.uid()
  AND public.can_access_elder(elder_id)
)
WITH CHECK (
  recipient_user_id = auth.uid()
  AND public.can_access_elder(elder_id)
);

