-- Pasadas automaticas de los agentes, con pg_cron + pg_net.
--
--   aira-recordatorios   todos los dias 00:00 UTC (7 PM en Panama)
--   aira-oportunidades   los lunes 13:00 UTC (8 AM en Panama)
--
-- Las funciones aceptan la llamada por la cabecera x-aira-cron. Su valor vive
-- en la boveda (vault.secrets, nombre 'aira_cron_token') y en el secreto
-- AIRA_CRON_TOKEN de las funciones; aqui solo se lee de la boveda, para que el
-- token no quede escrito en cron.job ni en el repositorio. Se carga aparte:
--   select vault.create_secret('<token>', 'aira_cron_token');
--
-- El agente de cumplimiento respeta su interruptor (agente_config): con el
-- agente apagado, la pasada nocturna responde "apagado" y no envia nada.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobname) from cron.job
 where jobname in ('aira-recordatorios', 'aira-oportunidades');

select cron.schedule('aira-recordatorios', '0 0 * * *', $$
  select net.http_post(
    url := 'https://wxsxtevvxepgjfxphdxt.supabase.co/functions/v1/recordatorios',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-aira-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'aira_cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$$);

select cron.schedule('aira-oportunidades', '0 13 * * 1', $$
  select net.http_post(
    url := 'https://wxsxtevvxepgjfxphdxt.supabase.co/functions/v1/oportunidades',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-aira-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'aira_cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
$$);
