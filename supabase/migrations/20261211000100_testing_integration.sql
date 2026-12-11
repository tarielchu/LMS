-- LMS ↔ testing platform, both in the same Supabase project.
-- An "exam" lesson points at a testing-platform session (lessons.exam_session_id).
-- start_exam() registers the learner as a participant and returns their login code;
-- a trigger on attempts brings the result back into the LMS.

alter table public.lessons
  add constraint lessons_exam_session_fk foreign key (exam_session_id) references public.sessions(id) on delete set null;

create table public.exam_links (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  lesson_id uuid not null references public.lessons on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);
alter table public.exam_links enable row level security;
create policy "own exam links" on public.exam_links for select using (user_id = auth.uid());

alter table public.exam_results drop constraint if exists exam_results_attempt_id_key;
alter table public.exam_results
  add constraint exam_results_attempt_fk foreign key (attempt_id) references public.attempts(id) on delete cascade,
  add constraint exam_results_attempt_id_key unique (attempt_id);

-- Learner presses "start exam": returns the participant code for the testing platform.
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
  select p.code into c from exam_links x join participants p on p.id = x.participant_id
    where x.user_id = uid and x.lesson_id = p_lesson;
  if c is not null then return c; end if;

  select * into pr from profiles where id = uid;
  c := 'LMS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into participants (session_id, full_name, email, code)
    values (l.exam_session_id, pr.full_name, pr.email, c)
    returning id into pid;
  insert into exam_links (participant_id, user_id, lesson_id) values (pid, uid, p_lesson);
  return c;
end $$;

-- When an attempt of an LMS participant is finished (or re-graded), store the result and,
-- if it passes and nothing is left to grade by hand, complete the lesson.
-- Never raises: a problem here must not block the testing platform.
create or replace function public.lms_sync_attempt()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  x exam_links; pass numeric; pct numeric; ok boolean;
begin
  if new.status <> 'done' then return new; end if;
  select * into x from exam_links where participant_id = new.participant_id;
  if not found then return new; end if;
  begin
    select pass_pct into pass from tests where id = new.test_id;
    pct := case when coalesce(new.max_score, 0) > 0 then 100 * new.score / new.max_score else 0 end;
    ok := pct >= coalesce(pass, 70)
          and not exists (select 1 from answers a where a.attempt_id = new.id and a.score is null);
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

create trigger lms_sync_attempt after update of status, score on public.attempts
  for each row execute function public.lms_sync_attempt();

revoke execute on function public.lms_sync_attempt() from public, anon, authenticated;
