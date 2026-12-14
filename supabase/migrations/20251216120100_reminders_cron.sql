-- AC13: run the process-reminders Edge Function every 5 minutes.
--
-- Do NOT apply to prod. Prerequisites (set by ITE per environment, never committed):
--   * Edge Function `process-reminders` deployed, with the CRON_SECRET function secret set.
--   * Vault secrets `project_url` (https://<ref>.supabase.co) and `reminders_cron_secret`
--     (same value as CRON_SECRET) created in the target project.
--   * pg_cron and pg_net available (Database > Extensions).
-- The job reads both values from Vault at run time, so no secret appears in this file.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('process-reminders')
where exists (select 1 from cron.job where jobname = 'process-reminders');

select cron.schedule(
  'process-reminders',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/process-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $job$
);
