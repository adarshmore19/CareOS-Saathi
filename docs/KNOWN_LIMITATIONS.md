# Known Limitations & Remaining Operational Gates

1. **External SMTP Email Delivery & Browser Confirmation Flow (`BLOCKED` without SMTP credentials)**

   - `.env` is configured with `EMAIL_PROVIDER=dev_preview` and no external SMTP host/credentials.
   - `DevInvitationDeliveryService` (dev preview token return without secret logging), `DisabledEmailDeliveryService`, and `SMTPInvitationDeliveryService` (retries + error handling against an in-process asyncio loopback SMTP server) all pass in Pytest.
   - Live outbound email delivery and an interactive Playwright browser registration + email-confirmation walkthrough await real `SMTP_*` credentials (Supabase GoTrue admin/login/refresh/logout and backend `ES256` JWKS verification are verified directly).

2. **Optional Docker Container Runtime (`NOT RUN`)**

   - Daily development uses the verified Hybrid architecture (native Next.js, native FastAPI, native local Valkey, and hosted Supabase Cloud PostgreSQL/Auth/Storage). Container builds via `docker compose up --build` were not executed.

3. **Background Reminder Worker Daemon**

   - Reminder generation and missed-dose evaluation execute on demand via `POST /api/v1/elders/{elder_id}/reminders/sync` using Valkey sync locking cleanly. No always-on standalone cron or background daemon is bundled by default.

4. **Government Portal Direct Submission**

   - No official API integration exists with _Aaple Sarkar_, _NSAP_, _PM-JAY_, or _SJSA Maharashtra_ portals. Benefit applications provide guided preparation, official source links, status history, and manual external reference number tracking only.

5. **Voice Cloud STT Provider**

   - Voice interaction runs with browser-native Web Speech APIs paired with an editable transcript fallback and `/api/v1/voice/interpret` (`browser_hybrid`). `cloud_unconfigured` awaits external STT provider credentials if needed later.

6. **Credential Hygiene & Legal Wording Before Production**
   - Because development Supabase credentials were shared directly during local integration setup, rotate the database password and `sb_secret_...` key in Supabase Dashboard before handling real user data.
   - Legal/consent text remains in English until reviewed by qualified legal/Marathi/Hindi counsel.
