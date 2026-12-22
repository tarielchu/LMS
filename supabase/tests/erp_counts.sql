-- The totals for the ERP's map (migration 20261222000000). Made-up accounts; everything is rolled back.
-- psql "<dsn>" -v ON_ERROR_STOP=1 -f supabase/tests/erp_counts.sql   (a database with every migration; never the live one)
begin;
create function pg_temp.ok(what text, good boolean) returns void language plpgsql as $$
begin if good is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.refused(p_key text) returns boolean language plpgsql as $$ begin perform public.erp_counts(p_key); return false; exception when others then return true; end $$;
delete from erp_sync_key where true;
insert into erp_sync_key (key_hash) values (encode(sha256(convert_to('test-key', 'UTF8')), 'hex'));
create temp table before_ as select public.erp_counts('test-key') j;
create function pg_temp.diff(k text) returns bigint language sql as $$ select (public.erp_counts('test-key')->>k)::bigint - (select (j->>k)::bigint from before_) $$;

insert into auth.users (id, email, email_confirmed_at, created_at, updated_at, raw_user_meta_data)
  select pg_temp.u(n), 'cnt' || n || '@local.test', now(), now(), now(), '{"full_name": "x"}' from generate_series(1, 3) n;
insert into courses (id, title, published) values (pg_temp.u(1), 'a', true), (pg_temp.u(2), 'b', true), (pg_temp.u(3), 'draft', false);
insert into enrollments (user_id, course_id, completed_at) values (pg_temp.u(1), pg_temp.u(1), null), (pg_temp.u(1), pg_temp.u(2), null),
  (pg_temp.u(2), pg_temp.u(1), now() - interval '1 day'), (pg_temp.u(3), pg_temp.u(1), now() - interval '30 days');
insert into tests (id, name, mode, status, pass_pct, rules) values (pg_temp.u(1), 't', 'exam', 'published', 60, '[]'), (pg_temp.u(2), 's', 'survey', 'published', 60, '[]'), (pg_temp.u(3), 'd', 'exam', 'draft', 60, '[]');
insert into sessions (id, test_id, name, starts_at, duration_min) values (pg_temp.u(1), pg_temp.u(1), 'past', now() - interval '9 days', 20),
  (pg_temp.u(2), pg_temp.u(1), 'ahead', now() + interval '2 days', 20), (pg_temp.u(3), pg_temp.u(2), 'survey', now() + interval '2 days', 20);
insert into participants (id, session_id, full_name, code) select pg_temp.u(n), pg_temp.u(1), 'x', 'CNT-' || n from generate_series(1, 6) n;
insert into attempts (participant_id, session_id, test_id, question_ids, status, submitted_at, score, max_score) values
  (pg_temp.u(1), pg_temp.u(1), pg_temp.u(1), '{}', 'done', now() - interval '1 day', 6, 10),
  (pg_temp.u(2), pg_temp.u(1), pg_temp.u(1), '{}', 'done', now() - interval '1 day', 5, 10),
  (pg_temp.u(3), pg_temp.u(1), pg_temp.u(1), '{}', 'terminated', now() - interval '1 day', 9, 10),
  (pg_temp.u(4), pg_temp.u(1), pg_temp.u(1), '{}', 'done', now() - interval '20 days', 9, 10),
  (pg_temp.u(5), pg_temp.u(1), pg_temp.u(1), '{}', 'run', null, null, null),
  (pg_temp.u(6), pg_temp.u(1), pg_temp.u(2), '{}', 'done', now() - interval '1 day', 1, 1);

select pg_temp.ok('learners: the three new', pg_temp.diff('learners') = 3);
select pg_temp.ok('courses: a draft is not counted', pg_temp.diff('courses') = 2);
select pg_temp.ok('studying: a person once, however many courses', pg_temp.diff('studying') = 1);
select pg_temp.ok('finished: all, and this week''s', pg_temp.diff('finished') = 2 and pg_temp.diff('finished_week') = 1);
select pg_temp.ok('tests and sessions: no draft, no survey, none past', pg_temp.diff('tests') = 1 and pg_temp.diff('sessions_ahead') = 1);
select pg_temp.ok('taken: handed in or ended, not running, no survey', pg_temp.diff('taken') = 4 and pg_temp.diff('taken_week') = 3);
select pg_temp.ok('passed: at the mark, not one that was ended', pg_temp.diff('passed_week') = 1);
select pg_temp.ok('whole numbers only', (select bool_and(jsonb_typeof(value) = 'number') from jsonb_each(public.erp_counts('test-key'))));
set local role anon;
select pg_temp.ok('not signed in, without the key: refused', pg_temp.refused(null) and pg_temp.refused('') and pg_temp.refused('x') and not pg_temp.refused('test-key'));
reset role;
rollback;
