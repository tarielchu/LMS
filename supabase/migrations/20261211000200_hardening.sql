-- Security advisor fixes: no anonymous calls to LMS functions; leaderboard as a function, not a definer view.
revoke execute on function public.complete_lesson(uuid) from public, anon;
revoke execute on function public.submit_quiz(uuid, integer[]) from public, anon;
revoke execute on function public.start_exam(uuid) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- my_role() stays callable by anon: the courses read policy uses it for logged-out visitors
grant execute on function public.complete_lesson(uuid), public.submit_quiz(uuid, integer[]),
  public.start_exam(uuid), public.my_role() to authenticated;
grant execute on function public.my_role() to anon;

drop view public.leaderboard;
create or replace function public.lms_leaderboard()
returns table (id uuid, full_name text, xp integer)
language sql stable security definer set search_path = public as $$
  select id, full_name, xp from profiles where xp > 0 order by xp desc limit 50
$$;
revoke execute on function public.lms_leaderboard() from public, anon;
grant execute on function public.lms_leaderboard() to authenticated;
