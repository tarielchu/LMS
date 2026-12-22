-- The totals the academy's ERP shows on its work-flow map (the owner, 22.12.2026). The hourly run asks for them here and
-- sends them to the ERP (lib/erp.ts). Totals only: no name, address or single result leaves this database this way.
-- Asked by an admin or with the ERP's key, as erp_sync. Read-only; nothing is changed or deleted.
create or replace function public.erp_counts(p_key text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin'
     and not exists (select 1 from erp_sync_key where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  return jsonb_build_object(
    'learners', (select count(*) from profiles where role = 'learner'),
    'courses', (select count(*) from courses where published),
    'studying', (select count(distinct user_id) from enrollments where completed_at is null),
    'finished', (select count(*) from enrollments where completed_at is not null),
    'finished_week', (select count(*) from enrollments where completed_at > now() - interval '7 days'),
    'tests', (select count(*) from tests where status = 'published' and mode <> 'survey'),
    'sessions_ahead', (select count(*) from sessions s join tests t on t.id = s.test_id where t.mode <> 'survey' and s.starts_at > now()))
    || (select jsonb_build_object(   -- the tests handed in, surveys apart; "passed" as the testing site itself counts it
      'taken', count(*),
      'taken_week', count(*) filter (where a.submitted_at > now() - interval '7 days'),
      'passed_week', count(*) filter (where a.submitted_at > now() - interval '7 days' and a.status = 'done' and a.max_score > 0
                                        and a.score / a.max_score * 100 >= t.pass_pct))
      from attempts a join tests t on t.id = a.test_id
     where a.status in ('done', 'terminated') and t.mode <> 'survey');
end $$;
revoke all on function public.erp_counts(text) from public;
grant execute on function public.erp_counts(text) to anon, authenticated;   -- the hourly run is not signed in: the key decides
