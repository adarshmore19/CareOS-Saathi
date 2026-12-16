# Development Guide

## Local Development Workflow

1. **Install dependencies:**
   ```bash
   make setup
   ```
2. **Configure `.env`:**
   ```bash
   cp .env.example .env
   ```
   By default in local development, `EMAIL_PROVIDER=dev_preview` keeps invitation tokens local without external SMTP credentials (`EMAIL_PROVIDER=smtp` + `SMTP_*` enables real SMTP delivery; `production` blocks `dev_preview`).
3. **Start infrastructure:**
   ```bash
   make supabase-start
   docker compose up -d redis
   ```
4. **Apply migrations & RLS policies:**
   ```bash
   cd services/api && uv run alembic upgrade head
   ```
   Then apply `supabase/migrations/20261215010000_phase1_rls_policies.sql` to PostgreSQL.
5. **Run services locally:**
   - Backend: `make dev-api` (`http://localhost:8000`)
   - Frontend: `make dev-web` (`http://localhost:3000`)

## Coding & Design Standards

- **Art Nouveau Florido (`apps/web`):** Use semantic palette tokens in `src/styles/globals.css`, Quattrocento for headings/body, JetBrains Mono for technical metadata, Lucide icons (never emojis), minimum `44px` interactive targets, and `@media (prefers-reduced-motion: reduce)` respect.
- **TypeScript:** Strict mode (`strict: true`, `noUncheckedIndexedAccess: true`). Keep auth/API logic inside `src/lib/` and `src/services/`.
- **Python / FastAPI (`services/api`):** Python 3.12+, strict type hints, Ruff (`E`, `F`, `I`, `B`, `UP`, `ASYNC`, `S`), async SQLAlchemy + `asyncpg`, business logic in `app/services/`, data access in `app/repositories/`.

## Testing & Verification Workflow

Before opening a PR, run all local checks:

```bash
make lint
make test
pnpm build:web
make docker-config
make validate-env
make check-secrets
```

- **Backend & Security Tests (`services/api/tests/`):** `uv run pytest -v` (covers health, config/production validation, SMTP email delivery & retries, HS256 & RS256 JWKS verification, Alembic migration upgrade/downgrade/drift, onboarding, privilege escalation, cross-elder isolation, invitation expiry/atomic replay protection/revocation, consent, audit logs, and RLS SQL checks).
- **Frontend Unit & Component Tests (`apps/web/tests/`):** `pnpm --filter @careos-saathi/web test` (Vitest + Testing Library).
- **Playwright E2E (`apps/web/tests/e2e/`):** `pnpm --filter @careos-saathi/web test:e2e` (set `PLAYWRIGHT_BASE_URL` and, if using an external browser binary, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`).
