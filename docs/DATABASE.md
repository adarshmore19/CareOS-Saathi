# Database & Migration Strategy

## Overview

CareOS Saathi uses **PostgreSQL** provided by **Supabase** (local port `54322`).

| Tool             | Location                | Owns                                                                                                    | Must Never Touch                                                                |
| ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Alembic**      | `services/api/alembic/` | Application domain tables, foreign keys, check constraints, unique constraints, and indexes in `public` | Supabase internal schemas (`auth`, `storage`, `realtime`, `supabase_functions`) |
| **Supabase CLI** | `supabase/migrations/`  | PostgreSQL extensions (`pgcrypto`), Storage buckets, Auth hooks, and RLS helper functions/policies      | Application domain table DDL managed by Alembic                                 |

## Migration Execution Order

Because Alembic owns `public` table creation and `supabase/migrations/20261215010000_phase1_rls_policies.sql` attaches Row Level Security policies to those tables:

1. Start local Supabase (`make supabase-start`) so `auth.users`, `supabase/migrations/20261215000000_phase0_foundation.sql` (`pgcrypto`), and local PostgreSQL (`54322`) exist.
2. Run backend schema migrations: `cd services/api && uv run alembic upgrade head`.
3. Apply `supabase/migrations/20261215010000_phase1_rls_policies.sql` to PostgreSQL (`FORCE ROW LEVEL SECURITY`, `REVOKE`, `SECURITY DEFINER` predicates, and policies).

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

## Testing Strategy

- SQLAlchemy models use `Uuid` and `JSON().with_variant(JSONB(), "postgresql")` so `services/api/tests/test_identity_and_authz.py` verifies real foreign keys, check constraints, and transactions on `sqlite+aiosqlite` in CI, while `services/api/tests/test_migrations.py` verifies Alembic `upgrade -> compare_metadata (zero drift) -> downgrade -> upgrade` and `alembic upgrade head --sql` validates PostgreSQL DDL generation.
- `services/api/tests/test_rls.py` validates RLS policy SQL coverage statically (`FORCE ROW LEVEL SECURITY`, `REVOKE`, `SET search_path`) and executes a 7-identity multi-user isolation suite whenever `TEST_RLS_DATABASE_URL` is configured.
