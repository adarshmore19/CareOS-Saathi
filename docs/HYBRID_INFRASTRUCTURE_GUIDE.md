# CareOS Saathi — Hybrid Infrastructure Guide (CachyOS + Supabase Cloud + Valkey)

> **Scope:** Phase 0–2 hybrid development and integration setup. Do not deploy with real patient data until live Supabase Auth, live PostgreSQL RLS, and Storage integration gates pass.

---

## 1. New Architecture

- **Frontend (Native Local):** Next.js 15 App Router + TypeScript + `@supabase/ssr` on `http://localhost:3000`.
- **Backend API (Native Local):** FastAPI + Python 3.12 + SQLAlchemy 2.x (`asyncpg`) + Alembic on `http://127.0.0.1:8000`.
- **Valkey (Native Local):** Redis-compatible service on `redis://127.0.0.1:6379/0` used for rate limiting, readiness checks, and best-effort reminder sync mutex locks (with in-process fallback when offline).
- **Supabase Cloud (Hosted Development Project):**
  - Managed PostgreSQL (`db.<ref>.supabase.co:5432` or IPv4 Session Pooler `aws-0-<region>.pooler.supabase.com:5432`).
  - Supabase Auth (GoTrue, `ES256`/`RS256` JWKS or `HS256`).
  - PostgreSQL Row Level Security (`FORCE ROW LEVEL SECURITY` across all 16 application tables).
  - Private Supabase Storage (`elder-documents` bucket + `storage.objects` policies).
- **Docker:** Kept strictly optional for future containerized builds and deployments (`docker-compose.yml`, `infrastructure/docker/`).

---

## 2. Infrastructure Ownership

| Layer                                                          | Owner              | Path                                                                |
| -------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------- |
| Domain tables, constraints, indexes (`public`)                 | **Alembic**        | `services/api/alembic/versions/` (`20261215_0001`, `20261216_0002`) |
| Extensions, Phase 1/2 RLS policies, Storage buckets & policies | **Supabase SQL**   | `supabase/migrations/` (`20261215000000`–`20261217030000`)          |
| Native app orchestration                                       | **Makefile**       | `Makefile` (`make dev`, `make db-upgrade`, `make db-check`)         |
| Optional containers                                            | **Docker Compose** | `docker-compose.yml`                                                |

Never duplicate domain tables across Alembic and Supabase migrations, never alter historical migrations, and never run `supabase db reset` on a hosted Supabase project.

---

## 3. Supabase Cloud Project Setup

1. Create a **dedicated empty development Supabase project** in Supabase Cloud (never use a production project).
2. In **Project Settings → API**, record:
   - Project URL (`https://<project-ref>.supabase.co`)
   - Anon / Publishable Key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_ANON_KEY`)
   - Service Role Key (`SUPABASE_SERVICE_ROLE_KEY` — backend only, NEVER `NEXT_PUBLIC_*`)
   - Legacy JWT Secret (only if `JWT_ALGORITHM=HS256`) and JWKS URI (`https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` for `ES256`/`RS256`).
3. In **Authentication → URL Configuration**, set:
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/auth/callback`, `http://127.0.0.1:3000/auth/callback`.

---

## 4. Database Connection Configuration

- **Direct IPv6 Connection (preferred when ISP/host supports IPv6):**
  `postgresql+asyncpg://postgres:<URL_ENCODED_PASSWORD>@db.<project-ref>.supabase.co:5432/postgres`
- **IPv4 Session Pooler Connection (if network lacks IPv6):**
  `postgresql+asyncpg://postgres.<project-ref>:<URL_ENCODED_PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres`
- **Important Rules:**
  - **Do NOT use Transaction Pooler (`:6543`) for Alembic migrations.** `alembic/env.py` explicitly rejects port `6543` / `pgbouncer=true`.
  - Keep `DB_STATEMENT_CACHE_SIZE=0` for PgBouncer compatibility; `create_db_engine` configures `ssl="require"` automatically for non-loopback hosts plus `timeout=10`, `command_timeout=30`, and `pool_recycle=1800`.
  - Percent-encode special password characters (`@`, `:`, `/`, `#`, `%`) cleanly (e.g. `python3 -c 'import urllib.parse, getpass; print(urllib.parse.quote_plus(getpass.getpass()))'`). Never print or log `DATABASE_URL`.

---

## 5. Environment Variables

Copy `.env.example` to `.env` (`.env` is gitignored):

- **Public Frontend (`NEXT_PUBLIC_*`):** `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- **Backend Secrets:** `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`, `SMTP_PASSWORD`.
- **Hybrid Auth & Care:** `SUPABASE_URL`, `SUPABASE_JWKS_URL`, `JWT_ALGORITHM=ES256` (or `HS256`), `JWT_AUDIENCE=authenticated`, `JWT_VERIFY_ISSUER=true`, `APP_ENV`, `APP_BASE_URL=http://localhost:3000`, `REDIS_URL=redis://127.0.0.1:6379/0`.
- **Test-Only:** `TEST_RLS_DATABASE_URL` (dedicated development DB for `pytest tests/test_rls.py tests/test_database_hybrid.py`), `TEST_VALKEY_URL`.

Validate `.env.example` safety anytime: `./infrastructure/scripts/validate-env.sh` and `./infrastructure/scripts/check-secrets.sh`.

---

## 6. Alembic Migration Procedure

Before migrating an existing database with data, take a backup first (Supabase Dashboard Backups or `pg_dump --schema=public`).

```bash
# 1. Confirm target revision & pooler safety
make db-current

# 2. Apply Phase 1 & Phase 2 tables cleanly in public schema
make db-upgrade
```

Expected head revision: `20261216_0002`.

---

## 7. Supabase SQL Migration Procedure

Apply `supabase/migrations/` **after** `make db-upgrade` creates the Phase 1 & Phase 2 tables:

```bash
# Link CLI to dedicated dev project (requires Supabase CLI / login)
make supabase-link SUPABASE_PROJECT_REF=<project-ref>

# Push SQL migrations in timestamp order (non-destructive)
make supabase-db-push
```

Order applied: `20261215000000_phase0_foundation.sql` → `20261215010000_phase1_rls_policies.sql` → `20261216020000_phase2_care_rls_policies.sql` → `20261217030000_storage_private_buckets.sql`.

Confirm state cleanly without exposing secrets:

```bash
make db-check
```

---

## 8. RLS Verification

FastAPI's direct PostgreSQL role (`postgres` on Supabase) holds `BYPASSRLS`, so backend JWT validation alone does **not** enforce PostgreSQL RLS during direct queries. Backend authorization (`authorization_service.py`) protects every API route, while database RLS must be verified using `SET LOCAL ROLE authenticated` (`rolbypassrls = false`):

```bash
cd services/api
TEST_RLS_DATABASE_URL="postgresql+asyncpg://postgres:<ENCODED_PW>@<HOST>:5432/postgres" \
  uv run pytest tests/test_rls.py tests/test_database_hybrid.py -v
```

---

## 9. Native Valkey Setup (CachyOS / Arch Linux)

Install and enable native Valkey locally (run manually; do not assume already installed):

```bash
sudo pacman -S --needed valkey
sudo systemctl enable --now valkey
valkey-cli -u redis://127.0.0.1:6379/0 PING
```

Verify basic cache and lock operations manually:

```bash
valkey-cli SET careos:smoke ok EX 30
valkey-cli GET careos:smoke
valkey-cli DEL careos:smoke
```

If Valkey is stopped, `/health` still returns `200`, `RateLimiter` and `reminder_service` fall back to memory, and `/health/ready` reports `503` with `redis: unavailable`.

---

## 10. Starting Frontend and Backend

```bash
make setup    # First-time dependency install
make dev      # Runs native FastAPI (:8000) + Next.js (:3000) without Docker
# Or separately:
make dev-api
make dev-web
```

---

## 11. Running Tests

```bash
make lint           # Ruff check/format, TS typecheck, ESLint, Prettier
make test           # Backend pytest + Frontend Vitest
make build          # Shared types + Next.js production build
make validate-env   # Check .env.example hygiene
make check-secrets  # Scan repo for committed secrets or lockfile conflicts

# Live Valkey suite (when valkey service is running):
cd services/api && uv run pytest tests/test_valkey_integration.py -v

# Live Hosted DB + 7-identity RLS + Storage RLS suite:
cd services/api && TEST_RLS_DATABASE_URL="..." uv run pytest tests/test_rls.py tests/test_database_hybrid.py -v

# Playwright E2E (start web app first or pass PLAYWRIGHT_BASE_URL):
pnpm --filter @careos-saathi/web test:e2e
```

---

## 12. Docker's Optional Role

`docker-compose.yml`, `infrastructure/docker/api.Dockerfile`, and `infrastructure/docker/web.Dockerfile` remain preserved in the repository for CI parity and future containerized deployment (`make docker-config`, `make docker-up`, `make docker-down`). They are **not required** for local development.

---

## 13. Backup and Recovery

- Take a Supabase Cloud snapshot/backup or logical dump (`pg_dump --format=custom --schema=public`) before running any `alembic upgrade` or `supabase db push`.
- Roll back Alembic schema cleanly only if tested in dev (`cd services/api && uv run alembic downgrade 20261215_0001`), restoring data from backup before downgrading destructive columns.
- Never drop `auth` or `storage` schemas on hosted Supabase.

---

## 14. Production Deployment Considerations

Before using any real patient or elder data:

1. Enforce `APP_ENV=production` (disables `/docs`/`/redoc`/`/openapi.json`, rejects `replace-with-*` secrets, blocks `EMAIL_PROVIDER=dev_preview`, requires real `SMTP_HOST` when `EMAIL_PROVIDER=smtp`).
2. Pass all live integration release gates (`test_live_postgres_rls_isolation`, live Supabase GoTrue Auth + JWKS rotation, private `elder-documents` upload/download/delete RLS, Valkey/Redis HA persistence, and authenticated Playwright E2E).
3. Configure strict `CORS_ORIGINS` allowlist and automated encrypted PostgreSQL backups + alerting.
