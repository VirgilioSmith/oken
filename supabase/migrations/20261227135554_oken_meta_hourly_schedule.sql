
select cron.schedule('oken-meta-hourly','0 * * * *',$job$
  select net.http_post(
    url:='https://sxzpfkhqmovtebvbeldi.supabase.co/functions/v1/oken-meta-marketing',
    headers:=jsonb_build_object('Content-Type','application/json','x-oken-cron-key',(select decrypted_secret from vault.decrypted_secrets where name='oken_meta_hourly_secret')),
    body:='{}'::jsonb,timeout_milliseconds:=15000)
  where exists(select 1 from public.oken_meta_config where enabled)
$job$);
