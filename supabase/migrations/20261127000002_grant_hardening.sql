-- =========================================================================
-- Grant hardening (security sweep 2026-11-27)
-- =========================================================================
-- Supabase's default privileges had left the browser roles (anon,
-- authenticated) with far more table rights than the site uses. Row level
-- security was still blocking every row, so nothing leaked, but one missing
-- or mistaken policy would have been enough. Now each role keeps only what
-- the browser code actually calls:
--   anon           nothing on any table (every anonymous flow goes through an
--                  edge function with the service role)
--   authenticated  profiles: select + the existing column-level updates
--                  bookmarks: select / insert / update / delete (upsert)
--                  notif_prefs: select / insert / update (upsert)
--                  leads: select (own rows, via policy)
--                  user_with_tier: select only (the view is read-only)
--                  deleted_emails: unchanged (select/insert own hash)
--                  ai_usage, alert_log: nothing (edge functions only)
-- TRUNCATE, TRIGGER and REFERENCES are removed everywhere: TRUNCATE ignores
-- row level security, so it must never be reachable by a browser role.
-- Trigger-only and internal functions can no longer be called through
-- /rest/v1/rpc, and the remaining functions get a fixed search_path.
-- Safe to re-run.
-- =========================================================================

do $$
declare t text;
begin
  for t in
    select quote_ident(c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
  loop
    execute format('revoke truncate, trigger, references on public.%s from anon, authenticated', t);
    execute format('revoke all on public.%s from anon', t);
  end loop;
end $$;

revoke all on public.ai_usage  from authenticated;
revoke all on public.alert_log from authenticated;
do $$ begin
  revoke all on public.ai_usage_global from authenticated;
exception when undefined_table then null; end $$;

revoke insert, update, delete on public.user_with_tier from authenticated;
revoke delete on public.profiles    from authenticated;
revoke delete on public.notif_prefs from authenticated;

-- trigger functions and internal helpers: not callable over the API
revoke all on function public.handle_new_user()      from public, anon, authenticated;
revoke all on function public.deleted_emails_hash()  from public, anon, authenticated;
revoke all on function public.set_updated_at()       from public, anon, authenticated;
revoke all on function public.leads_before_update()  from public, anon, authenticated;
revoke all on function public.gen_lead_ref()         from public, anon, authenticated;
revoke all on function public.claim_lead_notify(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_lead_notify(uuid, int) to service_role;
-- email_hash stays executable: the deleted_emails RLS policy calls it.

alter function public.email_hash(text)             set search_path = public, pg_temp;
alter function public.deleted_emails_hash()        set search_path = public, pg_temp;
alter function public.set_updated_at()             set search_path = public, pg_temp;
alter function public.gen_lead_ref()               set search_path = public, pg_temp;
alter function public.leads_before_update()        set search_path = public, pg_temp;
alter function public.claim_lead_notify(uuid, int) set search_path = public, pg_temp;
