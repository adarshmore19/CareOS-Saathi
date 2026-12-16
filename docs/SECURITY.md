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

`supabase/migrations/20261215010000_phase1_rls_policies.sql` enables and forces (`FORCE ROW LEVEL SECURITY`) RLS on `profiles`, `elder_profiles`, `user_roles`, `family_memberships`, `caretaker_assignments`, `consent_records`, `invitations`, and `audit_logs`:

- Revokes `ALL` privileges from `anon` across `public` tables, and revokes `INSERT`/`UPDATE`/`DELETE` on `user_roles` and `audit_logs` from `authenticated`.
- Uses `SECURITY DEFINER` predicate helpers (`is_elder_owner`, `has_active_family_membership`, `has_active_caretaker_assignment`, `can_access_elder`, `can_manage_elder_family`, `shares_active_elder_with_user`) with `SET search_path = public, auth` to prevent recursive policy evaluation.
- Enforces role-split `elder_profiles` insert checks (`user_id = auth.uid()` only with `ELDER` role; `user_id IS NULL` for `FAMILY` creating a loginless elder) and restricts `family_memberships` and `consent_records` `SELECT` policies so caretakers cannot enumerate family/consent records.
- **Privileged Backend Access:** FastAPI connects to PostgreSQL using the backend `DATABASE_URL` during onboarding/invitation acceptance to create `user_roles`, `family_memberships`, `caretaker_assignments`, and `audit_logs` only after verifying JWT claims and application authorization rules.

## 5. Audit Logging & Known Limitations

- `audit_logs` records onboarding, profile updates, elder creation, consent grant/revocation, invitation lifecycle, and relationship approvals/revocations with non-sensitive metadata only.
- **Known Limitations (Phase 1):**
  - Live PostgreSQL RLS execution (`services/api/tests/test_rls.py::test_live_postgres_rls_isolation`) requires a running PostgreSQL/Supabase instance (`TEST_RLS_DATABASE_URL`); in environments without Docker/Postgres running, only static SQL policy checks execute.
  - Email delivery supports `dev_preview` (`DevInvitationDeliveryService`), `smtp` (`SMTPInvitationDeliveryService` with STARTTLS and bounded retries), and `disabled` (`DisabledEmailDeliveryService`), but live transactional delivery depends on configuring real SMTP/provider credentials in deployment.
  - Live Supabase GoTrue end-to-end signup/login/refresh verification requires a running Supabase stack.
  - Multi-factor authentication (MFA) and document encryption/OCR are deferred to Phase 2+.
