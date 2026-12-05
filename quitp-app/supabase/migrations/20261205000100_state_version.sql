-- save_state compared timestamptz values, but JS clients round them to milliseconds,
-- so a correct save looked like a conflict. Use an integer version instead.
alter table public.user_state add column version bigint not null default 0;

drop function public.save_state(jsonb, timestamptz);

create function public.save_state(p_data jsonb, p_expected bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if octet_length(p_data::text) > 1000000 then raise exception 'too_large'; end if;
  update public.user_state
     set data = p_data, version = version + 1, updated_at = now()
   where user_id = auth.uid() and version = p_expected
  returning version into v;
  return v;
end $$;

revoke execute on function public.save_state(jsonb, bigint) from public, anon;
grant execute on function public.save_state(jsonb, bigint) to authenticated;
