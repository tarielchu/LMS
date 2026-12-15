-- An account shut in the ERP is signed out here too (the check of 15.12.2026: closing an ERP account stopped new sign-ins
-- through the ERP, but a session already open here went on being renewed).
-- The ERP's catalogue brings „staff“ since its round 553: the ids of its open accounts and nothing else about them.
-- What is ended: the sessions of the LMS account linked with an ERP account that is not among them, once, at the first
-- renewal after the closing. What is not: the LMS account, its role, courses, results and certificates stay; people who
-- never signed in with an ERP account are not looked at; a later sign-in with a password of their own is not cut off.
-- An answer without „staff“, with an empty one or with anything that is not an id signs nobody out.

alter table public.erp_account add column if not exists shut_at timestamptz;   -- when the ERP's account was first missing; null = open

create or replace function public._erp_shut_accounts(p_staff jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n_shut int; n_sessions int;
begin
  if jsonb_typeof(p_staff) is distinct from 'array' then return '{}'; end if;
  if exists (select 1 from jsonb_array_elements(p_staff) x
              where coalesce(x #>> '{}', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then return '{}'; end if;
  select array_agg((x #>> '{}')::uuid) into ids from jsonb_array_elements(p_staff) x;
  if ids is null then return '{}'; end if;

  update erp_account set shut_at = null where shut_at is not null and erp_id = any(ids);
  with shut as (
    update erp_account set shut_at = now() where shut_at is null and erp_id <> all(ids) returning user_id
  ), ended as (   -- the refresh tokens go with their session
    delete from auth.sessions s using shut where s.user_id = shut.user_id returning s.id
  )
  select (select count(*) from shut), (select count(*) from ended) into n_shut, n_sessions;
  return jsonb_build_object('staff', cardinality(ids), 'shut', n_shut, 'ended', n_sessions);
end $$;

-- a sign-in with the ERP account: the ERP has just said it is open
create or replace function public.erp_account_link(p_erp uuid, p_user uuid, p_name text, p_unproved boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from erp_account where user_id = p_user and erp_id <> p_erp;   -- the ERP's account was made anew with the same address
  insert into erp_account (erp_id, user_id) values (p_erp, p_user) on conflict (erp_id) do update set user_id = excluded.user_id, last_at = now(), shut_at = null;
  update profiles set full_name = trim(p_name) where id = p_user and (p_unproved or trim(full_name) = '') and trim(coalesce(p_name, '')) <> '';
end $$;

-- the catalogue and the trainers as before, and the shut accounts
create or replace function public.erp_catalog_sync(p_feed jsonb, p_key text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; gone int; t int; made int := 0; res jsonb; site text := p_feed->>'site';
begin
  if public.my_role() is distinct from 'admin'
     and not exists (select 1 from erp_sync_key where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  if p_feed->>'version' is distinct from '1' or jsonb_typeof(p_feed->'courses') is distinct from 'array' then
    raise exception 'ERP-ის კატალოგი ვერ წავიკითხე';
  end if;
  perform pg_advisory_xact_lock(hashtext('erp_catalog_sync'));
  insert into erp_course as e (erp_id, code, title, title_en, hours, kind, direction, syllabus, offers, register_url, starts, next_start, search, gone_at, seen_at)
    select (c->>'id')::bigint, coalesce(c->>'code', ''), trim(c->>'title'), coalesce(c->>'title_en', ''), coalesce((c->>'hours')::numeric, 0),
           coalesce(c->>'kind', ''), trim(coalesce(c->>'direction', '')), coalesce(c->'syllabus', '[]'), coalesce(c->'offers', '[]'),
           -- only the academy's own page: the address is put together here, not taken from the list
           case when c->>'page' ~ '^[0-9a-f]{32}$' and site ~ '^https?://[a-z0-9.:-]+$' then site || '/course/' || (c->>'page') end,
           -- no exact date: the quarter the ERP's calendar has it in
           coalesce(nullif(trim(c->>'starts'), ''),
                    case when c->'offers'->0->>'start' is null then nullif(concat_ws(', ', nullif(trim(c->'offers'->0->>'period'), ''), c->'offers'->0->>'year'), '') end, ''),
           (select min((o->>'start')::date) from jsonb_array_elements(coalesce(c->'offers', '[]')) o where (o->>'start')::date >= current_date),
           lower(concat_ws(' ', c->>'title', c->>'title_en', c->>'code', c->>'direction')),
           null, now()
    from jsonb_array_elements(p_feed->'courses') c
    where nullif(trim(c->>'title'), '') is not null
  on conflict (erp_id) do update set code = excluded.code, title = excluded.title, title_en = excluded.title_en, hours = excluded.hours, kind = excluded.kind,
    direction = excluded.direction, syllabus = excluded.syllabus, offers = excluded.offers, register_url = excluded.register_url, starts = excluded.starts,
    next_start = excluded.next_start, search = excluded.search, gone_at = null, seen_at = excluded.seen_at;
  get diagnostics n = row_count;
  update erp_course set gone_at = now(), register_url = null where gone_at is null
    and erp_id not in (select (x->>'id')::bigint from jsonb_array_elements(p_feed->'courses') x);
  get diagnostics gone = row_count;
  -- the ERP's trainers, by the print of their address only (an older ERP sends none: nothing changes then)
  if jsonb_typeof(p_feed->'trainers') = 'array' then
    insert into erp_trainer_key as k (key, seen_at)
      select distinct x #>> '{}', now() from jsonb_array_elements(p_feed->'trainers') x where x #>> '{}' ~ '^[0-9a-f]{64}$'
    on conflict (key) do update set seen_at = excluded.seen_at;
    delete from erp_trainer_key where seen_at < now();
    select count(*) into t from erp_trainer_key;
    made := public._erp_trainer_role(null);
  end if;
  res := jsonb_build_object('courses', n, 'gone', gone)
    || case when t is null then '{}'::jsonb else jsonb_build_object('trainers', t, 'new_trainers', made) end;
  -- the accounts shut in the ERP are signed out
  res := res || public._erp_shut_accounts(p_feed->'staff');
  -- the admin's page reads the last line of the log: the trainings' numbers (erp_sync, a moment ago) and these together
  update erp_sync_log set result = result || res where id = (select max(id) from erp_sync_log) and at > now() - interval '10 minutes';
  return res;
end $$;

revoke execute on function public._erp_shut_accounts(jsonb) from public, anon, authenticated;
