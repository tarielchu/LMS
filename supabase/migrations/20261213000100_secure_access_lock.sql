-- Access fixes, step 2 of 2: takes the extra access away.
-- Run only after the site version that reads lms_lesson_content() is live: the older one
-- selects lessons.body directly and would show "not found" on every lesson.

-- 1. A user may change only their own name, headline and bio (not email, ERP id, department or counters).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, headline, bio) on public.profiles to authenticated;
update public.profiles p set email = u.email
  from auth.users u where u.id = p.id and p.email is distinct from u.email;

-- 2. A trainer sees the people and results of their own courses only.
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select
  using (id = auth.uid() or public.my_role() = 'admin' or public.is_my_learner(id));
drop policy if exists "own progress" on public.lesson_progress;
create policy "own progress" on public.lesson_progress for select
  using (user_id = auth.uid() or public.is_lesson_staff(lesson_id));
drop policy if exists "own exam results" on public.exam_results;
create policy "own exam results" on public.exam_results for select
  using (user_id = auth.uid() or public.is_lesson_staff(lesson_id));

-- 3. Lesson text, video link and exam session are not readable from the table;
--    titles stay public for the catalogue. A new column must be granted here to be visible.
revoke select on public.lessons from anon, authenticated;
grant select (id, course_id, position, title, kind, duration_min, pass_pct, quiz_role, is_preview)
  on public.lessons to anon, authenticated;

-- 4. Quiz questions only for learners of that course (trainers have their own policy).
drop policy if exists "learners read questions" on public.quiz_questions;
create policy "learners read questions" on public.quiz_questions for select
  using (exists (select 1 from public.lessons l where l.id = lesson_id and public.is_enrolled(l.course_id)));

-- 5. Uploaded materials and videos: by course.
drop policy if exists "signed-in read materials" on storage.objects;
drop policy if exists "read own course materials" on storage.objects;
create policy "read own course materials" on storage.objects for select to authenticated
  using (bucket_id = 'materials' and public.can_read_material(name));
drop policy if exists "trainers upload materials" on storage.objects;
create policy "trainers upload materials" on storage.objects for insert to authenticated
  with check (bucket_id = 'materials' and public.can_manage_material(name));
drop policy if exists "trainers delete material files" on storage.objects;
create policy "trainers delete material files" on storage.objects for delete to authenticated
  using (bucket_id = 'materials' and public.can_manage_material(name));
