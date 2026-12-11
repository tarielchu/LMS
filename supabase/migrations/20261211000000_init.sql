-- Emofa LMS: initial schema
-- Roles: learner (default, open registration), trainer, admin

create type public.user_role as enum ('learner', 'trainer', 'admin');
create type public.lesson_kind as enum ('video', 'reading', 'quiz', 'exam');
create type public.course_source as enum ('lms', 'erp');

-- Profiles ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  email text,
  role public.user_role not null default 'learner',
  erp_employee_id text unique,           -- filled when the ERP sync matches this user
  xp integer not null default 0,
  streak_days integer not null default 0,
  last_active_on date,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- Catalog ----------------------------------------------------------------
create table public.categories (
  id serial primary key,
  name text not null unique
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  category_id integer references public.categories,
  level text not null default 'დამწყები',
  hours numeric not null default 1,
  cover_color text not null default '#1565c0',
  trainer_id uuid references public.profiles,
  source public.course_source not null default 'lms',
  erp_training_id text unique,           -- id of the training in emofa.ge ERP
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  position integer not null,
  title text not null,
  kind public.lesson_kind not null default 'video',
  body text not null default '',          -- reading text / notes
  video_url text,                          -- Vimeo/YouTube/Bunny/Storage URL
  duration_min integer not null default 5,
  pass_pct integer not null default 70,    -- quiz pass threshold
  exam_session_id uuid,                    -- testing-platform session for kind = 'exam'
  unique (course_id, position)
);

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons on delete cascade,
  position integer not null,
  prompt text not null,
  options text[] not null,
  correct_index integer not null
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  name text not null,
  storage_path text not null,
  size_bytes bigint not null default 0,
  uploaded_by uuid references public.profiles,
  created_at timestamptz not null default now()
);

-- Learning ---------------------------------------------------------------
create table public.enrollments (
  user_id uuid references public.profiles on delete cascade,
  course_id uuid references public.courses on delete cascade,
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, course_id)
);

create table public.lesson_progress (
  user_id uuid references public.profiles on delete cascade,
  lesson_id uuid references public.lessons on delete cascade,
  completed_at timestamptz not null default now(),
  score_pct integer,
  primary key (user_id, lesson_id)
);

create table public.xp_events (
  id bigserial primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table public.certificates (
  code text primary key,
  user_id uuid not null references public.profiles on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  issued_at timestamptz not null default now(),
  unique (user_id, course_id)
);

-- Exam attempts mirrored from the testing platform
create table public.exam_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  attempt_id uuid not null unique,         -- testing-platform attempts.id
  score numeric,
  max_score numeric,
  passed boolean,
  received_at timestamptz not null default now()
);

-- Which testing-platform participant belongs to which LMS learner and lesson
create table public.exam_links (
  participant_id uuid primary key,         -- testing-platform participants.id
  user_id uuid not null references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  code text not null,
  created_at timestamptz not null default now()
);

-- Progress logic ---------------------------------------------------------
-- Shared bookkeeping after a lesson is completed: XP, streak, course completion, certificate.
create or replace function public._after_progress(uid uuid, l public.lessons)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  xp_gain integer := case l.kind when 'video' then 30 when 'reading' then 20 else 40 end;
  total integer; done integer;
  cert text := null;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  p public.profiles;
begin
  insert into xp_events (user_id, amount, reason) values (uid, xp_gain, 'გაკვეთილი: ' || l.title);
  select * into p from profiles where id = uid;
  update profiles set
    xp = xp + xp_gain,
    streak_days = case when p.last_active_on = today then p.streak_days
                       when p.last_active_on = today - 1 then p.streak_days + 1 else 1 end,
    last_active_on = today
  where id = uid;

  select count(*) into total from lessons where course_id = l.course_id;
  select count(*) into done from lesson_progress lp join lessons x on x.id = lp.lesson_id
    where lp.user_id = uid and x.course_id = l.course_id;
  if done >= total then
    update enrollments set completed_at = coalesce(completed_at, now())
      where user_id = uid and course_id = l.course_id;
    insert into certificates (code, user_id, course_id)
      values ('EMF-' || upper(substr(md5(uid::text || l.course_id::text), 1, 8)), uid, l.course_id)
      on conflict (user_id, course_id) do nothing;
    select code into cert from certificates where user_id = uid and course_id = l.course_id;
    insert into xp_events (user_id, amount, reason) values (uid, 100, 'კურსი დასრულდა');
    update profiles set xp = xp + 100 where id = uid;
    xp_gain := xp_gain + 100;
  end if;
  return jsonb_build_object('passed', true, 'xp', xp_gain, 'certificate', cert);
end $$;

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
  if l.kind = 'quiz' and coalesce(p_score, 0) < l.pass_pct then
    return jsonb_build_object('passed', false, 'xp', 0);
  end if;
  if exists (select 1 from lesson_progress where user_id = uid and lesson_id = p_lesson) then
    update lesson_progress set score_pct = greatest(score_pct, p_score) where user_id = uid and lesson_id = p_lesson;
    return jsonb_build_object('passed', true, 'xp', 0);
  end if;
  insert into lesson_progress (user_id, lesson_id, score_pct) values (uid, p_lesson, p_score);
  return public._after_progress(uid, l);
end $$;

-- Called by the client when a video or reading lesson is finished.
create or replace function public.complete_lesson(p_lesson uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if (select kind from lessons where id = p_lesson) in ('quiz', 'exam') then
    raise exception 'quizzes are graded by submit_quiz, exams by the testing platform';
  end if;
  return public._complete_lesson(auth.uid(), p_lesson, null);
end $$;

revoke execute on function public._after_progress(uuid, public.lessons) from public, anon, authenticated;
revoke execute on function public._complete_lesson(uuid, uuid, integer) from public, anon, authenticated;

-- Quiz grading happens on the server so correct answers never reach the browser.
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
  -- the answer key is revealed only after a pass, so a failed attempt can't be retried by copying it
  return res || jsonb_build_object('score_pct', pct)
    || case when (res->>'passed')::boolean then jsonb_build_object('correct', to_jsonb(correct)) else '{}'::jsonb end;
end $$;

-- Public view of quiz questions without the answer key
create view public.quiz_questions_public with (security_invoker = true) as
  select id, lesson_id, position, prompt, options from public.quiz_questions;

create view public.leaderboard with (security_invoker = false) as
  select id, full_name, xp from public.profiles where xp > 0 order by xp desc limit 50;
revoke select on public.leaderboard from anon;

-- Certificate verification (public)
create or replace function public.verify_certificate(p_code text)
returns table (full_name text, course_title text, hours numeric, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.full_name, c.title, c.hours, ce.issued_at
  from certificates ce join profiles p on p.id = ce.user_id join courses c on c.id = ce.course_id
  where ce.code = upper(p_code)
$$;

-- Row level security -----------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.materials enable row level security;
alter table public.enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.xp_events enable row level security;
alter table public.certificates enable row level security;
alter table public.exam_results enable row level security;
alter table public.exam_links enable row level security; -- service role only

create policy "own profile" on public.profiles for select using (id = auth.uid() or public.my_role() in ('trainer','admin'));
create policy "update own name" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid())
              and xp = (select xp from public.profiles where id = auth.uid()));

create policy "read categories" on public.categories for select using (true);

create policy "read published courses" on public.courses for select
  using (published or trainer_id = auth.uid() or public.my_role() = 'admin');
create policy "trainers create courses" on public.courses for insert
  with check (public.my_role() in ('trainer','admin') and trainer_id = auth.uid());
create policy "trainers edit own courses" on public.courses for update
  using (trainer_id = auth.uid() or public.my_role() = 'admin');

create policy "read lessons" on public.lessons for select
  using (exists (select 1 from public.courses c where c.id = course_id));
create policy "trainers manage lessons" on public.lessons for all
  using (exists (select 1 from public.courses c where c.id = course_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')))
  with check (exists (select 1 from public.courses c where c.id = course_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')));

-- learners read questions through quiz_questions_public only; trainers see the key
create policy "trainers manage questions" on public.quiz_questions for all
  using (exists (select 1 from public.lessons l join public.courses c on c.id = l.course_id
                 where l.id = lesson_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')))
  with check (exists (select 1 from public.lessons l join public.courses c on c.id = l.course_id
                 where l.id = lesson_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')));
create policy "learners read questions" on public.quiz_questions for select
  using (auth.uid() is not null);
revoke select on public.quiz_questions from anon, authenticated;
grant select (id, lesson_id, position, prompt, options) on public.quiz_questions to authenticated;

create policy "enrolled read materials" on public.materials for select
  using (exists (select 1 from public.enrollments e where e.course_id = materials.course_id and e.user_id = auth.uid())
         or exists (select 1 from public.courses c where c.id = course_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')));
create policy "trainers add materials" on public.materials for insert
  with check (exists (select 1 from public.courses c where c.id = course_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')));
create policy "trainers delete materials" on public.materials for delete
  using (exists (select 1 from public.courses c where c.id = course_id and (c.trainer_id = auth.uid() or public.my_role() = 'admin')));

create policy "own enrollments" on public.enrollments for select
  using (user_id = auth.uid() or exists (select 1 from public.courses c where c.id = course_id and c.trainer_id = auth.uid()) or public.my_role() = 'admin');
create policy "self enroll" on public.enrollments for insert
  with check (user_id = auth.uid() and completed_at is null
              and exists (select 1 from public.courses c where c.id = course_id and c.published));

create policy "own progress" on public.lesson_progress for select
  using (user_id = auth.uid() or public.my_role() in ('trainer','admin'));
create policy "own xp" on public.xp_events for select using (user_id = auth.uid());
create policy "own certificates" on public.certificates for select using (user_id = auth.uid() or public.my_role() = 'admin');
create policy "own exam results" on public.exam_results for select using (user_id = auth.uid() or public.my_role() in ('trainer','admin'));

-- Storage bucket for course materials (private; downloads via signed URLs)
insert into storage.buckets (id, name, public) values ('materials', 'materials', false)
  on conflict (id) do nothing;

create policy "trainers upload materials" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and public.my_role() in ('trainer','admin'));
create policy "signed-in read materials" on storage.objects for select to authenticated
  using (bucket_id = 'materials');

-- Seed categories
insert into public.categories (name) values
  ('საჯარო ფინანსები'), ('საგადასახადო'), ('აღრიცხვა'), ('ციფრული უნარები'), ('რბილი უნარები');
