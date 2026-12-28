-- Chạy sau khi đặt smed_push_url và smed_push_secret trong Supabase Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('smed-push', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='smed_push_url'),
    headers := jsonb_build_object('Authorization','Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='smed_push_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 55000
  );
$job$);
