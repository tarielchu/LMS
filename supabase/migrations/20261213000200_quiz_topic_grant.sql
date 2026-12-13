-- quiz_questions is readable column by column (the answer key stays hidden). "topic" was added later without
-- a grant, so the trainer's course page, which shows it, answered "not found".
grant select (topic) on public.quiz_questions to authenticated;
