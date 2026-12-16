-- Emails the week's issue to subscribers four hours after it is generated. Copies the generation job's
-- address and key, which differ per server; does nothing where that job doesn't exist.
select cron.schedule(
  'email-weekly-newsletter', '0 13 * * 1',
  replace(command, '/functions/v1/generate-newsletter', '/functions/v1/email-newsletter'))
from cron.job where jobname = 'generate-weekly-newsletter';
