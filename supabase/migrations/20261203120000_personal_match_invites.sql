-- Invitation link for a person of a friendly who has no account yet (a name typed by hand).
--
-- The creator shares the link; whoever opens it signs in (or signs up) and takes that place in the match: the
-- participant row is linked to the account in place, so the payments and the pairing of the match stay as they were.
-- The table is reachable exclusively through the service role (server routes): browser roles get no grants and RLS
-- stays enabled with no policies.

create table if not exists public.personal_match_invites (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.personal_matches(id) on delete cascade,
  -- Same key the server gives a person typed by hand: "external:" + the normalised name.
  person_key text not null,
  token text not null,
  created_by_user_id uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_by_user_id uuid references public.app_users(id) on delete set null,
  claimed_at timestamptz,
  constraint personal_match_invites_token_key unique (token),
  constraint personal_match_invites_token_format_check check (token ~ '^[A-Za-z0-9_-]{22}$'),
  constraint personal_match_invites_person_key_check check (person_key like 'external:%' and char_length(person_key) between 10 and 80)
);

-- One open invitation per person of a match; the server reuses it on every request.
create unique index if not exists personal_match_invites_one_open_per_person_idx
  on public.personal_match_invites(match_id, person_key)
  where claimed_at is null;

alter table public.personal_match_invites enable row level security;

revoke all on table public.personal_match_invites from public, anon, authenticated;
grant select, insert, update, delete on table public.personal_match_invites to service_role;
