# CareOS Saathi — Final System Architecture

## 1. Hybrid Architecture Overview

CareOS Saathi uses a clean monorepo split designed for native development speed with managed PostgreSQL security boundaries:

- **Frontend (`apps/web`)**: Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS v4, `@supabase/ssr` cookie session management, and the **Art Nouveau Florido** design system (`Quattrocento` + `JetBrains Mono`, WCAG-checked high-contrast palette, `44px` minimum interactive controls, `en`/`hi`/`mr` full UI coverage).
- **Backend (`services/api`)**: Python 3.12 FastAPI service, Pydantic v2 (`camelCase` JSON envelopes), SQLAlchemy 2.x async engine, Alembic DDL migrations, structured redacted logging (`structlog`), independent JWT verification (`HS256` and `JWKS` `RS256`/`ES256`), and modular providers (Storage, OCR, Voice, Email).
- **Shared Contracts (`packages/shared-types`)**: Synchronized TypeScript definitions matching backend response envelopes across Identity, Care, Documents/OCR, Schemes, Eligibility, Applications, Voice, Preferences, and Admin.
- **Database & Auth (`Supabase Cloud`)**: Hosted PostgreSQL 15+, Supabase Auth (GoTrue), Supabase Storage (`elder-documents` private bucket), and Row-Level Security (`FORCE ROW LEVEL SECURITY` on all 25 tables).
- **Cache / Lock (`Native Valkey`)**: Optional local/managed Redis-compatible store (`redis://127.0.0.1:6379/0`) used for rate limiting and reminder-sync distributed mutexes with graceful fallback when unavailable.

## 2. Migration & Ownership Split

| Concern                                                                        | Owner                                          | Migrations                                        |
| ------------------------------------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------- |
| Domain schema (25 tables, FKs, checks, indexes)                                | **Alembic** (`services/api/alembic/versions/`) | `20261215_0001`, `20261216_0002`, `20261218_0003` |
| Extensions, RLS policies, SECURITY DEFINER predicates, private Storage buckets | **Supabase CLI** (`supabase/migrations/`)      | `20261215000000` through `20261218040000`         |

## 3. Domain Modules Completed

1. **Identity, Access & Care Circle**: Separation between `profiles`, `elder_profiles`, `user_roles` (`ELDER`, `FAMILY`, `CARETAKER`, `ADMIN`), `family_memberships` (`VIEW_ONLY`, `CARE_MANAGER`, `FULL_GUARDIAN`), `caretaker_assignments` (`VIEW_ONLY`, `CARE_ASSISTANT`), `consent_records`, single-use hashed `invitations`, and `audit_logs`.
2. **Elderly Care Management**: Medications, typed DST-aware medication schedules, adherence logs (never auto-marking taken), appointments, follow-ups, assignable care tasks, idempotent bounded-retry reminders, and neutral non-PHI notifications.
3. **Module A — Documents & Modular OCR**: Private storage backend (`LocalDocumentStorageBackend` in dev / `SupabaseDocumentStorageBackend` with `service_role_key` on backend only in prod), MIME + magic-bytes + size (`10 MiB`) enforcement, `LocalCliOcrProvider` (`pdftotext` + `pdftoppm` + `tesseract`), immutable `ocr_raw_text`, manual `verified_fields` confirmation, expiry tracking, and `document_history`.
4. **Module B & C — Verified Schemes & Eligibility Engine**: Declarative rule model (`gte`, `lte`, `eq`, `neq`, `in`, `boolean_true`, `boolean_false`, `or_group`) supporting mandatory vs. optional criteria, missing inputs, contradiction detection, missing vault document analysis, source citations, timestamps, and rule versions (`ELIGIBLE`, `POTENTIALLY_ELIGIBLE`, `INELIGIBLE`, `INSUFFICIENT_INFO`).
5. **Module D — Guided Benefit Applications**: Explicit state machine (`DRAFT` through `SUBMITTED`/`APPROVED`/`REJECTED`/`WITHDRAWN`), document attachment from the elder vault, immutable `application_status_history`, external receipt number tracking, and explicit notices against fake automated portal submissions.
6. **Module E — Voice-First Multilingual Interaction**: Browser Web Speech STT/TTS paired with `/api/v1/voice/interpret` (`en`, `hi`, `mr`), live editable transcription, spoken replies, and confirmation gating for mutating commands.
7. **Module F & G — Preferences & Governance**: `notification_preferences` (category toggles, quiet hours, `IN_APP`/`EMAIL` channel), `/profile`, `/settings`, `/family`, and restricted `ADMIN` governance (`/admin`).
