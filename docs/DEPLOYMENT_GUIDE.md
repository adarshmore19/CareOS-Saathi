# Deployment Guide

> **Pre-Deployment Gate:** Do NOT deploy CareOS Saathi to production with real patient data until live PostgreSQL RLS, hosted Supabase Auth GoTrue flows, and HTTPS reverse-proxy termination are verified against your target staging/production environment.

## 1. Required Production Environment Safeguards

`services/api/app/core/config.py` strictly validates production startup (`APP_ENV=production`) and **refuses to boot** if:

- `SUPABASE_SERVICE_ROLE_KEY` still starts with `replace-with-`
- `JWT_ALGORITHM=HS256` with placeholder `SUPABASE_JWT_SECRET`
- `EMAIL_PROVIDER=dev_preview`
- `EMAIL_PROVIDER=smtp` without `SMTP_HOST`
- `CORS_ORIGINS` contains `*`

Additional recommended production settings:

- `DOCUMENT_STORAGE_MODE=supabase` (uses private `elder-documents` bucket; never expose local container storage as durable document vault)
- `JWT_ALGORITHM=ES256` (or `RS256`) with `SUPABASE_JWKS_URL`
- `APP_BASE_URL=https://<your-production-domain>`
- `CORS_ORIGINS=https://<your-production-domain>`
- Managed TLS Redis / Valkey (`rediss://...`)

## 2. Fresh Database Provisioning Order

1. Provision PostgreSQL via Supabase Cloud.
2. Run **Alembic migrations** via Direct or Session Pooler connection (never transaction pooler port `6543`):
   ```bash
   cd services/api && uv run alembic upgrade head
   ```
3. Push **Supabase SQL migrations** (`extensions`, `RLS`, `private bucket`):
   ```bash
   npx supabase db push
   ```
4. Seed ONLY verified schemes catalog (never `--confirm-dev-seed` in production):
   ```bash
   cd services/api && uv run python scripts/seed_demo.py --schemes-only
   ```
5. Verify schema, RLS status, and bucket privacy:
   ```bash
   cd services/api && uv run python ../../infrastructure/scripts/db-verify.py
   ```
6. Explicitly provision initial `ADMIN` role row in `public.user_roles` via SQL / secure backend ops (never via public self-onboarding).

## 3. Containerized Build Option

Dockerfiles remain available under `infrastructure/docker/api.Dockerfile` and `infrastructure/docker/web.Dockerfile` for container deployment. Build web with runtime public env vars supplied (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`) and ensure `tesseract-ocr` and `poppler-utils` are installed in the API image if using `OCR_PROVIDER=tesseract_local`.
