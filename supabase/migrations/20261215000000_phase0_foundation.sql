-- CareOS Saathi — Phase 0 Supabase Foundation Migration
--
-- Migration Ownership Boundary:
-- 1. Supabase migrations (supabase/migrations/) manage PostgreSQL extensions,
--    Supabase Storage bucket policies, Auth hooks, and Row Level Security (RLS) policies.
-- 2. Backend Alembic migrations (services/api/alembic/versions/) manage FastAPI
--    application domain tables in the `public` schema.
--
-- Phase 0 creates no domain tables and no fabricated user data.

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

