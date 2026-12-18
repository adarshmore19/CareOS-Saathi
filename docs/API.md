# API Reference (Phase 1)

## Conventions & Authentication

- **Base URL (local):** `http://localhost:8000`
- **Authentication:** Protected endpoints require `Authorization: Bearer <supabase_jwt>`.
- **OpenAPI Docs:** Available at `/docs`, `/redoc`, and `/openapi.json` in `development`/`test`/`staging`; disabled (`None`) when `APP_ENV=production`.
- **Serialization:** JSON request/response fields accept and emit `camelCase` (`BaseSchema`).
- **Envelope:** Success payloads return `{ "status": "success", "data": ..., "meta": { "version", "environment", "timestamp" } }`. Errors return `{ "status": "error", "error": { "code", "message", "requestId" }, "meta": ... }`.

## Operational & Metadata Endpoints

- `GET /health` — Process liveness check (operates cleanly without Valkey/Redis).
- `GET /health/ready` — Concurrent hosted PostgreSQL (`SELECT 1`) and local Valkey (`PING`) readiness probe (`200` or `503`).
- `GET /api/v1` — Platform metadata, supported languages (`mr`, `hi`, `en`), and domain list.

## Phase 1 Identity, Onboarding & Access Control Endpoints

### Authentication & Onboarding (`/api/v1/auth`)

- `GET /api/v1/auth/session` — Verifies caller's Supabase JWT and returns `{ userId, email, role }`.
- `POST /api/v1/auth/onboarding` — Idempotently creates `profiles`, assigns `ELDER` / `FAMILY` / `CARETAKER` role, creates optional elder profile (disallowed for `CARETAKER`), and records `TERMS_AND_PRIVACY` consent + audit log.

### Profiles (`/api/v1/profiles`)

- `GET /api/v1/profiles/me` — Returns authenticated user's profile and roles (`404` if not onboarded).
- `PATCH /api/v1/profiles/me` — Updates `fullName`, `phone`, and `preferredLanguage` (`en` | `hi` | `mr`).

### Elder Profiles, Relationships & Consent (`/api/v1/elders`)

- `GET /api/v1/elders` — Lists only elders where the caller is owner, active family member, or active caretaker.
- `POST /api/v1/elders` — Creates a new elder profile (`ELDER` or `FAMILY` role only; `403` for `CARETAKER`).
- `GET /api/v1/elders/{elder_id}` — Requires `VIEW_PROFILE` permission.
- `PATCH /api/v1/elders/{elder_id}` — Requires `EDIT_PROFILE` permission.
- `GET /api/v1/elders/{elder_id}/relationships` — Lists family memberships, caretaker assignments, and (for `MANAGE_FAMILY` holders) invitations.
- `POST /api/v1/elders/{elder_id}/invitations` — Requires `MANAGE_FAMILY`; rate-limited; stores SHA-256 `token_hash`; returns `devPreviewToken` in `development`/`test` only.
- `POST /api/v1/elders/{elder_id}/family-memberships/{membership_id}/approve` — Approves `PENDING` family connection request (`MANAGE_FAMILY`).
- `POST /api/v1/elders/{elder_id}/family-memberships/{membership_id}/revoke` — Revokes family access immediately (`MANAGE_FAMILY`), blocking revocation (`409 Conflict`) if it would leave a loginless elder without a `FULL_GUARDIAN`.
- `POST /api/v1/elders/{elder_id}/caretaker-assignments/{assignment_id}/revoke` — Revokes caretaker assignment immediately (`MANAGE_CARE`).
- `GET /api/v1/elders/{elder_id}/consents` — Lists consent records (`VIEW_PROFILE`).
- `POST /api/v1/elders/{elder_id}/consents` — Records granted consent (`MANAGE_FAMILY`).
- `POST /api/v1/elders/{elder_id}/consents/{consent_id}/revoke` — Revokes consent (`MANAGE_FAMILY`).

### Invitations (`/api/v1/invitations`)

- `POST /api/v1/invitations/accept` — Atomically validates and marks a pending raw token single-use (`accepted_at IS NULL` SQL `UPDATE`) against `token_hash`, expiry, revocation, and signed-in email; activates `FAMILY` or `CARETAKER` access.
- `POST /api/v1/invitations/{invitation_id}/revoke` — Revokes a pending invitation (`MANAGE_FAMILY`).
- `POST /api/v1/invitations/family-requests` — Submits a non-enumerating `PENDING` connection request targeting an elder's account email (`202 Accepted`; blocks self-connection requests).

## Phase 2 Elderly Care Management Endpoints

### Medications, Schedules & Adherence Logs (`/api/v1/elders/{elder_id}`)

- `GET /elders/{elder_id}/care-overview` — Aggregated today's doses, missed alerts, appointments, follow-ups, tasks, and reminders (`VIEW_CARE`).
- `GET/POST /elders/{elder_id}/medications` — List (`VIEW_CARE`) or create (`MANAGE_CARE`) medication records.
- `GET/PATCH /elders/{elder_id}/medications/{medication_id}` — Read (`VIEW_CARE`) or edit (`MANAGE_CARE`).
- `POST /elders/{elder_id}/medications/{medication_id}/pause|resume` — Pause/resume non-discontinued medications and cancel pending reminders (`MANAGE_CARE`).
- `GET/POST /elders/{elder_id}/medication-schedules` & `PATCH .../medication-schedules/{schedule_id}` & `POST .../deactivate` — Schedule management (`DAILY`, `MULTIPLE_DAILY`, `WEEKDAYS`, `CUSTOM`).
- `GET/POST /elders/{elder_id}/medication-logs` & `PATCH .../medication-logs/{log_id}` — Dose logging (`TAKEN`, `SKIPPED`) with `409 Conflict` duplicate occurrence guard.

### Appointments, Follow-ups, Care Tasks & Reminders (`/api/v1/elders/{elder_id}`)

- `GET/POST /elders/{elder_id}/appointments`, `PATCH .../appointments/{appointment_id}`, `POST .../cancel|complete`.
- `GET/POST /elders/{elder_id}/followups`, `PATCH .../followups/{followup_id}`, `POST .../complete|cancel`.
- `GET/POST /elders/{elder_id}/care-tasks`, `PATCH .../care-tasks/{task_id}`, `POST .../assign` (restricted to active care-circle members), `POST .../status|complete` (`MANAGE_CARE` or assigned user).
- `GET /elders/{elder_id}/reminders` (`VIEW_CARE`) & `POST /elders/{elder_id}/reminders/sync` (`MANAGE_CARE`).

### Notifications (`/api/v1/notifications`)

- `GET /api/v1/notifications` — Paginated neutral notifications scoped to `principal.user_id`.
- `GET /api/v1/notifications/unread-count` — Unread notification count.
- `POST /api/v1/notifications/{notification_id}/read` & `POST /api/v1/notifications/read-all`.
