# CareOS Saathi — Hybrid Infrastructure Migration Report (Phase 0–2)

**Date:** 2026-12-17  
**Branch / Base Commit:** `main` (`c2c7e9c` + uncommitted Phase 2 & Hybrid Migration changes)  
**Production Readiness:** **NOT READY FOR PRODUCTION OR REAL PATIENT DATA** (live hosted Supabase Cloud DB/Auth/Storage/RLS and native Valkey execution remain `BLOCKED` until host Valkey is installed and dedicated Supabase Cloud `.env` credentials are provisioned).

---

## 1. Files Changed (Hybrid Migration Scope)

- **Added:**
  - [docs/HYBRID_MIGRATION_PLAN.md](HYBRID_MIGRATION_PLAN.md)
  - [docs/HYBRID_INFRASTRUCTURE_GUIDE.md](HYBRID_INFRASTRUCTURE_GUIDE.md)
  - [docs/HYBRID_MIGRATION_REPORT.md](HYBRID_MIGRATION_REPORT.md)
  - [supabase/migrations/20261217030000_storage_private_buckets.sql](../supabase/migrations/20261217030000_storage_private_buckets.sql)
  - [infrastructure/scripts/db-verify.py](../infrastructure/scripts/db-verify.py)
  - [services/api/tests/test_database_hybrid.py](../services/api/tests/test_database_hybrid.py)
  - [services/api/tests/test_valkey_integration.py](../services/api/tests/test_valkey_integration.py)
- **Modified:**
  - [services/api/app/core/config.py](../services/api/app/core/config.py), [services/api/app/core/database.py](../services/api/app/core/database.py), [services/api/alembic/env.py](../services/api/alembic/env.py), [services/api/tests/test_rls.py](../services/api/tests/test_rls.py)
  - [Makefile](../Makefile), [.env.example](../.env.example), [infrastructure/scripts/validate-env.sh](../infrastructure/scripts/validate-env.sh)
  - [README.md](../README.md), [docs/ARCHITECTURE.md](ARCHITECTURE.md), [docs/DATABASE.md](DATABASE.md), [docs/DEVELOPMENT.md](DEVELOPMENT.md), [docs/SECURITY.md](SECURITY.md), [docs/API.md](API.md)

_(All Phase 0, Phase 1, and Phase 2 application files and tests were preserved without feature changes or Phase 3 work.)_

---

## 2. Architecture Changes

- **Primary Local Dev Workflow:** Migrated default development commands from Docker-centric orchestration to native local Next.js (`make dev-web`), native local FastAPI (`make dev-api`), combined native runner (`make dev`), native local Valkey (`redis://127.0.0.1:6379/0`), and hosted Supabase Cloud (PostgreSQL, Auth, RLS, Storage).
- **Optional Container Infrastructure:** Kept `docker-compose.yml`, `infrastructure/docker/api.Dockerfile`, and `infrastructure/docker/web.Dockerfile` intact as optional deployment/CI artifacts.
- **Database Engine & Pooler Hardening:** Added automatic remote `ssl="require"` for non-loopback PostgreSQL hosts, query-param normalization (`?sslmode=require` / `?pgbouncer=true` mapped safely for `asyncpg`), `statement_cache_size=0`, `timeout=10`, `command_timeout=30`, `pool_recycle=1800`, `hide_input_in_errors=True` in Pydantic `Settings`, and transaction-pooler (`:6543`) rejection in `alembic/env.py`.

---

## 3. Migration Ownership & Preserved Historical Migrations

- **Alembic (`services/api/alembic/versions/`):** Owns all 16 application tables (`20261215_0001` Phase 1 identity/access + `20261216_0002` Phase 2 elderly care).
- **Supabase SQL (`supabase/migrations/`):** Owns `pgcrypto` (`20261215000000_phase0_foundation.sql`), Phase 1 RLS (`20261215010000_phase1_rls_policies.sql`), Phase 2 RLS (`20261216020000_phase2_care_rls_policies.sql`), and private Storage (`20261217030000_storage_private_buckets.sql`).
- **Historical Migrations:** Zero historical Alembic or Supabase SQL migrations were renamed, removed, reordered, or edited.

---

## 4. Environment Changes

- Updated [.env.example](../.env.example) for hosted Supabase Cloud (`DATABASE_URL` direct & session pooler formats + URL-encoding note, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWKS_URL`, `JWT_ALGORITHM=ES256`, `DB_STATEMENT_CACHE_SIZE=0`, `APP_BASE_URL`, `REDIS_URL=redis://127.0.0.1:6379/0`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and test-only `TEST_RLS_DATABASE_URL`).
- Updated [infrastructure/scripts/validate-env.sh](../infrastructure/scripts/validate-env.sh) to enforce separation of required, optional, and test-only variables and reject any secret keys with `NEXT_PUBLIC_*` prefixes.

---

## 5. Component Verification Status

| Domain                               | Verification Summary                                                                                                                                                                                                                                      | Status                                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| **Native Next.js & FastAPI Startup** | Native `uvicorn` (`/health` HTTP `200`, `/health/ready` HTTP `503` when DB/Valkey offline) + native `next start` serving 23 routes & Playwright E2E without Docker                                                                                        | **PASS**                                                        |
| **Authentication & JWT**             | SSR cookie architecture, safe redirect/callback checks, HS256 & RS256 JWKS signature/aud/iss/exp tests (`test_jwt.py`)                                                                                                                                    | **PASS** (Unit/SSR) / **BLOCKED** (Live Hosted GoTrue)          |
| **Database & Migrations**            | `test_migrations.py` zero-drift upgrade/downgrade/upgrade, offline PostgreSQL DDL (`20261215_0001 -> 20261216_0002`), remote TLS/pooler/special-password tests (`test_database_hybrid.py`), `make db-check` safe failure probe (`ConnectionRefusedError`) | **PASS** (Harness/Config) / **BLOCKED** (Live Hosted DB)        |
| **Row Level Security (RLS)**         | Static `FORCE ROW LEVEL SECURITY` + `REVOKE` + `SET search_path` checks across Phase 1 & Phase 2 tables + `rolbypassrls = false` guard in `test_rls.py`                                                                                                   | **PASS** (Static) / **BLOCKED** (Live Hosted Postgres)          |
| **Supabase Storage**                 | Private `elder-documents` bucket (`public = false`, `10MiB`, PDF/JPEG/PNG/WEBP) + relationship-checked `storage.objects` SQL migration & static/live test definitions                                                                                     | **PASS** (Migration/Static) / **BLOCKED** (Live Hosted Storage) |
| **Native Valkey**                    | Unit resilience & lock/fallback tests (`test_valkey_integration.py`) pass; native `valkey-server`/`valkey-cli` not installed on CachyOS host                                                                                                              | **PASS** (Fallback/Unit) / **BLOCKED** (Live Native Valkey)     |

---

## 6. Test Execution Summary

- **Tests Passed:**
  - `cd services/api && uv run pytest -v`: **44 passed, 3 skipped** (`0` failed) — covers API v1, Phase 1 identity/authz, Phase 2 care API, reminder idempotency & DST/missed detection, HS256/RS256 JWKS, email SMTP/retries, zero-drift Alembic migrations, hybrid DB URL/TLS/pooler tests, Valkey fallback/lock unit tests, and static Phase 1/2/Storage RLS tests.
  - `pnpm --filter @careos-saathi/web test`: **7 files, 22 passed** (`0` failed).
  - `pnpm --filter @careos-saathi/web build`: `23` App Router routes compiled cleanly (`exit 0`).
  - Playwright E2E vs native `next start`: **3 passed** (`0` console errors, including `/medications` & `/my-care` redirects, i18n, mobile overflow, skip-link focus, reduced motion).
  - `pnpm format:check`, `@careos-saathi/shared-types typecheck`, `@careos-saathi/web typecheck`, `@careos-saathi/web lint`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run ruff check ../../infrastructure/scripts/db-verify.py`, `./infrastructure/scripts/validate-env.sh`, `./infrastructure/scripts/check-secrets.sh`, `docker compose config -q`, and client bundle secret scan (`0` matches): all **PASS** (`exit 0`).
- **Tests Failed:** **0**
- **Tests Blocked (`SKIPPED` / External Dependencies Absent):**
  1. `tests/test_database_hybrid.py::test_live_hosted_postgres_schema_constraints_and_storage` — **BLOCKED** (`TEST_RLS_DATABASE_URL` unset; no hosted Supabase `.env` project configured yet).
  2. `tests/test_rls.py::test_live_postgres_rls_isolation` — **BLOCKED** (`TEST_RLS_DATABASE_URL` unset; live hosted PostgreSQL RLS + Storage RLS unexecuted).
  3. `tests/test_valkey_integration.py::test_live_native_valkey_operations_and_lock` — **BLOCKED** (native `valkey` not installed/running at `127.0.0.1:6379`).
  4. Live Supabase Cloud GoTrue auth (`signup`/`confirm`/`login`/`refresh`/`logout`/`reset`/live JWKS) & authenticated Playwright role workflows — **BLOCKED** (no hosted Supabase `.env` configured).

---

## 7. Security Risks & Mitigations

1. **Direct `postgres` DB Connection Bypasses RLS:** FastAPI connects via `DATABASE_URL` as Supabase `postgres` (`BYPASSRLS`). **Mitigation:** `authorization_service.py` enforces active relationships & permissions independently on every request, while `test_live_postgres_rls_isolation` verifies `SET LOCAL ROLE authenticated` (`rolbypassrls = false`) directly.
2. **Unverified Live Supabase Cloud RLS & Storage:** Until `make db-upgrade`, `make supabase-db-push`, and `TEST_RLS_DATABASE_URL=... pytest tests/test_rls.py tests/test_database_hybrid.py` execute against the provisioned Supabase Cloud dev project, live RLS and Storage access control remain unverified at runtime.

---

## 8. Git Status & Commit Hash

- **Base Commit (`HEAD`):** `c2c7e9c` (`chore: initialize CareOS Saathi Phase 0 and Phase 1 foundation`)
- **Working Tree:** Modified & new Phase 2 and Hybrid Infrastructure files on branch `main`; zero committed secrets, `.env` absent, single JS lockfile (`pnpm-lock.yaml`).
