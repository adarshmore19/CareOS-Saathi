# CareOS Saathi — Hybrid Infrastructure Migration Plan (Phase 0–2)

**Date:** 2026-12-17  
**Branch:** `main` (base commit `c2c7e9c` + Phase 2 care-management working tree)  
**Target Stack:** Native Next.js 15 + Native FastAPI + Native Local Valkey (`redis://127.0.0.1:6379/0`) + Hosted Supabase Cloud (PostgreSQL, Auth, RLS, Storage), retaining Docker Compose/Dockerfiles strictly as optional future deployment infrastructure.

---

## 1. Existing Configuration & Environment Baseline

- **Git State:** `main` at `c2c7e9c` with Phase 2 implementation (`models/care.py`, `20261216_0002`, `20261216020000_phase2_care_rls_policies.sql`, `/medications`, `/my-care`, dashboards, tests, docs). All existing Phase 0–2 work and historical migrations will be preserved without rewriting history.
- **Environment State:**
  - `.env` does not exist yet (`.env.example` documents placeholders cleanly).
  - No dedicated hosted Supabase Cloud project URL, anon key, service-role key, or PostgreSQL `DATABASE_URL` is configured yet in the workspace.
  - Native host binaries `valkey-server`, `valkey-cli`, `redis-cli`, `supabase`, and `psql` are not installed on `PATH`, and no `valkey` systemd unit exists (`0 unit files listed`). Agent instructions forbid installing system packages automatically.
- **Database Engine (`services/api/app/core/database.py` & `alembic/env.py`):**
  - Uses `sqlalchemy.ext.asyncio` + `asyncpg` (`pool_size=5`, `max_overflow=10`, `pool_pre_ping=True`), currently without remote TLS (`ssl`) negotiation, `command_timeout`, pool-recycle defaults, URL-encoded password validation guidance, or transaction-pooler (`:6543`) safety guards.
- **Supabase SQL & Storage (`supabase/`):**
  - `supabase/config.toml` sets `[storage] enabled = true, file_size_limit = "10MiB"`.
  - Existing migrations: `20261215000000_phase0_foundation.sql`, `20261215010000_phase1_rls_policies.sql`, `20261216020000_phase2_care_rls_policies.sql`.
  - **Gap identified:** Private storage bucket `elder-documents` and `storage.objects` relationship-aware RLS policies are not yet codified as a Supabase SQL migration.

---

## 2. Migration Ownership & Dependency Graph

1. **Alembic (`services/api/alembic/versions/`)** — Owns `public` application tables, FKs, check constraints, unique constraints, and indexes:
   - `20261215_0001` (Phase 1 identity/access, 8 tables) → `20261216_0002` (Phase 2 elderly care, 8 tables).
2. **Supabase CLI Migrations (`supabase/migrations/`)** — Owns extensions, Storage buckets/policies, and RLS:
   - `20261215000000_phase0_foundation.sql` (`pgcrypto`)
   - _(After Alembic `20261215_0001`)_ `20261215010000_phase1_rls_policies.sql` (Phase 1 predicates + RLS + `FORCE ROW LEVEL SECURITY` + `REVOKE`)
   - _(After Alembic `20261216_0002`)_ `20261216020000_phase2_care_rls_policies.sql` (Phase 2 predicates + RLS)
   - _(After Phase 1 RLS helpers)_ `20261217030000_storage_private_buckets.sql` (private `elder-documents` bucket + MIME/10MiB limits + `storage.objects` RLS policies).

**Execution Ordering Rule:** Because `20261215010000` and `20261216020000` attach RLS policies to tables created by Alembic (`20261215_0001`, `20261216_0002`), Alembic `upgrade head` MUST run before applying Phase 1/2 RLS and Storage migrations on an empty hosted database. Never run `supabase db reset` on hosted Supabase Cloud.

---

## 3. Identified Risks & Controls

| Risk                                                                                                                 | Mitigation                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FastAPI direct `postgres` connection holds `BYPASSRLS` on Supabase, silently masking RLS bugs if untested            | Keep backend relationship authorization in `authorization_service.py` as primary defense; add explicit assertion in `tests/test_rls.py` verifying `SET LOCAL ROLE authenticated` has `rolbypassrls = false`.                        |
| Hosted Supabase direct host (`db.<ref>.supabase.co:5432`) uses IPv6 by default while some local ISPs only route IPv4 | Document both Direct (`db.<ref>.supabase.co:5432`) and IPv4 Session Pooler (`aws-0-<region>.pooler.supabase.com:5432`), forbid Transaction Pooler (`:6543`) for Alembic, and configure `asyncpg` TLS + safe `statement_cache_size`. |
| Special characters (`@`, `:`, `/`, `#`, `%`) in Supabase DB password break URL parsing                               | Document `urllib.parse.quote_plus` encoding and validate URL parsing cleanly without ever logging credentials or DB URLs.                                                                                                           |
| Client-side `storage.objects` left unconfigured or public                                                            | Add private `elder-documents` bucket (`public = false`, `10MiB`, PDF/JPEG/PNG/WEBP allowlist) + relationship-checked `storage.objects` policies.                                                                                    |
| Missing Valkey or hosted Supabase credentials in current environment                                                 | Gracefully keep Valkey fallback for non-health operations, add live-env-gated integration tests (`test_valkey_integration.py`, `test_rls.py`), and mark unexecuted external runtime checks honestly as `BLOCKED`.                   |

---

## 4. Exact Proposed Changes

1. **Database Connection Hardening (`services/api/app/core/config.py`, `database.py`, `alembic/env.py`):** Add `db_command_timeout`, `db_pool_recycle`, `db_statement_cache_size`, remote TLS auto-handling (`ssl="require"` for non-loopback PostgreSQL hosts via `make_url` without printing passwords), and transaction-pooler port (`:6543`) guard for Alembic migrations.
2. **Private Supabase Storage Migration (`supabase/migrations/20261217030000_storage_private_buckets.sql`):** Define private `elder-documents` bucket (`public = false`, `10485760` bytes, `application/pdf`, `image/jpeg`, `image/png`, `image/webp`) and relationship-aware `storage.objects` RLS policies (upload/read/delete checks).
3. **Environment & Scripts (`.env.example`, `infrastructure/scripts/validate-env.sh`, `infrastructure/scripts/db-verify.py`):** Document hybrid Supabase Cloud + Valkey variables (including `SUPABASE_JWKS_URL`, `TEST_RLS_DATABASE_URL`, `APP_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), distinguish required/optional/test-only vars in `validate-env.sh`, and add a safe non-destructive DB/Alembic verification helper (`db-verify.py`) that never prints credentials.
4. **Native Makefile (`Makefile`):** Support `setup`, `dev` (native `uvicorn` + `next dev` without Docker), `dev-api`, `dev-web`, `test`, `test-api`, `test-web`, `lint`, `build`, `format-check`, `db-check`, `db-upgrade`, `db-current`, `supabase-link`, `supabase-db-push`, `validate-env`, `check-secrets`, keeping `docker-*` targets optional.
5. **Integration Tests (`services/api/tests/`):**
   - `test_database_hybrid.py`: Tests remote SSL `connect_args`, password special-character handling, PgBouncer `statement_cache_size`, transaction-pooler guard, and live hosted DB inspection when `TEST_LIVE_DATABASE_URL` / `DATABASE_URL` (live) is explicitly targeted.
   - `test_valkey_integration.py`: Unit tests + live Valkey `PING`/`SET`/`GET`/`DEL`/TTL/lock/reminder-sync verification when `TEST_VALKEY_URL` or live `127.0.0.1:6379` is available (explicitly `SKIPPED`/`BLOCKED` otherwise).
   - `test_rls.py`: Add Storage bucket/policy static checks + `rolbypassrls = false` assertion in live RLS checks + private `storage.objects` access tests.
6. **Documentation (`README.md`, `docs/*.md`, `docs/HYBRID_INFRASTRUCTURE_GUIDE.md`, `docs/HYBRID_MIGRATION_REPORT.md`):** Complete CachyOS + Supabase Cloud + Valkey setup, backup/rollback, live test procedures, and honest verification report.
