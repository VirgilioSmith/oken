
create table public.oken_acq_dimensions (
 user_id uuid not null, workspace text not null, day date not null, ad_id text not null, dimension text not null check(dimension in ('placement','demographic','country','region','device')),
 bucket text not null check(length(bucket) between 1 and 300), label text not null check(length(label)<=300),
 spend numeric not null check(spend>=0), messages bigint check(messages>=0),
 primary key(user_id,workspace,dimension,day,ad_id,bucket),
 foreign key(user_id,workspace) references public.oken_meta_config(user_id,workspace) on delete cascade
);
create table public.oken_acq_coverage (
 user_id uuid not null, workspace text not null, dimension text not null check(dimension in ('placement','demographic','country','region','device')), day date not null, synced_at timestamptz not null default now(),
 primary key(user_id,workspace,dimension,day),
 foreign key(user_id,workspace) references public.oken_meta_config(user_id,workspace) on delete cascade
);
create table public.oken_acq_status (
 user_id uuid not null, workspace text not null, dimension text not null check(dimension in ('placement','demographic','country','region','device')), status text not null check(status in ('ok','error')), last_attempt timestamptz not null default now(), detail text,
 primary key(user_id,workspace,dimension),
 foreign key(user_id,workspace) references public.oken_meta_config(user_id,workspace) on delete cascade
);
create table public.oken_acq_connections (
 user_id uuid not null, workspace text not null, connection_id uuid not null unique default gen_random_uuid(), secret_id uuid not null,
 whatsapp_id text check(whatsapp_id ~ '^[0-9]{1,32}$'), page_id text check(page_id ~ '^[0-9]{1,32}$'), instagram_id text check(instagram_id ~ '^[0-9]{1,32}$'), created_at timestamptz not null default now(), last_received timestamptz, verified_at timestamptz,
 primary key(user_id,workspace),
 foreign key(user_id,workspace) references public.oken_meta_config(user_id,workspace) on delete cascade,
 check(whatsapp_id is not null or page_id is not null or instagram_id is not null)
);
create table public.oken_acq_events (
 user_id uuid not null,workspace text not null,event_id text not null, channel text not null check(channel in ('WhatsApp','Messenger','Instagram')),asset_id text not null,contact_ref text not null check(length(contact_ref) between 1 and 64), occurred_at timestamptz not null,
 ad_id text check(ad_id ~ '^[0-9]{1,32}$'), event_kind text not null check(event_kind in ('first_contact','ad_referral')), received_at timestamptz not null default now(),
 primary key(user_id,workspace,event_id),
 foreign key(user_id,workspace) references public.oken_meta_config(user_id,workspace) on delete cascade,
 check((event_kind='ad_referral')=(ad_id is not null))
);
create index oken_acq_events_contact on public.oken_acq_events(user_id,workspace,channel,contact_ref,occurred_at desc);
alter table public.oken_acq_dimensions enable row level security;
alter table public.oken_acq_coverage enable row level security;
alter table public.oken_acq_status enable row level security;
alter table public.oken_acq_connections enable row level security;
alter table public.oken_acq_events enable row level security;
revoke all on public.oken_acq_dimensions,public.oken_acq_coverage,public.oken_acq_status,public.oken_acq_connections,public.oken_acq_events from anon, authenticated, public;
grant select on public.oken_acq_dimensions,public.oken_acq_coverage,public.oken_acq_status,public.oken_acq_events to authenticated;
grant all on public.oken_acq_dimensions,public.oken_acq_coverage,public.oken_acq_status,public.oken_acq_connections,public.oken_acq_events to service_role;
create policy acq_dimensions_read on public.oken_acq_dimensions for select to authenticated using ((select auth.uid())=user_id);
create policy acq_coverage_read on public.oken_acq_coverage for select to authenticated using ((select auth.uid())=user_id);
create policy acq_status_read on public.oken_acq_status for select to authenticated using ((select auth.uid())=user_id);
create policy acq_events_read on public.oken_acq_events for select to authenticated using ((select auth.uid())=user_id);
create function public.oken_acq_apply(p_user uuid,p_workspace text,p_lease uuid,p_dimension text,p_from date,p_to date,p_rows jsonb) returns void language plpgsql set search_path='' as $$
begin
 if p_dimension not in ('placement','demographic','country','region','device') or p_to<p_from or p_to-p_from>31 or not exists(select 1 from public.oken_meta_config where user_id=p_user and workspace=p_workspace and lease_id=p_lease and lease_until>now()) then raise exception 'invalid acquisition sync'; end if;
 if exists(select 1 from jsonb_to_recordset(p_rows) x(day date,ad_id text,bucket text,label text,spend numeric,messages bigint) where x.day not between p_from and p_to or x.ad_id !~ '^[0-9]{1,32}$') then raise exception 'invalid dimension rows';end if;
 delete from public.oken_acq_dimensions where user_id=p_user and workspace=p_workspace and dimension=p_dimension and day between p_from and p_to;
 insert into public.oken_acq_dimensions(user_id,workspace,dimension,day,ad_id,bucket,label,spend,messages)
 select p_user,p_workspace,p_dimension,x.day,x.ad_id,x.bucket,x.label,x.spend,x.messages from jsonb_to_recordset(p_rows) x(day date,ad_id text,bucket text,label text,spend numeric,messages bigint);
 insert into public.oken_acq_coverage(user_id,workspace,dimension,day) select p_user,p_workspace,p_dimension,d::date from generate_series(p_from::timestamp,p_to::timestamp,interval '1 day') d on conflict(user_id,workspace,dimension,day) do update set synced_at=now();
end $$;
create function public.oken_acq_configure(p_user uuid,p_workspace text,p_whatsapp text,p_page text,p_instagram text,p_secret text,p_verify text) returns uuid language plpgsql set search_path='' as $$
declare c public.oken_acq_connections%rowtype; sid uuid; cid uuid;
begin
 if not exists(select 1 from public.oken_meta_config where user_id=p_user and workspace=p_workspace) then raise exception 'workspace not found'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text||':'||p_workspace||':acq',0));
 select * into c from public.oken_acq_connections where user_id=p_user and workspace=p_workspace for update;
 if found then
   if p_secret is not null then perform vault.update_secret(c.secret_id,jsonb_build_object('secret',p_secret,'verify',p_verify)::text); end if;
   update public.oken_acq_connections set whatsapp_id=p_whatsapp,page_id=p_page,instagram_id=p_instagram,verified_at=case when p_secret is not null then null else verified_at end where user_id=p_user and workspace=p_workspace;
   return c.connection_id;
 end if;
 if p_secret is null or length(p_secret)<16 then raise exception 'secret required'; end if;
 sid:=vault.create_secret(jsonb_build_object('secret',p_secret,'verify',p_verify)::text,null,'Oken Meta messaging webhook');
 insert into public.oken_acq_connections(user_id,workspace,secret_id,whatsapp_id,page_id,instagram_id) values(p_user,p_workspace,sid,p_whatsapp,p_page,p_instagram) returning connection_id into cid;
 return cid;
end $$;
create function public.oken_acq_secret(p_id uuid) returns jsonb language sql set search_path='' as $$
select v.decrypted_secret::jsonb from vault.decrypted_secrets v join public.oken_acq_connections c on c.secret_id=v.id where c.connection_id=p_id
$$;
revoke execute on function public.oken_acq_apply(uuid,text,uuid,text,date,date,jsonb),public.oken_acq_configure(uuid,text,text,text,text,text,text),public.oken_acq_secret(uuid) from public,anon,authenticated;
grant execute on function public.oken_acq_apply(uuid,text,uuid,text,date,date,jsonb),public.oken_acq_configure(uuid,text,text,text,text,text,text),public.oken_acq_secret(uuid) to service_role;
