-- Verified WhatsApp references and opt-in purchase reporting. No accounting data is changed.
create table public.oken_acq_clicks(
 user_id uuid not null,workspace text not null,event_id text not null,waba_id text not null check(waba_id ~ '^[0-9]{1,32}$'),
 click_id text not null check(length(click_id) between 1 and 2048 and click_id !~ '[[:space:][:cntrl:]]'),ambiguous boolean not null default false,
 primary key(user_id,workspace,event_id),
 foreign key(user_id,workspace,event_id) references public.oken_acq_events(user_id,workspace,event_id) on delete cascade
);
create table public.oken_acq_capi_config(
 user_id uuid not null,workspace text not null,whatsapp_id text not null check(whatsapp_id ~ '^[0-9]{1,32}$'),
 waba_id text not null check(waba_id ~ '^[0-9]{1,32}$'),dataset_id text not null check(dataset_id ~ '^[0-9]{1,32}$'),
 secret_id uuid not null,enabled boolean not null default true,activated_at timestamptz not null default now(),
 primary key(user_id,workspace),foreign key(user_id,workspace) references public.oken_acq_connections(user_id,workspace) on delete cascade
);
create table public.oken_acq_capi_outbox(
 user_id uuid not null,workspace text not null,sale_id text not null,event_id uuid not null default gen_random_uuid(),
 referral_id text not null, confirmed_at timestamptz not null,value numeric(16,2) not null check(value>0),
 status text not null default 'pending' check(status in ('pending','sending','sent','failed')),
 attempts integer not null default 0,next_attempt timestamptz not null default now(),lease_id uuid,lease_until timestamptz,last_error text,sent_at timestamptz,
 primary key(user_id,workspace,sale_id),unique(event_id),
 foreign key(user_id,workspace) references public.oken_acq_capi_config(user_id,workspace) on delete cascade
);
alter table public.oken_acq_clicks enable row level security;
alter table public.oken_acq_capi_config enable row level security;
alter table public.oken_acq_capi_outbox enable row level security;
revoke all on public.oken_acq_clicks,public.oken_acq_capi_config,public.oken_acq_capi_outbox from public,anon,authenticated;
grant all on public.oken_acq_clicks,public.oken_acq_capi_config,public.oken_acq_capi_outbox to service_role;
create index oken_acq_capi_due on public.oken_acq_capi_outbox(user_id,workspace,status,next_attempt);

create or replace function public.oken_acq_receive(p_user uuid,p_workspace text,p_rows jsonb) returns integer language plpgsql set search_path='' as $$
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
 insert into public.oken_acq_clicks(user_id,workspace,event_id,waba_id,click_id,ambiguous)
 select p_user,p_workspace,x.event_id,x.waba_id,x.click_id,coalesce(x.ambiguous,false)
 from jsonb_to_recordset(p_rows) x(event_id text,waba_id text,click_id text,ambiguous boolean,channel text,event_kind text)
 join public.oken_acq_events e on e.user_id=p_user and e.workspace=p_workspace and e.event_id=x.event_id and e.channel='WhatsApp' and e.event_kind='ad_referral'
 where x.channel='WhatsApp' and x.event_kind='ad_referral' and x.waba_id ~ '^[0-9]{1,32}$' and length(x.click_id) between 1 and 2048 and x.click_id !~ '[[:space:][:cntrl:]]'
 on conflict(user_id,workspace,event_id) do update set ambiguous=oken_acq_clicks.ambiguous or excluded.ambiguous or oken_acq_clicks.click_id<>excluded.click_id or oken_acq_clicks.waba_id<>excluded.waba_id;
 return affected;
end $$;

create function public.oken_acq_capi_save(p_user uuid,p_workspace text,p_whatsapp text,p_waba text,p_dataset text,p_token text) returns void language plpgsql set search_path='' as $$
declare c public.oken_acq_capi_config%rowtype; sid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_workspace||':capi',0));
 if not exists(select 1 from public.oken_acq_connections where user_id=p_user and workspace=p_workspace and whatsapp_id=p_whatsapp and verified_at is not null) then raise exception 'verify whatsapp';end if;
 if length(p_token) not between 20 and 4096 then raise exception 'invalid token';end if;
 select * into c from public.oken_acq_capi_config where user_id=p_user and workspace=p_workspace for update;
 if found then
  if c.waba_id<>p_waba or c.dataset_id<>p_dataset or c.whatsapp_id<>p_whatsapp then raise exception 'existing dataset differs'; end if;
  perform vault.update_secret(c.secret_id,p_token);
  update public.oken_acq_capi_config set enabled=true,activated_at=case when enabled then activated_at else now() end where user_id=p_user and workspace=p_workspace;
 else
  sid:=vault.create_secret(p_token,null,'Oken WhatsApp conversion access token');
  insert into public.oken_acq_capi_config(user_id,workspace,whatsapp_id,waba_id,dataset_id,secret_id) values(p_user,p_workspace,p_whatsapp,p_waba,p_dataset,sid);
 end if;
end $$;

create function public.oken_acq_capi_status(p_user uuid,p_workspace text) returns jsonb language sql set search_path='' as $$
 select jsonb_build_object('enabled',c.enabled,'waba_id',c.waba_id,'dataset_id',c.dataset_id,'activated_at',c.activated_at,
 'sent',(select count(*) from public.oken_acq_capi_outbox o where o.user_id=p_user and o.workspace=p_workspace and o.status='sent'),
 'pending',(select count(*) from public.oken_acq_capi_outbox o where o.user_id=p_user and o.workspace=p_workspace and o.status in ('pending','sending')),
 'failed',(select count(*) from public.oken_acq_capi_outbox o where o.user_id=p_user and o.workspace=p_workspace and o.status='failed'),
 'last_error',(select last_error from public.oken_acq_capi_outbox o where o.user_id=p_user and o.workspace=p_workspace and o.status='failed' order by o.next_attempt desc limit 1))
 from public.oken_acq_capi_config c where c.user_id=p_user and c.workspace=p_workspace
$$;
create function public.oken_acq_capi_credentials(p_user uuid,p_workspace text) returns jsonb language sql set search_path='' as $$
 select jsonb_build_object('token',v.decrypted_secret,'waba_id',c.waba_id,'dataset_id',c.dataset_id)
 from public.oken_acq_capi_config c join vault.decrypted_secrets v on c.secret_id=v.id
 join public.oken_acq_connections a using(user_id,workspace)
 where c.user_id=p_user and c.workspace=p_workspace and c.enabled and a.verified_at is not null and a.whatsapp_id=c.whatsapp_id
$$;
create function public.oken_acq_capi_pause(p_user uuid,p_workspace text) returns void language sql set search_path='' as $$
 update public.oken_acq_capi_config set enabled=false where user_id=p_user and workspace=p_workspace
$$;

-- Snapshot is read only. A conversion is generated exclusively for durable, exact ad referrals,
-- current confirmed sales, an observed click, and the configured WABA. Ledger IDs remain stable across retries.
create function public.oken_acq_capi_claim(p_user uuid,p_workspace text) returns jsonb language plpgsql set search_path='' as $$
declare cfg public.oken_acq_capi_config%rowtype; snapshot jsonb; result jsonb; eligible jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_workspace||':capi',0));
 select c.* into cfg from public.oken_acq_capi_config c join public.oken_acq_connections a using(user_id,workspace)
 where c.user_id=p_user and c.workspace=p_workspace and c.enabled and a.verified_at is not null and a.whatsapp_id=c.whatsapp_id;
 if not found then return '[]'::jsonb;end if;
 select datos::jsonb into snapshot from public.espacios where user_id=p_user and clave=p_workspace and pg_input_is_valid(datos,'jsonb');
 if snapshot is null or jsonb_typeof(snapshot->'ventas') is distinct from 'array' then return '[]'::jsonb;end if;
 with sales as (
 select v->>'id' sale_id,v->>'clienteId' client_id,
 case when v->>'creadoEn' ~ '^\d{4}-\d{2}-\d{2}T' and pg_input_is_valid(v->>'creadoEn','timestamp with time zone') then (v->>'creadoEn')::timestamptz end order_at,
 case when v->>'is_agendada'='true' then case when v->>'estado_entrega'='Entregada' and v->>'fecha_entregada_real' ~ '^\d{4}-\d{2}-\d{2}T' and pg_input_is_valid(v->>'fecha_entregada_real','timestamp with time zone') then (v->>'fecha_entregada_real')::timestamptz end
 when coalesce(v->>'estado_entrega','')<>'Cancelada' and v->>'creadoEn' ~ '^\d{4}-\d{2}-\d{2}T' and pg_input_is_valid(v->>'creadoEn','timestamp with time zone') then (v->>'creadoEn')::timestamptz end confirmed_at,
 case when v->>'total' ~ '^[0-9]{1,10}(\.[0-9]{1,8})?$' then round((v->>'total')::numeric,2) end value,
 v->'adquisicion' acquisition, nullif(v->>'anuncioId','') local_ad,nullif(v->>'campanaId','') local_campaign
 from jsonb_array_elements(snapshot->'ventas') v where length(v->>'id') between 1 and 128
 and coalesce(v->'adquisicion'->>'tipo','')<>'sin_atribuir'
 ), exact as (
 select s.sale_id,l.event_id referral_id,s.confirmed_at,s.value
 from sales s join public.oken_acq_sale_links l on l.user_id=p_user and l.workspace=p_workspace and l.sale_id=s.sale_id and l.client_id=s.client_id and l.order_at=s.order_at
 join public.oken_acq_clicks k on k.user_id=p_user and k.workspace=p_workspace and k.event_id=l.event_id and not k.ambiguous and k.waba_id=cfg.waba_id
 join public.oken_acq_events e on e.user_id=p_user and e.workspace=p_workspace and e.event_id=l.event_id and e.asset_id=cfg.whatsapp_id
 where s.confirmed_at>=greatest(cfg.activated_at,now()-interval '6 days 23 hours') and s.confirmed_at<=now() and s.confirmed_at>=s.order_at and s.value>0
 and (s.local_ad is null or s.local_ad='META-A-'||l.meta_ad_id or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(snapshot->'anuncios')='array' then snapshot->'anuncios' else '[]'::jsonb end) a where a->>'id'=s.local_ad and a->>'metaId'=l.meta_ad_id))
 and (s.local_campaign is null or s.local_campaign='META-C-'||l.meta_campaign_id or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(snapshot->'campanas')='array' then snapshot->'campanas' else '[]'::jsonb end) c where c->>'id'=s.local_campaign and c->>'metaId'=l.meta_campaign_id))
 and (coalesce(s.acquisition->>'tipo','')<>'verificada' or s.acquisition->>'eventoId'=l.event_id)
 and not exists(select 1 from public.oken_acq_events e2 where e2.user_id=e.user_id and e2.workspace=e.workspace and e2.channel=e.channel and e2.asset_id=e.asset_id and e2.contact_ref=e.contact_ref and e2.event_kind='ad_referral' and e2.occurred_at>e.occurred_at and e2.occurred_at<=s.order_at)
 )
 select coalesce(jsonb_agg(to_jsonb(exact)),'[]'::jsonb) into eligible from exact;
 insert into public.oken_acq_capi_outbox(user_id,workspace,sale_id,referral_id,confirmed_at,value)
 select p_user,p_workspace,x.sale_id,x.referral_id,x.confirmed_at,x.value from jsonb_to_recordset(eligible) x(sale_id text,referral_id text,confirmed_at timestamptz,value numeric)
 on conflict(user_id,workspace,sale_id) do nothing;
 update public.oken_acq_capi_outbox o set status='failed',last_error='Venta modificada, cancelada, vencida o límite de reintentos alcanzado',lease_id=null,lease_until=null
 where o.user_id=p_user and o.workspace=p_workspace and o.status in ('pending','sending') and (o.lease_until is null or o.lease_until<now())
 and (o.attempts>=5 or not exists(select 1 from jsonb_to_recordset(eligible) x(sale_id text,referral_id text,confirmed_at timestamptz,value numeric) where x.sale_id=o.sale_id and x.referral_id=o.referral_id and x.confirmed_at=o.confirmed_at and x.value=o.value));
 -- Only retry while the sale is still confirmed and the original value/reference remains valid.
 with picked as (
 select o.sale_id from public.oken_acq_capi_outbox o join jsonb_to_recordset(eligible) x(sale_id text,referral_id text,confirmed_at timestamptz,value numeric)
 on x.sale_id=o.sale_id and x.referral_id=o.referral_id and x.confirmed_at=o.confirmed_at and x.value=o.value
 where o.user_id=p_user and o.workspace=p_workspace and o.attempts<5 and o.status in ('pending','sending') and o.next_attempt<=now()
 and (o.lease_until is null or o.lease_until<now()) order by o.confirmed_at limit 5
 ), claimed as (
 update public.oken_acq_capi_outbox o set status='sending',attempts=o.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes',next_attempt=now()+interval '10 minutes'
 from picked p where o.user_id=p_user and o.workspace=p_workspace and o.sale_id=p.sale_id
 returning o.sale_id,o.referral_id,o.event_id,o.lease_id,o.confirmed_at,o.value,o.attempts
 )
 select coalesce(jsonb_agg(jsonb_build_object('sale_id',c.sale_id,'event_id',c.event_id,'lease_id',c.lease_id,'event_time',extract(epoch from c.confirmed_at)::bigint,'value',c.value,'click_id',k.click_id,'attempts',c.attempts)),'[]'::jsonb)
 into result from claimed c join public.oken_acq_clicks k on k.user_id=p_user and k.workspace=p_workspace and k.event_id=c.referral_id and not k.ambiguous;
 return result;
end $$;
create function public.oken_acq_capi_finish(p_user uuid,p_workspace text,p_sale text,p_lease uuid,p_ok boolean,p_retry boolean,p_error text) returns void language sql set search_path='' as $$
 update public.oken_acq_capi_outbox set status=case when p_ok then 'sent' when p_retry and attempts<5 then 'pending' else 'failed' end,
 sent_at=case when p_ok then now() else null end,last_error=case when p_ok then null else left(p_error,160) end,lease_id=null,lease_until=null
 where user_id=p_user and workspace=p_workspace and sale_id=p_sale and lease_id=p_lease and status='sending'
$$;
revoke execute on function public.oken_acq_receive(uuid,text,jsonb),public.oken_acq_capi_save(uuid,text,text,text,text,text),public.oken_acq_capi_status(uuid,text),public.oken_acq_capi_credentials(uuid,text),public.oken_acq_capi_pause(uuid,text),public.oken_acq_capi_claim(uuid,text),public.oken_acq_capi_finish(uuid,text,text,uuid,boolean,boolean,text) from public,anon,authenticated;
grant execute on function public.oken_acq_receive(uuid,text,jsonb),public.oken_acq_capi_save(uuid,text,text,text,text,text),public.oken_acq_capi_status(uuid,text),public.oken_acq_capi_credentials(uuid,text),public.oken_acq_capi_pause(uuid,text),public.oken_acq_capi_claim(uuid,text),public.oken_acq_capi_finish(uuid,text,text,uuid,boolean,boolean,text) to service_role;
