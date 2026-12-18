-- CareOS Saathi — Private Supabase Storage Bucket & Access Policies
--
-- Prerequisites: Phase 1 RLS migration (`20261215010000_phase1_rls_policies.sql`)
-- must be applied so `public.is_elder_owner`, `public.has_active_family_membership`,
-- and `public.can_access_elder` exist.
--
-- Bucket Path Convention:
--   elder-documents/<elder_uuid>/<document_uuid>/<filename>
-- Never place sensitive elder identity/medical documents in a public bucket.

INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'elder-documents',
  'elder-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.storage_object_elder_id(object_name text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
SET search_path = public, storage
AS $$
  SELECT CASE
    WHEN (storage.foldername(object_name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN ((storage.foldername(object_name))[1])::uuid
    ELSE NULL
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_upload_elder_document(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, storage
AS $$
  SELECT
    public.storage_object_elder_id(object_name) IS NOT NULL
    AND (
      public.is_elder_owner(public.storage_object_elder_id(object_name))
      OR public.has_active_family_membership(
        public.storage_object_elder_id(object_name),
        ARRAY['CARE_MANAGER', 'FULL_GUARDIAN']
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_read_elder_document(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, storage
AS $$
  SELECT
    public.storage_object_elder_id(object_name) IS NOT NULL
    AND (
      public.is_elder_owner(public.storage_object_elder_id(object_name))
      OR public.has_active_family_membership(
        public.storage_object_elder_id(object_name),
        ARRAY['VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN']
      )
      OR EXISTS (
        SELECT 1
        FROM public.caretaker_assignments ca
        WHERE ca.elder_id = public.storage_object_elder_id(object_name)
          AND ca.caretaker_user_id = auth.uid()
          AND ca.status = 'ACTIVE'
          AND ca.permission_level = 'CARE_ASSISTANT'
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_delete_elder_document(object_name text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, storage
AS $$
  SELECT
    public.storage_object_elder_id(object_name) IS NOT NULL
    AND (
      public.is_elder_owner(public.storage_object_elder_id(object_name))
      OR public.has_active_family_membership(
        public.storage_object_elder_id(object_name),
        ARRAY['FULL_GUARDIAN']
      )
    );
$$;

DROP POLICY IF EXISTS elder_documents_select_authorized ON storage.objects;
CREATE POLICY elder_documents_select_authorized
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'elder-documents'
  AND public.can_read_elder_document(name)
);

DROP POLICY IF EXISTS elder_documents_insert_authorized ON storage.objects;
CREATE POLICY elder_documents_insert_authorized
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'elder-documents'
  AND owner = auth.uid()
  AND public.can_upload_elder_document(name)
);

DROP POLICY IF EXISTS elder_documents_update_authorized ON storage.objects;
CREATE POLICY elder_documents_update_authorized
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'elder-documents'
  AND public.can_upload_elder_document(name)
)
WITH CHECK (
  bucket_id = 'elder-documents'
  AND public.can_upload_elder_document(name)
);

DROP POLICY IF EXISTS elder_documents_delete_guardian ON storage.objects;
CREATE POLICY elder_documents_delete_guardian
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'elder-documents'
  AND public.can_delete_elder_document(name)
);

