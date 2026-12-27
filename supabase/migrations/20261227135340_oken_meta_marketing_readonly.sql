
create table public.oken_meta_config (
  user_id uuid not null, workspace text not null, account_id text not null check(account_id ~ '^[0-9]{1,32}$'),
  account_name text not null, currency text not null check(currency in ('USD','DOP')), timezone text not null,
  start_date date not null, next_date date not null, enabled boolean not null default true,
  secret_id uuid not null, last_sync timestamptz, last_attempt timestamptz, last_error text,
  lease_id uuid, lease_until timestamptz, updated_at timestamptz not null default now(),
  primary key(user_id,workspace), foreign key(user_id,workspace) references public.espacios(user_id,clave) on delete cascade
);
create table public.oken_meta_campaigns (
  user_id uuid not null, workspace text not null, meta_id text not null, name text not null, status text, objective text,
  primary key(user_id,workspace,meta_id), foreign key(user_id,workspace) references public.oken_meta_config on delete cascade
);
create table public.oken_meta_ads (
  user_id uuid not null, workspace text not null, meta_id text not null, campaign_id text not null, name text not null, status text,
  primary key(user_id,workspace,meta_id), foreign key(user_id,workspace) references public.oken_meta_config on delete cascade,
  foreign key(user_id,workspace,campaign_id) references public.oken_meta_campaigns(user_id,workspace,meta_id)
);
create table public.oken_meta_daily (
  user_id uuid not null, workspace text not null, ad_id text not null, campaign_id text not null, day date not null,
  spend numeric(20,6) not null check(spend>=0), messages bigint not null check(messages>=0),
  rate numeric(18,8) not null check(rate>0), currency text not null check(currency in ('DOP','USD')),
  primary key(user_id,workspace,ad_id,day), foreign key(user_id,workspace) references public.oken_meta_config on delete cascade,
  foreign key(user_id,workspace,ad_id) references public.oken_meta_ads(user_id,workspace,meta_id)
);
create index oken_meta_daily_range on public.oken_meta_daily(user_id,workspace,day);
create table public.oken_meta_days (
  user_id uuid not null, workspace text not null, day date not null, synced_at timestamptz not null default now(),
  primary key(user_id,workspace,day), foreign key(user_id,workspace) references public.oken_meta_config on delete cascade
);
do $$ declare t text; begin
  foreach t in array array['oken_meta_config','oken_meta_campaigns','oken_meta_ads','oken_meta_daily','oken_meta_days'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to service_role',t);
    execute format('create policy owner_read on public.%I for select to authenticated using (((select auth.uid())=user_id))',t);
    if t<>'oken_meta_config' then execute format('grant select on public.%I to authenticated',t); end if;
  end loop;
end $$;
grant select(user_id,workspace,account_id,account_name,currency,timezone,start_date,next_date,enabled,last_sync,last_attempt,last_error,lease_until,updated_at) on public.oken_meta_config to authenticated;
create schema if not exists oken_meta_private;
revoke all on schema oken_meta_private from public,anon,authenticated;
create function oken_meta_private.remove_token() returns trigger language plpgsql security definer set search_path='' as $$
begin delete from vault.secrets where id=old.secret_id; return old; end $$;
revoke all on function oken_meta_private.remove_token() from public,anon,authenticated;
create trigger oken_meta_remove_token after delete on public.oken_meta_config for each row execute function oken_meta_private.remove_token();
create function public.oken_meta_configure(p_user uuid,p_workspace text,p_account text,p_name text,p_currency text,p_timezone text,p_start date,p_token text,p_enabled boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare c public.oken_meta_config%rowtype; token_id uuid; cursor_day date;
begin
  if not exists(select 1 from public.espacios where user_id=p_user and clave=p_workspace) then raise exception 'workspace not found'; end if;
  if p_start>current_date or p_start<current_date-interval '37 months' then raise exception 'invalid date'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_workspace,0));
  select * into c from public.oken_meta_config where user_id=p_user and workspace=p_workspace for update;
  if found then
    if c.account_id<>p_account then raise exception 'account change requires separate workspace'; end if;
    if c.lease_until>now() then raise exception 'sync in progress'; end if;
    token_id:=c.secret_id;
    if p_token is not null then perform vault.update_secret(token_id,p_token); end if;
    cursor_day:=case when p_start<c.start_date then p_start else greatest(p_start,c.next_date) end;
    update public.oken_meta_config set account_name=p_name,currency=p_currency,timezone=p_timezone,start_date=p_start,next_date=cursor_day,enabled=p_enabled,last_error=null,updated_at=now() where user_id=p_user and workspace=p_workspace;
  else
    if p_token is null then raise exception 'token required'; end if;
    token_id:=vault.create_secret(p_token,null,'Oken Meta Marketing read-only access token');
    insert into public.oken_meta_config(user_id,workspace,account_id,account_name,currency,timezone,start_date,next_date,enabled,secret_id) values(p_user,p_workspace,p_account,p_name,p_currency,p_timezone,p_start,p_start,p_enabled,token_id);
  end if;
end $$;
create function public.oken_meta_token(p_id uuid) returns text language sql security invoker set search_path='' as $$
select decrypted_secret from vault.decrypted_secrets where id=p_id and exists(select 1 from public.oken_meta_config where secret_id=p_id)
$$;
create function public.oken_meta_cron_valid(p_key text) returns boolean language sql security invoker set search_path='' as $$
select coalesce((select decrypted_secret=p_key from vault.decrypted_secrets where name='oken_meta_hourly_secret'),false)
$$;
create function public.oken_meta_claim(p_user uuid,p_workspace text,p_lease uuid)
returns setof public.oken_meta_config language sql security invoker set search_path='' as $$
update public.oken_meta_config set lease_id=p_lease,lease_until=now()+interval '4 minutes',last_attempt=now(),last_error=null
where user_id=p_user and workspace=p_workspace and enabled and (lease_until is null or lease_until<now()) returning *
$$;
create function public.oken_meta_apply(p_user uuid,p_workspace text,p_lease uuid,p_from date,p_to date,p_campaigns jsonb,p_ads jsonb,p_rows jsonb,p_advance boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare c public.oken_meta_config%rowtype;
begin
  select * into c from public.oken_meta_config where user_id=p_user and workspace=p_workspace AND lease_id=p_lease and lease_until>now() for update;
  if not found or p_to<p_from or p_to-p_from>31 then raise exception 'invalid sync lease or range';end if;
  insert into public.oken_meta_campaigns(user_id,workspace,meta_id,name,status,objective)
    select p_user,p_workspace,x.meta_id,x.name,x.status,x.objective from jsonb_to_recordset(p_campaigns) as x(meta_id text,name text,status text,objective text)
    on conflict(user_id,workspace,meta_id) do update set name=excluded.name,status=coalesce(excluded.status,oken_meta_campaigns.status),objective=coalesce(excluded.objective,oken_meta_campaigns.objective);
  insert into public.oken_meta_ads(user_id,workspace,meta_id,campaign_id,name,status)
    select p_user,p_workspace,x.meta_id,x.campaign_id,x.name,x.status from jsonb_to_recordset(p_ads) as x(meta_id text,campaign_id text,name text,status text)
    on conflict(user_id,workspace,meta_id) do update set campaign_id=excluded.campaign_id,name=excluded.name,status=coalesce(excluded.status,oken_meta_ads.status);
  delete from public.oken_meta_daily where user_id=p_user and workspace=p_workspace and day between p_from and p_to;
  insert into public.oken_meta_daily(user_id,workspace,ad_id,campaign_id,day,spend,messages,rate,currency)
    select p_user,p_workspace,x.ad_id,x.campaign_id,x.day,x.spend,x.messages,x.rate,c.currency
    from jsonb_to_recordset(p_rows) as x(ad_id text,campaign_id text,day date,spend numeric,messages bigint,rate numeric)
    where x.day between p_from and p_to;
  insert into public.oken_meta_days(user_id,workspace,day) select p_user,p_workspace,d::date from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') d
    on conflict(user_id,workspace,day) do update set synced_at=now();
  if p_advance then update public.oken_meta_config set next_date=greatest(next_date,p_to+1) where user_id=p_user and workspace=p_workspace;end if;
end $$;
create function public.oken_meta_finish(p_user uuid,p_workspace text,p_lease uuid,p_error text)
returns void language sql security invoker set search_path='' as $$
update public.oken_meta_config set lease_id=null,lease_until=null,last_error=p_error,last_sync=case when p_error is null then now() else last_sync end,updated_at=now()
where user_id=p_user and workspace=p_workspace and lease_id=p_lease
$$;
do $$ declare sig regprocedure; begin
 for sig in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('oken_meta_configure','oken_meta_token','oken_meta_cron_valid','oken_meta_claim','oken_meta_apply','oken_meta_finish') loop
   execute 'revoke all on function '||sig||' from public,anon,authenticated';
   execute 'grant execute on function '||sig||' to service_role';
 end loop;
end $$;
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin
 if not exists(select 1 from vault.secrets where name='oken_meta_hourly_secret') then
   perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'oken_meta_hourly_secret','Oken Meta scheduler authentication');
 end if;
end $$;
