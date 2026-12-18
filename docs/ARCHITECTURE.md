# Architecture Overview

CareOS Saathi is organized as a modular monorepo separating the Next.js App Router frontend, the FastAPI backend service, shared TypeScript API contracts, and Supabase/Docker infrastructure.

## Repository Layout

| Path                    | Responsibility                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| `apps/web`              | Next.js App Router public website, Art Nouveau Florido design system, SSR Auth, dashboards |
| `services/api`          | FastAPI backend, JWT verification, RBAC/relationship authorization, SQLAlchemy, Alembic    |
| `packages/shared-types` | Shared TypeScript contracts mirroring FastAPI response envelopes and identity schemas      |
| `supabase`              | Supabase Cloud migrations: extensions (`pgcrypto`), RLS policies, and Storage buckets      |
| `infrastructure`        | Optional Dockerfiles, DB verification (`db-verify.py`), and env/secret validation scripts  |
| `docs`                  | Architecture, database, hybrid infrastructure guide, development, security, and API docs   |

## Design System: Art Nouveau Florido

- **Tokens (`apps/web/src/styles/globals.css`):** Deep Teal (`#008080`), Old Gold (`#CFB53B`), Mauve (`#E0B0FF`), Ivory (`#FFFFF0`), Olive (`#808000` / accessible `#4B5200` text), Burgundy (`#800020`), Peacock Blue (`#005F9E`), and Cream (`#FFFDD0`).
- **Self-Hosted Typography:** `@fontsource/quattrocento` (display and body) and `@fontsource/jetbrains-mono` (technical metadata) bundled directly with no external font CDN dependency.
- **Reusable Decorative Components (`apps/web/src/components/nouveau/`):** `BotanicalDivider`, `FloralFrame`, `OrnamentalBorder`, `DecorativeSectionHeading`, `BotanicalIllustration`, `NouveauCard`, and `NouveauButton`.

## Authentication & Session Architecture

1. **Browser & SSR (`apps/web/src/lib/supabase/`):** Uses `@supabase/ssr` (`createBrowserClient`, `createServerClient`, and `src/middleware.ts`) to persist sessions in HTTP cookies rather than `localStorage`.
2. **Route Protection:** Next.js middleware refreshes auth cookies and redirects unauthenticated requests targeting `/dashboard/*`, `/onboarding`, `/medications`, `/my-care`, or `/family` to `/login?next=<safe_path>`.
3. **Authoritative Backend Verification (`services/api/app/core/security.py`):** FastAPI independently validates `Authorization: Bearer <jwt>` tokens using either Supabase Cloud JWKS (`RS256` / `ES256`) or `SUPABASE_JWT_SECRET` (`HS256`), verifying `exp`, `aud`, `iss`, and `sub` UUID. Frontend route protection is treated strictly as UX.

## Identity & Relationship Model

- A registered user (`profiles`) and an elder care subject (`elder_profiles`) are separate entities:
  - An elder with a login has `elder_profiles.user_id = profiles.id`.
  - Family members (`FAMILY`) may manage multiple elders via `family_memberships` (`VIEW_ONLY`, `CARE_MANAGER`, `FULL_GUARDIAN`).
  - Caretakers (`CARETAKER`) gain access exclusively through explicit `caretaker_assignments` (`VIEW_ONLY`, `CARE_ASSISTANT`).
- Invitations use cryptographically random tokens (`secrets.token_urlsafe(32)`) stored only as SHA-256 `token_hash` digests, with expiration, single-use acceptance, email verification, and revocation.

## Trust Boundaries

1. **Browser ↔ Next.js / FastAPI:** All inputs validated with Zod/React state (UX) and Pydantic v2 (authoritative server boundary).
2. **FastAPI ↔ Supabase Auth:** Verified JWT required for all identity, onboarding, elder, relationship, consent, invitation, care management, and notification routes.
3. **FastAPI ↔ PostgreSQL:** Backend authorization (`app/services/authorization_service.py`) validates relationship status (`ACTIVE` only) and permission level (`VIEW_CARE` / `MANAGE_CARE`) on every `elder_id` request, reinforced by PostgreSQL RLS policies (`supabase/migrations/20261215010000_phase1_rls_policies.sql` and `20261216020000_phase2_care_rls_policies.sql`).

## Phase 2 Elderly Care & Reminder Architecture

- **Care Modules (`/medications`, `/my-care`):** User-entered medications, typed recurrence schedules (`DAILY`, `MULTIPLE_DAILY`, `WEEKDAYS`, `CUSTOM`) with IANA `ZoneInfo` DST-aware occurrence resolution, adherence logs distinguishing user-recorded `TAKEN`/`SKIPPED` from auto-detected `MISSED`, appointments, follow-ups, and assignable care tasks.
- **Reminder Engine (`services/api/app/services/reminder_service.py`):** Idempotent key-based reminder generation (`idempotency_key`), bounded retries (`MAX_ATTEMPTS = 3`) with exponential backoff, optional Redis lock guard with graceful in-process fallback, automatic cancellation when resources pause/complete/cancel, and neutral zero-PHI notifications (`"A care reminder needs attention."`, `"No dose has been recorded for this scheduled time."`).
