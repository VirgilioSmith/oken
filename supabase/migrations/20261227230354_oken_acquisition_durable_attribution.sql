-- Durable attribution ledger. This never writes Oken's accounting or inventory state.
create table public.oken_acq_sale_links (
 user_id uuid not null, workspace text not null, sale_id text not null check(length(sale_id) between 1 and 128),
 client_id text not null check(length(client_id) between 1 and 128), event_id text not null,
 meta_ad_id text not null, meta_campaign_id text not null, order_at timestamptz not null,
 referred_at timestamptz not null, first_contact_at timestamptz not null,
 linked_at timestamptz not null default now(),
 primary key(user_id,workspace,sale_id),
 foreign key(user_id,workspace,event_id) references public.oken_acq_events(user_id,workspace,event_id) on delete cascade,
 foreign key(user_id,workspace,meta_ad_id) references public.oken_meta_ads(user_id,workspace,meta_id) on delete cascade,
 check(first_contact_at<=referred_at and referred_at<=order_at)
);
alter table public.oken_acq_sale_links enable row level security;
revoke all on public.oken_acq_sale_links from public,anon,authenticated;
grant select on public.oken_acq_sale_links to authenticated;
grant all on public.oken_acq_sale_links to service_role;
create policy acq_sale_links_read on public.oken_acq_sale_links for select to authenticated using ((select auth.uid())=user_id);

create function public.oken_acq_phone(p text) returns text language sql immutable strict set search_path='' as $$
 select case when p !~ '^[+0-9() .-]+$' then null
 when regexp_replace(p,'[^0-9]','','g') ~ '^(809|829|849)[0-9]{7}$' then '1'||regexp_replace(p,'[^0-9]','','g')
 when regexp_replace(p,'[^0-9]','','g') ~ '^[0-9]{11,15}$' then regexp_replace(p,'[^0-9]','','g') else null end
$$;
revoke execute on function public.oken_acq_phone(text) from public,anon,authenticated;
grant execute on function public.oken_acq_phone(text) to service_role;

create function public.oken_acq_receive(p_user uuid,p_workspace text,p_rows jsonb) returns integer language plpgsql set search_path='' as $$
declare affected integer;
begin
 if not exists(select 1 from public.oken_acq_connections where user_id=p_user and workspace=p_workspace) then raise exception 'invalid acquisition connection'; end if;
 insert into public.oken_acq_events(user_id,workspace,event_id,channel,asset_id,contact_ref,occurred_at,ad_id,event_kind)
 select p_user,p_workspace,x.event_id,x.channel,x.asset_id,x.contact_ref,x.occurred_at,x.ad_id,x.event_kind
 from jsonb_to_recordset(p_rows) x(event_id text,channel text,asset_id text,contact_ref text,occurred_at timestamptz,ad_id text,event_kind text)
 on conflict(user_id,workspace,event_id) do update set occurred_at=least(oken_acq_events.occurred_at,excluded.occurred_at)
 where oken_acq_events.event_kind='first_contact' and excluded.event_kind='first_contact' and excluded.occurred_at<oken_acq_events.occurred_at
 and oken_acq_events.channel=excluded.channel and oken_acq_events.asset_id=excluded.asset_id and oken_acq_events.contact_ref=excluded.contact_ref;
 get diagnostics affected=row_count;
 return affected;
end $$;
revoke execute on function public.oken_acq_receive(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.oken_acq_receive(uuid,text,jsonb) to service_role;

create function public.oken_acq_reconcile(p_user uuid,p_workspace text) returns integer language plpgsql set search_path='' as $$
declare snapshot jsonb; affected integer;
begin
 if not exists(select 1 from public.oken_acq_events where user_id=p_user and workspace=p_workspace and channel='WhatsApp' and event_kind='ad_referral') then return 0;end if;
 select datos::jsonb into snapshot from public.espacios where user_id=p_user and clave=p_workspace and pg_input_is_valid(datos,'jsonb');
 if snapshot is null or jsonb_typeof(snapshot->'clientes')<>'array' or jsonb_typeof(snapshot->'ventas')<>'array' then return 0;end if;
 with clients as materialized (
  select c->>'id' as client_id,public.oken_acq_phone(trim(c->>'telefono')) as phone
  from jsonb_array_elements(snapshot->'clientes') c
 ), unique_clients as (
  select min(client_id) client_id,phone from clients where phone is not null and client_id is not null group by phone having count(*)=1
 ), sales as materialized (
  select v->>'id' sale_id,v->>'clienteId' client_id,
    case when (v->>'creadoEn') ~ '^\d{4}-\d{2}-\d{2}T' and pg_input_is_valid(v->>'creadoEn','timestamp with time zone') then (v->>'creadoEn')::timestamptz end order_at,
    left(v->>'fecha',10) order_day, nullif(v->>'anuncioId','') local_ad, nullif(v->>'campanaId','') local_campaign,
    v->'adquisicion' acquisition, nullif(v->>'acqPhone','') order_phone
  from jsonb_array_elements(snapshot->'ventas') v
  where v->>'id' is not null and v->>'clienteId' is not null
  and coalesce(v->'adquisicion'->>'tipo','')<>'sin_atribuir'
 ), local_ads as (
  select a->>'id' local_id,a->>'metaId' meta_id from jsonb_array_elements(case when jsonb_typeof(snapshot->'anuncios')='array' then snapshot->'anuncios' else '[]'::jsonb end) a
 ), local_campaigns as (
  select c->>'id' local_id,c->>'metaId' meta_id from jsonb_array_elements(case when jsonb_typeof(snapshot->'campanas')='array' then snapshot->'campanas' else '[]'::jsonb end) c
 ), candidates as (
  select s.*,e.event_id,e.ad_id,e.asset_id,e.contact_ref,e.occurred_at,
    rank() over(partition by s.sale_id order by e.occurred_at desc) as recency
  from sales s join unique_clients c using(client_id)
  join public.oken_acq_events e on e.user_id=p_user and e.workspace=p_workspace and e.channel='WhatsApp' and e.event_kind='ad_referral' and e.contact_ref=c.phone
  where s.order_at is not null and s.order_day=to_char(s.order_at at time zone 'America/Santo_Domingo','YYYY-MM-DD')
   and (s.order_phone is null or s.order_phone=c.phone)
   and e.occurred_at between s.order_at-interval '7 days' and s.order_at
   and not exists(select 1 from public.oken_acq_sale_links l where l.user_id=p_user and l.workspace=p_workspace and l.sale_id=s.sale_id)
 ), best as (
  select distinct on (c.sale_id) c.* from candidates c where c.recency=1
  and not exists(select 1 from candidates x where x.sale_id=c.sale_id and x.recency=1 and x.ad_id<>c.ad_id)
  order by c.sale_id,c.event_id
 )
 insert into public.oken_acq_sale_links(user_id,workspace,sale_id,client_id,event_id,meta_ad_id,meta_campaign_id,order_at,referred_at,first_contact_at)
 select p_user,p_workspace,b.sale_id,b.client_id,b.event_id,a.meta_id,a.campaign_id,b.order_at,b.occurred_at,
   coalesce((select min(e.occurred_at) from public.oken_acq_events e where e.user_id=p_user and e.workspace=p_workspace and e.channel='WhatsApp' and e.asset_id=b.asset_id and e.contact_ref=b.contact_ref and e.occurred_at<=b.occurred_at),b.occurred_at)
 from best b join public.oken_meta_ads a on a.user_id=p_user and a.workspace=p_workspace and a.meta_id=b.ad_id
 where length(b.sale_id) between 1 and 128 and length(b.client_id) between 1 and 128
 and (b.local_ad is null or b.local_ad='META-A-'||a.meta_id or exists(select 1 from local_ads l where l.local_id=b.local_ad and l.meta_id=a.meta_id))
 and (b.local_campaign is null or b.local_campaign='META-C-'||a.campaign_id or exists(select 1 from local_campaigns l where l.local_id=b.local_campaign and l.meta_id=a.campaign_id))
 and (coalesce(b.acquisition->>'tipo','')<>'verificada' or b.acquisition->>'eventoId'=b.event_id)
 on conflict(user_id,workspace,sale_id) do nothing;
 get diagnostics affected=row_count;return affected;
end $$;
revoke execute on function public.oken_acq_reconcile(uuid,text) from public,anon,authenticated;
grant execute on function public.oken_acq_reconcile(uuid,text) to service_role;
