-- Privacy settings of each account, friendships and blocks. Everything is read and written by the server only.

-- Who finds the account by its exact @username, who may send it friend requests, and who sees each part of its profile.
-- Defaults keep the profile private; being found by @username is on until the person hides it.
alter table public.app_users
  add column if not exists privacy_find text not null default 'everyone',
  add column if not exists privacy_friend_requests text not null default 'everyone',
  add column if not exists privacy_stats text not null default 'private',
  add column if not exists privacy_friendlies text not null default 'private',
  add column if not exists privacy_league_matches text not null default 'private',
  add column if not exists privacy_leagues text not null default 'private';

alter table public.app_users drop constraint if exists app_users_privacy_check;
alter table public.app_users add constraint app_users_privacy_check check (
  privacy_find in ('everyone', 'hidden')
  and privacy_friend_requests in ('everyone', 'nobody')
  and privacy_stats in ('private', 'friends', 'public')
  and privacy_friendlies in ('private', 'friends', 'public')
  and privacy_league_matches in ('private', 'friends', 'public')
  and privacy_leagues in ('private', 'friends', 'public')
);

-- One row per pair of accounts: the lower id first, so a pair cannot exist twice.
create table if not exists public.friendships (
  user_low uuid not null references public.app_users(id) on delete cascade,
  user_high uuid not null references public.app_users(id) on delete cascade,
  requested_by uuid not null references public.app_users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (user_low, user_high),
  check (user_low < user_high),
  check (requested_by in (user_low, user_high))
);
create index if not exists friendships_user_high_idx on public.friendships (user_high);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.app_users(id) on delete cascade,
  blocked_id uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

alter table public.friendships enable row level security;
alter table public.user_blocks enable row level security;
revoke all on table public.friendships from public, anon, authenticated;
revoke all on table public.user_blocks from public, anon, authenticated;
