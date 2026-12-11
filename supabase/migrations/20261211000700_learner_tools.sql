-- Learner tools: private questions, live sessions + attendance, daily question, library, recommendations.

-- private questions to the trainer
alter table public.course_comments add column if not exists is_private boolean not null default false;
create or replace function public.comment_owner(p_id uuid) returns uuid
language sql stable security definer set search_path = public as $$ select user_id from course_comments where id = p_id $$;
grant execute on function public.comment_owner(uuid) to authenticated;
drop policy if exists "read comments" on public.course_comments;
create policy "read comments" on public.course_comments for select using (
  public.is_course_staff(course_id) or (public.is_enrolled(course_id) and (not is_private or user_id = auth.uid()
    or public.comment_owner(parent_id) = auth.uid())));
drop function if exists public.lms_course_comments(uuid);
create function public.lms_course_comments(p_course uuid)
returns table (id uuid, parent_id uuid, user_id uuid, full_name text, role public.user_role, body text, created_at timestamptz, is_private boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.parent_id, c.user_id, p.full_name, p.role, c.body, c.created_at, coalesce(root.is_private, c.is_private)
  from course_comments c join profiles p on p.id = c.user_id
  left join course_comments root on root.id = c.parent_id
  where c.course_id = p_course
    and (public.is_course_staff(p_course) or (public.is_enrolled(p_course) and (
         not coalesce(root.is_private, c.is_private) or coalesce(root.user_id, c.user_id) = auth.uid())))
  order by c.created_at
$$;
revoke all on function public.lms_course_comments(uuid) from public, anon;
grant execute on function public.lms_course_comments(uuid) to authenticated;

-- live / classroom sessions with attendance
create table public.course_sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  title text not null check (length(title) between 1 and 200),
  starts_at timestamptz not null,
  duration_min integer not null default 90,
  location text not null default '',
  checkin_code text not null default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz not null default now()
);
alter table public.course_sessions enable row level security;
create policy "read sessions" on public.course_sessions for select using (
  exists (select 1 from courses c where c.id = course_id and (c.published or public.is_course_staff(c.id))));
create policy "staff manage sessions" on public.course_sessions for all using (public.is_course_staff(course_id)) with check (public.is_course_staff(course_id));
revoke select on public.course_sessions from anon, authenticated;
grant select (id, course_id, title, starts_at, duration_min, location, created_at) on public.course_sessions to anon, authenticated;
grant insert, update, delete on public.course_sessions to authenticated;

create table public.session_attendance (
  session_id uuid references public.course_sessions on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  checked_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table public.session_attendance enable row level security;
create policy "read attendance" on public.session_attendance for select using (
  user_id = auth.uid() or exists (select 1 from course_sessions s where s.id = session_id and public.is_course_staff(s.course_id)));
create policy "staff mark attendance" on public.session_attendance for all using (
  exists (select 1 from course_sessions s where s.id = session_id and public.is_course_staff(s.course_id)))
  with check (exists (select 1 from course_sessions s where s.id = session_id and public.is_course_staff(s.course_id)));

create or replace function public.session_code(p_session uuid) returns text
language sql stable security definer set search_path = public as $$
  select checkin_code from course_sessions s where s.id = p_session and public.is_course_staff(s.course_id)
$$;
create or replace function public.session_checkin(p_session uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s course_sessions;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into s from course_sessions where id = p_session;
  if not found or upper(trim(p_code)) <> s.checkin_code then return jsonb_build_object('ok', false); end if;
  insert into enrollments (user_id, course_id) values (auth.uid(), s.course_id) on conflict do nothing;
  insert into session_attendance (session_id, user_id) values (p_session, auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true, 'course_id', s.course_id, 'title', s.title);
end $$;
revoke all on function public.session_code(uuid), public.session_checkin(uuid, text) from public, anon;
grant execute on function public.session_code(uuid), public.session_checkin(uuid, text) to authenticated;

-- daily question
create table public.daily_answers (
  user_id uuid references public.profiles on delete cascade,
  day date not null,
  question_id uuid references public.quiz_questions on delete cascade,
  correct boolean not null,
  primary key (user_id, day)
);
alter table public.daily_answers enable row level security;
create policy "own daily" on public.daily_answers for select using (user_id = auth.uid());

create or replace function public.daily_question() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Tbilisi')::date; q record; a daily_answers;
begin
  if auth.uid() is null then return null; end if;
  select * into a from daily_answers where user_id = auth.uid() and day = today;
  select qq.id, qq.prompt, qq.options, qq.correct_index, c.title course_title into q
  from quiz_questions qq join lessons l on l.id = qq.lesson_id join courses c on c.id = l.course_id
  join enrollments e on e.course_id = c.id and e.user_id = auth.uid()
  where coalesce(l.quiz_role, '') <> 'pre'
    and (a.question_id is null or qq.id = a.question_id)
  order by md5(qq.id::text || today::text || auth.uid()::text) limit 1;
  if q.id is null then return null; end if;
  return jsonb_build_object('id', q.id, 'prompt', q.prompt, 'options', q.options, 'course', q.course_title,
    'answered', a.question_id is not null, 'correct', a.correct,
    'correct_index', case when a.question_id is not null then q.correct_index end);
end $$;
create or replace function public.answer_daily(p_question uuid, p_choice integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Tbilisi')::date; ci integer; ok boolean; expected jsonb;
begin
  expected := public.daily_question();
  if expected is null or (expected->>'id')::uuid <> p_question then raise exception 'invalid question'; end if;
  if (expected->>'answered')::boolean then return expected; end if;
  select correct_index into ci from quiz_questions where id = p_question;
  ok := ci = p_choice;
  insert into daily_answers (user_id, day, question_id, correct) values (auth.uid(), today, p_question, ok);
  if ok then
    insert into xp_events (user_id, amount, reason) values (auth.uid(), 10, 'დღის კითხვა');
    update profiles set xp = xp + 10 where id = auth.uid();
  end if;
  return jsonb_build_object('correct', ok, 'correct_index', ci, 'xp', case when ok then 10 else 0 end);
end $$;
revoke all on function public.daily_question(), public.answer_daily(uuid, integer) from public, anon;
grant execute on function public.daily_question(), public.answer_daily(uuid, integer) to authenticated;

-- library
create table public.library_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 300),
  description text not null default '',
  category text not null default 'სხვა',
  url text,
  storage_path text,
  size_bytes bigint,
  added_by uuid references public.profiles default auth.uid(),
  created_at timestamptz not null default now(),
  check (url is not null or storage_path is not null)
);
alter table public.library_items enable row level security;
create policy "read library" on public.library_items for select using (true);
create policy "staff manage library" on public.library_items for all using (public.my_role() in ('trainer','admin')) with check (public.my_role() in ('trainer','admin'));
insert into storage.buckets (id, name, public) values ('library', 'library', true) on conflict (id) do nothing;
create policy "staff upload library" on storage.objects for insert to authenticated with check (bucket_id = 'library' and public.my_role() in ('trainer','admin'));
create policy "staff delete library" on storage.objects for delete to authenticated using (bucket_id = 'library' and public.my_role() in ('trainer','admin'));

-- recommendations
create or replace function public.lms_recommendations() returns table (id uuid, title text, cover_color text, hours numeric, level text, category text, rating numeric, learners bigint)
language sql stable security definer set search_path = public as $$
  with mine as (select c.category_id from enrollments e join courses c on c.id = e.course_id where e.user_id = auth.uid())
  select c.id, c.title, c.cover_color, c.hours, c.level, cat.name,
    (select round(avg(rating)::numeric, 1) from course_reviews r where r.course_id = c.id),
    (select count(*) from enrollments e where e.course_id = c.id)
  from courses c left join categories cat on cat.id = c.category_id
  where c.published and not exists (select 1 from enrollments e where e.course_id = c.id and e.user_id = auth.uid())
  order by (c.category_id in (select category_id from mine)) desc nulls last, 7 desc nulls last, 8 desc
  limit 6
$$;
revoke all on function public.lms_recommendations() from public, anon;
grant execute on function public.lms_recommendations() to authenticated;
