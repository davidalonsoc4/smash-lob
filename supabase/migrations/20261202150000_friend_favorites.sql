-- Favourites among friends: each side marks the other on its own, so one flag per side of the pair.
-- They only matter to whoever set them (the friendly player picker starts with them).

alter table public.friendships
  add column if not exists favorite_low boolean not null default false,
  add column if not exists favorite_high boolean not null default false;
