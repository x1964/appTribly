-- 0055 — Schedule the server-side Check-in reminder dispatcher when pg_cron exists.
-- The migration remains safe on projects where the extension is not enabled: the
-- dispatcher is still available as a trusted function and the setup report names
-- the one external setting that remains.

do $$
declare
  v_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid into v_job_id from cron.job where jobname = 'tribly-check-in-reminders' limit 1;
    if v_job_id is not null then
      perform cron.unschedule(v_job_id);
    end if;
    perform cron.schedule(
      'tribly-check-in-reminders',
      '*/5 * * * *',
      'select public.dispatch_check_in_reminders();'
    );
  end if;
end
$$;
