
create table oken_meta_private.cron_nonce (
  hash bytea primary key, expires_at timestamptz not null
);
alter table oken_meta_private.cron_nonce enable row level security;
revoke all on oken_meta_private.cron_nonce from public,anon,authenticated;
grant usage on schema oken_meta_private to service_role;
grant select,delete on oken_meta_private.cron_nonce to service_role;
create or replace function public.oken_meta_cron_valid(p_key text) returns boolean
language sql security invoker set search_path='' as $$
 with consumed as (
  delete from oken_meta_private.cron_nonce where hash=extensions.digest(p_key,'sha256') and expires_at>=now() returning 1
 ) select exists(select 1 from consumed)
$$;
revoke all on function public.oken_meta_cron_valid(text) from public,anon,authenticated;
grant execute on function public.oken_meta_cron_valid(text) to service_role;
create function oken_meta_private.run_hourly() returns bigint language plpgsql security invoker set search_path='' as $$
declare nonce text; result bigint;
begin
  if not exists(select 1 from public.oken_meta_config where enabled) then return null; end if;
  delete from oken_meta_private.cron_nonce where expires_at<now();
  nonce:=encode(extensions.gen_random_bytes(32),'hex');
  insert into oken_meta_private.cron_nonce(hash,expires_at) values(extensions.digest(nonce,'sha256'),now()+interval '90 seconds');
  select net.http_post(url:='https://sxzpfkhqmovtebvbeldi.supabase.co/functions/v1/oken-meta-marketing',
     headers:=jsonb_build_object('Content-Type','application/json','x-oken-cron-key',nonce),body:='{}'::jsonb,timeout_milliseconds:=15000) into result;
  return result;
end $$;
revoke all on function oken_meta_private.run_hourly() from public,anon,authenticated,service_role;
select cron.schedule('oken-meta-hourly','0 * * * *','select oken_meta_private.run_hourly();');
delete from vault.secrets where name='oken_meta_hourly_secret';
