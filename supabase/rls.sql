-- REVON Supabase Row Level Security (RLS) Lockdown Script
-- Run this in Supabase SQL Editor AFTER schema creation.
--
-- Architecture: All client traffic goes through the FastAPI backend (which connects
-- using the privileged `postgres` / service role). Enabling RLS with NO public policies
-- prevents unauthenticated or anon-key clients from accessing tables directly via
-- Supabase's auto-generated PostgREST Data API.

DO $$
DECLARE
    tbl text;
BEGIN
    FOR tbl IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated;', tbl);
    END LOOP;
END $$;

-- Explicit read-only note:
-- If you ever expose public catalog tables directly to Supabase JS client, add
-- narrow SELECT policies (e.g. only approved restaurants / active banners) explicitly.
-- Never expose users, orders, payments, refresh_tokens, otp_records, delivery_locations,
-- audit_logs, or financial_ledger to anon/authenticated roles.

