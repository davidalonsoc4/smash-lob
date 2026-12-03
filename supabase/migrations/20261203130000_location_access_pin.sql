-- Some courts ask for an access PIN. The catalog only remembers that the place needs one;
-- the PIN itself is typed per match and travels with that match's schedule.
alter table public.padel_locations
  add column if not exists requires_access_pin boolean not null default false;
