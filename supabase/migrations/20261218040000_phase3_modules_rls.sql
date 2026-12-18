-- CareOS Saathi — Phase 3 Row Level Security (RLS) Policies for Documents,
-- Government Schemes, Eligibility Evaluations, Benefit Applications, Preferences, and Admin Governance.
--
-- Prerequisites:
--   1. Run `alembic upgrade head` (including 20261218_0003).
--   2. Apply Phase 1 RLS (`20261215010000_phase1_rls_policies.sql`) and Phase 2 RLS
--      (`20261216020000_phase2_care_rls_policies.sql`).

-- ---------------------------------------------------------------------------
-- Helper Functions (non-recursive SECURITY DEFINER with safe search_path)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'ADMIN'
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_elder_documents_meta(target_elder_id uuid)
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
    OR EXISTS (
      SELECT 1
      FROM public.caretaker_assignments ca
      WHERE ca.elder_id = target_elder_id
        AND ca.caretaker_user_id = auth.uid()
        AND ca.status = 'ACTIVE'
        AND ca.permission_level = 'CARE_ASSISTANT'
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_elder_documents_meta(target_elder_id uuid)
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
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_elder_applications(target_elder_id uuid)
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
    );
$$;

-- Prevent self-escalation to ADMIN via Phase 1 user_roles insert policy
DROP POLICY IF EXISTS user_roles_insert_self ON public.user_roles;
CREATE POLICY user_roles_insert_self
  ON public.user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND role IN ('ELDER', 'FAMILY', 'CARETAKER')
  );

-- ---------------------------------------------------------------------------
-- Enable + Force RLS and Revoke Anonymous Access
-- ---------------------------------------------------------------------------

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences FORCE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.document_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_history FORCE ROW LEVEL SECURITY;
ALTER TABLE public.government_schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.government_schemes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.saved_schemes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_schemes FORCE ROW LEVEL SECURITY;
ALTER TABLE public.eligibility_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eligibility_evaluations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.benefit_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.benefit_applications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_documents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.application_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_status_history FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.notification_preferences,
  public.documents,
  public.document_history,
  public.government_schemes,
  public.saved_schemes,
  public.eligibility_evaluations,
  public.benefit_applications,
  public.application_documents,
  public.application_status_history
FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.notification_preferences,
  public.documents,
  public.saved_schemes,
  public.benefit_applications,
  public.application_documents
TO authenticated;

GRANT SELECT, INSERT ON TABLE
  public.document_history,
  public.eligibility_evaluations,
  public.application_status_history
TO authenticated;

GRANT SELECT ON TABLE public.government_schemes TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.government_schemes TO authenticated;

-- ---------------------------------------------------------------------------
-- notification_preferences policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS notification_preferences_own ON public.notification_preferences;
CREATE POLICY notification_preferences_own
  ON public.notification_preferences
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- documents & document_history policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS documents_select_authorized ON public.documents;
CREATE POLICY documents_select_authorized
  ON public.documents
  FOR SELECT
  TO authenticated
  USING (public.can_view_elder_documents_meta(elder_id));

DROP POLICY IF EXISTS documents_insert_authorized ON public.documents;
CREATE POLICY documents_insert_authorized
  ON public.documents
  FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by_user_id = auth.uid()
    AND public.can_manage_elder_documents_meta(elder_id)
  );

DROP POLICY IF EXISTS documents_update_authorized ON public.documents;
CREATE POLICY documents_update_authorized
  ON public.documents
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_elder_documents_meta(elder_id))
  WITH CHECK (public.can_manage_elder_documents_meta(elder_id));

DROP POLICY IF EXISTS documents_delete_authorized ON public.documents;
CREATE POLICY documents_delete_authorized
  ON public.documents
  FOR DELETE
  TO authenticated
  USING (public.can_manage_elder_documents_meta(elder_id));

DROP POLICY IF EXISTS document_history_select_authorized ON public.document_history;
CREATE POLICY document_history_select_authorized
  ON public.document_history
  FOR SELECT
  TO authenticated
  USING (public.can_view_elder_documents_meta(elder_id));

DROP POLICY IF EXISTS document_history_insert_authorized ON public.document_history;
CREATE POLICY document_history_insert_authorized
  ON public.document_history
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND public.can_manage_elder_documents_meta(elder_id)
  );

-- ---------------------------------------------------------------------------
-- government_schemes & saved_schemes policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS government_schemes_select_authenticated ON public.government_schemes;
CREATE POLICY government_schemes_select_authenticated
  ON public.government_schemes
  FOR SELECT
  TO authenticated
  USING (is_active = true OR public.is_app_admin());

DROP POLICY IF EXISTS government_schemes_admin_write ON public.government_schemes;
CREATE POLICY government_schemes_admin_write
  ON public.government_schemes
  FOR ALL
  TO authenticated
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

DROP POLICY IF EXISTS saved_schemes_own ON public.saved_schemes;
CREATE POLICY saved_schemes_own
  ON public.saved_schemes
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid() AND (elder_id IS NULL OR public.can_access_elder(elder_id)))
  WITH CHECK (user_id = auth.uid() AND (elder_id IS NULL OR public.can_access_elder(elder_id)));

-- ---------------------------------------------------------------------------
-- eligibility_evaluations policies
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS eligibility_evaluations_select_authorized ON public.eligibility_evaluations;
CREATE POLICY eligibility_evaluations_select_authorized
  ON public.eligibility_evaluations
  FOR SELECT
  TO authenticated
  USING (public.can_access_elder(elder_id));

DROP POLICY IF EXISTS eligibility_evaluations_insert_authorized ON public.eligibility_evaluations;
CREATE POLICY eligibility_evaluations_insert_authorized
  ON public.eligibility_evaluations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    evaluated_by_user_id = auth.uid()
    AND public.can_access_elder(elder_id)
  );

-- ---------------------------------------------------------------------------
-- benefit_applications, application_documents, application_status_history
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS benefit_applications_select_authorized ON public.benefit_applications;
CREATE POLICY benefit_applications_select_authorized
  ON public.benefit_applications
  FOR SELECT
  TO authenticated
  USING (public.can_access_elder(elder_id));

DROP POLICY IF EXISTS benefit_applications_insert_authorized ON public.benefit_applications;
CREATE POLICY benefit_applications_insert_authorized
  ON public.benefit_applications
  FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by_user_id = auth.uid()
    AND public.can_manage_elder_applications(elder_id)
  );

DROP POLICY IF EXISTS benefit_applications_update_authorized ON public.benefit_applications;
CREATE POLICY benefit_applications_update_authorized
  ON public.benefit_applications
  FOR UPDATE
  TO authenticated
  USING (public.can_manage_elder_applications(elder_id))
  WITH CHECK (public.can_manage_elder_applications(elder_id));

DROP POLICY IF EXISTS benefit_applications_delete_authorized ON public.benefit_applications;
CREATE POLICY benefit_applications_delete_authorized
  ON public.benefit_applications
  FOR DELETE
  TO authenticated
  USING (public.can_manage_elder_applications(elder_id));

DROP POLICY IF EXISTS application_documents_select_authorized ON public.application_documents;
CREATE POLICY application_documents_select_authorized
  ON public.application_documents
  FOR SELECT
  TO authenticated
  USING (public.can_view_elder_documents_meta(elder_id));

DROP POLICY IF EXISTS application_documents_write_authorized ON public.application_documents;
CREATE POLICY application_documents_write_authorized
  ON public.application_documents
  FOR ALL
  TO authenticated
  USING (public.can_manage_elder_applications(elder_id))
  WITH CHECK (
    attached_by_user_id = auth.uid()
    AND public.can_manage_elder_applications(elder_id)
  );

DROP POLICY IF EXISTS application_status_history_select_authorized ON public.application_status_history;
CREATE POLICY application_status_history_select_authorized
  ON public.application_status_history
  FOR SELECT
  TO authenticated
  USING (public.can_access_elder(elder_id));

DROP POLICY IF EXISTS application_status_history_insert_authorized ON public.application_status_history;
CREATE POLICY application_status_history_insert_authorized
  ON public.application_status_history
  FOR INSERT
  TO authenticated
  WITH CHECK (
    changed_by_user_id = auth.uid()
    AND public.can_manage_elder_applications(elder_id)
  );

