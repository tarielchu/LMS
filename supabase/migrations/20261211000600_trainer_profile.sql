alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists headline text not null default '';

create or replace function public.lms_trainer_public(p_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'full_name', p.full_name, 'headline', p.headline, 'bio', p.bio,
    'rating', (select round(avg(r.trainer_rating)::numeric, 1) from course_reviews r join courses c on c.id = r.course_id where c.trainer_id = p.id),
    'ratings', (select count(r.trainer_rating) from course_reviews r join courses c on c.id = r.course_id where c.trainer_id = p.id),
    'learners', (select count(*) from enrollments e join courses c on c.id = e.course_id where c.trainer_id = p.id),
    'courses', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'cover_color', c.cover_color, 'hours', c.hours, 'level', c.level) order by c.created_at desc)
                from courses c where c.trainer_id = p.id and c.published), '[]'))
  from profiles p where p.id = p_id and p.role in ('trainer', 'admin')
$$;
grant execute on function public.lms_trainer_public(uuid) to anon, authenticated;

create or replace function public.lms_trainer_inbox()
returns table (comment_id uuid, course_id uuid, course_title text, full_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, co.id, co.title, p.full_name, c.body, c.created_at
  from course_comments c join courses co on co.id = c.course_id join profiles p on p.id = c.user_id
  where c.parent_id is null and (co.trainer_id = auth.uid())
    and p.role = 'learner'
    and not exists (select 1 from course_comments r join profiles rp on rp.id = r.user_id
                    where r.parent_id = c.id and rp.role in ('trainer', 'admin'))
  order by c.created_at
$$;
revoke all on function public.lms_trainer_inbox() from public, anon;
grant execute on function public.lms_trainer_inbox() to authenticated;

create or replace function public.move_lesson(p_lesson uuid, p_dir integer)
returns void language plpgsql security definer set search_path = public as $$
declare l lessons; o lessons;
begin
  select * into l from lessons where id = p_lesson;
  if not found or not public.is_course_staff(l.course_id) then raise exception 'forbidden'; end if;
  select * into o from lessons where course_id = l.course_id
    and position = (select case when p_dir < 0 then max(position) else min(position) end from lessons
                    where course_id = l.course_id and (case when p_dir < 0 then position < l.position else position > l.position end));
  if not found then return; end if;
  update lessons set position = -1 where id = l.id;
  update lessons set position = l.position where id = o.id;
  update lessons set position = o.position where id = l.id;
end $$;
revoke all on function public.move_lesson(uuid, integer) from public, anon;
grant execute on function public.move_lesson(uuid, integer) to authenticated;

-- lms_lesson_preview
alter table public.lessons add column if not exists is_preview boolean not null default false;
create policy "trainers delete material files" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and public.my_role() in ('trainer','admin'));
