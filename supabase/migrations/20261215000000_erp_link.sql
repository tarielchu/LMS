-- The link to the academy's ERP: one way, read only. What comes: the trainings marked there (course name, code, hours,
-- syllabus, timetable) and the name and e-mail of their trainers and participants. Nothing is sent back.
-- A course that came from the ERP is for its own group only: it is not in the catalogue, nobody enrols by themselves,
-- and its certificate is issued by the ERP.

-- 1. Where it is kept
alter table public.courses
  add column if not exists erp_code text,
  add column if not exists erp_seen jsonb not null default '{}',        -- the ERP's last title, description, hours: what was changed here by hand is not written over
  add column if not exists erp_closed_at timestamptz,                   -- unmarked or cancelled in the ERP
  add column if not exists erp_was_published boolean not null default false;
alter table public.course_sessions add column if not exists erp_day_id bigint unique;
grant select (erp_day_id) on public.course_sessions to anon, authenticated;   -- this table is read column by column: the attendance code stays hidden
alter table public.enrollments add column if not exists by_erp boolean not null default false;

create table public.erp_person (
  id bigint generated always as identity primary key,
  course_id uuid not null references public.courses(id) on delete cascade,
  role text not null check (role in ('trainer', 'learner')),
  erp_id bigint not null,
  position integer not null default 0,
  full_name text not null,
  email text not null,
  user_id uuid references public.profiles(id) on delete set null,       -- empty: no account with this e-mail yet
  unique (course_id, role, erp_id)
);
create index erp_person_waiting on public.erp_person (email) where user_id is null;
create table public.erp_sync_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_user uuid references public.profiles(id) on delete set null,
  result jsonb not null
);
alter table public.erp_person enable row level security;
alter table public.erp_sync_log enable row level security;
revoke all on public.erp_person, public.erp_sync_log from anon, authenticated;
grant select on public.erp_person, public.erp_sync_log to authenticated;
create policy "admin reads erp people" on public.erp_person for select using (public.my_role() = 'admin');
create policy "admin reads erp log" on public.erp_sync_log for select using (public.my_role() = 'admin');

-- the hash of the key the scheduled run comes with (the same key opens the ERP's list). Set by hand:
--   insert into erp_sync_key (key_hash) values (encode(sha256(convert_to('<the key>', 'UTF8')), 'hex'));
create table public.erp_sync_key (
  id boolean primary key default true check (id),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$')
);
alter table public.erp_sync_key enable row level security;
revoke all on public.erp_sync_key from anon, authenticated;

-- 2. The ERP's fields are written only by the sync: a trainer could otherwise make a course look like the ERP's own,
--    or open one that was closed there.
create or replace function public.erp_course_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    new.source := 'lms'; new.erp_training_id := null; new.erp_code := null; new.erp_seen := '{}'; new.erp_closed_at := null; new.erp_was_published := false;
    return new;
  end if;
  new.source := old.source; new.erp_training_id := old.erp_training_id; new.erp_code := old.erp_code;
  new.erp_seen := old.erp_seen; new.erp_closed_at := old.erp_closed_at; new.erp_was_published := old.erp_was_published;
  if new.published and not old.published and old.erp_closed_at is not null then
    raise exception 'ეს ტრენინგი ERP-ში მოხსნილია. გამოსაქვეყნებლად ჯერ იქ უნდა მოინიშნოს.';
  end if;
  return new;
end $$;
create trigger erp_course_guard before insert or update on public.courses for each row execute function public.erp_course_guard();
create or replace function public.erp_session_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then new.erp_day_id := case when tg_op = 'UPDATE' then old.erp_day_id end; end if;
  return new;
end $$;
create trigger erp_session_guard before insert or update on public.course_sessions for each row execute function public.erp_session_guard();

-- 3. For the group only
drop policy if exists "read published courses" on public.courses;
create policy "read published courses" on public.courses for select
  using ((published and source = 'lms') or trainer_id = auth.uid() or public.my_role() = 'admin' or public.is_enrolled(id));
drop policy if exists "self enroll" on public.enrollments;
create policy "self enroll" on public.enrollments for insert
  with check (user_id = auth.uid() and completed_at is null and not by_erp
              and exists (select 1 from public.courses c where c.id = course_id and c.published and c.source = 'lms'));
drop policy if exists "delete courses" on public.courses;
create policy "delete courses" on public.courses for delete
  using (public.my_role() = 'admin' or (trainer_id = auth.uid() and not published and source = 'lms'));

CREATE OR REPLACE FUNCTION public.lms_lesson_content(p_lesson uuid)
 RETURNS TABLE(body text, video_url text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select l.body, l.video_url
  from lessons l join courses c on c.id = l.course_id
  where l.id = p_lesson
    and (public.is_course_staff(c.id)
         or (c.published and (public.is_enrolled(c.id) or (c.source = 'lms' and l.is_preview and l.kind not in ('quiz', 'exam')))))
$function$
;
CREATE OR REPLACE FUNCTION public.lms_recommendations()
 RETURNS TABLE(id uuid, title text, cover_color text, hours numeric, level text, category text, rating numeric, learners bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with mine as (select c.category_id from enrollments e join courses c on c.id = e.course_id where e.user_id = auth.uid())
  select c.id, c.title, c.cover_color, c.hours, c.level, cat.name,
    (select round(avg(rating)::numeric, 1) from course_reviews r where r.course_id = c.id),
    (select count(*) from enrollments e where e.course_id = c.id)
  from courses c left join categories cat on cat.id = c.category_id
  where c.published and c.source = 'lms' and not exists (select 1 from enrollments e where e.course_id = c.id and e.user_id = auth.uid())
  order by (c.category_id in (select category_id from mine)) desc nulls last, 7 desc nulls last, 8 desc
  limit 6
$function$
;
CREATE OR REPLACE FUNCTION public.lms_trainer_public(p_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'headline', p.headline, 'bio', p.bio,
    'rating', (select round(avg(r.trainer_rating)::numeric, 1) from course_reviews r join courses c on c.id = r.course_id where c.trainer_id = p.id),
    'ratings', (select count(r.trainer_rating) from course_reviews r join courses c on c.id = r.course_id where c.trainer_id = p.id),
    'learners', (select count(*) from enrollments e join courses c on c.id = e.course_id where c.trainer_id = p.id),
    'courses', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'cover_color', c.cover_color, 'hours', c.hours, 'level', c.level) order by c.created_at desc)
                from courses c where c.trainer_id = p.id and c.published and c.source = 'lms'), '[]'))
  from profiles p where p.id = p_id and p.role in ('trainer', 'admin')
$function$
;
CREATE OR REPLACE FUNCTION public.lms_course_reviews(p_course uuid)
 RETURNS TABLE(full_name text, rating smallint, trainer_rating smallint, comment text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select split_part(p.full_name, ' ', 1), r.rating, r.trainer_rating, r.comment, r.created_at
  from course_reviews r join profiles p on p.id = r.user_id where r.course_id = p_course
    and (public.is_course_staff(p_course) or public.is_enrolled(p_course) or exists (select 1 from courses c where c.id = p_course and c.source = 'lms'))
  order by r.created_at desc limit 50
$function$
;
CREATE OR REPLACE FUNCTION public.can_read_material(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from courses c
    where c.id::text = split_part(p_name, '/', 1)
      and (public.is_course_staff(c.id)
           or (c.published and (public.is_enrolled(c.id)
               or exists (select 1 from lessons l where l.course_id = c.id and c.source = 'lms' and l.is_preview
                          and l.kind not in ('quiz', 'exam') and l.video_url = 'storage:' || p_name)))))
    or public.my_role() = 'admin'
$function$
;
CREATE OR REPLACE FUNCTION public._finish_course(uid uuid, p_course uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    from profiles p, courses c where p.id = uid and c.id = p_course and c.source = 'lms'   -- the ERP's trainings have the ERP's certificate
    on conflict (user_id, course_id) do nothing;
  select code into cert from certificates where user_id = uid and course_id = p_course;
  if first_time then
    insert into xp_events (user_id, amount, reason) values (uid, 100, 'კურსი დასრულდა');
    update profiles set xp = xp + 100 where id = uid;
  end if;
  return cert;
end $function$
;

-- the code on the classroom screen records attendance; into an ERP training it does not let in anyone who is not on its list
create or replace function public.session_checkin(p_session uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s course_sessions;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into s from course_sessions where id = p_session;
  if not found or upper(trim(p_code)) <> s.checkin_code then return jsonb_build_object('ok', false); end if;
  if not public.is_enrolled(s.course_id) then
    if exists (select 1 from courses where id = s.course_id and source = 'erp') then return jsonb_build_object('ok', false, 'reason', 'list'); end if;
    insert into enrollments (user_id, course_id) values (auth.uid(), s.course_id) on conflict do nothing;
  end if;
  insert into session_attendance (session_id, user_id) values (p_session, auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true, 'course_id', s.course_id, 'title', s.title);
end $$;

-- the trainer's name on the catalogue and the course page: a learner may not read other people's profiles (they hold the e-mail)
create or replace function public.lms_course_trainers()
returns table (course_id uuid, trainer_id uuid, full_name text) language sql stable security definer set search_path = public as $$
  select c.id, p.id, p.full_name from courses c join profiles p on p.id = c.trainer_id
  where (c.published and c.source = 'lms') or public.is_enrolled(c.id) or public.is_course_staff(c.id)
$$;
revoke execute on function public.lms_course_trainers() from public;
grant execute on function public.lms_course_trainers() to anon, authenticated;

-- 4. A person is recognised by a confirmed e-mail: the learner is enrolled, the trainer gets the trainer's role and,
--    if the course has no trainer yet, the course.
create or replace function public._erp_course_trainer(p_course uuid)
returns void language sql security definer set search_path = public as $$
  update courses set trainer_id = (select user_id from erp_person where course_id = p_course and role = 'trainer' and user_id is not null order by position limit 1)
  where id = p_course and trainer_id is null
$$;
create or replace function public._erp_match(p_user uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare em text; n integer;
begin
  select lower(trim(email)) into em from auth.users where id = p_user and email_confirmed_at is not null;
  if em is null or not exists (select 1 from profiles where id = p_user) then return 0; end if;
  update erp_person set user_id = p_user where email = em and user_id is null;
  get diagnostics n = row_count;
  insert into enrollments (user_id, course_id, by_erp)
    select p_user, e.course_id, true from erp_person e where e.user_id = p_user and e.role = 'learner'
    on conflict do nothing;
  if exists (select 1 from erp_person where user_id = p_user and role = 'trainer') then
    update profiles set role = 'trainer' where id = p_user and role = 'learner' and n > 0;
    perform _erp_course_trainer(e.course_id) from erp_person e where e.user_id = p_user and e.role = 'trainer';
  end if;
  return n;
end $$;

create or replace function public.erp_user_confirmed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public._erp_match(new.id);
  return new;
exception when others then   -- the registration itself must never fail because of this
  raise warning 'erp match of % failed: %', new.id, sqlerrm;
  return new;
end $$;
-- the name sorts after on_auth_user_created, which makes the profile
create trigger on_auth_user_erp_match after insert or update of email, email_confirmed_at on auth.users
  for each row when (new.email_confirmed_at is not null) execute function public.erp_user_confirmed();

-- 5. The sync: p_feed is the ERP's whole list. A training that is no longer in it is closed, never deleted: the lessons,
--    the progress and the results stay, and all of it opens again if the training is marked again.
create or replace function public._erp_description(p jsonb)
returns text language sql immutable set search_path = public as $$
  select coalesce(string_agg(concat_ws(E'\n\n',
      case when jsonb_array_length(p) > 1 then upper(nullif(trim(s->>'title'), '')) end,
      'მიზანი' || E'\n' || nullif(trim(s->>'goal'), ''),
      'ვისთვის არის' || E'\n' || nullif(trim(s->>'audience'), ''),
      'სწავლის შედეგი' || E'\n' || nullif(trim(s->>'outcomes'), ''),
      'საკითხები' || E'\n' || nullif(trim(s->>'topics'), '')), E'\n\n\n' order by i), '')
  from jsonb_array_elements(p) with ordinality x(s, i)
$$;

create or replace function public.erp_sync(p_feed jsonb, p_key text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t jsonb; c courses; now_ jsonb; cid uuid; u uuid;
  n_new int := 0; n_closed int := 0; n_matched int := 0; res jsonb;
begin
  if public.my_role() is distinct from 'admin'
     and not exists (select 1 from erp_sync_key where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  -- an unexpected answer must not close every course
  if p_feed->>'version' is distinct from '1' or jsonb_typeof(p_feed->'trainings') is distinct from 'array' then
    raise exception 'ERP-ის პასუხი ვერ წავიკითხე';
  end if;
  perform pg_advisory_xact_lock(hashtext('erp_sync'));

  for t in select * from jsonb_array_elements(p_feed->'trainings') loop
    now_ := jsonb_build_object('title', trim(t->>'title'), 'description', _erp_description(coalesce(t->'syllabus', '[]')),
                               'hours', coalesce((t->>'hours')::numeric, 0));
    select * into c from courses where erp_training_id = t->>'id';
    if c.id is null then
      insert into courses (title, description, hours, source, erp_training_id, erp_code, erp_seen, published)
        values (now_->>'title', now_->>'description', (now_->>'hours')::numeric, 'erp', t->>'id', t->>'code', now_, false)
        returning * into c;
      n_new := n_new + 1;
    else
      update courses set
        title = case when c.title = c.erp_seen->>'title' then now_->>'title' else c.title end,
        description = case when c.description = c.erp_seen->>'description' then now_->>'description' else c.description end,
        hours = case when c.hours = (c.erp_seen->>'hours')::numeric then (now_->>'hours')::numeric else c.hours end,
        erp_code = t->>'code', erp_seen = now_,
        published = case when c.erp_closed_at is not null then c.erp_was_published else c.published end,
        erp_closed_at = null, erp_was_published = false
      where id = c.id;
    end if;
    cid := c.id;

    -- the timetable (the ERP may save its days anew, under other ids: the same time is the same meeting, with its attendance)
    create temp table if not exists _erp_day (id bigint, starts_at timestamptz, mins int, room text, n int) on commit drop;
    truncate _erp_day;
    insert into _erp_day
      select (d->>'id')::bigint, ((d->>'day') || ' ' || (d->>'start'))::timestamp at time zone 'Asia/Tbilisi',
             (extract(epoch from (d->>'end')::time - (d->>'start')::time) / 60)::int, d->>'room',
             row_number() over (order by d->>'day', d->>'start')
      from jsonb_array_elements(coalesce(t->'days', '[]')) d;
    update course_sessions s set erp_day_id = d.id from _erp_day d
      where s.course_id = cid and s.starts_at = d.starts_at and s.erp_day_id is distinct from d.id
        and s.erp_day_id is not null and not exists (select 1 from _erp_day y where y.id = s.erp_day_id)
        and not exists (select 1 from course_sessions z where z.erp_day_id = d.id);
    delete from course_sessions s where s.course_id = cid and s.erp_day_id is not null
      and not exists (select 1 from _erp_day d where d.id = s.erp_day_id)
      and not exists (select 1 from session_attendance a where a.session_id = s.id);
    insert into course_sessions (course_id, title, starts_at, duration_min, location, erp_day_id)
      select cid, 'შეხვედრა ' || n, starts_at, mins, coalesce(room, ''), id from _erp_day
      on conflict (erp_day_id) do update set course_id = excluded.course_id, title = excluded.title, starts_at = excluded.starts_at,
        duration_min = excluded.duration_min, location = excluded.location;

    -- the people: who left the list leaves the course (the progress stays), a changed e-mail is looked up anew
    create temp table if not exists _erp_one (role text, erp_id bigint, pos int, full_name text, email text) on commit drop;
    truncate _erp_one;
    insert into _erp_one
      select 'trainer', (p->>'id')::bigint, i, trim(p->>'name'), lower(trim(p->>'email')) from jsonb_array_elements(coalesce(t->'trainers', '[]')) with ordinality x(p, i)
      union all
      select 'learner', (p->>'id')::bigint, i, trim(p->>'name'), lower(trim(p->>'email')) from jsonb_array_elements(coalesce(t->'people', '[]')) with ordinality x(p, i);
    update courses set trainer_id = null where id = cid and trainer_id in (
      select user_id from erp_person e where e.course_id = cid and e.role = 'trainer'
        and not exists (select 1 from _erp_one o where o.role = 'trainer' and o.erp_id = e.erp_id));
    delete from erp_person e where e.course_id = cid and not exists (select 1 from _erp_one o where o.role = e.role and o.erp_id = e.erp_id);
    insert into erp_person (course_id, role, erp_id, position, full_name, email) select cid, role, erp_id, pos, full_name, email from _erp_one
      on conflict (course_id, role, erp_id) do update set position = excluded.position, full_name = excluded.full_name, email = excluded.email,
        user_id = case when erp_person.email = excluded.email then erp_person.user_id end;
  end loop;

  -- unmarked or cancelled in the ERP: closed, the waiting names and e-mails are not kept
  update courses set erp_was_published = published, published = false, erp_closed_at = now()
    where source = 'erp' and erp_closed_at is null
      and erp_training_id not in (select x->>'id' from jsonb_array_elements(p_feed->'trainings') x);
  get diagnostics n_closed = row_count;
  delete from erp_person e using courses k where k.id = e.course_id and k.erp_closed_at is not null;
  delete from course_sessions s using courses k where k.id = s.course_id and k.erp_closed_at is not null and s.erp_day_id is not null
    and not exists (select 1 from session_attendance a where a.session_id = s.id);   -- a meeting that will not be is not left in the calendars

  for u in select distinct a.id from erp_person e join auth.users a on lower(a.email) = e.email and a.email_confirmed_at is not null
           where e.user_id is null loop
    n_matched := n_matched + _erp_match(u);
  end loop;
  perform _erp_course_trainer(id) from courses where source = 'erp' and erp_closed_at is null and trainer_id is null;
  delete from enrollments e using courses k
    where k.id = e.course_id and k.source = 'erp' and k.erp_closed_at is null and e.by_erp and e.completed_at is null
      and not exists (select 1 from erp_person p where p.course_id = e.course_id and p.user_id = e.user_id and p.role = 'learner');

  res := jsonb_build_object('trainings', jsonb_array_length(p_feed->'trainings'), 'new', n_new, 'closed', n_closed, 'matched', n_matched,
    'people', (select count(*) from erp_person where role = 'learner'),
    'waiting', (select count(*) from erp_person where role = 'learner' and user_id is null));
  insert into erp_sync_log (by_user, result) values (auth.uid(), res);
  delete from erp_sync_log where at < now() - interval '90 days';
  return res;
end $$;

revoke execute on function public._erp_match(uuid), public._erp_course_trainer(uuid), public._erp_description(jsonb), public.erp_user_confirmed(), public.erp_course_guard(), public.erp_session_guard() from public, anon, authenticated;
revoke execute on function public.erp_sync(jsonb, text) from public;
grant execute on function public.erp_sync(jsonb, text) to anon, authenticated;
