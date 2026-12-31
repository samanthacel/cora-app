-- CORA: initial database.
--
-- Ground rules
--   * Money is whole Rupiah in bigint. Never floats.
--   * A transfer is ONE row with a "from" and a "to" wallet.
--   * Balances are never stored; they are starting_balance + movements.
--   * Every table has row level security. A row is visible only to its owner,
--     and once two-step login is on, only to a session that passed step two.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.wallet_groups (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  icon       text not null default 'bank' check (char_length(icon) <= 20),
  sort_order int  not null default 100,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.wallets (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  group_id         uuid not null,
  name             text not null check (char_length(btrim(name)) between 1 and 40),
  icon             text not null default 'bank' check (char_length(icon) <= 20),
  starting_balance bigint not null default 0
                   check (starting_balance between -999999999999 and 999999999999),
  archived         boolean not null default false,
  sort_order       int not null default 100,
  created_at       timestamptz not null default now(),
  unique (user_id, id),
  -- The user_id inside each foreign key makes it impossible to point at
  -- somebody else's row, even by guessing its id.
  foreign key (user_id, group_id) references public.wallet_groups (user_id, id)
    deferrable initially deferred
);

create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('expense', 'income')),
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  icon       text not null default 'dots' check (char_length(icon) <= 20),
  archived   boolean not null default false,
  sort_order int not null default 100,
  created_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, id, kind)
);

create table public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type         text not null check (type in ('expense', 'income', 'transfer')),
  amount       bigint not null check (amount between 1 and 999999999999),
  wallet_id    uuid not null,
  to_wallet_id uuid,
  category_id  uuid,
  description  text not null default '' check (char_length(description) <= 200),
  occurred_on  date not null check (occurred_on between '2000-01-01' and '2100-12-31'),
  created_at   timestamptz not null default now(),

  foreign key (user_id, wallet_id)    references public.wallets (user_id, id) deferrable initially deferred,
  foreign key (user_id, to_wallet_id) references public.wallets (user_id, id) deferrable initially deferred,
  -- Including the type here means an expense can only use an expense category.
  foreign key (user_id, category_id, type) references public.categories (user_id, id, kind)
    deferrable initially deferred,

  constraint transaction_shape check (
    case when type = 'transfer'
      then to_wallet_id is not null and to_wallet_id <> wallet_id and category_id is null
      else to_wallet_id is null and category_id is not null
    end
  )
);

-- A budget counts from start_month. The newest row at or before a month wins.
-- repeats = false: only that one month. amount = 0: budget removed from then on.
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id uuid,  -- null = overall monthly budget
  start_month date not null check (extract(day from start_month) = 1),
  amount      bigint not null check (amount between 0 and 999999999999),
  repeats     boolean not null default true,
  created_at  timestamptz not null default now(),
  unique nulls not distinct (user_id, category_id, start_month),
  foreign key (user_id, category_id) references public.categories (user_id, id)
    on delete cascade
);

create index transactions_by_date      on public.transactions (user_id, occurred_on desc, created_at desc);
create index transactions_by_wallet    on public.transactions (user_id, wallet_id, occurred_on);
create index transactions_by_to_wallet on public.transactions (user_id, to_wallet_id, occurred_on) where to_wallet_id is not null;
create index transactions_by_category  on public.transactions (user_id, category_id);
create index wallets_by_group          on public.wallets (user_id, group_id);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

-- Helper that lives outside the API-visible "public" schema.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- True when this session may read data: either it passed two-step login, or
-- the account has not turned two-step login on.
create function private.mfa_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      );
$$;
revoke all on function private.mfa_ok() from public;
grant execute on function private.mfa_ok() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['settings','wallet_groups','wallets','categories','transactions','budgets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "owner only" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "two-step login when enabled" on public.%I as restrictive for all to authenticated
         using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
    -- Start from zero, then allow only signed-in users. The logged-out role and
    -- the server "secret key" role get nothing, because CORA uses neither.
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Reading: one view and a few functions. All run with the caller's own rights
-- (security invoker), so the policies above always apply.
-- ---------------------------------------------------------------------------

-- One line per wallet touched. A transfer shows up twice: out of one wallet
-- and into the other. "delta" is signed.
create view public.wallet_entries with (security_invoker = true) as
  select id as transaction_id, wallet_id, to_wallet_id as other_wallet_id, type, category_id,
         description, occurred_on, created_at,
         case when type = 'income' then amount else -amount end as delta
  from public.transactions
  union all
  select id, to_wallet_id, wallet_id, type, category_id,
         description, occurred_on, created_at, amount
  from public.transactions
  where type = 'transfer';

create view public.wallet_balances with (security_invoker = true) as
  select w.id as wallet_id,
         (w.starting_balance + coalesce(sum(e.delta), 0))::bigint as balance,
         count(e.transaction_id)::int as entries
  from public.wallets w
  left join public.wallet_entries e on e.wallet_id = w.id
  group by w.id;

-- Income and expenses per day or month, with empty periods filled in.
-- Transfers count towards "entries" only: they are not income or spending.
create function public.cash_flow(p_from date, p_to date, p_bucket text)
returns table (bucket date, income bigint, expense bigint, entries int)
language sql stable security invoker set search_path = '' as $$
  select g::date,
         coalesce(sum(t.amount) filter (where t.type = 'income'), 0)::bigint,
         coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::bigint,
         count(t.id)::int
  from generate_series(
         p_from::timestamp, p_to::timestamp,
         case when p_bucket = 'month' then interval '1 month' else interval '1 day' end) g
  left join public.transactions t
    on t.occurred_on >= g::date
   and t.occurred_on < (g + case when p_bucket = 'month' then interval '1 month' else interval '1 day' end)::date
   and t.occurred_on <= p_to
  group by g
  order by g;
$$;

-- Money in and out of one wallet per day, transfers included.
create function public.wallet_flow(p_wallet uuid, p_from date, p_to date)
returns table (day date, money_in bigint, money_out bigint)
language sql stable security invoker set search_path = '' as $$
  select g::date,
         coalesce(sum(e.delta) filter (where e.delta > 0), 0)::bigint,
         coalesce(-sum(e.delta) filter (where e.delta < 0), 0)::bigint
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  left join public.wallet_entries e on e.wallet_id = p_wallet and e.occurred_on = g::date
  group by g
  order by g;
$$;

-- Balance at the very start of a day, for one wallet or (null) for everything.
create function public.balance_before(p_day date, p_wallet uuid default null)
returns bigint
language sql stable security invoker set search_path = '' as $$
  select (
    coalesce((select sum(w.starting_balance) from public.wallets w
              where p_wallet is null or w.id = p_wallet), 0)
  + coalesce((select sum(e.delta) from public.wallet_entries e
              where e.occurred_on < p_day and (p_wallet is null or e.wallet_id = p_wallet)), 0)
  )::bigint;
$$;

create function public.category_totals(p_from date, p_to date, p_kind text)
returns table (category_id uuid, total bigint)
language sql stable security invoker set search_path = '' as $$
  select t.category_id, sum(t.amount)::bigint
  from public.transactions t
  where t.type = p_kind and p_kind in ('expense', 'income')
    and t.occurred_on between p_from and p_to
  group by t.category_id
  order by 2 desc;
$$;

create function public.budget_status(p_month date)
returns table (category_id uuid, amount bigint, repeats boolean, spent bigint)
language sql stable security invoker set search_path = '' as $$
  with latest as (
    select distinct on (b.category_id) b.category_id, b.amount, b.repeats, b.start_month
    from public.budgets b
    where b.start_month <= p_month
    order by b.category_id, b.start_month desc
  )
  select l.category_id, l.amount, l.repeats,
         coalesce((select sum(t.amount) from public.transactions t
                   where t.type = 'expense'
                     and t.occurred_on >= p_month
                     and t.occurred_on < (p_month + interval '1 month')::date
                     and (l.category_id is null or t.category_id = l.category_id)), 0)::bigint
  from latest l
  where l.amount > 0 and (l.repeats or l.start_month = p_month);
$$;

-- Matches the description, category name or wallet name.
create function public.search_transactions(p_query text)
returns setof public.transactions
language sql stable security invoker set search_path = '' as $$
  select t.*
  from public.transactions t
  left join public.categories c on c.id = t.category_id
  join public.wallets w on w.id = t.wallet_id
  left join public.wallets w2 on w2.id = t.to_wallet_id
  where btrim(p_query) <> ''
    and position(lower(btrim(p_query)) in
        lower(concat_ws(' ', t.description, c.name, w.name, w2.name))) > 0
  order by t.occurred_on desc, t.created_at desc
  limit 100;
$$;

-- First login: starter groups and categories. Does nothing the second time, so
-- anything you delete later stays deleted.
create function public.setup_account() returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.settings (user_id) values (auth.uid()) on conflict do nothing;
  if not found then return; end if;

  insert into public.wallet_groups (name, icon, sort_order) values
    ('Accounts', 'bank', 1), ('Receivables', 'user', 2), ('Investment', 'up', 3);

  insert into public.categories (kind, name, icon, sort_order) values
    ('expense', 'Food', 'food', 1),         ('expense', 'Transport', 'car', 2),
    ('expense', 'Shopping', 'bag', 3),      ('expense', 'Internet', 'wifi', 4),
    ('expense', 'Gift', 'gift', 5),         ('expense', 'Tax', 'receipt', 6),
    ('expense', 'Education', 'cap', 7),     ('expense', 'Installment', 'card', 8),
    ('income', 'Salary', 'coin', 1),        ('income', 'Cash', 'cash', 2),
    ('income', 'Bonus', 'star', 3),         ('income', 'Invest', 'up', 4),
    ('income', 'Refund', 'swap', 5),        ('income', 'Other', 'dots', 6);
end $$;

-- Views and functions: signed-in users only.
revoke all on public.wallet_entries, public.wallet_balances from public, anon, authenticated, service_role;
grant select on public.wallet_entries, public.wallet_balances to authenticated;

do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('cash_flow','wallet_flow','balance_before','category_totals',
                        'budget_status','search_transactions','setup_account')
  loop
    execute format('revoke all on function %s from public, anon, service_role', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
