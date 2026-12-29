-- Contactos de WhatsApp con nombre de usuario: Meta puede enviar el mensaje sin teléfono.
-- Aditiva: no borra ni reescribe eventos salvo completar el teléfono de un contacto ya identificado por Meta.
alter table public.oken_acq_events
 add column if not exists contact_user_id text check(contact_user_id is null or contact_user_id ~ '^[A-Z]{2}\.[A-Za-z0-9.]{1,128}$'),
 add column if not exists contact_username text check(contact_username is null or length(contact_username) between 1 and 64);
-- El identificador de Meta puede medir hasta 131 caracteres.
alter table public.oken_acq_events drop constraint if exists oken_acq_events_contact_ref_check;
alter table public.oken_acq_events add constraint oken_acq_events_contact_ref_check check(length(contact_ref) between 1 and 140);
create index if not exists oken_acq_events_contact_user on public.oken_acq_events(user_id,workspace,contact_user_id) where contact_user_id is not null;

create or replace function public.oken_acq_receive(p_user uuid,p_workspace text,p_rows jsonb) returns integer language plpgsql set search_path='' as $$
declare affected integer;
begin
 if not exists(select 1 from public.oken_acq_connections where user_id=p_user and workspace=p_workspace) then raise exception 'invalid acquisition connection'; end if;
 insert into public.oken_acq_events(user_id,workspace,event_id,channel,asset_id,contact_ref,occurred_at,ad_id,event_kind,contact_user_id,contact_username)
 select p_user,p_workspace,x.event_id,x.channel,x.asset_id,x.contact_ref,x.occurred_at,x.ad_id,x.event_kind,x.contact_user_id,x.contact_username
 from jsonb_to_recordset(p_rows) x(event_id text,channel text,asset_id text,contact_ref text,occurred_at timestamptz,ad_id text,event_kind text,contact_user_id text,contact_username text)
 on conflict(user_id,workspace,event_id) do update set occurred_at=least(oken_acq_events.occurred_at,excluded.occurred_at),
  contact_user_id=coalesce(excluded.contact_user_id,oken_acq_events.contact_user_id),contact_username=coalesce(excluded.contact_username,oken_acq_events.contact_username)
 where oken_acq_events.event_kind='first_contact' and excluded.event_kind='first_contact'
 and oken_acq_events.channel=excluded.channel and oken_acq_events.asset_id=excluded.asset_id
 and (excluded.occurred_at<oken_acq_events.occurred_at or (excluded.contact_user_id is not null and oken_acq_events.contact_user_id is distinct from excluded.contact_user_id) or (excluded.contact_username is not null and oken_acq_events.contact_username is distinct from excluded.contact_username));
 get diagnostics affected=row_count;
 -- El mismo ID de Meta con y sin teléfono es la misma persona: se completa el teléfono solo si es único.
 update public.oken_acq_events e set contact_ref=k.phone
 from (select channel,asset_id,contact_user_id,min(contact_ref) phone from public.oken_acq_events
  where user_id=p_user and workspace=p_workspace and channel='WhatsApp' and contact_ref ~ '^[0-9]{8,16}$'
  and contact_user_id in (select x.contact_user_id from jsonb_to_recordset(p_rows) x(contact_user_id text))
  group by 1,2,3 having count(distinct contact_ref)=1) k
 where e.user_id=p_user and e.workspace=p_workspace and e.channel=k.channel and e.asset_id=k.asset_id and e.contact_user_id=k.contact_user_id and e.contact_ref=e.contact_user_id;
 insert into public.oken_acq_clicks(user_id,workspace,event_id,waba_id,click_id,ambiguous)
 select p_user,p_workspace,x.event_id,x.waba_id,x.click_id,coalesce(x.ambiguous,false)
 from jsonb_to_recordset(p_rows) x(event_id text,waba_id text,click_id text,ambiguous boolean,channel text,event_kind text)
 join public.oken_acq_events e on e.user_id=p_user and e.workspace=p_workspace and e.event_id=x.event_id and e.channel='WhatsApp' and e.event_kind='ad_referral'
 where x.channel='WhatsApp' and x.event_kind='ad_referral' and x.waba_id ~ '^[0-9]{1,32}$' and length(x.click_id) between 1 and 2048 and x.click_id !~ '[[:space:][:cntrl:]]'
 on conflict(user_id,workspace,event_id) do update set ambiguous=oken_acq_clicks.ambiguous or excluded.ambiguous or oken_acq_clicks.click_id<>excluded.click_id or oken_acq_clicks.waba_id<>excluded.waba_id;
 return affected;
end $$;
revoke execute on function public.oken_acq_receive(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.oken_acq_receive(uuid,text,jsonb) to service_role;
-- Reversión sin perder datos: volver a crear oken_acq_receive como en 20261228025011 y desplegar la función Edge anterior; las columnas pueden quedarse.
