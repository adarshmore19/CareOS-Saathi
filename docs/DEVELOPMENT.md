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
   Fill in your dedicated development Supabase Cloud project credentials (`DATABASE_URL` with URL-encoded password, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWKS_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). By default, `EMAIL_PROVIDER=dev_preview` keeps invitation tokens local (`EMAIL_PROVIDER=smtp` enables real SMTP; `production` blocks `dev_preview`), and `REDIS_URL=redis://127.0.0.1:6379/0` targets native local Valkey.
3. **Start native local Valkey (optional fallback exists for non-readiness paths):**
   ```bash
   sudo systemctl enable --now valkey
   valkey-cli ping
   ```
4. **Apply hosted Supabase & Alembic migrations safely (non-destructive):**
   ```bash
   make db-upgrade
   make supabase-link SUPABASE_PROJECT_REF=<project-ref>
   make supabase-db-push
   make db-check
   ```
5. **Run services natively without Docker:**
   - Both together: `make dev`
   - Backend alone: `make dev-api` (`http://127.0.0.1:8000`)
   - Frontend alone: `make dev-web` (`http://localhost:3000`)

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
