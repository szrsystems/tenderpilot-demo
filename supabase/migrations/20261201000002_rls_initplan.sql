-- RLS performance (Supabase advisor 0003 auth_rls_initplan) + lead lookup index.
-- auth.uid()/auth.email() wrapped in (select ...) are evaluated once per query
-- instead of once per row. Same rules as before; policies now name the
-- authenticated role explicitly (anon has no table grants anyway).
-- Re-runnable.

begin;

-- profiles
drop policy if exists "profiles: read own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: read own" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- bookmarks
drop policy if exists "bookmarks: select own" on public.bookmarks;
drop policy if exists "bookmarks: insert own" on public.bookmarks;
drop policy if exists "bookmarks: delete own" on public.bookmarks;
create policy "bookmarks: select own" on public.bookmarks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "bookmarks: insert own" on public.bookmarks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "bookmarks: delete own" on public.bookmarks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- drafts
drop policy if exists "drafts: read own" on public.drafts;
drop policy if exists "drafts: write own" on public.drafts;
drop policy if exists "drafts: update own" on public.drafts;
drop policy if exists "drafts: delete own" on public.drafts;
create policy "drafts: read own" on public.drafts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "drafts: write own" on public.drafts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "drafts: update own" on public.drafts for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "drafts: delete own" on public.drafts for delete to authenticated
  using ((select auth.uid()) = user_id);

-- notif_prefs
drop policy if exists "notif: select own" on public.notif_prefs;
drop policy if exists "notif: insert own" on public.notif_prefs;
drop policy if exists "notif: update own" on public.notif_prefs;
create policy "notif: select own" on public.notif_prefs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notif: insert own" on public.notif_prefs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "notif: update own" on public.notif_prefs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- leads (read-only for the owner)
drop policy if exists "leads: read own" on public.leads;
create policy "leads: read own" on public.leads for select to authenticated
  using ((select auth.uid()) = user_id);

-- deleted_emails (own hash only)
drop policy if exists "deleted_emails: read own hash" on public.deleted_emails;
drop policy if exists "deleted_emails: insert own" on public.deleted_emails;
create policy "deleted_emails: read own hash" on public.deleted_emails for select to authenticated
  using (email_hash = public.email_hash((select auth.email())));
create policy "deleted_emails: insert own" on public.deleted_emails for insert to authenticated
  with check (email_hash = public.email_hash((select auth.email())));

-- account deletion anonymises leads by user_id; the FK had no index
create index if not exists leads_user_id_idx on public.leads (user_id);

commit;
