# Environment Setup Guide (CachyOS / Linux Hybrid Architecture)

## 1. Prerequisites

- **Node.js** `20+` and **pnpm** (`10.11.0`)
- **Python** `3.12` and **uv** (`0.6+`)
- **Document OCR Utilities** (for local `LocalCliOcrProvider`): `tesseract` (`tesseract-ocr-eng`) and `poppler` (`pdftotext`, `pdftoppm`)
- **Supabase Cloud Account** + **Supabase CLI** (`npx supabase`)
- **Native Valkey** (optional on CachyOS for distributed locks & rate limits)

## 2. Step-by-Step Initial Setup

1. Clone and enter workspace:
   ```bash
   cd /home/adarsh/Documents/CareOS-Saathi
   cp .env.example .env
   ```
2. Configure `.env` with your **dedicated development Supabase Cloud** values:
   - `DATABASE_URL` (`postgresql+asyncpg://...` using Direct or Session Pooler port `5432`, URL-encoding any special characters in the password)
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (backend-only), `SUPABASE_JWKS_URL`, `JWT_ALGORITHM=ES256` (or project algorithm)
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL=http://localhost:8000`
   - `DOCUMENT_STORAGE_MODE=local` (`supabase` when hosted Storage bucket is active)
   - `OCR_PROVIDER=tesseract_local`
3. Install application dependencies:
   ```bash
   make setup
   ```
4. Start optional local Valkey on CachyOS:
   ```bash
   sudo pacman -S --needed valkey
   sudo systemctl enable --now valkey
   valkey-cli ping
   ```
5. Apply database schema and Supabase security policies in exact order:
   ```bash
   make db-upgrade
   make supabase-link SUPABASE_PROJECT_REF=<your-dev-ref>
   make supabase-db-push
   make db-check
   ```
6. Seed public verified schemes (and optional synthetic dev demo data):
   ```bash
   make seed-schemes
   # Optional synthetic dev data (blocked if APP_ENV=production):
   make seed-demo
   ```
7. Start native development servers:
   ```bash
   make dev
   ```
