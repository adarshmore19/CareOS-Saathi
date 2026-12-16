# API Reference (Phase 1)

## Conventions & Authentication

- **Base URL (local):** `http://localhost:8000`
- **Authentication:** Protected endpoints require `Authorization: Bearer <supabase_jwt>`.
- **OpenAPI Docs:** Available at `/docs`, `/redoc`, and `/openapi.json` in `development`/`test`/`staging`; disabled (`None`) when `APP_ENV=production`.
- **Serialization:** JSON request/response fields accept and emit `camelCase` (`BaseSchema`).
- **Envelope:** Success payloads return `{ "status": "success", "data": ..., "meta": { "version", "environment", "timestamp" } }`. Errors return `{ "status": "error", "error": { "code", "message", "requestId" }, "meta": ... }`.

## Operational & Metadata Endpoints

- `GET /health` — Process liveness check.
- `GET /health/ready` — Concurrent PostgreSQL (`SELECT 1`) and Redis (`PING`) readiness probe (`200` or `503`).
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
