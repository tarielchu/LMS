-- Two more things from the academy's ERP, both one way and read only:
--   1. the catalogue: every course the academy teaches, with its syllabus and the next dates (no prices, no people);
--   2. sign-in with the ERP's account: which account here belongs to which account there.

-- 1. The catalogue
create table public.erp_course (
  erp_id bigint primary key,
  code text not null default '',
  title text not null,
  title_en text not null default '',
  hours numeric not null default 0,
  kind text not null default '',                 -- the course's type in the ERP
  direction text not null default '',
  syllabus jsonb not null default '[]',          -- [{title, goal, audience, outcomes, methods, assessment, duration, topics}]
  offers jsonb not null default '[]',            -- from the ERP's calendar: [{year, period, start, end, schedule, format, certificate, deadline}]
  register_url text,                             -- the academy's public registration page, while it is open
  starts text not null default '',
  next_start date,                               -- the nearest start, for the order of the list
  search text not null default '',
  hidden boolean,                                -- the administrator's word; null = by the rule below
  gone_at timestamptz,                           -- no longer in the ERP's list
  -- the ERP's list also holds names only (old groups, internal rows): a course is shown once it has a syllabus, a date or an
  -- open registration, unless the administrator decided otherwise
  shown boolean generated always as (gone_at is null and not coalesce(hidden, syllabus = '[]'::jsonb and offers = '[]'::jsonb and register_url is null)) stored,
  seen_at timestamptz not null default now()
);
alter table public.erp_course enable row level security;
revoke all on public.erp_course from anon, authenticated;
grant select on public.erp_course to anon, authenticated;
create policy "read erp catalogue" on public.erp_course for select using (shown or public.my_role() = 'admin');

-- an online course may be the online version of a course of the academy
alter table public.courses add column if not exists catalog_id bigint references public.erp_course(erp_id) on delete set null;
create index if not exists courses_catalog on public.courses (catalog_id) where catalog_id is not null;

create or replace function public.admin_hide_erp_course(p_id bigint, p_hidden boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'admin' then raise exception 'მხოლოდ ადმინისტრატორს შეუძლია'; end if;
  update erp_course set hidden = p_hidden where erp_id = p_id;
end $$;
revoke execute on function public.admin_hide_erp_course(bigint, boolean) from public, anon;
grant execute on function public.admin_hide_erp_course(bigint, boolean) to authenticated;

-- p_feed is the whole list. A course that is no longer in it leaves the catalogue; if it comes back, it returns as it was.
create or replace function public.erp_catalog_sync(p_feed jsonb, p_key text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; gone int; site text := p_feed->>'site';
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
  return jsonb_build_object('courses', n, 'gone', gone);
end $$;
revoke execute on function public.erp_catalog_sync(jsonb, text) from public;
grant execute on function public.erp_catalog_sync(jsonb, text) to anon, authenticated;

-- the directions of the catalogue with how many courses are in each: the filter of the page
create or replace function public.lms_catalog_directions()
returns table (direction text, n bigint) language sql stable security definer set search_path = public as $$
  select direction, count(*) from erp_course where shown and direction <> '' group by direction order by count(*) desc, direction
$$;
revoke execute on function public.lms_catalog_directions() from public;
grant execute on function public.lms_catalog_directions() to anon, authenticated;

-- 2. Who is who. Written only by the function erp-signin (service key), after the ERP itself has named the person.
create table public.erp_account (
  erp_id uuid primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
alter table public.erp_account enable row level security;
revoke all on public.erp_account from anon, authenticated;

-- is this the key both sides know? (asked by the function erp-signin)
create or replace function public.erp_key_ok(p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from erp_sync_key where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex'))
$$;

-- whose account here: first by the link, then by the e-mail. "confirmed" = the address was proved before: an account that somebody
-- opened with another person's address and never proved must not keep its password once the real owner comes in.
create or replace function public.erp_account_find(p_erp uuid, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u record;
begin
  select a.id, a.email, a.email_confirmed_at is not null as ok into u from erp_account x join auth.users a on a.id = x.user_id where x.erp_id = p_erp;
  if u.id is not null then return jsonb_build_object('id', u.id, 'email', u.email, 'confirmed', u.ok, 'linked', true); end if;
  select a.id, a.email, a.email_confirmed_at is not null as ok into u from auth.users a
    where lower(a.email) = lower(trim(p_email));
  if u.id is null then return null; end if;
  return jsonb_build_object('id', u.id, 'email', u.email, 'confirmed', u.ok, 'linked', false);
end $$;
-- p_unproved: the account was opened by somebody who never proved the address, so the name is not to be trusted either
create or replace function public.erp_account_link(p_erp uuid, p_user uuid, p_name text, p_unproved boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from erp_account where user_id = p_user and erp_id <> p_erp;   -- the ERP's account was made anew with the same address
  insert into erp_account (erp_id, user_id) values (p_erp, p_user) on conflict (erp_id) do update set user_id = excluded.user_id, last_at = now();
  update profiles set full_name = trim(p_name) where id = p_user and (p_unproved or trim(full_name) = '') and trim(coalesce(p_name, '')) <> '';
end $$;
revoke execute on function public.erp_key_ok(text), public.erp_account_find(uuid, text), public.erp_account_link(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.erp_key_ok(text), public.erp_account_find(uuid, text), public.erp_account_link(uuid, uuid, text, boolean) to service_role;
