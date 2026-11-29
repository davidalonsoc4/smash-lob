-- Whether a tournament's linked participants can follow it (read only). Off by default,
-- so only the creator and the admins see a tournament until one of them opens it.
-- Access keeps going through the backend; the table's RLS and grants do not change.
alter table public.rapid_tournaments
  add column if not exists players_can_view boolean not null default false;
