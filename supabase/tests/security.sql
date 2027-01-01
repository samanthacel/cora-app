-- Proves the privacy rules on your LOCAL database. Run it with: npm run db:test
-- It creates two throwaway users, attacks one from the other, then removes both.
-- Any broken rule stops it with an error that starts with "FAILED".
-- (Keep this file as one single statement: the Supabase CLI runs one at a time.)

do $$
declare
  alice uuid := gen_random_uuid();
  mallory uuid := gen_random_uuid();
  a_group uuid; a_wallet uuid; a_wallet2 uuid; a_food uuid; a_salary uuid; m_group uuid;
  n bigint;
  t text;
begin
  insert into auth.users (id, aud, role, email) values
    (alice, 'authenticated', 'authenticated', alice || '@test.local'),
    (mallory, 'authenticated', 'authenticated', mallory || '@test.local');

  -- Alice sets up data
  perform set_config('request.jwt.claims', jsonb_build_object('sub', alice, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
  perform public.setup_account();
  perform public.setup_account(); -- twice on purpose: must not duplicate
  select count(*) into n from public.categories;
  if n <> 14 then raise exception 'FAILED: setup ran twice, % categories', n; end if;
  select id into a_group from public.wallet_groups where name = 'Accounts';
  insert into public.wallets (group_id, name, starting_balance) values (a_group, 'A1', 1000) returning id into a_wallet;
  insert into public.wallets (group_id, name, starting_balance) values (a_group, 'A2', 0) returning id into a_wallet2;
  select count(*) into n from public.wallets where id in (a_wallet, a_wallet2) and counted;
  if n <> 2 then raise exception 'FAILED: new wallets do not default to counted = true'; end if;
  select id into a_food from public.categories where name = 'Food';
  select id into a_salary from public.categories where name = 'Salary';
  insert into public.transactions (type, amount, wallet_id, category_id, occurred_on) values ('expense', 300, a_wallet, a_food, '2026-12-10');
  insert into public.transactions (type, amount, wallet_id, category_id, occurred_on) values ('income', 5000, a_wallet, a_salary, '2026-12-11');
  insert into public.transactions (type, amount, wallet_id, to_wallet_id, occurred_on) values ('transfer', 700, a_wallet, a_wallet2, '2026-12-12');

  -- The arithmetic
  select balance into n from public.wallet_balances where wallet_id = a_wallet;
  if n <> 5000 then raise exception 'FAILED: wallet 1 balance is %, expected 5000', n; end if;
  select balance into n from public.wallet_balances where wallet_id = a_wallet2;
  if n <> 700 then raise exception 'FAILED: wallet 2 balance is %, expected 700', n; end if;
  if public.balance_before('2027-01-01') <> 5700 then raise exception 'FAILED: a transfer changed net worth'; end if;
  select sum(income - expense) into n from public.cash_flow('2026-12-01', '2026-12-31', 'day');
  if n <> 4700 then raise exception 'FAILED: monthly net is %, expected 4700', n; end if;

  -- Counted net worth leaves out uncounted wallets (A2 = 700 left out of 5700 -> 5000)
  update public.wallets set counted = false where id = a_wallet2;
  if public.net_worth_before('2027-01-01') <> 5000 then raise exception 'FAILED: net_worth_before counted wrong balance'; end if;
  select sum(delta) into n from public.net_worth_flow('2026-12-01', '2026-12-31', 'day');
  if n <> 4000 then raise exception 'FAILED: net_worth_flow December delta is %, expected 4000', n; end if;
  select sum(delta) into n from public.net_worth_flow('2026-12-12', '2026-12-12', 'day');
  if n <> -700 then raise exception 'FAILED: net_worth_flow Dec 12 delta is %, expected -700', n; end if;
  select sum(entries) into n from public.net_worth_flow('2026-12-12', '2026-12-12', 'day');
  if n <> 1 then raise exception 'FAILED: net_worth_flow Dec 12 entries is %, expected 1', n; end if;
  select count(*) into n from public.net_worth_flow('2026-12-01', '2026-12-31', 'month');
  if n <> 1 then raise exception 'FAILED: net_worth_flow month buckets is %, expected 1', n; end if;
  update public.wallets set counted = true where id = a_wallet2;

  -- Wrong shapes are refused
  begin
    insert into public.transactions (type, amount, wallet_id, category_id, occurred_on) values ('expense', 1, a_wallet, a_salary, '2026-12-10');
    set constraints all immediate;
    raise exception 'FAILED: an expense accepted an income category';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.transactions (type, amount, wallet_id, to_wallet_id, occurred_on) values ('transfer', 1, a_wallet, a_wallet, '2026-12-10');
    raise exception 'FAILED: a wallet could transfer to itself';
  exception when check_violation then null; end;
  begin
    delete from public.wallets where id = a_wallet;
    set constraints all immediate;
    raise exception 'FAILED: a wallet with history could be deleted';
  exception when foreign_key_violation then null; end;
  set constraints all deferred;

  -- Mallory, a different signed-in user, attacks
  perform set_config('request.jwt.claims', jsonb_build_object('sub', mallory, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  foreach t in array array['settings','wallet_groups','wallets','categories','transactions','budgets','wallet_entries','wallet_balances'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'FAILED: a stranger can read % rows of %', n, t; end if;
  end loop;
  if public.balance_before('2030-01-01') <> 0 then raise exception 'FAILED: a stranger can see a balance'; end if;
  select count(*) into n from public.search_transactions('food');
  if n <> 0 then raise exception 'FAILED: a stranger can search'; end if;
  update public.wallets set name = 'hacked'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: a stranger can edit'; end if;
  update public.wallets set counted = false where id = a_wallet; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: a stranger can change counted'; end if;
  delete from public.transactions; get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAILED: a stranger can delete'; end if;
  begin
    insert into public.wallet_groups (user_id, name) values (alice, 'planted');
    raise exception 'FAILED: a stranger can plant rows in another account';
  exception when insufficient_privilege then null; end;
  perform public.setup_account();
  if public.net_worth_before('2027-01-01') <> 0 then raise exception 'FAILED: a stranger can see a counted net worth'; end if;
  select count(*) into n from public.net_worth_flow('2026-12-01', '2026-12-31', 'day') f where f.delta <> 0 or f.entries <> 0;
  if n <> 0 then raise exception 'FAILED: a stranger sees non-zero net_worth_flow rows'; end if;
  begin
    insert into public.wallets (group_id, name) values (a_group, 'pointing at Alice');
    set constraints all immediate;
    raise exception 'FAILED: a stranger can link to another account''s row';
  exception when foreign_key_violation then null; end;
  set constraints all deferred;

  -- Nobody signed in at all
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
  foreach t in array array['settings','wallet_groups','wallets','categories','transactions','budgets','wallet_entries','wallet_balances'] loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      raise exception 'FAILED: logged-out visitors can query %', t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin
    perform public.balance_before('2030-01-01');
    raise exception 'FAILED: logged-out visitors can call functions';
  exception when insufficient_privilege then null; end;
  begin
    perform public.net_worth_before('2030-01-01');
    raise exception 'FAILED: logged-out visitors can call net_worth_before';
  exception when insufficient_privilege then null; end;
  begin
    perform f.delta from public.net_worth_flow('2026-12-01', '2026-12-31', 'day') f;
    raise exception 'FAILED: logged-out visitors can call net_worth_flow';
  exception when insufficient_privilege then null; end;

  -- Alice turns on two-step login: a password-only session must now see nothing
  perform set_config('role', 'none', true);
  insert into auth.mfa_factors (id, user_id, factor_type, status, secret, created_at, updated_at)
  values (gen_random_uuid(), alice, 'totp', 'verified', 'x', now(), now());
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', alice, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  select count(*) into n from public.transactions;
  if n <> 0 then raise exception 'FAILED: a stolen password reads data without the second step'; end if;
  begin
    insert into public.wallet_groups (name) values ('no second step');
    raise exception 'FAILED: a stolen password writes data without the second step';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', alice, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into n from public.transactions;
  if n <> 3 then raise exception 'FAILED: Alice lost access after the second step (% rows)', n; end if;

  -- Transfers between counted and uncounted wallets move counted net worth; counted -> counted does not
  update public.wallets set counted = false where id = a_wallet2;
  n := public.net_worth_before('2027-01-01');
  insert into public.transactions (type, amount, wallet_id, to_wallet_id, occurred_on) values ('transfer', 1200, a_wallet, a_wallet2, '2027-01-05');
  if public.net_worth_before('2027-01-06') <> n - 1200 then raise exception 'FAILED: counted to uncounted transfer did not lower net worth by 1200'; end if;
  update public.wallets set counted = true where id = a_wallet2;
  insert into public.transactions (type, amount, wallet_id, to_wallet_id, occurred_on) values ('transfer', 800, a_wallet2, a_wallet, '2027-01-10');
  if public.net_worth_before('2027-01-11') - public.net_worth_before('2027-01-10') <> 0 then raise exception 'FAILED: counted to counted transfer changed net worth'; end if;

  -- Deleting an account removes all of its data
  perform set_config('role', 'none', true);
  delete from auth.users where id in (alice, mallory);
  set constraints all immediate;
  select count(*) into n from public.transactions where user_id in (alice, mallory);
  if n <> 0 then raise exception 'FAILED: data stayed behind after deleting the account'; end if;

end $$;
