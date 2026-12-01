select cron.unschedule(jobname) from cron.job
 where jobname in ('aira-recordatorios', 'aira-oportunidades');
delete from vault.secrets where name = 'aira_cron_token';
-- pg_cron y pg_net se dejan instalados: otras tareas podrian usarlos.
