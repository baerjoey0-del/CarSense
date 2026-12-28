create schema if not exists carsense_private;
revoke all on schema carsense_private from public;
grant usage on schema carsense_private to authenticated,anon;
create table carsense_private.search_budget(period date primary key, calls integer not null default 0);
alter table carsense_private.search_budget enable row level security;
revoke all on carsense_private.search_budget from public,anon,authenticated;

-- This can only spend a quota slot, never raise a limit or run a paid search.
create function carsense_private.reserve_lookup() returns integer language plpgsql security definer set search_path='' as $$
declare used integer;
begin
 insert into carsense_private.search_budget as b(period,calls)
 values(date_trunc('month', now() at time zone 'UTC')::date,1)
 on conflict(period) do update set calls=b.calls+1 where b.calls<850 returning calls into used;
 return coalesce(used,0);
end $$;
create function public.reserve_carsense_lookup() returns integer language sql security invoker set search_path='' as $$
 select carsense_private.reserve_lookup()
$$;
revoke all on function carsense_private.reserve_lookup(), public.reserve_carsense_lookup() from public;
grant execute on function carsense_private.reserve_lookup(), public.reserve_carsense_lookup() to anon,authenticated;

-- Check the current session and verified factors on every data operation.
create function carsense_private.session_ok() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id')
 and (auth.jwt()->>'aal'='aal2' or not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified'))
$$;
revoke all on function carsense_private.session_ok() from public, anon;
grant execute on function carsense_private.session_ok() to authenticated;
create policy valid_garage_session on public.garage_backups as restrictive for all to authenticated
using ((select carsense_private.session_ok())) with check ((select carsense_private.session_ok()));

create function carsense_private.close_my_account() returns void language plpgsql security definer set search_path='' as $$
begin
 if not carsense_private.session_ok() or not exists(
 select 1 from auth.sessions where id::text=auth.jwt()->>'session_id' and user_id=auth.uid()
 and created_at>now()-interval '5 minutes') then raise exception 'Sign in again before deleting your account.'; end if;
 delete from auth.users where id=auth.uid();
end $$;
create function public.close_carsense_account() returns void language sql security invoker set search_path='' as $$
 select carsense_private.close_my_account()
$$;
revoke all on function carsense_private.close_my_account(), public.close_carsense_account() from public,anon;
grant execute on function carsense_private.close_my_account(), public.close_carsense_account() to authenticated;