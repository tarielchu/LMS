-- Admin panel: role management, stats, category and course management.

create or replace function public.admin_set_role(p_user uuid, p_role public.user_role)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' then
    raise exception 'საკუთარ თავს ადმინის როლს ვერ ჩამოართმევ';
  end if;
  update public.profiles set role = p_role where id = p_user;
end $$;
revoke all on function public.admin_set_role(uuid, public.user_role) from public, anon;
grant execute on function public.admin_set_role(uuid, public.user_role) to authenticated;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  select jsonb_build_object(
    'users',        (select count(*) from profiles),
    'learners',     (select count(*) from profiles where role = 'learner'),
    'trainers',     (select count(*) from profiles where role = 'trainer'),
    'admins',       (select count(*) from profiles where role = 'admin'),
    'new_users_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'courses',      (select count(*) from courses),
    'published',    (select count(*) from courses where published),
    'lessons',      (select count(*) from lessons),
    'enrollments',  (select count(*) from enrollments),
    'completions',  (select count(*) from enrollments where completed_at is not null),
    'certificates', (select count(*) from certificates),
    'avg_quiz',     (select round(avg(score_pct)) from lesson_progress where score_pct is not null),
    'activity',     (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'lessons', coalesce(n, 0), 'signups', coalesce(s, 0)) order by d), '[]')
                     from generate_series(current_date - 13, current_date, interval '1 day') d
                     left join (select completed_at::date dd, count(*) n from lesson_progress group by 1) lp on lp.dd = d::date
                     left join (select created_at::date sd, count(*) s from profiles group by 1) su on su.sd = d::date),
    'top_courses',  (select coalesce(jsonb_agg(t), '[]') from (
                       select c.id, c.title, count(e.user_id) enrolled, count(e.completed_at) completed
                       from courses c left join enrollments e on e.course_id = c.id
                       group by c.id order by count(e.user_id) desc, c.title limit 5) t)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- categories
create policy "admin insert categories" on public.categories for insert with check (public.my_role() = 'admin');
create policy "admin update categories" on public.categories for update using (public.my_role() = 'admin');
create policy "admin delete categories" on public.categories for delete using (public.my_role() = 'admin');

-- courses: admin can delete; trainers can delete their own drafts
create policy "delete courses" on public.courses for delete
  using (public.my_role() = 'admin' or (trainer_id = auth.uid() and not published));

-- admins see all xp events (activity)
drop policy if exists "own xp" on public.xp_events;
create policy "own xp" on public.xp_events for select using (user_id = auth.uid() or public.my_role() = 'admin');
