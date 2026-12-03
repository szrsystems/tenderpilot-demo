# Deploying Pályázati Értesítő

Rule: production is changed only from the `main` branch. Nothing is edited by
hand in the Cloudflare or Supabase dashboards without a matching commit.

## Website (Cloudflare Pages, project `palyazati-ertesito`)

| Branch    | Address                                          | Indexed |
|-----------|--------------------------------------------------|---------|
| `main`    | https://palyazati-ertesito.hu                    | yes     |
| `staging` | https://staging.palyazati-ertesito.pages.dev     | no      |
| any other | https://<branch>.palyazati-ertesito.pages.dev    | no      |

Build: `sh scripts/build-cf.sh` → `dist/`. Only Production has `PE_INDEX=1`, so
previews are `noindex`.

Flow: commit to `staging` → check the staging address → merge into `main`.
Staging uses the production Supabase project (same accounts and data), so test
with your own test account and do not send consultation requests to the partner.

## Edge functions (Supabase `kacnvchwfwvpkkyhyupb`)

`.github/workflows/deploy-functions.yml` deploys every function when
`supabase/functions/**` or `supabase/config.toml` changes on `main`, after the
Deno tests pass. It needs the repo secret `SUPABASE_ACCESS_TOKEN`; without it
the job skips.

Manual deploy (same result): `supabase functions deploy --project-ref kacnvchwfwvpkkyhyupb`
from the repo root, so `supabase/config.toml` is picked up. Never pass
`--no-verify-jwt` by hand; config.toml sets it per function.

## Database migrations

New migration = new file in `supabase/migrations/`, tested by
`scripts/test-migrations.mjs` (CI runs it). Apply it with `supabase db push --linked`
(after `supabase link --project-ref kacnvchwfwvpkkyhyupb`), or in the SQL Editor followed by
`supabase migration repair --status applied <version> --linked`.

Migration history was repaired on 2026-12-03 (all repo versions marked applied after
checking their changes in the live database). `supabase db push --linked` is safe to use:
run `supabase db push --dry-run --linked` first and apply only what it lists.

## Scheduled jobs (GitHub Actions, default branch `main`)

grants-update (04:17 + backup 13:43 UTC), weekly-digest (Mon 06:23),
lead-digest (07:10, also the data-freshness alarm), db-backup.

## Before every release

    node --test scripts/*.test.mjs scripts/monitor/*.test.mjs
    PGLITE_PATH=… node scripts/test-migrations.mjs
    (cd supabase/functions && deno test -A --no-check */test.ts _shared/*.test.ts _shared/*_test.ts)

Bump `?v=rNN` in the pages when CSS/JS change (assets are cached for 7 days).
