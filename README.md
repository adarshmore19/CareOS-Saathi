# CareOS Saathi

**CareOS Saathi** is a voice-first elderly care and government benefits assistance platform built to help older adults and their families coordinate healthcare, documents, and public-benefit eligibility across **English, Hindi, and Marathi**.

> **Current Stage:** Phase 1 — Identity, Art Nouveau Florido Design System, Public Website, Authentication, Onboarding & Access Control.
> Phase 2+ clinical, medication, document OCR, and scheme workflows remain clearly marked placeholders.

---

## Project Objectives

- Establish an accessible **Art Nouveau Florido** interface with Quattrocento typography, self-hosted fonts, and WCAG 2.2 AA practices.
- Authenticate elders, family members, and caretakers cleanly with Supabase Auth cookie-based SSR sessions.
- Separate registered user accounts from elder care profiles so elders can manage themselves or be assisted by authorized family/caretakers.
- Enforce least-privilege access via backend JWT validation (HS256 & JWKS), relationship permissions, single-use hashed invitations, consent tracking, audit logging, and PostgreSQL Row Level Security (RLS).

---

## Technology Stack

| Layer                   | Technology                                                                                                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**            | Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui, Lucide Icons, React Hook Form, Zod, `@supabase/ssr`, `@fontsource/quattrocento`, `@fontsource/jetbrains-mono` |
| **Backend**             | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.x (async), `asyncpg`, Alembic, `pyjwt[crypto]`, `structlog`, `redis-py`                                                                           |
| **Database & Platform** | PostgreSQL (via Supabase CLI), Supabase Auth, Supabase Storage (Phase 2+), Row Level Security (RLS), Redis 7                                                                                      |
| **Testing & Quality**   | Pytest, HTTPX, `aiosqlite`, Vitest, Testing Library, Playwright, Ruff, ESLint, Prettier, GitHub Actions                                                                                           |
| **Package Management**  | `pnpm` (JavaScript workspace), `uv` (Python backend)                                                                                                                                              |

---

## Routes & Endpoints Overview

- **Public Web:** `/`, `/privacy`, `/terms`, `/accessibility`
- **Authentication:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/callback`
- **Protected Workspaces:** `/onboarding`, `/dashboard`, `/dashboard/elder`, `/dashboard/family`, `/dashboard/caretaker`
- **Phase 2+ Placeholders:** `/my-care`, `/medications`, `/documents`, `/schemes`, `/applications`, `/family`
- **Backend API:** `/health`, `/health/ready`, `/api/v1`, `/api/v1/auth/*`, `/api/v1/profiles/*`, `/api/v1/elders/*`, `/api/v1/invitations/*`

For deeper details, see:

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/DATABASE.md](docs/DATABASE.md)
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- [docs/SECURITY.md](docs/SECURITY.md)
- [docs/API.md](docs/API.md)

---

## Prerequisites

- **Node.js** `>= 20` and **pnpm** `10.11.0`
- **Python** `3.12` and **uv** (`>= 0.6`)
- **Docker** and **Docker Compose** (required for Redis, containerized dev, and Supabase local CLI)
- **Supabase CLI** (`npx supabase` or globally installed)

---

## Installation & Environment Setup

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
2. **Install dependencies:**
   ```bash
   make setup
   ```
3. **Start Supabase local stack & Redis:**
   ```bash
   make supabase-start
   make supabase-status   # Copy ANON_KEY, SERVICE_ROLE_KEY, and JWT_SECRET into .env
   docker compose up -d redis
   ```
4. **Apply backend database migrations & RLS policies:**
   ```bash
   cd services/api && uv run alembic upgrade head
   # Apply supabase/migrations/20261215010000_phase1_rls_policies.sql against local PostgreSQL
   ```
5. **Start the FastAPI backend and Next.js frontend:**
   ```bash
   make dev-api   # http://localhost:8000
   make dev-web   # http://localhost:3000
   ```

---

## Testing & Quality Checks

```bash
make test              # Backend pytest + frontend Vitest
make test-api          # cd services/api && uv run pytest
make test-web          # pnpm --filter @careos-saathi/web test
make lint              # Ruff + TypeScript + ESLint + Prettier
pnpm build:web         # Next.js production build
make docker-config     # Validate docker-compose.yml
make validate-env      # Validate .env.example
make check-secrets     # Scan for committed secrets
```

To execute live PostgreSQL RLS verification (`services/api/tests/test_rls.py`), set `TEST_RLS_DATABASE_URL` pointing to a migrated PostgreSQL/Supabase instance and run `cd services/api && uv run pytest tests/test_rls.py`.

To configure invitation email delivery, leave `EMAIL_PROVIDER=dev_preview` for local development or set `EMAIL_PROVIDER=smtp` alongside `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `APP_BASE_URL` (documented in `.env.example`).

For remediation audit details and verification evidence, see [docs/REMEDIATION_AUDIT.md](docs/REMEDIATION_AUDIT.md) and [docs/PHASE_0_1_REMEDIATION_REPORT.md](docs/PHASE_0_1_REMEDIATION_REPORT.md).
