# Security Architecture & Phase 1 Controls

## 1. Secret & Credential Management

- `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_JWT_SECRET` are strictly backend-only (`services/api/app/core/config.py`) wrapped in Pydantic `SecretStr`.
- `validate_production_constraints()` rejects `replace-with-*` secret placeholders, disables `EMAIL_PROVIDER=dev_preview`, requires `SMTP_HOST` when `EMAIL_PROVIDER=smtp`, and disables OpenAPI UI (`/docs`, `/redoc`, `/openapi.json`) when `APP_ENV=production`.
- Frontend uses only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Automated tests in `apps/web/tests/onboarding-and-dashboards.test.tsx`, `infrastructure/scripts/validate-env.sh`, and Frontend CI client-bundle scans assert that backend secrets never enter frontend source or browser bundles.
- `infrastructure/scripts/check-secrets.sh` scans for committed `.env`, `package-lock.json`, private keys, or hardcoded JWTs.

## 2. Authentication & Session Security

- **Frontend SSR Sessions:** Managed by `@supabase/ssr` via HTTP cookies (`src/lib/supabase/`). Access tokens are never stored in `localStorage`.
- **Safe Redirects:** `isSafeRedirectPath` in `src/lib/navigation.ts` rejects `//evil.example`, `/\`, backslashes, `://`, and control characters across SSR middleware and `/auth/callback`.
- **Backend JWT Verification (`services/api/app/core/security.py`):**
  - Supports both modern Supabase asymmetric signing (`RS256` / `ES256` via cached `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`) and legacy `HS256` (`SUPABASE_JWT_SECRET`).
  - Explicitly rejects `alg: none` and unknown algorithms.
  - Verifies `exp`, `aud` (`authenticated`), `iss`, and `sub` UUID before constructing `AuthenticatedPrincipal`.

## 3. Authorization & Anti-Escalation Controls

- **Role Assignment:** Onboarding accepts only `ELDER`, `FAMILY`, or `CARETAKER`. `ADMIN` or arbitrary roles are rejected at schema validation (`422`) and PostgreSQL `CHECK` constraints.
- **Caretaker Boundaries:** Caretakers cannot create elder profiles directly (`403 FORBIDDEN`) and see only elders with an `ACTIVE` `caretaker_assignments` row.
- **Permission Enforcement:** `require_elder_access(Permission.*)` dependency checks active ownership, active `family_memberships`, or active `caretaker_assignments` on every `elder_id` route. `PENDING` and `REVOKED` relationships immediately lose access (`403`).
- **Invitation Tokens:** Generated with `secrets.token_urlsafe(32)`, persisted only as SHA-256 `token_hash`, bound to `invitee_email`, atomically single-use (`UPDATE ... WHERE accepted_at IS NULL`), expiring (`expires_at`), revocable (`revoked_at`), and rate-limited (`RateLimiter` via Redis with memory fallback). Raw tokens are never returned or logged in production (`dev_preview_token` is populated only in `development` / `test`).
- **Non-Enumerating Family Requests:** `POST /api/v1/invitations/family-requests` always returns `202 Accepted` with a generic message regardless of whether an elder email exists (while blocking self-connection requests).

## 4. Row Level Security (RLS)

`supabase/migrations/20261215010000_phase1_rls_policies.sql`, `20261216020000_phase2_care_rls_policies.sql`, and `20261217030000_storage_private_buckets.sql` enable and force (`FORCE ROW LEVEL SECURITY`) RLS on all 16 Phase 1 and Phase 2 tables plus private `storage.objects` (`elder-documents` bucket: `public = false`, `10MiB`, PDF/JPEG/PNG/WEBP allowlist):

- Revokes `ALL` privileges from `anon` across `public` tables, revokes client writes on `user_roles`, `audit_logs`, and `reminders`, and limits `notifications` updates strictly to column `read_at` for `recipient_user_id = auth.uid()`.
- Uses `SECURITY DEFINER` predicate helpers (`is_elder_owner`, `has_active_family_membership`, `has_active_caretaker_assignment`, `can_access_elder`, `can_manage_elder_family`, `can_manage_elder_care`, `is_valid_elder_assignee`, `can_upload_elder_document`, `can_read_elder_document`, `can_delete_elder_document`, `shares_active_elder_with_user`) with `SET search_path = public, auth[, storage]` to prevent recursive policy evaluation.
- Enforces role-split `elder_profiles` insert checks (`user_id = auth.uid()` only with `ELDER` role; `user_id IS NULL` for `FAMILY` creating a loginless elder) and restricts `family_memberships` and `consent_records` `SELECT` policies so caretakers cannot enumerate family/consent records.
- **Direct Database Role vs PostgreSQL RLS:** FastAPI's direct PostgreSQL connection typically uses the `postgres` role (which carries `BYPASSRLS` on Supabase), so JWT validation alone does **not** enforce PostgreSQL RLS during backend queries. Backend authorization (`authorization_service.py`) independently verifies every request, while `test_live_postgres_rls_isolation` explicitly switches to `SET LOCAL ROLE authenticated` (`rolbypassrls = false`) to verify PostgreSQL RLS isolation without superuser bypass.

## 5. Audit Logging & Known Limitations

- `audit_logs` records identity, relationship, medication, schedule, dose log, appointment, follow-up, care task, and reminder sync events with **non-sensitive metadata only** (no drug names, dosages, instructions, or clinical details in logs, notification previews, or audit JSONB).
- **Known Limitations (Phase 1 & Phase 2):**
  - Live PostgreSQL RLS execution (`services/api/tests/test_rls.py::test_live_postgres_rls_isolation`) requires a running PostgreSQL/Supabase instance (`TEST_RLS_DATABASE_URL`); in environments without Docker/Postgres running, only static SQL policy checks execute and live RLS remains **BLOCKED**.
  - Email delivery supports `dev_preview` (`DevInvitationDeliveryService`), `smtp` (`SMTPInvitationDeliveryService` with STARTTLS and bounded retries), and `disabled` (`DisabledEmailDeliveryService`), but live transactional delivery depends on configuring real SMTP/provider credentials in deployment.
  - Live Supabase GoTrue end-to-end signup/login/refresh verification requires a running Supabase stack.
  - Document OCR/encryption, government schemes, and multi-factor authentication (MFA) are deferred to Phase 3+.
