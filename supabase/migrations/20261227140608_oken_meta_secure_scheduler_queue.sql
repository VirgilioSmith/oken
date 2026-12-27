revoke all on schema net from public,anon,authenticated;
revoke all on all tables in schema net from public,anon,authenticated;
revoke all on all sequences in schema net from public,anon,authenticated;
revoke all on all functions in schema net from public,anon,authenticated;
do $$ declare sid uuid; begin select id into sid from vault.secrets where name='oken_meta_hourly_secret'; perform vault.update_secret(sid,encode(extensions.gen_random_bytes(32),'hex')); end $$;