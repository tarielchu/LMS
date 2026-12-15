-- Who is signed out when an ERP account is shut (migration 20261218000000). Made-up accounts; everything is rolled back.
-- psql "<dsn>" -v ON_ERROR_STOP=1 -f supabase/tests/erp_shut_accounts.sql   (a database with every migration; never the live one)
begin;
create function pg_temp.ok(what text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;   -- the LMS account
create function pg_temp.e(n int) returns uuid language sql as $$ select ('00000000-0000-4000-9000-00000000000' || n)::uuid $$;   -- the ERP account
create function pg_temp.left_(n int) returns bigint language sql as $$ select count(*) from auth.sessions where user_id = pg_temp.u(n) $$;
create function pg_temp.sync(p_staff jsonb) returns jsonb language sql as $$
  select public.erp_catalog_sync(jsonb_build_object('version', 1, 'courses', '[{"id": 999001, "title": "x"}]'::jsonb) || case when p_staff is null then '{}' else jsonb_build_object('staff', p_staff) end, 'test-key') $$;

delete from erp_account where true;
delete from erp_sync_key where true;
insert into erp_sync_key (key_hash) values (encode(sha256(convert_to('test-key', 'UTF8')), 'hex'));
-- 1 open in the ERP, 2 will be shut, 3 an ordinary learner, 4 a learner on the list of nothing, with two sessions
insert into auth.users (id, email, email_confirmed_at, created_at, updated_at, raw_user_meta_data)
  select pg_temp.u(n), 'shut' || n || '@local.test', now(), now(), now(), '{"full_name": "x"}' from generate_series(1, 4) n;
insert into erp_account (erp_id, user_id) values (pg_temp.e(1), pg_temp.u(1)), (pg_temp.e(2), pg_temp.u(2));
insert into auth.sessions (id, user_id) select gen_random_uuid(), pg_temp.u(n) from generate_series(1, 4) n, generate_series(1, 2);
update profiles set role = 'trainer' where id = pg_temp.u(2);
create temp table before_ as select (select count(*) from auth.users) u, (select count(*) from profiles) p, (select count(*) from enrollments) n, (select count(*) from courses) c;

select pg_temp.ok('no "staff" in the answer: nobody', (select not pg_temp.sync(null) ? 'shut') and pg_temp.left_(1) = 2 and pg_temp.left_(2) = 2);
select pg_temp.ok('an empty list: nobody', (select not pg_temp.sync('[]') ? 'shut') and pg_temp.left_(1) = 2 and pg_temp.left_(2) = 2);
select pg_temp.ok('not a list: nobody', (select not pg_temp.sync('"x"') ? 'shut') and (select not pg_temp.sync('null') ? 'shut') and pg_temp.left_(2) = 2);
select pg_temp.ok('something in the list is not an id: nobody', (select not pg_temp.sync(jsonb_build_array(pg_temp.e(1), 'x')) ? 'shut')
  and (select not pg_temp.sync(jsonb_build_array(pg_temp.e(1), null)) ? 'shut') and pg_temp.left_(2) = 2);
select pg_temp.ok('both open: nobody', (select pg_temp.sync(jsonb_build_array(pg_temp.e(1), pg_temp.e(2))) @> '{"staff": 2, "shut": 0, "ended": 0}') and pg_temp.left_(1) = 2 and pg_temp.left_(2) = 2);

select pg_temp.ok('one shut: counted with its sessions', (select pg_temp.sync(jsonb_build_array(pg_temp.e(1))) @> '{"staff": 1, "shut": 1, "ended": 2, "courses": 1}'));
select pg_temp.ok('the shut one is signed out', pg_temp.left_(2) = 0);
select pg_temp.ok('the open one is not', pg_temp.left_(1) = 2);
select pg_temp.ok('people without an ERP account are not', pg_temp.left_(3) = 2 and pg_temp.left_(4) = 2);
select pg_temp.ok('the account, its link and role stay', (select role = 'trainer' from profiles where id = pg_temp.u(2)) and exists (select 1 from erp_account where erp_id = pg_temp.e(2) and shut_at is not null));
select pg_temp.ok('no account, enrolment or course is gone', (select u = (select count(*) from auth.users) and p = (select count(*) from profiles) and n = (select count(*) from enrollments) and c = (select count(*) from courses) from before_));

insert into auth.sessions (id, user_id) values (gen_random_uuid(), pg_temp.u(2));
select pg_temp.ok('a later sign-in with their own password is not cut off', (select pg_temp.sync(jsonb_build_array(pg_temp.e(1))) @> '{"shut": 0, "ended": 0}') and pg_temp.left_(2) = 1);

select pg_temp.ok('opened again: nobody is signed out', (select pg_temp.sync(jsonb_build_array(pg_temp.e(1), pg_temp.e(2))) @> '{"shut": 0, "ended": 0}') and pg_temp.left_(2) = 1);
select pg_temp.ok('opened again: no longer shut', (select shut_at is null from erp_account where erp_id = pg_temp.e(2)));   -- a statement of its own: one sees the rows as they were at its start
select pg_temp.ok('shut a second time: signed out again', (select pg_temp.sync(jsonb_build_array(pg_temp.e(1))) @> '{"shut": 1, "ended": 1}') and pg_temp.left_(2) = 0);
select public.erp_account_link(pg_temp.e(2), pg_temp.u(2), 'x');
select pg_temp.ok('an ERP sign-in between two renewals opens it', (select shut_at is null from erp_account where erp_id = pg_temp.e(2)));
select pg_temp.ok('only the database itself may call it', not has_function_privilege('anon', 'public._erp_shut_accounts(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public._erp_shut_accounts(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.erp_account_link(uuid, uuid, text, boolean)', 'execute'));
rollback;
