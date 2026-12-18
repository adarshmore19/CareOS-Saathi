# CareOS Saathi — Complete API Reference (`/api/v1`)

All JSON endpoints wrap payloads in `{ "status": "success" | "error", "data": ..., "meta": { "version", "environment", "timestamp" } }` using `camelCase` field keys. Protected routes require a valid Supabase JWT (`Authorization: Bearer <token>`).

## 1. Health & Metadata

- `GET /health` — Service liveness probe.
- `GET /health/ready` — Live PostgreSQL & Valkey/Redis dependency probe (`503` if degraded).
- `GET /api/v1` — API version, environment, supported languages (`mr`, `hi`, `en`), and domain list.

## 2. Identity, Elders, Relationships & Invitations

- `GET /api/v1/auth/session` | `POST /api/v1/auth/onboarding` (roles: `ELDER`, `FAMILY`, `CARETAKER` only; never `ADMIN`)
- `GET /api/v1/profiles/me` | `PATCH /api/v1/profiles/me`
- `GET /api/v1/elders` | `POST /api/v1/elders` | `GET /api/v1/elders/{elder_id}` | `PATCH /api/v1/elders/{elder_id}`
- `GET /api/v1/elders/{elder_id}/relationships`
- `PATCH /api/v1/elders/{elder_id}/family/{membership_id}` | `DELETE /api/v1/elders/{elder_id}/family/{membership_id}`
- `PATCH /api/v1/elders/{elder_id}/caretakers/{assignment_id}` | `DELETE /api/v1/elders/{elder_id}/caretakers/{assignment_id}`
- `GET /api/v1/elders/{elder_id}/consents` | `POST /api/v1/elders/{elder_id}/consents` | `POST /api/v1/elders/{elder_id}/consents/{consent_id}/revoke`
- `POST /api/v1/elders/{elder_id}/invitations` | `GET /api/v1/elders/{elder_id}/invitations` | `GET /api/v1/invitations/pending` | `POST /api/v1/invitations/accept` | `DELETE /api/v1/invitations/{invitation_id}`

## 3. Elderly Care Management, Reminders & Notifications

- `GET/POST /api/v1/elders/{elder_id}/medications` | `GET/PATCH /api/v1/elders/{elder_id}/medications/{medication_id}` | `POST .../pause` | `POST .../resume`
- `GET/POST /api/v1/elders/{elder_id}/medication-schedules` | `PATCH/POST .../deactivate`
- `GET/POST /api/v1/elders/{elder_id}/medication-logs` | `PATCH /api/v1/elders/{elder_id}/medication-logs/{log_id}`
- `GET/POST /api/v1/elders/{elder_id}/appointments` | `PATCH/POST .../cancel|complete`
- `GET/POST /api/v1/elders/{elder_id}/followups` | `PATCH/POST .../complete|cancel`
- `GET/POST /api/v1/elders/{elder_id}/care-tasks` | `PATCH/POST .../assign|complete|cancel`
- `GET /api/v1/elders/{elder_id}/care-overview`
- `GET /api/v1/elders/{elder_id}/reminders` | `POST /api/v1/elders/{elder_id}/reminders/sync`
- `GET /api/v1/notifications` | `GET /api/v1/notifications/unread-count` | `POST .../read` | `POST /api/v1/notifications/read-all`
- `GET /api/v1/notifications/preferences` | `PATCH /api/v1/notifications/preferences`

## 4. Document Management & Modular OCR (Module A)

- `GET /api/v1/elders/{elder_id}/documents` (filters: `category`, `q`, `expiring_within_days`, `include_archived`)
- `POST /api/v1/elders/{elder_id}/documents` (`multipart/form-data`: `file`, `title`, `category`, `description`, `issue_date`, `expiry_date`, `run_ocr`)
- `GET /api/v1/elders/{elder_id}/documents/{document_id}` | `PATCH` | `DELETE`
- `POST /api/v1/elders/{elder_id}/documents/{document_id}/ocr` (re-run OCR)
- `PATCH /api/v1/elders/{elder_id}/documents/{document_id}/verify-fields` (save manually confirmed fields without overwriting `ocrRawText`)
- `GET /api/v1/elders/{elder_id}/documents/{document_id}/preview` | `GET .../content` (authorized binary download/preview with `nosniff`)

## 5. Government Schemes & Explainable Eligibility (Modules B & C)

- `GET /api/v1/schemes` (filters: `category`, `authority_level`, `state_code`, `q`)
- `GET /api/v1/schemes/saved` | `POST /api/v1/schemes/{scheme_id}/save` | `DELETE /api/v1/schemes/{scheme_id}/save`
- `GET /api/v1/schemes/compare?ids=...` (2 to 4 scheme UUIDs)
- `GET /api/v1/schemes/{scheme_id}`
- `POST /api/v1/elders/{elder_id}/schemes/{scheme_id}/evaluate`
- `GET /api/v1/elders/{elder_id}/eligibility-evaluations`

## 6. Guided Benefit Applications (Module D)

- `GET /api/v1/elders/{elder_id}/applications` | `POST /api/v1/elders/{elder_id}/applications`
- `GET /api/v1/elders/{elder_id}/applications/{application_id}` | `PATCH`
- `POST /api/v1/elders/{elder_id}/applications/{application_id}/documents`

## 7. Multilingual Voice & Admin Governance (Modules E & G)

- `GET /api/v1/voice/capabilities` | `POST /api/v1/voice/interpret`
- `GET /api/v1/admin/overview` (`ADMIN` role only)
- `GET /api/v1/admin/schemes` | `POST /api/v1/admin/schemes` | `PATCH /api/v1/admin/schemes/{scheme_id}` (`ADMIN` role only)
- `GET /api/v1/admin/audit-logs` (`ADMIN` role only; strictly non-PHI)
