-- Engagement: departments, weekly/department boards, discussion, reviews, notes,
-- announcements, mandatory assignments, quiz answer log + topics.

alter table public.profiles add column if not exists department text;
alter table public.quiz_questions add column if not exists topic text;

create or replace function public.is_course_staff(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() = 'admin' or exists (select 1 from courses where id = p_course and trainer_id = auth.uid())
$$;
create or replace function public.is_enrolled(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments where course_id = p_course and user_id = auth.uid())
$$;
grant execute on function public.is_course_staff(uuid), public.is_enrolled(uuid) to authenticated;

-- learner may set own department (whitelisted columns via function)
create or replace function public.set_my_department(p_department text) returns void
language sql security definer set search_path = public as $$
  update profiles set department = nullif(trim(p_department), '') where id = auth.uid()
$$;
revoke all on function public.set_my_department(text) from public, anon;
grant execute on function public.set_my_department(text) to authenticated;

-- Leaderboards ----------------------------------------------------------
create or replace function public.lms_leaderboard_week()
returns table (id uuid, full_name text, department text, xp bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.department, sum(e.amount) xp
  from xp_events e join profiles p on p.id = e.user_id
  where e.created_at > now() - interval '7 days'
  group by p.id order by xp desc limit 50
$$;
create or replace function public.lms_department_board()
returns table (department text, members bigint, xp bigint, week_xp bigint, completions bigint)
language sql stable security definer set search_path = public as $$
  select p.department, count(*), coalesce(sum(p.xp), 0)::bigint, coalesce(sum(w.week_xp), 0)::bigint,
         coalesce(sum(c.n), 0)::bigint
  from profiles p
  left join lateral (select sum(amount) week_xp from xp_events where user_id = p.id and created_at > now() - interval '7 days') w on true
  left join lateral (select count(*) n from enrollments where user_id = p.id and completed_at is not null) c on true
  where p.department is not null
  group by p.department order by 4 desc, 3 desc
$$;
revoke all on function public.lms_leaderboard_week(), public.lms_department_board() from public, anon;
grant execute on function public.lms_leaderboard_week(), public.lms_department_board() to authenticated;

-- Discussion -------------------------------------------------------------
create table public.course_comments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  parent_id uuid references public.course_comments on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.course_comments enable row level security;
create policy "read comments" on public.course_comments for select using (public.is_enrolled(course_id) or public.is_course_staff(course_id));
create policy "write comments" on public.course_comments for insert
  with check (user_id = auth.uid() and (public.is_enrolled(course_id) or public.is_course_staff(course_id)));
create policy "delete comments" on public.course_comments for delete using (user_id = auth.uid() or public.is_course_staff(course_id));

create or replace function public.lms_course_comments(p_course uuid)
returns table (id uuid, parent_id uuid, user_id uuid, full_name text, role public.user_role, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.parent_id, c.user_id, p.full_name, p.role, c.body, c.created_at
  from course_comments c join profiles p on p.id = c.user_id
  where c.course_id = p_course and (public.is_enrolled(p_course) or public.is_course_staff(p_course))
  order by c.created_at
$$;
revoke all on function public.lms_course_comments(uuid) from public, anon;
grant execute on function public.lms_course_comments(uuid) to authenticated;

-- Reviews (course + trainer rating) --------------------------------------
create table public.course_reviews (
  course_id uuid references public.courses on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  trainer_rating smallint check (trainer_rating between 1 and 5),
  comment text not null default '' check (length(comment) <= 2000),
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
alter table public.course_reviews enable row level security;
create policy "read reviews" on public.course_reviews for select using (true);
create policy "write own review" on public.course_reviews for insert with check (user_id = auth.uid() and public.is_enrolled(course_id));
create policy "update own review" on public.course_reviews for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.lms_course_reviews(p_course uuid)
returns table (full_name text, rating smallint, trainer_rating smallint, comment text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select split_part(p.full_name, ' ', 1), r.rating, r.trainer_rating, r.comment, r.created_at
  from course_reviews r join profiles p on p.id = r.user_id where r.course_id = p_course order by r.created_at desc limit 50
$$;
grant execute on function public.lms_course_reviews(uuid) to anon, authenticated;

-- Personal notes per lesson -----------------------------------------------
create table public.lesson_notes (
  user_id uuid references public.profiles on delete cascade default auth.uid(),
  lesson_id uuid references public.lessons on delete cascade,
  body text not null default '' check (length(body) <= 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
alter table public.lesson_notes enable row level security;
create policy "own notes" on public.lesson_notes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Announcements -----------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references public.courses on delete cascade,      -- null = everyone
  department text,                                                   -- optional target
  author_id uuid not null references public.profiles default auth.uid(),
  title text not null check (length(title) between 1 and 200),
  body text not null default '' check (length(body) <= 5000),
  created_at timestamptz not null default now()
);
alter table public.announcements enable row level security;
create policy "read announcements" on public.announcements for select using (
  auth.uid() is not null and (
    public.my_role() = 'admin' or author_id = auth.uid() or
    ((course_id is null or public.is_enrolled(course_id) or public.is_course_staff(course_id))
     and (department is null or department = (select department from profiles where id = auth.uid())))));
create policy "post announcements" on public.announcements for insert with check (
  author_id = auth.uid() and (public.my_role() = 'admin' or (course_id is not null and public.is_course_staff(course_id))));
create policy "delete announcements" on public.announcements for delete using (author_id = auth.uid() or public.my_role() = 'admin');

-- Mandatory assignments with deadlines ------------------------------------
create table public.assignments (
  course_id uuid references public.courses on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  due_date date not null,
  assigned_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
alter table public.assignments enable row level security;
create policy "read assignments" on public.assignments for select using (user_id = auth.uid() or public.is_course_staff(course_id));
create policy "admin manage assignments" on public.assignments for all using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- assign a course to a user list or a whole department, and enroll them
create or replace function public.admin_assign(p_course uuid, p_due date, p_department text, p_emails text[])
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if public.my_role() is distinct from 'admin' then raise exception 'მხოლოდ ადმინისტრატორს შეუძლია'; end if;
  with targets as (
    select id from profiles
    where (p_department is not null and department = p_department)
       or lower(email) = any (select lower(trim(e)) from unnest(coalesce(p_emails, '{}')) e)
  ), a as (
    insert into assignments (course_id, user_id, due_date, assigned_by)
    select p_course, id, p_due, auth.uid() from targets
    on conflict (course_id, user_id) do update set due_date = excluded.due_date
    returning user_id
  ), e as (
    insert into enrollments (user_id, course_id) select user_id, p_course from a on conflict do nothing
  )
  select count(*) into n from a;
  return n;
end $$;
revoke all on function public.admin_assign(uuid, date, text, text[]) from public, anon;
grant execute on function public.admin_assign(uuid, date, text, text[]) to authenticated;

-- Quiz answer log (trainer analytics, weak topics) --------------------------
create table public.quiz_attempts (
  id bigserial primary key,
  user_id uuid not null references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  answers integer[] not null,
  score_pct integer not null,
  created_at timestamptz not null default now()
);
alter table public.quiz_attempts enable row level security;
create policy "read attempts" on public.quiz_attempts for select using (
  user_id = auth.uid() or exists (select 1 from lessons l where l.id = lesson_id and public.is_course_staff(l.course_id)));

create or replace function public.submit_quiz(p_lesson uuid, p_answers integer[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  total integer; ok integer; pct integer; res jsonb;
  correct integer[];
begin
  select array_agg(correct_index order by position) into correct from quiz_questions where lesson_id = p_lesson;
  total := coalesce(array_length(correct, 1), 0);
  if total = 0 then raise exception 'quiz has no questions'; end if;
  select count(*) into ok from generate_subscripts(correct, 1) i where p_answers[i] = correct[i];
  pct := round(100.0 * ok / total);
  res := public._complete_lesson(auth.uid(), p_lesson, pct);
  insert into quiz_attempts (user_id, lesson_id, answers, score_pct) values (auth.uid(), p_lesson, p_answers, pct);
  return res || jsonb_build_object('score_pct', pct)
    || case when (res->>'passed')::boolean then jsonb_build_object('correct', to_jsonb(correct)) else '{}'::jsonb end;
end $$;

-- per-question miss rate for a course (trainer/admin)
create or replace function public.lms_question_stats(p_course uuid)
returns table (question_id uuid, lesson_title text, prompt text, topic text, attempts bigint, wrong bigint)
language sql stable security definer set search_path = public as $$
  select q.id, l.title, q.prompt, q.topic, count(a.id),
         count(a.id) filter (where a.answers[q.position] is distinct from q.correct_index)
  from quiz_questions q join lessons l on l.id = q.lesson_id
  left join quiz_attempts a on a.lesson_id = q.lesson_id
  where l.course_id = p_course and public.is_course_staff(p_course)
  group by q.id, l.title, q.prompt, q.topic
  order by 6 desc, 5 desc
$$;
-- learner's own weak topics across all quizzes (latest attempt per quiz)
create or replace function public.lms_my_weak_topics()
returns table (topic text, total bigint, wrong bigint)
language sql stable security definer set search_path = public as $$
  with last as (
    select distinct on (lesson_id) lesson_id, answers from quiz_attempts
    where user_id = auth.uid() order by lesson_id, created_at desc
  )
  select coalesce(q.topic, l.title), count(*), count(*) filter (where last.answers[q.position] is distinct from q.correct_index)
  from last join quiz_questions q on q.lesson_id = last.lesson_id join lessons l on l.id = q.lesson_id
  group by 1 order by 3 desc, 2 desc
$$;
revoke all on function public.lms_question_stats(uuid), public.lms_my_weak_topics() from public, anon;
grant execute on function public.lms_question_stats(uuid), public.lms_my_weak_topics() to authenticated;

-- Training effectiveness: pre-test vs post-test ------------------------------
alter table public.lessons add column if not exists quiz_role text check (quiz_role in ('pre', 'post'));
-- pre-tests count as done whatever the score (they measure the starting point)
create or replace function public._complete_lesson(uid uuid, p_lesson uuid, p_score integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l public.lessons;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select * into l from lessons where id = p_lesson;
  if not found then raise exception 'lesson not found'; end if;
  if not exists (select 1 from enrollments where user_id = uid and course_id = l.course_id) then
    raise exception 'not enrolled';
  end if;
  if l.kind = 'quiz' and coalesce(l.quiz_role, '') <> 'pre' and coalesce(p_score, 0) < l.pass_pct then
    return jsonb_build_object('passed', false, 'xp', 0);
  end if;
  if exists (select 1 from lesson_progress where user_id = uid and lesson_id = p_lesson) then
    update lesson_progress set score_pct = greatest(score_pct, p_score) where user_id = uid and lesson_id = p_lesson;
    return jsonb_build_object('passed', true, 'xp', 0);
  end if;
  insert into lesson_progress (user_id, lesson_id, score_pct) values (uid, p_lesson, p_score);
  return public._after_progress(uid, l);
end $$;
revoke execute on function public._complete_lesson(uuid, uuid, integer) from public, anon, authenticated;

-- first pre-test attempt vs best post-test attempt, per learner
create or replace function public.lms_effectiveness(p_course uuid)
returns table (user_id uuid, full_name text, department text, pre_pct integer, post_pct integer)
language sql stable security definer set search_path = public as $$
  select e.user_id, p.full_name, p.department,
    (select a.score_pct from quiz_attempts a join lessons l on l.id = a.lesson_id
      where a.user_id = e.user_id and l.course_id = p_course and l.quiz_role = 'pre' order by a.created_at limit 1),
    (select max(a.score_pct) from quiz_attempts a join lessons l on l.id = a.lesson_id
      where a.user_id = e.user_id and l.course_id = p_course and l.quiz_role = 'post')
  from enrollments e join profiles p on p.id = e.user_id
  where e.course_id = p_course and public.is_course_staff(p_course)
  order by p.full_name
$$;
revoke all on function public.lms_effectiveness(uuid) from public, anon;
grant execute on function public.lms_effectiveness(uuid) to authenticated;
