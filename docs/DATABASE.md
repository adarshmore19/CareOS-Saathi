# Database & Migration Strategy

## Overview

CareOS Saathi uses hosted **Supabase Cloud PostgreSQL** (via Direct IPv6 port `5432` or IPv4-compatible Session Pooler port `5432`; Transaction Pooler `:6543` is rejected for Alembic DDL).

| Tool             | Location                | Owns                                                                                                    | Must Never Touch                                                                |
| ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Alembic**      | `services/api/alembic/` | Application domain tables, foreign keys, check constraints, unique constraints, and indexes in `public` | Supabase internal schemas (`auth`, `storage`, `realtime`, `supabase_functions`) |
| **Supabase CLI** | `supabase/migrations/`  | PostgreSQL extensions (`pgcrypto`), private Storage buckets (`elder-documents`), and RLS policies       | Application domain table DDL managed by Alembic                                 |

## Hosted Migration Execution Order (Non-Destructive)

Because Phase 1 & Phase 2 RLS policies attach to tables owned by Alembic (`20261215_0001`, `20261216_0002`), apply them in this order against a dedicated empty development Supabase project (never run `supabase db reset` on hosted projects):

1. Enable extensions (`supabase/migrations/20261215000000_phase0_foundation.sql` or hosted extension setup).
2. Run backend Alembic schema migrations using Direct or Session Pooler (port `5432`): `make db-upgrade`.
3. Push/apply `supabase/migrations/` in timestamp order (`20261215010000_phase1_rls_policies.sql`, `20261216020000_phase2_care_rls_policies.sql`, `20261217030000_storage_private_buckets.sql`) via `make supabase-db-push` (or SQL editor).
4. Verify tables, Alembic revision, `FORCE ROW LEVEL SECURITY`, and private `elder-documents` bucket via `make db-check` and `TEST_RLS_DATABASE_URL=... uv run pytest tests/test_rls.py tests/test_database_hybrid.py -v`.

## Phase 1 Schema (`20261215_0001_phase1_identity_and_access.py`)

All tables use `UUID` primary keys and UTC `TIMESTAMPTZ` timestamps with `CURRENT_TIMESTAMP` server defaults:

1. **`profiles`** — Registered users keyed by Supabase Auth `id`, unique `email`, `preferred_language IN ('en', 'hi', 'mr')`, `onboarding_completed`.
2. **`elder_profiles`** — Elder care profiles with optional unique `user_id` (when elder has a login) and `created_by_user_id`.
3. **`user_roles`** — Role grants (`ELDER`, `FAMILY`, `CARETAKER`) with unique `(user_id, role)` and check constraint disallowing self-assigned admin roles.
4. **`family_memberships`** — Links `family_user_id` to `elder_id` with `relationship`, `permission_level IN ('VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN')`, and `status IN ('PENDING', 'ACTIVE', 'REVOKED')`.
5. **`caretaker_assignments`** — Links `caretaker_user_id` to `elder_id` with `permission_level IN ('VIEW_ONLY', 'CARE_ASSISTANT')`, `status IN ('ACTIVE', 'REVOKED')`, `assigned_at`, and `revoked_at`.
6. **`consent_records`** — Auditable `GRANTED` / `REVOKED` consent events per elder and `consent_type`.
7. **`invitations`** — Expiring single-use invitations storing unique SHA-256 `token_hash` (never raw tokens), `intended_role IN ('FAMILY', 'CARETAKER')`, `accepted_at`, and `revoked_at`.
8. **`audit_logs`** — Security & relationship audit trail storing `actor_user_id`, `action`, `resource_type`, `resource_id`, and non-sensitive `metadata` JSONB.

## Phase 2 Schema (`20261216_0002_phase2_elderly_care.py`)

9. **`medications`** — Elder-scoped medications entered by authorized users (`ACTIVE`, `PAUSED`, `COMPLETED`, `DISCONTINUED`).
10. **`medication_schedules`** — Typed JSON recurrence (`DAILY`, `MULTIPLE_DAILY`, `WEEKDAYS`, `CUSTOM`) with IANA `timezone` and `is_active`.
11. **`medication_logs`** — Dose adherence logs (`TAKEN`, `SKIPPED`, `MISSED`) with unique `(schedule_id, scheduled_for)` occurrence constraint and nullable `recorded_by_user_id` distinguishing user-skipped vs system-detected missed recordings.
12. **`appointments`** — Doctor/clinic visits (`SCHEDULED`, `COMPLETED`, `CANCELLED`, `RESCHEDULED`) with `timezone`.
13. **`health_followups`** — User-defined administrative follow-up items (`PENDING`, `COMPLETED`, `CANCELLED`) optionally linked to an appointment.
14. **`care_tasks`** — Assignable care tasks (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`) with priority (`LOW`, `NORMAL`, `HIGH`) and assignee tracking.
15. **`reminders`** — Idempotent scheduled alerts (`idempotency_key` unique) with bounded retry tracking (`attempts`, `next_retry_at`).
16. **`notifications`** — Neutral recipient-scoped notifications with composite unread/elder indexes (`(recipient_user_id, read_at, created_at)`, `(elder_id, created_at)`).

## Testing Strategy

- SQLAlchemy models use `Uuid` and `JSON().with_variant(JSONB(), "postgresql")` so `services/api/tests/test_identity_and_authz.py` verifies real foreign keys, check constraints, and transactions on `sqlite+aiosqlite` in CI, while `services/api/tests/test_migrations.py` verifies Alembic `upgrade -> compare_metadata (zero drift) -> downgrade -> upgrade` and `alembic upgrade head --sql` validates PostgreSQL DDL generation.
- `services/api/tests/test_rls.py` validates RLS policy SQL coverage statically (`FORCE ROW LEVEL SECURITY`, `REVOKE`, `SET search_path`) and executes a 7-identity multi-user isolation suite whenever `TEST_RLS_DATABASE_URL` is configured.
