-- Tournament administrators granted by hand. Administrators inherited from the source
-- league are derived from league_memberships on every read and are never stored here.
-- Rows are keyed by account because redraws move accounts between player slots.
create table public.rapid_tournament_admins (
  tournament_id uuid not null references public.rapid_tournaments(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  granted_by_user_id uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

create index rapid_tournament_admins_user_idx on public.rapid_tournament_admins (user_id);
create index rapid_tournament_admins_granted_by_idx on public.rapid_tournament_admins (granted_by_user_id);

alter table public.rapid_tournament_admins enable row level security;
revoke all on table public.rapid_tournament_admins from public, anon, authenticated;
grant all on table public.rapid_tournament_admins to service_role;
