-- Light Creator: can create leagues like a creator, but with a closed profile of limits
-- (individual leagues only, no tournaments, no fees, no fixed pairs). It is a separate flag so
-- the existing full creator permission (can_create_leagues) keeps its meaning untouched.
alter table public.app_users
  add column if not exists light_creator boolean not null default false;
