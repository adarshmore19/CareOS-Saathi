# CareOS Saathi — Synthetic Demo Walkthrough Guide

> **Important:** All seeded demo users (`@careos-saathi.example`) and sample records (`Sample Vitamin D3`, synthetic Pune elder profile) are strictly synthetic development fixtures. `seed_demo.py` refuses to seed demo users if `APP_ENV=production`.

## 1. Seeding Demo Data

1. Ensure `.env` points to a dedicated development PostgreSQL instance (or local Supabase Cloud dev DB) and run migrations:
   ```bash
   make db-upgrade
   make supabase-db-push
   ```
2. Seed verified schemes + synthetic demo records (pass `--demo-password` or `DEMO_USER_PASSWORD` to also provision confirmed Supabase Auth logins):
   ```bash
   make seed-demo
   # Or with browser login provisioning:
   cd services/api && DEMO_USER_PASSWORD='<choose-dev-password>' uv run python scripts/seed_demo.py --confirm-dev-seed
   ```
   _(To seed only the 7 verified Maharashtra & Central welfare schemes without sample user profiles, run `make seed-schemes`.)_

## 2. Synthetic Identities Created by `seed_demo.py`

| Synthetic Persona               | Email                                  | Role                           | Scope                                                     |
| ------------------------------- | -------------------------------------- | ------------------------------ | --------------------------------------------------------- |
| Asha Deshmukh (Demo Elder)      | `demo-elder@careos-saathi.example`     | `ELDER`                        | Own elder profile (DOB `1954-05-12`, Pune `MH`)           |
| Rohan Deshmukh (Demo Family)    | `demo-family@careos-saathi.example`    | `FAMILY` (`FULL_GUARDIAN`)     | Full elder care, document, and application management     |
| Meera Kulkarni (Demo Caretaker) | `demo-caretaker@careos-saathi.example` | `CARETAKER` (`CARE_ASSISTANT`) | View care/docs, record adherence & assigned care task     |
| Saathi Coordinator (Demo Admin) | `demo-admin@careos-saathi.example`     | `ADMIN`                        | Scheme catalog curation, system stats, non-PHI audit logs |

## 3. Recommended End-to-End Walkthrough

1. **Public & Multilingual Entry (`/`)**: Switch between **English**, **हिन्दी**, and **मराठी** and inspect Art Nouveau Florido branding and trust guarantees.
2. **Role Dashboards (`/dashboard`)**: Inspect daily checklist, missed check-in notice (`"No dose has been recorded..."`), care tasks, appointments, and neutral notification center.
3. **Care & Medications (`/medications`, `/my-care`, `/family`)**: Log a dose taken, review DST-aware schedules, manage appointments/follow-ups/tasks, and review Care Circle memberships.
4. **Document Vault & OCR (`/documents`)**: Upload a PDF/PNG document, view `ocrRawText` extracted via local Tesseract/Poppler, review and confirm structured fields (`verify-fields`), preview the file, and verify expiry alerts.
5. **Verified Schemes & Eligibility (`/schemes`)**: Browse Maharashtra (_Shravanbal Seva_, _MJPJAY_, _Sanjay Gandhi Niradhar_) and Central (_IGNOAPS_, _Ayushman Vay Vandana 70+_, _RVY_, _IGNDPS_) schemes, compare schemes side-by-side, and run an explainable eligibility check showing matched/unmet rules, missing documents, contradictions, and source links.
6. **Guided Benefit Applications (`/applications`)**: Create a draft application from an evaluation, attach vault documents, open the official portal link (`MANUAL_SUBMISSION_NOTICE`), advance status to `SUBMITTED` with an external reference number, and inspect the audit history.
7. **Voice Assistant (`/voice`)**: Try `"माझी औषधे कधी घ्यायची आहेत?"` or `"मेरी अगली डॉक्टर की अपॉइंटमेंट कब है?"` or `"Remind me to take my medication."` (verifying confirmation prompt on mutating actions).
8. **Profile, Settings & Admin (`/profile`, `/settings`, `/admin`)**: Update notification category preferences & quiet hours; verify non-admins are denied on `/admin` while admins can curate schemes and review non-PHI audit logs.
