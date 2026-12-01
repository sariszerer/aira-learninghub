delete from public.role_permissions where permission_key = 'suggestion:generate';
delete from public.permissions where key = 'suggestion:generate';
drop table if exists public.sugerencias_clinicas;
