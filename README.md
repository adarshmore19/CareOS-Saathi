# CareOS Saathi

**CareOS Saathi** is a voice-first elderly care and government benefits assistance platform built to help older adults and their families coordinate healthcare, documents, and public-benefit eligibility across **English, Hindi, and Marathi**.

> **Current Status:** **MVP Functionally Complete & Supabase Cloud Integrated** (Phases 0–2 + Hybrid Infrastructure + Modules A–G: Document Vault & OCR, Verified Government Schemes, Explainable Eligibility Engine, Guided Applications, Multilingual Voice Assistant, Notification Preferences, Care Circle, Profile/Settings, and Admin Governance).
> **Verified Live on Supabase Cloud:** Schema (`25/25` tables, Alembic `20261218_0003`), PostgreSQL `FORCE ROW LEVEL SECURITY` (`25/25` tables + 7-identity live RLS isolation), GoTrue Auth (`ES256` JWKS verification), private Storage (`elder-documents`), and verified scheme seeding (`7` schemes).
> **Remaining Local Operational Blocker:** Native `valkey-server` is not installed on this machine (`/health/ready` accurately reports `database: ok`, `redis: unavailable` `503`). Rotate development credentials before real deployment.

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
| **Database & Platform** | Hosted Supabase Cloud (PostgreSQL, Auth, RLS, private Storage), native local Valkey (`redis://127.0.0.1:6379/0`), optional Docker Compose                                                         |
| **Testing & Quality**   | Pytest, HTTPX, `aiosqlite`, Vitest, Testing Library, Playwright, Ruff, ESLint, Prettier, GitHub Actions                                                                                           |
| **Package Management**  | `pnpm` (JavaScript workspace), `uv` (Python backend)                                                                                                                                              |

---

## Routes & Endpoints Overview

- **Public Web:** `/`, `/demo`, `/privacy`, `/terms`, `/accessibility`
- **Authentication:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/callback`
- **Protected Workspaces:** `/onboarding`, `/dashboard`, `/dashboard/elder`, `/dashboard/family`, `/dashboard/caretaker`, `/medications`, `/my-care`, `/family`, `/documents`, `/schemes`, `/applications`, `/voice`, `/profile`, `/settings`, `/admin`
- **Backend API:** `/health`, `/health/ready`, `/api/v1`, `/api/v1/auth/*`, `/api/v1/profiles/*`, `/api/v1/elders/*`, `/api/v1/elders/{elder_id}/medications*`, `/api/v1/elders/{elder_id}/appointments*`, `/api/v1/elders/{elder_id}/followups*`, `/api/v1/elders/{elder_id}/care-tasks*`, `/api/v1/elders/{elder_id}/reminders*`, `/api/v1/elders/{elder_id}/documents*`, `/api/v1/schemes*`, `/api/v1/elders/{elder_id}/schemes/{scheme_id}/evaluate`, `/api/v1/elders/{elder_id}/applications*`, `/api/v1/notifications*`, `/api/v1/voice/*`, `/api/v1/admin/*`, `/api/v1/invitations/*`

For deeper details, see:

- [docs/FINAL_ARCHITECTURE.md](docs/FINAL_ARCHITECTURE.md)
- [docs/ENVIRONMENT_SETUP.md](docs/ENVIRONMENT_SETUP.md)
- [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md)
- [docs/SECURITY_VERIFICATION.md](docs/SECURITY_VERIFICATION.md)
- [docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md)
- [docs/DEMO_GUIDE.md](docs/DEMO_GUIDE.md)
- [docs/API_REFERENCE.md](docs/API_REFERENCE.md)
- [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)
- [docs/FINAL_IMPLEMENTATION_REPORT.md](docs/FINAL_IMPLEMENTATION_REPORT.md)

---

## Interactive Frontend-Only Demo Mode

Anyone visiting CareOS Saathi can explore all workspaces locally without signing up, running FastAPI, or connecting to Supabase:

- **Launch:** Click the **Demo** button in the site header (opens [`/demo`](/demo)) or choose a role card on `/login#demo`.
- **Roles Included (Synthetic Indian Profiles):**
  - **Elder:** `Savita Kulkarni` (`/dashboard/elder`) — daily medications, adherence logs, appointments, documents, schemes, eligibility checks, applications, and browser voice assistant.
  - **Family Member:** `Rahul Kulkarni` (`/dashboard/family`) — linked elder overview, care task assignment, relationship & consent management, and application tracking.
  - **Caretaker:** `Meera Patil` (`/dashboard/caretaker`) — assigned elder schedules, medication logging, task completion, and care activity notes.
  - **Administrator:** `Demo Administrator` (`/admin`) — scheme catalog management, simulated platform analytics, synthetic users/elders directory, application review, documents, and audit activity logs.
- **Strict Separation & Persistence:**
  - Powered entirely inside `apps/web/src/demo/` (`sessionStorage` + `careos_demo_role` cookie for session/role routing and isolated `localStorage` for demo data).
  - Zero network calls to FastAPI or Supabase are executed in Demo Mode (`"demo"` vs `"production"` mode separation in `apps/web/src/lib/api-client.ts`).
  - Use the persistent top **Demo Control Panel** to **Switch demo account**, **Reset demo data**, or **Exit demo mode**.

To run only the frontend and explore Demo Mode locally without starting backend services:

```bash
make dev-web   # Runs Next.js on http://localhost:3000
```

---

## Prerequisites

- **Node.js** `>= 20` and **pnpm** `10.11.0`
- **Python** `3.12` and **uv** (`>= 0.6`)
- **Dedicated Supabase Cloud Project** (for hosted PostgreSQL, Auth, RLS, and Storage) + **Supabase CLI** (`npx supabase`)
- **Native Valkey** on CachyOS (`valkey` package, listening on `127.0.0.1:6379`)
- **Docker** (strictly optional for containerized builds/CI validation, not required for daily dev)

---

## Installation & Hybrid Development Setup

1. **Copy environment template & configure hosted Supabase credentials:**
   ```bash
   cp .env.example .env
   ```
2. **Install dependencies natively:**
   ```bash
   make setup
   ```
3. **Start native local Valkey (optional fallback active if stopped):**
   ```bash
   sudo systemctl enable --now valkey
   ```
4. **Apply hosted Alembic schema & Supabase RLS/Storage migrations:**
   ```bash
   make db-upgrade
   make supabase-link SUPABASE_PROJECT_REF=<project-ref>
   make supabase-db-push
   make db-check
   ```
5. **Start native Next.js & FastAPI servers without Docker:**
   ```bash
   make dev       # Runs FastAPI (:8000) + Next.js (:3000) natively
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

For hybrid infrastructure setup, remediation, and verification reports, see [docs/HYBRID_INFRASTRUCTURE_GUIDE.md](docs/HYBRID_INFRASTRUCTURE_GUIDE.md), [docs/HYBRID_MIGRATION_REPORT.md](docs/HYBRID_MIGRATION_REPORT.md), [docs/PHASE_2_IMPLEMENTATION_REPORT.md](docs/PHASE_2_IMPLEMENTATION_REPORT.md), and [docs/FINAL_LIVE_VERIFICATION_REPORT.md](docs/FINAL_LIVE_VERIFICATION_REPORT.md).
