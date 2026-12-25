-- Untempted is for people 13 and over (was 18). Same function as in init, with the age check lowered.
-- The app still recognises the old 'under_18' error, so the order of deploying site and database doesn't matter.
create or replace function public.create_profile(p_username text, p_age int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_age is null or p_age < 13 then raise exception 'under_13'; end if;
  if p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then raise exception 'bad_username'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'profile_exists'; end if;
  begin
    insert into public.profiles (id, username) values (auth.uid(), p_username);
  exception when unique_violation then
    raise exception 'username_taken';
  end;
  insert into public.user_state (user_id) values (auth.uid());
end $$;
