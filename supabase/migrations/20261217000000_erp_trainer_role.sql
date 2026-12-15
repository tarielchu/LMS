-- ERP trainers get the trainer's role by themselves (the owner, 15.12.2026: „1, 2 და 9-ით“, idea 2).
-- The ERP's catalogue brings „trainers“: the print (sha256) of each trainer's e-mail address, trimmed and in small
-- letters, never the address itself. A learner whose confirmed address has such a print becomes a trainer: at the
-- confirmation or the first ERP sign-in (the trigger on_auth_user_erp_match), and at every renewal of the catalogue.
-- Nobody is lowered: whoever leaves the ERP's list keeps the role until the admin changes it.

create table if not exists public.erp_trainer_key (
  key text primary key check (key ~ '^[0-9a-f]{64}$'),
  seen_at timestamptz not null default now()
);
alter table public.erp_trainer_key enable row level security;   -- no policy: only the functions below read it
revoke all on public.erp_trainer_key from anon, authenticated;

-- the print of an address, the same way the ERP makes it
create or replace function public.erp_email_key(p_email text)
returns text language sql immutable set search_path = pg_catalog as $$
  select encode(sha256(convert_to(lower(btrim(coalesce(p_email, ''))), 'UTF8')), 'hex')
$$;

-- learners with a trainer's confirmed address become trainers (one person, or everyone when p_user is null)
create or replace function public._erp_trainer_role(p_user uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update profiles p set role = 'trainer'
   where p.role = 'learner' and (p_user is null or p.id = p_user)
     and exists (select 1 from auth.users u join erp_trainer_key k on k.key = public.erp_email_key(u.email)
                  where u.id = p.id and u.email_confirmed_at is not null);
  get diagnostics n = row_count;
  return n;
end $$;

-- the trigger of a confirmed address: the ERP's trainings as before, then the trainer's role; neither may stop a sign-up
create or replace function public.erp_user_confirmed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public._erp_match(new.id);
  exception when others then
    raise warning 'erp match of % failed: %', new.id, sqlerrm;
  end;
  begin
    perform public._erp_trainer_role(new.id);
  exception when others then
    raise warning 'erp trainer role of % failed: %', new.id, sqlerrm;
  end;
  return new;
end $$;

-- the catalogue as before, and the trainers' prints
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
  -- the admin's page reads the last line of the log: the trainings' numbers (erp_sync, a moment ago) and these together
  update erp_sync_log set result = result || res where id = (select max(id) from erp_sync_log) and at > now() - interval '10 minutes';
  return res;
end $$;

revoke execute on function public.erp_email_key(text), public._erp_trainer_role(uuid), public.erp_user_confirmed() from public, anon, authenticated;
revoke execute on function public.erp_catalog_sync(jsonb, text) from public;
grant execute on function public.erp_catalog_sync(jsonb, text) to anon, authenticated;
