# CareOS Saathi — Phase 0 + Phase 1 Remediation Audit

**Audit Date:** 2026-12-15  
**Scope:** Full inspection of Phase 0 (Foundation & Repository Initialization) and Phase 1 (Identity, Design System, Authentication, Authorization, RLS & Testing).

---

## Environment Baseline Observed During Stage A

- `git status`: Branch `main`, no commits yet, untracked Phase 0 + Phase 1 files plus an accidental `package-lock.json`.
- Container / Database Runtime:
  - `/var/run/docker.sock` and `/run/docker.sock` do not exist.
  - `systemctl status docker`: `System has not been booted with systemd as init system (PID 1). Can't operate.`
  - `docker info` exits non-zero (`docker not running`).
  - `psql`, `pg_isready`, `redis-server`, `redis-cli`, and `supabase` CLI are not installed in the host environment.
- **Implication:** Live Docker Compose daemon startup, live Supabase CLI (`supabase start`), live PostgreSQL RLS execution, and live Redis connectivity remain **blocked by environment capabilities** unless a Docker daemon or PostgreSQL/Redis/Supabase runtime is provisioned. All code, Dockerfiles, migrations, email delivery, translations, security hardening, and Playwright/Pytest/Vitest harnesses that can be fixed and verified in this environment will be repaired and verified directly.

---

## Audit Findings Ledger

| ID      | Phase     | Severity | Summary                                                                                                                                                                                                                                                                                                                           | Status                  |
| ------- | --------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| REM-001 | Phase 0   | Medium   | Accidental `package-lock.json` competing with `pnpm-lock.yaml`                                                                                                                                                                                                                                                                    | Fixed                   |
| REM-002 | Phase 0   | High     | Missing `services/api/.dockerignore`; `UV_SYSTEM_PYTHON=1` conflict & reload dir in `api.Dockerfile`; `web.Dockerfile` dev args                                                                                                                                                                                                   | Fixed (Build Blocked)   |
| REM-003 | Phase 0   | Medium   | `docker-compose.yml` omits Phase 1 JWT/invitation/email env vars                                                                                                                                                                                                                                                                  | Fixed                   |
| REM-004 | Phase 1   | High     | `user_roles`, `caretaker_assignments`, `consent_records`, `invitations`, `audit_logs` lack DB `server_default=now()`; schema drift vs Alembic not asserted by automated test                                                                                                                                                      | Fixed                   |
| REM-005 | Phase 1   | Critical | `supabase/migrations/20261215010000_phase1_rls_policies.sql` overly broad caretaker visibility on `family_memberships`/`consent_records`, missing `ELDER` role check on `elder_profiles` self-binding, missing `FORCE ROW LEVEL SECURITY` / explicit `audit_logs` write revocations, and live PostgreSQL RLS execution unverified | Fixed (Live DB Blocked) |
| REM-006 | Phase 1   | High     | Invitation acceptance (`accept_invitation`) vulnerable to concurrent replay TOCTOU race; last `FULL_GUARDIAN` can self-orphan a loginless elder; self-connection request not blocked                                                                                                                                              | Fixed                   |
| REM-007 | Phase 1   | Medium   | `ElderProfileUpdateRequest` missing future date-of-birth check; `Settings` allows placeholder secrets in `production`; FastAPI `/docs` & `/openapi.json` exposed in `production`                                                                                                                                                  | Fixed                   |
| REM-008 | Phase 1   | Medium   | `EmailDeliveryService` only has dev-preview no-op implementation; no SMTP provider, retry, or local SMTP test harness                                                                                                                                                                                                             | Fixed                   |
| REM-009 | Phase 1   | Medium   | Hindi (`hi`) and Marathi (`mr`) UI translations incomplete (hardcoded English across landing sections, auth forms, validation, onboarding, dashboards, and empty/error states)                                                                                                                                                    | Fixed                   |
| REM-010 | Phase 1   | Medium   | `isSafeRedirectPath` duplicated and omits backslash check; `/auth/callback` fails silently without user-facing login alert                                                                                                                                                                                                        | Fixed                   |
| REM-011 | Phase 1   | Medium   | Playwright E2E covers only 1 minimal flow; missing coverage across public policy pages, auth forms, onboarding, role dashboards, language switching, keyboard focus, and reduced motion                                                                                                                                           | Fixed (GoTrue Blocked)  |
| REM-012 | Phase 0/1 | High     | Live Docker, PostgreSQL, Redis, Supabase GoTrue, and PostgreSQL RLS runtime execution unverified due to absent Docker/DB daemons in host container                                                                                                                                                                                | Blocked (Env)           |

---

## Detailed Findings

### REM-001 — Competing `package-lock.json` at Repository Root

- **Phase:** 0
- **Severity:** Medium
- **Expected behavior:** Only `pnpm-lock.yaml` exists as the authoritative JavaScript workspace lockfile.
- **Actual behavior:** `package-lock.json` exists in `/home/adarsh/Documents/CareOS-Saathi/package-lock.json`.
- **Verification method:** `git status` / `ls -la package-lock.json`.
- **Required fix:** Remove `package-lock.json`, ignore `package-lock.json` in `.gitignore`, and assert single lockfile hygiene in `infrastructure/scripts/check-secrets.sh` or `repo-checks.yml`.
- **Final verification evidence:** Removed root `package-lock.json`, added `package-lock.json` to `.gitignore`, and updated `infrastructure/scripts/check-secrets.sh` to fail if `package-lock.json` returns. Verified `./infrastructure/scripts/check-secrets.sh` exited `0` (`OK: No prohibited secret files or hardcoded secret patterns detected.`).

### REM-002 — Dockerfile & Build Context Defects

- **Phase:** 0
- **Severity:** High
- **Expected behavior:** `services/api` Docker context excludes `.venv` and caches; `api.Dockerfile` uses `.venv` cleanly without conflicting `UV_SYSTEM_PYTHON=1` and scopes `--reload-dir app`; `web.Dockerfile` forwards `--hostname 0.0.0.0` cleanly after `--`.
- **Actual behavior:** `services/api/.dockerignore` does not exist (root `.dockerignore` is outside `./services/api` context); `api.Dockerfile` sets `UV_SYSTEM_PYTHON=1` while creating `.venv` and runs `--reload` across `/app`; `web.Dockerfile` runs `pnpm --filter @careos-saathi/web dev --hostname 0.0.0.0` without `--`.
- **Verification method:** Code inspection of `infrastructure/docker/api.Dockerfile`, `infrastructure/docker/web.Dockerfile`, and `docker-compose.yml`.
- **Required fix:** Add `services/api/.dockerignore`, remove `UV_SYSTEM_PYTHON=1`, add `--reload-dir app` in `api.Dockerfile`, and fix `web.Dockerfile` dev CMD to pass `-- --hostname 0.0.0.0`.
- **Final verification evidence:** Created `services/api/.dockerignore`, removed `ENV UV_SYSTEM_PYTHON=1` and added `--reload-dir app` in `infrastructure/docker/api.Dockerfile`, and updated `infrastructure/docker/web.Dockerfile` dev `CMD`. `docker compose config -q` exited `0`; live `docker compose build` remains `BLOCKED` by absent Docker daemon (`REM-012`).

### REM-003 — `docker-compose.yml` Missing Phase 1 Environment Variables

- **Phase:** 0 (updated for Phase 1)
- **Severity:** Medium
- **Expected behavior:** `docker-compose.yml` forwards all required Phase 1 JWT, invitation, and email configuration environment variables into the `api` container.
- **Actual behavior:** `JWT_VERIFY_ISSUER`, `SUPABASE_JWKS_URL`, `INVITATION_EXPIRY_HOURS`, `INVITATION_RATE_LIMIT_MAX`, `INVITATION_RATE_LIMIT_WINDOW_SECONDS`, and SMTP/email variables are omitted in `docker-compose.yml`.
- **Verification method:** Inspection of `docker-compose.yml` vs `services/api/app/core/config.py`.
- **Required fix:** Add configurable environment mappings (using defaults/env substitution, never hardcoded secrets) to `docker-compose.yml` and validate with `docker compose config -q`.
- **Final verification evidence:** Added Phase 1 JWT, invitation, and SMTP/email environment mappings in `docker-compose.yml` and `.env.example`. Verified `./infrastructure/scripts/validate-env.sh` exited `0` and `docker compose config -q` exited `0`.

### REM-004 — Timestamp `server_default` & Alembic-to-Model Drift Verification

- **Phase:** 1
- **Severity:** High
- **Expected behavior:** All UTC timestamp columns declare PostgreSQL `server_default=now()` in both ORM models and Alembic migration `20261215_0001`, and automated tests confirm zero schema drift between `Base.metadata` and Alembic migrations.
- **Actual behavior:** `user_roles.created_at`, `caretaker_assignments.assigned_at`, `consent_records.granted_at`, `invitations.created_at`, and `audit_logs.created_at` omit `server_default=func.now()` in `identity.py` and `20261215_0001`, and no test compares Alembic migrations against `Base.metadata`.
- **Verification method:** Inspection of `app/models/identity.py` and `20261215_0001_phase1_identity_and_access.py`.
- **Required fix:** Add `server_default=func.now()` / `sa.text("now()")` consistently and add an automated Alembic `upgrade`/`downgrade`/`upgrade` + `compare_metadata` drift test in `services/api/tests/test_migrations.py`.
- **Final verification evidence:** Standardized UTC `server_default=func.now()` / `sa.text("CURRENT_TIMESTAMP")` across `services/api/app/models/identity.py` and `services/api/alembic/versions/20261215_0001_phase1_identity_and_access.py`. Verified via `tests/test_migrations.py::test_alembic_upgrade_downgrade_and_zero_schema_drift` (PASSED) and `uv run alembic upgrade head --sql >/dev/null` (exit `0`).

### REM-005 — RLS Hardening & Live PostgreSQL RLS Execution

- **Phase:** 1
- **Severity:** Critical
- **Expected behavior:** Least-privilege RLS on all 8 tables (`FORCE ROW LEVEL SECURITY` where safe, caretakers restricted from viewing unrelated family memberships/consents, `FAMILY`-only users prevented from setting `elder_profiles.user_id = auth.uid()` via PostgREST, explicit `REVOKE` of client write access on `user_roles` and `audit_logs`), verified against live PostgreSQL with multi-user JWT claims.
- **Actual behavior:** `20261215010000_phase1_rls_policies.sql` allows caretakers to read `family_memberships` and `consent_records`, does not split `ELDER` vs `FAMILY` role check on `elder_profiles` insert `user_id`, does not include `FORCE ROW LEVEL SECURITY` / `REVOKE` on `audit_logs`/`user_roles`, and `test_live_postgres_rls_isolation` was skipped.
- **Verification method:** Inspection of `supabase/migrations/20261215010000_phase1_rls_policies.sql` and `services/api/tests/test_rls.py`.
- **Required fix:** Tighten RLS policies & `REVOKE` statements, expand `tests/test_rls.py` with full 7-identity multi-user isolation assertions (Elder A/B, Family A/B, Caretaker A/B, Unrelated user), and execute against PostgreSQL if available or document exact environment blocker.
- **Final verification evidence:** Updated `supabase/migrations/20261215010000_phase1_rls_policies.sql` (`FORCE ROW LEVEL SECURITY` on all 8 tables, `REVOKE ALL ... FROM anon`, `REVOKE INSERT, UPDATE, DELETE ... FROM authenticated` on `user_roles`/`audit_logs`, role-split `elder_profiles` insert rule, caretaker exclusion from `family_memberships`/`consent_records` `SELECT`) and implemented the 7-identity live suite in `tests/test_rls.py`. `test_rls_migration_covers_all_phase1_tables_and_prevents_role_escalation` PASSED; `test_live_postgres_rls_isolation` SKIPPED (`TEST_RLS_DATABASE_URL` unset due to absent PostgreSQL daemon — `REM-012`).

### REM-006 — Invitation Race Condition, Guardian Orphan Prevention & Self-Request Guard

- **Phase:** 1
- **Severity:** High
- **Expected behavior:** Invitation acceptance is atomic at the SQL update level (`WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()`) so concurrent requests cannot double-accept; revoking the last `FULL_GUARDIAN` on an elder without a login (`user_id IS NULL`) is blocked; users cannot send family connection requests to themselves.
- **Actual behavior:** `accept_invitation` checks `accepted_at` in Python before committing; `revoke_family_membership` allows removing the sole guardian of a loginless elder; `request_family_connection` does not check `target_profile.id == principal.user_id`.
- **Verification method:** Code review of `services/api/app/services/invitation_service.py`.
- **Required fix:** Use atomic conditional `UPDATE` on `invitations`, guard last `FULL_GUARDIAN` revocation when `elder.user_id is None`, block self-connection requests, and add regression tests.
- **Final verification evidence:** Implemented atomic SQL `UPDATE` (`execution_options(synchronize_session=False)` + `session.refresh`), self-request rejection, and sole-guardian protection for loginless elders in `services/api/app/services/invitation_service.py`. Verified by `tests/test_identity_and_authz.py` (5/5 tests PASSED).

### REM-007 — Update DOB Validation & Production Config Hardening

- **Phase:** 1
- **Severity:** Medium
- **Expected behavior:** `ElderProfileUpdateRequest` rejects future `date_of_birth`; `Settings` rejects placeholder secrets in `production`; FastAPI disables `/docs`, `/redoc`, and `/openapi.json` when `app_env == "production"`.
- **Actual behavior:** `ElderProfileUpdateRequest` has no DOB validator; `Settings` accepts `replace-with-*` in `production`; `create_app` always exposes `/docs`, `/redoc`, and `/openapi.json`.
- **Verification method:** Code review of `app/schemas/identity.py`, `app/core/config.py`, and `app/main.py`.
- **Required fix:** Add shared DOB validator, add production secret-placeholder validator in `Settings`, and disable docs endpoints in `production` (with tests).
- **Final verification evidence:** Added shared `_validate_dob_not_future` validator in `app/schemas/identity.py`, `validate_production_constraints` in `app/core/config.py`, and disabled `/docs`, `/redoc`, `/openapi.json` in `production` inside `app/main.py`. Verified via `test_production_rejects_placeholder_secrets_and_disables_openapi_docs` and `test_future_dob_update_rejected_and_last_guardian_protected` (PASSED).

### REM-008 — SMTP / Production Email Provider Abstraction

- **Phase:** 1
- **Severity:** Medium
- **Expected behavior:** Configurable email delivery supporting development preview and real SMTP (`SMTP_HOST`, `SMTP_PORT`, credentials, TLS, from-address, retry, safe error handling, zero raw tokens in production logs), verified against a local test SMTP server.
- **Actual behavior:** Only `DevInvitationDeliveryService` exists with no SMTP transport or configuration.
- **Verification method:** Inspection of `services/api/app/services/email_service.py` and `app/core/config.py`.
- **Required fix:** Implement `SMTPInvitationDeliveryService` + provider factory selected by `Settings.email_provider`, update `.env.example`, and test end-to-end against an in-process async SMTP test server.
- **Final verification evidence:** Implemented `SMTPInvitationDeliveryService`, `DisabledEmailDeliveryService`, `DevInvitationDeliveryService`, and `build_email_delivery_service` in `app/services/email_service.py` + `app/api/deps.py`. Verified via `tests/test_email_service.py` (3/3 PASSED) against an in-process async TCP/SMTP server covering STARTTLS/SMTP delivery, transient retry recovery, and safe 502 error handling.

### REM-009 — Incomplete Hindi (`hi`) and Marathi (`mr`) UI Translations

- **Phase:** 1
- **Severity:** Medium
- **Expected behavior:** All UI navigation, landing sections, authentication forms, validation errors, onboarding steps, dashboards, relationship controls, empty/loading states, and accessibility labels translate cleanly across `en`, `hi`, and `mr`, while legal/consent notices remain in verified English with clear labeling.
- **Actual behavior:** Only header, hero, and dashboard titles exist in `apps/web/src/lib/i18n/dictionaries.ts`; body sections, forms, validation, onboarding, and dashboard panels use hardcoded English.
- **Verification method:** Inspection of `apps/web/src/lib/i18n/dictionaries.ts` and UI components.
- **Required fix:** Expand `TranslationDictionary` to cover all UI surfaces in `en`, `hi`, and `mr`, wire `useLanguage()` across public, auth, onboarding, and dashboard components, keep legal/consent notices in verified English, and test language switching + persistence.
- **Final verification evidence:** Expanded `apps/web/src/lib/i18n/{types.ts,en.ts,hi.ts,mr.ts}` and wired `useLanguage()` across public, auth, onboarding, error/not-found, and dashboard components while keeping legal/consent copy in verified English. Verified via Vitest (`tests/landing-page.test.tsx`, `tests/auth-forms.test.tsx`, `tests/onboarding-and-dashboards.test.tsx`, `tests/app-shell.test.tsx`, `tests/not-found.test.tsx` — 18/18 PASSED) and Playwright E2E language-switching & persistence assertions.

### REM-010 — Redirect Sanitization & Auth Callback Error Handling

- **Phase:** 1
- **Severity:** Medium
- **Expected behavior:** Single shared `isSafeRedirectPath` helper rejects external URLs, protocol-relative URLs (`//`), backslashes (`/\`), and non-path strings; `/auth/callback` forwards a clear error query flag on expired/invalid verification links so `/login` renders an accessible alert.
- **Actual behavior:** `login-form.tsx` duplicates `safeNextPath` without backslash rejection, and `/auth/callback` redirects silently to `/login` on failure.
- **Verification method:** Inspection of `src/lib/supabase/middleware.ts`, `src/components/auth/login-form.tsx`, and `src/app/auth/callback/route.ts`.
- **Required fix:** Export shared `isSafeRedirectPath` from `src/lib/navigation.ts`, handle `?error=` in `/auth/callback` and `LoginForm`, and add unit tests for open-redirect vectors (`//evil.com`, `/\evil.com`, `https://evil.com`).
- **Final verification evidence:** Unified `isSafeRedirectPath` in `src/lib/navigation.ts`, updated `middleware.ts`, `callback/route.ts`, and `login-form.tsx`, and verified open-redirect rejection and callback error alert rendering in Vitest (`tests/auth-forms.test.tsx`) and Playwright (`tests/e2e/smoke.spec.ts` — 3/3 PASSED).

### REM-011 — Expanded Playwright E2E & Accessibility Coverage

- **Phase:** 1
- **Severity:** Medium
- **Expected behavior:** Playwright exercises public routes (`/`, `/privacy`, `/terms`, `/accessibility`), auth routes (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`), protected route redirects, onboarding, Elder/Family/Caretaker dashboards, language switching, keyboard focus, reduced motion, zero console errors, and desktop/mobile overflow.
- **Actual behavior:** `apps/web/tests/e2e/smoke.spec.ts` contains only 1 short smoke test.
- **Verification method:** Inspection of `apps/web/tests/e2e/smoke.spec.ts`.
- **Required fix:** Expand Playwright E2E tests using real FastAPI backend + real browser interactions (explicitly marking Supabase GoTrue auth flows where live GoTrue is blocked vs local API/session harness).
- **Final verification evidence:** Expanded `apps/web/tests/e2e/smoke.spec.ts` to cover all public routes, policy routes, auth routes, `/auth/callback` open-redirect/error alerts, all 5 protected route redirects, `en`/`hi`/`mr` persistence, mobile viewport overflow, keyboard skip-link focus, and `prefers-reduced-motion`; 3/3 Chromium tests PASSED against `next start`. Live authenticated GoTrue browser flows remain `BLOCKED` due to unavailable Supabase runtime (`REM-012`).

### REM-012 — Unavailable Container/Database Daemons in Current Execution Host

- **Phase:** 0 & 1
- **Severity:** High (Environmental Blocker)
- **Expected behavior:** Docker Compose builds/runs `redis`, `api`, `web`; local `supabase start` runs PostgreSQL + GoTrue + Studio; live Alembic migrations, Redis read/write/delete, `/health/ready`, real GoTrue signup/login/refresh, and PostgreSQL RLS tests execute live.
- **Actual behavior:** No Docker daemon socket, no systemd PID 1, and no `psql`/`redis-server`/`supabase` binaries are available in this environment.
- **Verification method:** `docker info`, `systemctl status docker`, `which psql redis-server supabase`, `ls -la /var/run/docker.sock`.
- **Required fix:** Preserve reproducible configs and comprehensive live test suites (`test_rls.py`, `test_migrations.py`), execute everything verifiable without a container daemon, and report blocked live-daemon checks transparently as `BLOCKED`.
- **Final verification evidence:** Documented in `docs/PHASE_0_1_REMEDIATION_REPORT.md`; live container builds, Redis ping/read/write, Supabase GoTrue flows, and live PostgreSQL RLS execution remain `BLOCKED` in this container host.
