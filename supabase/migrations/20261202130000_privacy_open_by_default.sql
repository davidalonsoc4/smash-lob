-- Privacy opens by default: whoever has not chosen anything lets the rest see their level and matches.
-- Finding by @username and friend requests were already open. Each person can close what they want in Privacy.

alter table public.app_users
  alter column privacy_stats set default 'public',
  alter column privacy_friendlies set default 'public',
  alter column privacy_league_matches set default 'public',
  alter column privacy_leagues set default 'public';

-- Only rows still on the old default (nothing chosen) change; whoever already picked something keeps it.
update public.app_users
set privacy_stats = 'public', privacy_friendlies = 'public', privacy_league_matches = 'public', privacy_leagues = 'public'
where privacy_stats = 'private' and privacy_friendlies = 'private' and privacy_league_matches = 'private' and privacy_leagues = 'private';
