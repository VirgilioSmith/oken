alter table public.oken_meta_ads add column if not exists adset_id text, add column if not exists adset_name text;
CREATE OR REPLACE FUNCTION public.oken_meta_apply(p_user uuid, p_workspace text, p_lease uuid, p_from date, p_to date, p_campaigns jsonb, p_ads jsonb, p_rows jsonb, p_advance boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare c public.oken_meta_config%rowtype;
begin
  select * into c from public.oken_meta_config where user_id=p_user and workspace=p_workspace AND lease_id=p_lease and lease_until>now() for update;
  if not found or p_to<p_from or p_to-p_from>31 then raise exception 'invalid sync lease or range';end if;
  insert into public.oken_meta_campaigns(user_id,workspace,meta_id,name,status,objective)
    select p_user,p_workspace,x.meta_id,x.name,x.status,x.objective from jsonb_to_recordset(p_campaigns) as x(meta_id text,name text,status text,objective text)
    on conflict(user_id,workspace,meta_id) do update set name=excluded.name,status=coalesce(excluded.status,oken_meta_campaigns.status),objective=coalesce(excluded.objective,oken_meta_campaigns.objective);
  insert into public.oken_meta_ads(user_id,workspace,meta_id,campaign_id,name,status,adset_id,adset_name)
    select p_user,p_workspace,x.meta_id,x.campaign_id,x.name,x.status,x.adset_id,x.adset_name from jsonb_to_recordset(p_ads) as x(meta_id text,campaign_id text,name text,status text,adset_id text,adset_name text)
    on conflict(user_id,workspace,meta_id) do update set campaign_id=excluded.campaign_id,name=excluded.name,status=coalesce(excluded.status,oken_meta_ads.status),adset_id=coalesce(excluded.adset_id,oken_meta_ads.adset_id),adset_name=case when excluded.adset_id is not null and excluded.adset_id is distinct from oken_meta_ads.adset_id then excluded.adset_name else coalesce(excluded.adset_name,oken_meta_ads.adset_name) end;
  delete from public.oken_meta_daily where user_id=p_user and workspace=p_workspace and day between p_from and p_to;
  insert into public.oken_meta_daily(user_id,workspace,ad_id,campaign_id,day,spend,messages,rate,currency)
    select p_user,p_workspace,x.ad_id,x.campaign_id,x.day,x.spend,x.messages,x.rate,c.currency
    from jsonb_to_recordset(p_rows) as x(ad_id text,campaign_id text,day date,spend numeric,messages bigint,rate numeric)
    where x.day between p_from and p_to;
  insert into public.oken_meta_days(user_id,workspace,day) select p_user,p_workspace,d::date from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') d
    on conflict(user_id,workspace,day) do update set synced_at=now();
  if p_advance then update public.oken_meta_config set next_date=greatest(next_date,p_to+1) where user_id=p_user and workspace=p_workspace;end if;
end $function$
;
