select cron.unschedule('aira-recordatorios') where exists (select 1 from cron.job where jobname = 'aira-recordatorios');
delete from public.role_permissions where permission_key = 'reminders:manage';
delete from public.permissions where key = 'reminders:manage';
drop table if exists public.agente_config;
drop table if exists public.recordatorios;
alter table public.users drop column if exists alias_agenda;
