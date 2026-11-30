-- Request limits shared by every server instance: one counter per client and scope.
-- Keys are hashes computed by the backend; no address or account is stored.
create table if not exists public.request_rate_limits (
  key text primary key,
  hits integer not null,
  reset_at timestamptz not null
);

alter table public.request_rate_limits enable row level security;
revoke all on table public.request_rate_limits from public, anon, authenticated;

create index if not exists request_rate_limits_reset_at_idx
  on public.request_rate_limits (reset_at);

create or replace function public.server_consume_rate_limit(p_key text, p_window_ms integer)
returns table (hit_count integer, ttl_ms integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_key is null or length(p_key) <> 64
     or p_window_ms is null or p_window_ms < 1 or p_window_ms > 86400000 then
    raise exception 'invalid_rate_limit_request';
  end if;

  -- Occasional bounded cleanup keeps the table small without a scheduled job.
  if random() < 0.01 then
    delete from public.request_rate_limits
    where key in (
      select expired.key from public.request_rate_limits as expired
      where expired.reset_at < v_now
      limit 500
      for update skip locked
    );
  end if;

  return query
  insert into public.request_rate_limits as current_limit (key, hits, reset_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_ms / 1000.0))
  on conflict (key) do update set
    hits = case when current_limit.reset_at <= v_now then 1 else least(current_limit.hits + 1, 1000000) end,
    reset_at = case when current_limit.reset_at <= v_now then excluded.reset_at else current_limit.reset_at end
  returning current_limit.hits,
    greatest(0, ceil(extract(epoch from (current_limit.reset_at - v_now)) * 1000))::integer;
end;
$$;

revoke all on function public.server_consume_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.server_consume_rate_limit(text, integer) to service_role;
