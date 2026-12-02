-- Public @username of each account. Stored in lowercase; unique among all accounts.
-- It is null until the person chooses one (the app asks for it on the first visit).
alter table public.app_users
  add column if not exists handle text,
  add column if not exists handle_changed_at timestamptz;

alter table public.app_users drop constraint if exists app_users_handle_format;
alter table public.app_users add constraint app_users_handle_format
  check (handle is null or (
    char_length(handle) between 3 and 20
    and handle ~ '^[a-z0-9]+(_[a-z0-9]+)*$'
    and handle ~ '[a-z]'
  ));

create unique index if not exists app_users_handle_unique
  on public.app_users (handle) where handle is not null;
