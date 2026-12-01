-- =========================================================================
-- Follow-up to 20261127000002_grant_hardening (audit M5, 2026-12-01)
-- =========================================================================
-- 1) Postgres default privileges still granted every right (TRUNCATE
--    included) to anon/authenticated on any FUTURE table, sequence or
--    function created by the postgres role, so the next "create table" would
--    reopen the hole. Future objects now start closed; each migration grants
--    exactly what the browser needs.
-- 2) PostgreSQL 17 MAINTAIN (VACUUM/ANALYZE/REINDEX…) is not needed by the
--    browser roles.
-- 3) Two trigger-only functions the hardening missed.
-- Safe to re-run.
-- =========================================================================
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

do $$ begin
  execute 'revoke maintain on all tables in schema public from anon, authenticated';
exception when others then null; end $$;   -- MAINTAIN exists from PostgreSQL 17

do $$ begin
  revoke all on function public.keep_deleted_marker() from public, anon, authenticated;
exception when undefined_function then null; end $$;
do $$ begin
  revoke all on function public.profiles_acq_first_touch() from public, anon, authenticated;
exception when undefined_function then null; end $$;
