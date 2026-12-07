begin;
select plan(35);

insert into auth.users (id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
 ('f1000000-0000-4000-8000-000000000001','authenticated','authenticated','rls-a@example.test','', '{"provider":"email","providers":["email"]}', '{}', now(), now()),
 ('f1000000-0000-4000-8000-000000000002','authenticated','authenticated','rls-b@example.test','', '{"provider":"email","providers":["email"]}', '{}', now(), now());

insert into public.finance_state (user_id, revision, payload) values
 ('f1000000-0000-4000-8000-000000000001',1,'{"accounts":[{"id":"a","name":"A","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-12-07"}],"transactions":[],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":100,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[]}'),
 ('f1000000-0000-4000-8000-000000000002',1,'{"accounts":[{"id":"b","name":"B","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-12-07"}],"transactions":[],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":200,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[]}');

select ok((select relrowsecurity from pg_class where oid='public.finance_state'::regclass),'RLS is enabled');
select ok(has_table_privilege('authenticated','public.finance_state','SELECT'),'authenticated can read through RLS');
select ok(not has_table_privilege('authenticated','public.finance_state','INSERT'),'authenticated cannot insert directly');
select ok(not has_table_privilege('authenticated','public.finance_state','UPDATE'),'authenticated cannot update directly');
select ok(not has_table_privilege('authenticated','public.finance_state','DELETE'),'authenticated cannot delete directly');
select ok(not has_table_privilege('anon','public.finance_state','SELECT'),'anon cannot read');
select ok(has_function_privilege('authenticated','public.save_finance_state(bigint,jsonb)','EXECUTE'),'authenticated can execute the save RPC');
select ok(not has_function_privilege('anon','public.save_finance_state(bigint,jsonb)','EXECUTE'),'anon cannot execute the save RPC');

set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims',jsonb_build_object('sub','f1000000-0000-4000-8000-000000000001','role','authenticated','auth_time',floor(extract(epoch from now()))::bigint)::text,true);
select is((select count(*)::integer from public.finance_state),1,'user A reads only its own row');
select is((select count(*)::integer from public.finance_state where user_id='f1000000-0000-4000-8000-000000000002'),0,'user A cannot read user B');
select throws_ok($sql$insert into public.finance_state(user_id,revision,payload) values ('f1000000-0000-4000-8000-000000000001',1,'{}')$sql$,'42501',null,'direct INSERT is denied');
select throws_ok($sql$update public.finance_state set revision=revision+1 where user_id='f1000000-0000-4000-8000-000000000001'$sql$,'42501',null,'direct UPDATE is denied');
select throws_ok($sql$delete from public.finance_state where user_id='f1000000-0000-4000-8000-000000000001'$sql$,'42501',null,'direct DELETE is denied');
select is((select revision::integer from public.save_finance_state(1,'{"accounts":[{"id":"a","name":"A2","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-12-07"}],"transactions":[],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":101,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[]}')),2,'RPC atomically increments the expected revision');
select throws_ok($sql$select * from public.save_finance_state(2,$payload${"accounts":[{"id":"a","name":"A","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-12-07"}],"transactions":[],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":101,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[],"user_id":"f1000000-0000-4000-8000-000000000002"}$payload$::jsonb)$sql$,'22023',null,'RPC rejects a forged owner field');
select throws_ok($sql$select * from public.save_finance_state(2,'{}'::jsonb)$sql$,'22023',null,'RPC rejects malformed JSON shape');
select throws_ok($sql$select * from public.save_finance_state(2,$payload${"accounts":[{"id":"a","name":"A","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-12-07"}],"transactions":[{"id":"t","description":"bad","amount":-1,"date":"2026-12-07","type":"expense","category":"Casa","account":"a","note":"","shared":false,"personalShare":0}],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":101,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[]}$payload$::jsonb)$sql$,'22023',null,'RPC rejects negative transaction amounts');
select throws_ok($sql$select * from public.save_finance_state(2,$payload${"accounts":[{"id":"a","name":"A","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-02-30"}],"transactions":[],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":101,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[]}$payload$::jsonb)$sql$,'22023',null,'RPC rejects impossible calendar dates');
reset role;
select is((select payload->>'budget' from public.finance_state where user_id='f1000000-0000-4000-8000-000000000002'),'200','user A writes do not alter user B data');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims',jsonb_build_object('sub','f1000000-0000-4000-8000-000000000001','role','authenticated','auth_time',floor(extract(epoch from now()))::bigint)::text,true);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims',jsonb_build_object('sub','f1000000-0000-4000-8000-000000000002','role','authenticated','auth_time',floor(extract(epoch from now()))::bigint)::text,true);
select is((select count(*)::integer from public.finance_state where user_id='f1000000-0000-4000-8000-000000000001'),0,'user B cannot read user A');
select is((select revision::integer from public.save_finance_state(1,'{"accounts":[{"id":"b","name":"B2","type":"checking","openingBalance":0,"balance":0,"updatedAt":"2026-12-07"}],"transactions":[],"settings":{"payDay":27,"advanceWeekends":true,"advanceHolidays":true,"holidays":[],"overrides":{}},"emergencyGoal":6000,"emergencyBalance":0,"budget":201,"warningPercent":80,"financialYearStartMonth":0,"categoryBudgets":{},"investmentValue":0,"investmentPaid":0,"plans":[],"debts":[],"funds":[],"recurringPayments":[],"recurringOccurrences":[]}')),2,'user B can save its own row');
reset role;
select is((select payload->>'budget' from public.finance_state where user_id='f1000000-0000-4000-8000-000000000001'),'101','user B save leaves user A unchanged');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims',jsonb_build_object('sub','f1000000-0000-4000-8000-000000000002','role','authenticated','auth_time',floor(extract(epoch from now()))::bigint)::text,true);
select throws_ok($sql$update public.finance_state set user_id='f1000000-0000-4000-8000-000000000001' where user_id='f1000000-0000-4000-8000-000000000002'$sql$,'42501',null,'client cannot reassign the owner id');
select throws_ok($sql$delete from public.finance_state where user_id='f1000000-0000-4000-8000-000000000001'$sql$,'42501',null,'user B cannot delete user A');

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims',jsonb_build_object('sub','f1000000-0000-4000-8000-000000000001','role','authenticated','auth_time',1)::text,true);
select throws_ok($sql$select * from public.delete_my_account('ELIMINA MYFINANCE')$sql$,'42501',null,'account deletion rejects stale authentication');
select set_config('request.jwt.claims',jsonb_build_object('sub','f1000000-0000-4000-8000-000000000001','role','authenticated','auth_time',floor(extract(epoch from now()))::bigint)::text,true);
select throws_ok($sql$select * from public.delete_my_account('NO')$sql$,'22023',null,'account deletion requires exact confirmation');
select lives_ok($sql$select public.delete_my_account('ELIMINA MYFINANCE')$sql$,'recently reauthenticated owner can delete its account');
select is((select count(*)::integer from public.finance_state),0,'deleted user state is absent immediately');
reset role;
select ok(not exists(select 1 from auth.users where id='f1000000-0000-4000-8000-000000000001'),'deleted Auth identity is absent');
select ok(exists(select 1 from auth.users where id='f1000000-0000-4000-8000-000000000002'),'other Auth identity remains');
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{"role":"anon"}',true);
select throws_ok($sql$select * from public.finance_state$sql$,'42501',null,'anon cannot SELECT');
select throws_ok($sql$insert into public.finance_state(user_id,revision,payload) values ('f1000000-0000-4000-8000-000000000001',1,'{}')$sql$,'42501',null,'anon cannot INSERT');
select throws_ok($sql$update public.finance_state set revision=2$sql$,'42501',null,'anon cannot UPDATE');
select throws_ok($sql$delete from public.finance_state$sql$,'42501',null,'anon cannot DELETE');
select throws_ok($sql$select * from public.save_finance_state(0,'{}'::jsonb)$sql$,'42501',null,'anon cannot execute the save RPC');

reset role;
select * from finish();
rollback;
