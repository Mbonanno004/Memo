-- Parts that need a real Supabase project. The tests skip files numbered 0100 and up.
--
-- Before this runs usefully, add two secrets in the dashboard under Vault:
--   project_url   the project's address, such as https://abc.supabase.co
--   cron_secret   the same random text as the function's CRON_SECRET

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Tells a person's other devices that something changed.
alter publication supabase_realtime add table public.owner_revs;

select cron.schedule('send-reminders', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  -- Nothing due means nothing to call, which keeps well inside the free plan.
  where exists (select 1 from public.reminders where status = 'pending' and fire_at <= now())
$$);

select cron.schedule('tidy-up', '17 4 * * *', $$
  delete from cron.job_run_details where end_time < now() - interval '7 days';
  delete from public.applied_ops where at < now() - interval '30 days';
  delete from public.task_history where at < now() - interval '30 days';
  delete from public.reminders where status <> 'pending' and fire_at < now() - interval '30 days';
$$);
