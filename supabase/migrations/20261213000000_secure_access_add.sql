-- Access fixes, step 1 of 2: only adds things, safe to run while the old site is live.
-- Order: run this file, deploy the site, then run 20261213000100_secure_access_lock.sql.

-- Is this person enrolled in a course taught by the caller?
create or replace function public.is_my_learner(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments e join courses c on c.id = e.course_id
                 where e.user_id = p_user and c.trainer_id = auth.uid())
$$;

create or replace function public.is_lesson_staff(p_lesson uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lessons l where l.id = p_lesson and public.is_course_staff(l.course_id))
$$;

-- Policies that logged-out visitors also pass through call these, so anon may execute them (they return false).
revoke all on function public.is_my_learner(uuid), public.is_lesson_staff(uuid) from public;
grant execute on function public.is_my_learner(uuid), public.is_lesson_staff(uuid),
  public.is_course_staff(uuid), public.is_enrolled(uuid) to anon, authenticated;

-- Text and video of one lesson: course staff, enrolled learners, or anyone when it is a free preview.
create or replace function public.lms_lesson_content(p_lesson uuid)
returns table (body text, video_url text)
language sql stable security definer set search_path = public as $$
  select l.body, l.video_url
  from lessons l join courses c on c.id = l.course_id
  where l.id = p_lesson
    and (public.is_course_staff(c.id)
         or (c.published and (public.is_enrolled(c.id) or (l.is_preview and l.kind not in ('quiz', 'exam')))))
$$;
revoke all on function public.lms_lesson_content(uuid) from public;
grant execute on function public.lms_lesson_content(uuid) to anon, authenticated;

-- The same for the whole course, for the trainer's editing page.
create or replace function public.lms_course_contents(p_course uuid)
returns table (lesson_id uuid, body text, video_url text)
language sql stable security definer set search_path = public as $$
  select l.id, l.body, l.video_url from lessons l
  where l.course_id = p_course and public.is_course_staff(p_course)
$$;
revoke all on function public.lms_course_contents(uuid) from public, anon;
grant execute on function public.lms_course_contents(uuid) to authenticated;

-- Uploaded files live under "<course id>/...". The folder decides who may read a file, not a database row
-- a trainer could point at somebody else's file.
create or replace function public.can_read_material(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from courses c
    where c.id::text = split_part(p_name, '/', 1)
      and (public.is_course_staff(c.id)
           or (c.published and (public.is_enrolled(c.id)
               or exists (select 1 from lessons l where l.course_id = c.id and l.is_preview
                          and l.kind not in ('quiz', 'exam') and l.video_url = 'storage:' || p_name)))))
    or public.my_role() = 'admin'
$$;
create or replace function public.can_manage_material(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
    or exists (select 1 from courses c where c.id::text = split_part(p_name, '/', 1)
               and c.trainer_id = auth.uid() and public.my_role() = 'trainer')
$$;
revoke all on function public.can_read_material(text), public.can_manage_material(text) from public, anon;
grant execute on function public.can_read_material(text), public.can_manage_material(text) to authenticated;

-- profiles.email follows the confirmed sign-in address (the ERP will match people by it).
create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end $$;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();
