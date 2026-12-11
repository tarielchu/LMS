-- Admin creates a ready-to-use (email-confirmed) account with a chosen role.
create or replace function public.admin_create_user(p_email text, p_password text, p_full_name text, p_role public.user_role)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := gen_random_uuid(); em text := lower(trim(p_email));
begin
  if public.my_role() is distinct from 'admin' then
    raise exception 'მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'ელ. ფოსტა არასწორია'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'პაროლი მინიმუმ 8 სიმბოლო უნდა იყოს'; end if;
  if exists (select 1 from auth.users where lower(email) = em) then raise exception 'ეს ელ. ფოსტა უკვე რეგისტრირებულია'; end if;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, email_change, email_change_token_new, recovery_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
          crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', trim(p_full_name)),
          now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
          jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  -- profile row comes from the on_auth_user_created trigger
  update public.profiles set role = p_role where id = uid;
  return uid;
end $$;
revoke all on function public.admin_create_user(text, text, text, public.user_role) from public, anon;
grant execute on function public.admin_create_user(text, text, text, public.user_role) to authenticated;
