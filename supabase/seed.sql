-- LOCAL ONLY sample data, so you can click around before entering real numbers.
-- It runs on the first `supabase start` and on every `supabase db reset`.
-- It is NOT sent to your real project: `supabase db push --remote` skips it.
--
-- Login: demo@cora.local  /  cora-local-demo

do $$
declare
  uid uuid := '00000000-0000-4000-8000-0000000000c0';
  g_acc uuid; g_rec uuid; g_inv uuid; g_credit uuid;
  bca uuid; sea uuid; super uuid; mami uuid; koko uuid; kantor uuid; ajaib uuid; krom uuid; cc uuid; paylater uuid;
  this_month date := date_trunc('month', current_date)::date;
  m date; i int;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
      'demo@cora.local', extensions.crypt('cora-local-demo', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, 'email',
      jsonb_build_object('sub', uid::text, 'email', 'demo@cora.local', 'email_verified', true), now(), now(), now());

  -- Act as the demo user, so "user_id default auth.uid()" fills itself in.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform public.setup_account();

  select id into g_acc from public.wallet_groups where user_id = uid and name = 'Accounts';
  select id into g_rec from public.wallet_groups where user_id = uid and name = 'Receivables';
  select id into g_inv from public.wallet_groups where user_id = uid and name = 'Investment';

  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_acc, 'BCA', 'bank', 2500000, 1) returning id into bca;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_acc, 'SeaBank', 'card', 4000000, 2) returning id into sea;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_acc, 'SuperBank', 'piggy', 1500000, 3) returning id into super;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_rec, 'Mami', 'user', 0, 1) returning id into mami;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_rec, 'Koko', 'user', 1500000, 2) returning id into koko;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_rec, 'Kantor', 'case', 750000, 3) returning id into kantor;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_inv, 'Ajaib', 'up', 1000000, 1) returning id into ajaib;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order) values (g_inv, 'Krom', 'coin', 500000, 2) returning id into krom;
  insert into public.wallet_groups (name, icon) values ('Credit', 'card') returning id into g_credit;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order, counted) values (g_credit, 'Credit card', 'card', -1850000, 1, false) returning id into cc;
  insert into public.wallets (group_id, name, icon, starting_balance, sort_order, counted) values (g_credit, 'Pay later', 'card', -420000, 2, false) returning id into paylater;

  for i in 0..11 loop
    m := (this_month - make_interval(months => i))::date;
    insert into public.transactions (type, amount, wallet_id, to_wallet_id, category_id, description, occurred_on)
    select v.type, v.amount, v.wallet, v.to_wallet,
           (select c.id from public.categories c where c.user_id = uid and c.kind = v.type and c.name = v.cat),
           v.descr, m + v.d
    from (values
      ('income',   7810000 - i * 90000, bca,   null::uuid, 'Salary',      'monthly',            0),
      ('income',   500000,              bca,   null,       'Cash',        'weekly, from Koko',  6),
      ('income',   389602 - i * 7000,   ajaib, null,       'Invest',      'dividend',           9),
      ('income',   500000,              bca,   null,       'Cash',        'weekly, from Koko',  20),
      ('expense',  880000,              bca,   null,       'Installment', 'phone 0% installment', 2),
      ('expense',  219000,              super, null,       'Internet',    'home wifi',          4),
      ('expense',  55300 + i * 4100,    super, null,       'Food',        'nasi padang',        3),
      ('expense',  352826 + i * 21000,  sea,   null,       'Shopping',    'groceries',          7),
      ('expense',  124000 + i * 9000,   super, null,       'Transport',   'KRL and Gojek',      11),
      ('expense',  324709 - i * 11000,  sea,   null,       'Gift',        'wedding envelope',   14),
      ('expense',  130000,              super, null,       'Gift',        'birthday cake',      24),
      ('expense',  57750,               super, null,       'Food',        'soto ebet',          24),
      ('transfer', 1500000,             bca,   sea,        null,          'savings',            1),
      ('transfer', 1000000,             bca,   ajaib,      null,          'monthly investing',  1),
      ('transfer', 700000,              bca,   super,      null,          'daily spending',     1),
      ('transfer', 400000,              bca,   krom,       null,          '',                   15)
    ) as v(type, amount, wallet, to_wallet, cat, descr, d)
    where m + v.d <= current_date;
  end loop;

  insert into public.budgets (category_id, start_month, amount)
  select c.id, (this_month - interval '11 months')::date, v.amount
  from (values ('Installment', 880000), ('Internet', 250000), ('Shopping', 500000), ('Food', 600000), ('Gift', 400000)) v(name, amount)
  join public.categories c on c.user_id = uid and c.kind = 'expense' and c.name = v.name;
end $$;
