-- CareOS Saathi — Phase 1 Row Level Security (RLS) Policies
--
-- Prerequisites: Run `alembic upgrade head` in services/api so the `public` tables exist
-- before applying this RLS migration.
--
-- Design Principles:
-- 1. Least-privilege access keyed on `auth.uid()`.
-- 2. SECURITY DEFINER helper functions avoid recursive RLS evaluation across related tables.
-- 3. `user_roles` and `audit_logs` disallow client PostgREST inserts/updates/deletes;
--    role grants and audit trails are written exclusively by validated backend transactions.
-- 4. Revoked and pending relationships never grant elder data access.

-- ---------------------------------------------------------------------------
-- Helper Functions (non-recursive RLS predicates)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_elder_owner(target_elder_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.elder_profiles ep
    WHERE ep.id = target_elder_id
      AND ep.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_active_family_membership(
  target_elder_id uuid,
  allowed_levels text[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.family_memberships fm
    WHERE fm.elder_id = target_elder_id
      AND fm.family_user_id = auth.uid()
      AND fm.status = 'ACTIVE'
      AND fm.permission_level = ANY(allowed_levels)
  );
$$;

CREATE OR REPLACE FUNCTION public.has_active_caretaker_assignment(target_elder_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.caretaker_assignments ca
    WHERE ca.elder_id = target_elder_id
      AND ca.caretaker_user_id = auth.uid()
      AND ca.status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_elder(target_elder_id uuid)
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
      ARRAY['VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN']
    )
    OR public.has_active_caretaker_assignment(target_elder_id);
$$;

CREATE OR REPLACE FUNCTION public.can_manage_elder_family(target_elder_id uuid)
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
      ARRAY['FULL_GUARDIAN']
    );
$$;

CREATE OR REPLACE FUNCTION public.shares_active_elder_with_user(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.elder_profiles ep
    WHERE public.can_access_elder(ep.id)
      AND (
        ep.user_id = target_user_id
        OR EXISTS (
          SELECT 1
          FROM public.family_memberships fm
          WHERE fm.elder_id = ep.id
            AND fm.family_user_id = target_user_id
            AND fm.status = 'ACTIVE'
        )
        OR EXISTS (
          SELECT 1
          FROM public.caretaker_assignments ca
          WHERE ca.elder_id = ep.id
            AND ca.caretaker_user_id = target_user_id
            AND ca.status = 'ACTIVE'
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_elder_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_active_family_membership(uuid, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_active_caretaker_assignment(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_access_elder(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_manage_elder_family(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shares_active_elder_with_user(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_elder_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_family_membership(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_caretaker_assignment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_elder(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_elder_family(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_active_elder_with_user(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Enable & Force Row Level Security and tighten table privileges
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.elder_profiles FROM anon;
REVOKE ALL ON public.user_roles FROM anon;
REVOKE ALL ON public.family_memberships FROM anon;
REVOKE ALL ON public.caretaker_assignments FROM anon;
REVOKE ALL ON public.consent_records FROM anon;
REVOKE ALL ON public.invitations FROM anon;
REVOKE ALL ON public.audit_logs FROM anon;

REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.elder_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caretaker_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.elder_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.family_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE public.caretaker_assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records FORCE ROW LEVEL SECURITY;
ALTER TABLE public.invitations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- profiles policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS profiles_select_self_or_collaborator ON public.profiles;
CREATE POLICY profiles_select_self_or_collaborator
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.shares_active_elder_with_user(id)
  );

DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ---------------------------------------------------------------------------
-- elder_profiles policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS elder_profiles_select_authorized ON public.elder_profiles;
CREATE POLICY elder_profiles_select_authorized
  ON public.elder_profiles
  FOR SELECT
  TO authenticated
  USING (public.can_access_elder(id));

DROP POLICY IF EXISTS elder_profiles_insert_authorized ON public.elder_profiles;
CREATE POLICY elder_profiles_insert_authorized
  ON public.elder_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by_user_id = auth.uid()
    AND (
      (
        user_id = auth.uid()
        AND EXISTS (
          SELECT 1
          FROM public.user_roles ur
          WHERE ur.user_id = auth.uid()
            AND ur.role = 'ELDER'
        )
      )
      OR (
        user_id IS NULL
        AND EXISTS (
          SELECT 1
          FROM public.user_roles ur
          WHERE ur.user_id = auth.uid()
            AND ur.role = 'FAMILY'
        )
      )
    )
  );

DROP POLICY IF EXISTS elder_profiles_update_authorized ON public.elder_profiles;
CREATE POLICY elder_profiles_update_authorized
  ON public.elder_profiles
  FOR UPDATE
  TO authenticated
  USING (
    public.is_elder_owner(id)
    OR public.has_active_family_membership(id, ARRAY['CARE_MANAGER', 'FULL_GUARDIAN'])
  )
  WITH CHECK (
    public.is_elder_owner(id)
    OR public.has_active_family_membership(id, ARRAY['CARE_MANAGER', 'FULL_GUARDIAN'])
  );

-- ---------------------------------------------------------------------------
-- user_roles policies (read own roles only; write strictly via backend)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS user_roles_select_own ON public.user_roles;
CREATE POLICY user_roles_select_own
  ON public.user_roles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- family_memberships policies (caretakers cannot enumerate family memberships)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS family_memberships_select_authorized ON public.family_memberships;
CREATE POLICY family_memberships_select_authorized
  ON public.family_memberships
  FOR SELECT
  TO authenticated
  USING (
    family_user_id = auth.uid()
    OR public.is_elder_owner(elder_id)
    OR public.has_active_family_membership(
      elder_id,
      ARRAY['VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN']
    )
  );

DROP POLICY IF EXISTS family_memberships_insert_guardian ON public.family_memberships;
CREATE POLICY family_memberships_insert_guardian
  ON public.family_memberships
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_manage_elder_family(elder_id));

DROP POLICY IF EXISTS family_memberships_update_guardian ON public.family_memberships;
CREATE POLICY family_memberships_update_guardian
  ON public.family_memberships
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_elder_family(elder_id))
  WITH CHECK (public.can_manage_elder_family(elder_id));

-- ---------------------------------------------------------------------------
-- caretaker_assignments policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS caretaker_assignments_select_authorized ON public.caretaker_assignments;
CREATE POLICY caretaker_assignments_select_authorized
  ON public.caretaker_assignments
  FOR SELECT
  TO authenticated
  USING (
    caretaker_user_id = auth.uid()
    OR public.is_elder_owner(elder_id)
    OR public.has_active_family_membership(
      elder_id,
      ARRAY['VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN']
    )
  );

DROP POLICY IF EXISTS caretaker_assignments_insert_authorized ON public.caretaker_assignments;
CREATE POLICY caretaker_assignments_insert_authorized
  ON public.caretaker_assignments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_elder_owner(elder_id)
    OR public.has_active_family_membership(elder_id, ARRAY['CARE_MANAGER', 'FULL_GUARDIAN'])
  );

DROP POLICY IF EXISTS caretaker_assignments_update_authorized ON public.caretaker_assignments;
CREATE POLICY caretaker_assignments_update_authorized
  ON public.caretaker_assignments
  FOR UPDATE
  TO authenticated
  USING (
    public.is_elder_owner(elder_id)
    OR public.has_active_family_membership(elder_id, ARRAY['CARE_MANAGER', 'FULL_GUARDIAN'])
  )
  WITH CHECK (
    public.is_elder_owner(elder_id)
    OR public.has_active_family_membership(elder_id, ARRAY['CARE_MANAGER', 'FULL_GUARDIAN'])
  );

-- ---------------------------------------------------------------------------
-- consent_records policies (elder owner + active family only)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS consent_records_select_authorized ON public.consent_records;
CREATE POLICY consent_records_select_authorized
  ON public.consent_records
  FOR SELECT
  TO authenticated
  USING (
    public.is_elder_owner(elder_id)
    OR public.has_active_family_membership(
      elder_id,
      ARRAY['VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN']
    )
  );

DROP POLICY IF EXISTS consent_records_insert_guardian ON public.consent_records;
CREATE POLICY consent_records_insert_guardian
  ON public.consent_records
  FOR INSERT
  TO authenticated
  WITH CHECK (
    granted_by_user_id = auth.uid()
    AND public.can_manage_elder_family(elder_id)
  );

DROP POLICY IF EXISTS consent_records_update_guardian ON public.consent_records;
CREATE POLICY consent_records_update_guardian
  ON public.consent_records
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_elder_family(elder_id))
  WITH CHECK (public.can_manage_elder_family(elder_id));

-- ---------------------------------------------------------------------------
-- invitations policies (never globally readable; token acceptance via backend)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS invitations_select_guardian ON public.invitations;
CREATE POLICY invitations_select_guardian
  ON public.invitations
  FOR SELECT
  TO authenticated
  USING (public.can_manage_elder_family(elder_id));

DROP POLICY IF EXISTS invitations_insert_guardian ON public.invitations;
CREATE POLICY invitations_insert_guardian
  ON public.invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    invited_by_user_id = auth.uid()
    AND public.can_manage_elder_family(elder_id)
  );

DROP POLICY IF EXISTS invitations_update_guardian ON public.invitations;
CREATE POLICY invitations_update_guardian
  ON public.invitations
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_elder_family(elder_id))
  WITH CHECK (public.can_manage_elder_family(elder_id));

-- ---------------------------------------------------------------------------
-- audit_logs policies (actor can read own audit trail; backend appends only)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS audit_logs_select_own ON public.audit_logs;
CREATE POLICY audit_logs_select_own
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (actor_user_id = auth.uid());
