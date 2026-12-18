# CareOS Saathi — Phase 2 Implementation Report: Elderly Care Management

**Date:** 2026-12-16  
**Branch / Base Commit:** `main` (`c2c7e9c` + uncommitted Phase 2 working tree)  
**Environment Notice:** Development/test verification using synthetic fixtures only. **Not production-ready; live PostgreSQL RLS, Supabase GoTrue Auth, Redis, and Docker runtime remain separate release gates.**

---

## 1. Implemented Features

Phase 2 implements elderly care management across the existing Next.js 15 + FastAPI + PostgreSQL/Supabase + shared-types monorepo while keeping clinical safety and strict relationship boundaries intact:

- **Medications & Typed Schedules:** Authorized recording, editing, pausing/resuming, discontinuing, and viewing of user-entered medications (`medications`) and timezone/DST-aware recurring schedules (`DAILY`, `MULTIPLE_DAILY`, `WEEKDAYS`, `CUSTOM` in `medication_schedules`). No clinical dosages or advice are generated.
- **Medication Adherence & Missed-Recording Tracking:** Explicit `TAKEN` / `SKIPPED` logging (`medication_logs`) with unique schedule-occurrence duplicate prevention (`409 Conflict`), clean distinction from system-detected `MISSED` recordings (`recorded_by_user_id IS NULL`), and neutral copy (`"No dose has been recorded for this scheduled time."`).
- **Appointments & Health Follow-ups:** Creation, editing/rescheduling, completion, cancellation, and chronological/list views for appointments (`appointments`) and appointment-linked follow-up reminders (`health_followups`).
- **Assignable Care Tasks:** Creation, priority indicators (`LOW`, `NORMAL`, `HIGH`), assignment restricted strictly to members with an active relationship to the elder, status progression (`PENDING -> IN_PROGRESS -> COMPLETED / CANCELLED`), and completion workflows (`care_tasks`).
- **Idempotent Reminder & Notification Engine:** Scheduled occurrence alerts, bounded retry attempts (`MAX_ATTEMPTS = 3`) with exponential backoff, automatic cancellation of pending alerts when underlying resources become inactive, neutral in-app notification feed (`"A care reminder needs attention."`), and unread counts (`reminders`, `notifications`).
- **Role Dashboards & Dedicated Workspaces:** Functional `/medications` and `/my-care` App Router workspaces plus live Phase 2 summaries integrated into `ElderDashboard`, `FamilyDashboard`, and `CaretakerDashboard`.

---

## 2. Database Schema and Migration Details

- **ORM Module:** [services/api/app/models/care.py](file:///home/adarsh/Documents/CareOS-Saathi/services/api/app/models/care.py), exported via [app/models/\_\_init\_\_.py](file:///home/adarsh/Documents/CareOS-Saathi/services/api/app/models/__init__.py).
- **Alembic Revision:** `20261216_0002` ([20261216_0002_phase2_elderly_care.py](file:///home/adarsh/Documents/CareOS-Saathi/services/api/alembic/versions/20261216_0002_phase2_elderly_care.py)), revising `20261215_0001` cleanly without modifying historical migrations.

| Table                  | Purpose                                | Key Constraints & Indexes                                                                                                                |
| ---------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `medications`          | User-entered medication records        | `status IN (...)`, `end_date >= start_date`, `ix_medications_elder_status`                                                               |
| `medication_schedules` | Typed recurring timing configs         | `schedule_type IN (...)`, `end_date >= start_date`, `ix_med_schedules_elder_active`, `ix_med_schedules_med_active`                       |
| `medication_logs`      | Dose occurrences & missed alerts       | `uq_med_log_schedule_occurrence (schedule_id, scheduled_for)`, `status IN ('TAKEN', 'SKIPPED', 'MISSED')`, `ix_med_logs_elder_scheduled` |
| `appointments`         | Visits & schedule tracking             | `status IN (...)`, `ix_appointments_elder_scheduled_status`                                                                              |
| `health_followups`     | User-defined administrative follow-ups | Optional FK `related_appointment_id`, `ix_health_followups_elder_due_status`                                                             |
| `care_tasks`           | Assignable care tasks                  | `priority IN (...)`, `status IN (...)`, `ix_care_tasks_elder_status_due`, `ix_care_tasks_assignee_status`                                |
| `reminders`            | Idempotent dispatch queue & retries    | Unique `idempotency_key`, `attempts >= 0`, `ix_reminders_elder_scheduled_status`, `ix_reminders_status_retry`                            |
| `notifications`        | Neutral recipient-scoped alerts        | `ix_notifications_recipient_read_created`, `ix_notifications_elder_created`                                                              |

---

## 3. API Endpoint Inventory

Mounted under `/api/v1` via [care.py](file:///home/adarsh/Documents/CareOS-Saathi/services/api/app/api/v1/endpoints/care.py) and [notifications.py](file:///home/adarsh/Documents/CareOS-Saathi/services/api/app/api/v1/endpoints/notifications.py):

- **Overview & Reminders:** `GET /elders/{elder_id}/care-overview`, `GET /elders/{elder_id}/reminders`, `POST /elders/{elder_id}/reminders/sync`
- **Medications:** `GET/POST /elders/{elder_id}/medications`, `GET/PATCH /elders/{elder_id}/medications/{medication_id}`, `POST /elders/{elder_id}/medications/{medication_id}/pause`, `POST /elders/{elder_id}/medications/{medication_id}/resume`
- **Schedules & Logs:** `GET/POST /elders/{elder_id}/medication-schedules`, `PATCH /elders/{elder_id}/medication-schedules/{schedule_id}`, `POST /elders/{elder_id}/medication-schedules/{schedule_id}/deactivate`, `GET/POST /elders/{elder_id}/medication-logs`, `PATCH /elders/{elder_id}/medication-logs/{log_id}`
- **Appointments:** `GET/POST /elders/{elder_id}/appointments`, `PATCH /elders/{elder_id}/appointments/{appointment_id}`, `POST /elders/{elder_id}/appointments/{appointment_id}/cancel`, `POST /elders/{elder_id}/appointments/{appointment_id}/complete`
- **Follow-ups:** `GET/POST /elders/{elder_id}/followups`, `PATCH /elders/{elder_id}/followups/{followup_id}`, `POST /elders/{elder_id}/followups/{followup_id}/complete`, `POST /elders/{elder_id}/followups/{followup_id}/cancel`
- **Care Tasks:** `GET/POST /elders/{elder_id}/care-tasks`, `PATCH /elders/{elder_id}/care-tasks/{task_id}`, `POST /elders/{elder_id}/care-tasks/{task_id}/assign`, `POST /elders/{elder_id}/care-tasks/{task_id}/status`, `POST /elders/{elder_id}/care-tasks/{task_id}/complete`
- **Notifications:** `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/{notification_id}/read`, `POST /notifications/read-all`

All list endpoints support `limit`/`offset` pagination via `PaginatedItems[T]` inside the standard `ApiEnvelope`.

---

## 4. Authorization and RLS Changes

- **Backend RBAC & Relationships:** Every elder-scoped endpoint resolves the elder and caller through `require_elder_permission` (`Permission.VIEW_CARE` / `Permission.MANAGE_CARE`), immediately rejects revoked/expired/unrelated access (`403`), prevents cross-elder resource linking (`medication_id`, `schedule_id`, `related_appointment_id`), rejects non-circle task assignees (`400`), and allows `VIEW_ONLY` assignees to progress/complete only tasks explicitly assigned to them.
- **Audit Logging (`audit_logs`):** Logs medication, schedule, dose log, appointment, follow-up, care task, and reminder sync actions with strictly non-sensitive metadata (`elder_id`, `status`, counts) — never drug names, dosages, or clinical instructions.
- **PostgreSQL RLS (`20261216020000_phase2_care_rls_policies.sql`):**
  - Adds `SECURITY DEFINER` helpers `public.can_manage_elder_care(uuid)` and `public.is_valid_elder_assignee(uuid, uuid)` with `SET search_path = public, auth`.
  - Enables and forces `FORCE ROW LEVEL SECURITY` on all 8 Phase 2 tables, revokes `anon` access, blocks client writes on `reminders`, limits `notifications` updates to `read_at` for `recipient_user_id = auth.uid() AND public.can_access_elder(elder_id)`, and prevents client forging of `MISSED` dose logs or invalid assignees.

---

## 5. Reminder Processing Design

Implemented in [reminder_service.py](file:///home/adarsh/Documents/CareOS-Saathi/services/api/app/services/reminder_service.py):

- Uses `zoneinfo.ZoneInfo` on `(local_date, local_time) -> UTC` so DST shifts keep wall-clock timings accurate.
- Uses unique `idempotency_key` strings (`MED:{schedule_id}:{occ_iso}`, `APPT:...`, `FOLLOWUP:...`, `TASK:...`, `MISSED_DOSE:...`) to prevent duplicate reminders across repeated sync runs.
- Cancels `PENDING` reminders automatically whenever a medication pauses/stops, schedule deactivates, or appointment/follow-up/task completes/cancels/reschedules.
- Detects missed recordings outside configurable `missed_grace_minutes` without altering medication status/dosage and without auto-marking `TAKEN`.
- Dispatches due alerts with `MAX_ATTEMPTS = 3`, exponential retry backoff (`2**attempts` minutes), best-effort Redis sync mutex (`careos:reminder_sync:{elder_id}` with memory fallback when Redis is absent), and neutral notification bodies.

---

## 6. Frontend Routes and Components

- **Shared Contracts & Services:** [packages/shared-types/src/index.ts](file:///home/adarsh/Documents/CareOS-Saathi/packages/shared-types/src/index.ts), [care.service.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/services/care.service.ts), [use-care-summary.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/hooks/use-care-summary.ts)
- **Protected Middleware Routes:** `/medications`, `/my-care`, `/family` added alongside `/dashboard` and `/onboarding` in [middleware.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/lib/supabase/middleware.ts).
- **Components & Pages:** [medications/page.tsx](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/app/medications/page.tsx) (`MedicationsWorkspace`), [my-care/page.tsx](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/app/my-care/page.tsx) (`MyCareWorkspace`), `ElderSwitcher`, `NotificationsPanel`, `CareOverviewCards`, plus updated `ElderDashboard`, `FamilyDashboard`, and `CaretakerDashboard`.

---

## 7. Localization Coverage

Extended [types.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/lib/i18n/types.ts), [en.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/lib/i18n/en.ts), [hi.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/lib/i18n/hi.ts), and [mr.ts](file:///home/adarsh/Documents/CareOS-Saathi/apps/web/src/lib/i18n/mr.ts) with full `care.*` UI dictionaries across English, Hindi, and Marathi covering medications, schedules, checklists, adherence statuses, appointments, follow-ups, tasks, priorities, reminders, notifications, confirmations, dashboard headings, validation, and empty states. User-entered medication names, dosages, and instructions render as entered without machine translation.

---

## 8. Tests Executed and Exact Results

| Suite / Command                                                                              | Result                                                                                                           | Status                     |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `cd services/api && uv run ruff check .`                                                     | All checks passed                                                                                                | **PASS**                   |
| `cd services/api && uv run ruff format --check .`                                            | 62 files already formatted                                                                                       | **PASS**                   |
| `cd services/api && uv run alembic upgrade head --sql >/dev/null`                            | Revisions `20261215_0001 -> 20261216_0002` DDL compiled                                                          | **PASS**                   |
| `cd services/api && uv run pytest -v`                                                        | **39 passed, 1 skipped** (Phase 2 API, reminders, DST/TZ, zero-drift migrations, static Phase 1+2 RLS, security) | **PASS** (Unit/API/SQLite) |
| `pnpm format:check`                                                                          | All matched files formatted cleanly                                                                              | **PASS**                   |
| `pnpm --filter @careos-saathi/shared-types typecheck`                                        | Zero TypeScript errors                                                                                           | **PASS**                   |
| `pnpm --filter @careos-saathi/web typecheck`                                                 | Zero TypeScript errors                                                                                           | **PASS**                   |
| `pnpm --filter @careos-saathi/web lint`                                                      | Zero ESLint warnings/errors                                                                                      | **PASS**                   |
| `pnpm --filter @careos-saathi/web test`                                                      | **7 files, 22 passed** (including `tests/care-workflows.test.tsx`)                                               | **PASS**                   |
| `pnpm --filter @careos-saathi/web build`                                                     | Next.js 15.5.29 production build (`23` routes)                                                                   | **PASS**                   |
| Client bundle secret scan (`apps/web/.next/static`)                                          | `0` backend secret matches                                                                                       | **PASS**                   |
| Playwright E2E vs `next start` (`tests/e2e/smoke.spec.ts`)                                   | **3 passed** (public/policy/auth/callback/protected redirects incl. `/medications` & `/my-care`/i18n/a11y)       | **PASS** (Unauth/Public)   |
| `./infrastructure/scripts/validate-env.sh` & `check-secrets.sh` & `docker compose config -q` | Exit `0`                                                                                                         | **PASS**                   |

---

## 9. Tests Skipped or Blocked, with Reasons

| Check                                                         | Status                | Reason                                                                                                                  |
| ------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `tests/test_rls.py::test_live_postgres_rls_isolation`         | **BLOCKED** (Skipped) | `TEST_RLS_DATABASE_URL` unset; PostgreSQL daemon / Supabase CLI unavailable (`CONNECTION REFUSED` on `127.0.0.1:54322`) |
| Docker Compose `build` / `up` & live Redis `SET`/`GET`/`DEL`  | **BLOCKED**           | User `adarsh` lacks `docker` group permission on `/var/run/docker.sock`; `redis-cli` / `redis.service` inactive         |
| Live Supabase GoTrue Auth & Authenticated Role Playwright E2E | **BLOCKED**           | `supabase` CLI not installed; GoTrue port `54321` unreachable                                                           |

---

## 10. Known Limitations

1. Live PostgreSQL schema execution, live 7-identity RLS enforcement (Phase 1 + Phase 2), live Redis locking, and live Supabase GoTrue sessions remain unexecuted in this host environment and are release blockers before real user or patient data.
2. Reminder sync (`POST /elders/{elder_id}/reminders/sync`) provides an authenticated on-demand / cron-callable endpoint and service function cleanly decoupled from background infrastructure until a dedicated Redis worker scheduler is wired in deployment.
3. Document upload/OCR (`Phase 3`), government schemes (`Phase 3`), and benefit applications (`Phase 3`) intentionally remain placeholders.

---

## 11. Git Commit Hash and Working-Tree Status

- **Base Commit (`HEAD`):** `c2c7e9c` (`chore: initialize CareOS Saathi Phase 0 and Phase 1 foundation`)
- **Working Tree:** Modified/added Phase 2 models, migration `20261216_0002`, RLS migration `20261216020000`, backend care/reminder APIs & tests, shared types, frontend `/medications`, `/my-care`, role dashboard integrations, i18n, and updated docs (`PHASE_2_IMPLEMENTATION_REPORT.md` + updated README/ARCHITECTURE/DATABASE/API/SECURITY/DEVELOPMENT).

---

## 12. Test & Verification Evidence

- Backend API tests (`tests/test_care_api.py`, `tests/test_reminders_and_missed.py`, `tests/test_migrations.py`, `tests/test_rls.py`): verified medication CRUD, schedule validation, `409` duplicate dose rejection, status transitions, appointment/follow-up/task workflows, assignee & cross-elder isolation (`403`), revoked membership access loss, DST-aware `America/New_York` occurrence shift, idempotent sync, missed-dose detection without touching medication dosage/status, neutral zero-PHI notifications & audit logs, and zero Alembic schema drift.
- Frontend unit/component tests (`tests/care-workflows.test.tsx`, `tests/onboarding-and-dashboards.test.tsx`, `tests/app-shell.test.tsx`): verified medication creation/taken logging/confirmation-gated pause, appointment cancel confirmation, care-circle task assignment, notification read toggling, Caretaker UI isolation from family management, and English/Hindi/Marathi headings.
- Next.js production build compiled cleanly across all 23 App Router routes and Playwright passed 3/3 browser suites with zero console errors.
