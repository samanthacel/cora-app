alter table public.wallets add column counted boolean not null default true;

-- opening counted net worth at the start of p_day
create function public.net_worth_before(p_day date) returns bigint
language sql stable security invoker set search_path = '' as $$
  select (
    coalesce((select sum(w.starting_balance) from public.wallets w where w.counted), 0)
  + coalesce((select sum(e.delta) from public.wallet_entries e
              join public.wallets w on w.id = e.wallet_id
              where w.counted and e.occurred_on < p_day), 0)
  )::bigint;
$$;

-- signed change of counted net worth per day or month, empty periods filled in
create function public.net_worth_flow(p_from date, p_to date, p_bucket text)
returns table (bucket date, delta bigint, entries int)
language sql stable security invoker set search_path = '' as $$
  select g::date,
         coalesce(sum(e.delta), 0)::bigint,
         count(e.transaction_id)::int
  from generate_series(
         p_from::timestamp, p_to::timestamp,
         case when p_bucket = 'month' then interval '1 month' else interval '1 day' end) g
  left join (
    select e.wallet_id, e.occurred_on, e.transaction_id, e.delta
    from public.wallet_entries e
    join public.wallets w on w.id = e.wallet_id
    where w.counted
  ) e
    on e.occurred_on >= g::date
   and e.occurred_on < (g + case when p_bucket = 'month' then interval '1 month' else interval '1 day' end)::date
   and e.occurred_on <= p_to
  group by g
  order by g;
$$;

revoke all on function public.net_worth_before(date) from public, anon, service_role;
grant execute on function public.net_worth_before(date) to authenticated;
revoke all on function public.net_worth_flow(date, date, text) from public, anon, service_role;
grant execute on function public.net_worth_flow(date, date, text) to authenticated;
