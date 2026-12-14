-- Polish round, 14.12.2026. Only adds or replaces functions and policies: safe to run while the older site is live.

-- 1. Taking a course out of the catalogue must not hide it from people already enrolled: their home page, plan and
--    history list it. Lesson text and video stay closed (lms_lesson_content still asks for a published course).
drop policy if exists "read published courses" on public.courses;
create policy "read published courses" on public.courses for select
  using (published or trainer_id = auth.uid() or public.my_role() = 'admin' or public.is_enrolled(id));
drop policy if exists "read sessions" on public.course_sessions;
create policy "read sessions" on public.course_sessions for select using (
  public.is_course_staff(course_id) or public.is_enrolled(course_id)
  or exists (select 1 from courses c where c.id = course_id and c.published));

-- 2. Quiz answers are graded and counted by question, not by "position": after a question is deleted the positions
--    have gaps, so the wrong-answer statistics counted the neighbour's answer.
alter table public.quiz_attempts add column if not exists question_ids uuid[];

create or replace function public.submit_quiz(p_lesson uuid, p_answers integer[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  total integer; ok integer; pct integer; res jsonb; pre boolean;
  correct integer[]; ids uuid[];
begin
  select array_agg(correct_index order by position, id), array_agg(id order by position, id)
    into correct, ids from quiz_questions where lesson_id = p_lesson;
  total := coalesce(array_length(correct, 1), 0);
  if total = 0 then raise exception 'ამ ქვიზს ჯერ კითხვები არ აქვს'; end if;
  if coalesce(array_length(p_answers, 1), 0) <> total then
    raise exception 'ქვიზი შეიცვალა. განაახლე გვერდი და უპასუხე თავიდან';
  end if;
  select count(*) into ok from generate_subscripts(correct, 1) i where p_answers[i] = correct[i];
  pct := round(100.0 * ok / total);
  res := public._complete_lesson(auth.uid(), p_lesson, pct);
  insert into quiz_attempts (user_id, lesson_id, answers, question_ids, score_pct) values (auth.uid(), p_lesson, p_answers, ids, pct);
  -- the key of the test taken before the course would give away the one after it
  select coalesce(quiz_role, '') = 'pre' into pre from lessons where id = p_lesson;
  return res || jsonb_build_object('score_pct', pct)
    || case when (res->>'passed')::boolean and not pre then jsonb_build_object('correct', to_jsonb(correct)) else '{}'::jsonb end;
end $$;

-- The place of a question in an attempt. Attempts made before this file did not keep the questions: they count only
-- while the quiz still has as many questions as were answered.
create or replace function public._answer_slot(a public.quiz_attempts, q uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case
    when a.question_ids is not null then array_position(a.question_ids, q)
    when array_length(a.answers, 1) = (select count(*) from quiz_questions x where x.lesson_id = a.lesson_id)
      then (select n::int from (select id, row_number() over (order by position, id) n from quiz_questions x where x.lesson_id = a.lesson_id) z where z.id = q)
  end
$$;
revoke all on function public._answer_slot(public.quiz_attempts, uuid) from public, anon, authenticated;

create or replace function public.lms_question_stats(p_course uuid)
returns table (question_id uuid, lesson_title text, prompt text, topic text, attempts bigint, wrong bigint)
language sql stable security definer set search_path = public as $$
  select q.id, l.title, q.prompt, q.topic, count(s.slot),
         count(s.slot) filter (where s.answers[s.slot] is distinct from q.correct_index)
  from quiz_questions q join lessons l on l.id = q.lesson_id
  left join lateral (select a.answers, public._answer_slot(a, q.id) slot from quiz_attempts a where a.lesson_id = q.lesson_id) s on true
  where l.course_id = p_course and public.is_course_staff(p_course)
  group by q.id, l.title, q.prompt, q.topic
  order by 6 desc, 5 desc
$$;

create or replace function public.lms_my_weak_topics()
returns table (topic text, total bigint, wrong bigint)
language sql stable security definer set search_path = public as $$
  with last as (
    select distinct on (lesson_id) id from quiz_attempts where user_id = auth.uid() order by lesson_id, created_at desc
  ), s as (
    select coalesce(q.topic, l.title) topic, q.correct_index, a.answers, public._answer_slot(a, q.id) slot
    from last join quiz_attempts a on a.id = last.id
    join quiz_questions q on q.lesson_id = a.lesson_id join lessons l on l.id = q.lesson_id
  )
  select topic, count(*), count(*) filter (where answers[slot] is distinct from correct_index)
  from s where slot is not null group by 1 order by 3 desc, 2 desc
$$;

-- 3. A certificate keeps the name, course and hours it was issued with: until now a later change of the profile's
--    name changed the certificate too. Only an administrator corrects a name on it (admin_set_name).
alter table public.certificates
  add column if not exists full_name text, add column if not exists course_title text, add column if not exists hours numeric;
update public.certificates ce set full_name = nullif(p.full_name, ''), course_title = c.title, hours = c.hours
  from public.profiles p, public.courses c
  where p.id = ce.user_id and c.id = ce.course_id and ce.course_title is null;

create or replace function public.lms_verify_certificate(p_code text)
returns table (full_name text, course_title text, hours numeric, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select coalesce(ce.full_name, p.full_name), coalesce(ce.course_title, c.title), coalesce(ce.hours, c.hours), ce.issued_at
  from certificates ce join profiles p on p.id = ce.user_id join courses c on c.id = ce.course_id
  where ce.code = upper(trim(p_code))
$$;

-- Course finished: the certificate and the 100 XP once, also when a lesson added later is completed.
create or replace function public._finish_course(uid uuid, p_course uuid) returns text
language plpgsql security definer set search_path = public as $$
declare cert text; first_time boolean;
begin
  if not exists (select 1 from lessons where course_id = p_course)
     or exists (select 1 from lessons l where l.course_id = p_course
                and not exists (select 1 from lesson_progress lp where lp.user_id = uid and lp.lesson_id = l.id)) then
    return null;
  end if;
  update enrollments set completed_at = now() where user_id = uid and course_id = p_course and completed_at is null;
  first_time := found;
  insert into certificates (code, user_id, course_id, full_name, course_title, hours)
    select 'EMF-' || upper(substr(md5(uid::text || p_course::text), 1, 8)), uid, p_course, nullif(p.full_name, ''), c.title, c.hours
    from profiles p, courses c where p.id = uid and c.id = p_course
    on conflict (user_id, course_id) do nothing;
  select code into cert from certificates where user_id = uid and course_id = p_course;
  if first_time then
    insert into xp_events (user_id, amount, reason) values (uid, 100, 'კურსი დასრულდა');
    update profiles set xp = xp + 100 where id = uid;
  end if;
  return cert;
end $$;

create or replace function public._after_progress(uid uuid, l public.lessons)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  xp_gain integer := case l.kind when 'video' then 30 when 'reading' then 20 else 40 end;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  before integer; cert text; p public.profiles;
begin
  select * into p from profiles where id = uid;
  before := p.xp;
  insert into xp_events (user_id, amount, reason) values (uid, xp_gain, 'გაკვეთილი: ' || l.title);
  update profiles set
    xp = xp + xp_gain,
    streak_days = case when p.last_active_on = today then p.streak_days
                       when p.last_active_on = today - 1 then p.streak_days + 1 else 1 end,
    last_active_on = today
  where id = uid;
  cert := public._finish_course(uid, l.course_id);
  return jsonb_build_object('passed', true, 'xp', (select xp from profiles where id = uid) - before, 'certificate', cert);
end $$;

-- A deleted lesson can be the last one somebody was missing.
create or replace function public.lms_lesson_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from courses where id = old.course_id) then  -- not while the whole course is being deleted
    perform public._finish_course(e.user_id, old.course_id) from enrollments e
      where e.course_id = old.course_id and e.completed_at is null;
  end if;
  return old;
end $$;
drop trigger if exists lms_lesson_deleted on public.lessons;
create trigger lms_lesson_deleted after delete on public.lessons for each row execute function public.lms_lesson_deleted();
revoke all on function public._finish_course(uuid, uuid), public.lms_lesson_deleted(), public._after_progress(uuid, public.lessons)
  from public, anon, authenticated;

-- 4. The administrator corrects a person's name, on the profile and on the certificates already issued.
create or replace function public.admin_set_name(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'მხოლოდ ადმინისტრატორს შეუძლია'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 150 then raise exception 'ჩაწერე სახელი და გვარი'; end if;
  update profiles set full_name = trim(p_name) where id = p_user;
  update certificates set full_name = trim(p_name) where user_id = p_user;
end $$;
revoke all on function public.admin_set_name(uuid, text) from public, anon;
grant execute on function public.admin_set_name(uuid, text) to authenticated;

-- 5. The exam lesson: the trainer picks a session of the testing platform from a list instead of pasting its ID,
--    and sees the one already chosen.
create or replace function public.lms_exam_sessions()
returns table (id uuid, name text, test_name text, starts_at timestamptz, closes_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, t.name, s.starts_at,
         case when t.mode in ('exam', 'adaptive', 'section')
              then least(coalesce(s.ends_at, 'infinity'), s.starts_at + make_interval(mins => s.entry_window_min)) else s.ends_at end
  from sessions s join tests t on t.id = s.test_id
  where public.my_role() in ('trainer', 'admin') and not s.preview
  order by s.starts_at desc limit 200
$$;
revoke all on function public.lms_exam_sessions() from public, anon;
grant execute on function public.lms_exam_sessions() to authenticated;

drop function if exists public.lms_course_contents(uuid);
create function public.lms_course_contents(p_course uuid)
returns table (lesson_id uuid, body text, video_url text, exam_session_id uuid)
language sql stable security definer set search_path = public as $$
  select l.id, l.body, l.video_url, l.exam_session_id from lessons l
  where l.course_id = p_course and public.is_course_staff(p_course)
$$;
revoke all on function public.lms_course_contents(uuid) from public, anon;
grant execute on function public.lms_course_contents(uuid) to authenticated;

-- 6. The right answers of a course's quizzes, for its own trainer's editing form (the table does not give them out).
create or replace function public.lms_quiz_keys(p_course uuid)
returns table (question_id uuid, correct_index integer)
language sql stable security definer set search_path = public as $$
  select q.id, q.correct_index from quiz_questions q join lessons l on l.id = q.lesson_id
  where l.course_id = p_course and public.is_course_staff(p_course)
$$;
revoke all on function public.lms_quiz_keys(uuid) from public, anon;
grant execute on function public.lms_quiz_keys(uuid) to authenticated;

-- 7. A free preview is open to visitors without an account, so its uploaded video must be too
--    (for them can_read_material is true only for the video of a preview lesson of a published course).
grant execute on function public.can_read_material(text) to anon;
drop policy if exists "visitors read preview videos" on storage.objects;
create policy "visitors read preview videos" on storage.objects for select to anon
  using (bucket_id = 'materials' and public.can_read_material(name));

-- 8. Exam lessons. The trainer attached another session: the learner got the code of the old, closed one for ever.
--    An exam stopped by the proctor never came back to the LMS. A question without an answer key (its score stays
--    empty) counted as "waiting for the grader", so the lesson could not be completed.
alter table public.exam_links drop constraint if exists exam_links_user_id_lesson_id_key;
create index if not exists exam_links_user_lesson on public.exam_links (user_id, lesson_id);
create or replace function public.start_exam(p_lesson uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  l lessons; pr profiles; pid uuid; c text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into l from lessons where id = p_lesson;
  if not found or l.kind <> 'exam' or l.exam_session_id is null then raise exception 'not an exam lesson'; end if;
  if not exists (select 1 from enrollments where user_id = uid and course_id = l.course_id) then
    raise exception 'not enrolled';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || p_lesson::text, 0)); -- two clicks: one code
  select p.code into c from exam_links x join participants p on p.id = x.participant_id
    where x.user_id = uid and x.lesson_id = p_lesson and p.session_id = l.exam_session_id
    order by x.created_at desc limit 1;
  if c is not null then return c; end if;

  select * into pr from profiles where id = uid;
  c := 'LMS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into participants (session_id, full_name, email, code)
    values (l.exam_session_id, pr.full_name, pr.email, c)
    returning id into pid;
  insert into exam_links (participant_id, user_id, lesson_id) values (pid, uid, p_lesson);
  return c;
end $$;

create or replace function public.lms_sync_attempt()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  x exam_links; pass numeric; pct numeric; ok boolean;
begin
  if new.status not in ('done', 'terminated') then return new; end if;
  select * into x from exam_links where participant_id = new.participant_id;
  if not found then return new; end if;
  begin
    select pass_pct into pass from tests where id = new.test_id;
    pct := case when coalesce(new.max_score, 0) > 0 then 100 * new.score / new.max_score else 0 end;
    ok := new.status = 'done' and pct >= coalesce(pass, 70)
          and not exists (select 1 from answers a join questions q on q.id = a.question_id
                          where a.attempt_id = new.id and a.score is null and q.type in ('short', 'essay', 'file', 'code'));
    insert into exam_results (user_id, lesson_id, attempt_id, score, max_score, passed)
      values (x.user_id, x.lesson_id, new.id, new.score, new.max_score, ok)
      on conflict (attempt_id) do update
        set score = excluded.score, max_score = excluded.max_score, passed = excluded.passed, received_at = now();
    if ok then perform _complete_lesson(x.user_id, x.lesson_id, round(pct)::int); end if;
  exception when others then
    raise warning 'lms_sync_attempt failed for attempt %: %', new.id, sqlerrm;
  end;
  return new;
end $$;
