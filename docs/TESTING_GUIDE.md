# Testing Guide

## 1. Backend Test Suites (`services/api`)

Run linting, formatting, and all automated backend tests:

```bash
cd services/api
uv run ruff check app tests scripts
uv run ruff format --check app tests scripts
uv run pytest -v
```

Test coverage by file:

- `tests/test_migrations.py`: Alembic base -> head (`20261215_0001` -> `20261216_0002` -> `20261218_0003`) upgrade, downgrade, re-upgrade, and `compare_metadata` zero schema drift.
- `tests/test_documents_and_ocr.py`: Real `pdftotext` PDF OCR extraction, structured field parsing, manual verification preserving `ocrRawText`, search/expiry filtering, binary content streaming (`nosniff`), IDOR rejection, and magic-bytes/MIME rejection (`415`/`422`).
- `tests/test_schemes_eligibility_applications.py`: Eligibility boundary values (age 64 vs 65), `or_group` rules, missing inputs, contradictory BPL+income/DOB inputs, missing documents, admin RBAC (`403` non-admin, `422` onboarding self-escalation), guided application transitions, and neutral notifications.
- `tests/test_voice_and_preferences.py`: Marathi/Hindi/English voice intent parsing, confirmation gating, notification preferences CRUD, and production seed block.
- `tests/test_rls.py`, `tests/test_database_hybrid.py`, `tests/test_valkey_integration.py`: Live PostgreSQL RLS, hosted Supabase DB verify, and live Valkey TCP integration (executed when `TEST_RLS_DATABASE_URL`, `DATABASE_URL`, `REDIS_URL` point to live instances; cleanly skipped otherwise).

## 2. Frontend Test Suites (`apps/web`)

```bash
pnpm --filter @careos-saathi/web run typecheck
pnpm --filter @careos-saathi/web run lint
pnpm --filter @careos-saathi/web run test
pnpm --filter @careos-saathi/web run build
```

## 3. Playwright Browser E2E (`apps/web`)

```bash
pnpm --filter @careos-saathi/web run test:e2e
```

Verifies landing page, `en`/`hi`/`mr` language persistence, privacy/terms/accessibility pages, auth forms & callback open-redirect rejection, zero horizontal overflow, zero console errors, and unauthenticated redirects across all protected routes (`/dashboard/*`, `/medications`, `/my-care`, `/family`, `/documents`, `/schemes`, `/applications`, `/voice`, `/profile`, `/settings`, `/admin`).
