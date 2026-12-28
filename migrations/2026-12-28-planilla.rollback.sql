-- Deshace 2026-12-28-planilla.sql. BORRA el historial de planillas cerradas:
-- exportalo antes.
begin;
drop function if exists public.cerrar_planilla(date, date, jsonb);
drop table if exists public.planilla_lineas;
drop table if exists public.planillas;
drop table if exists public.planilla_cobros;
drop table if exists public.planilla_ninos;
drop table if exists public.planilla_personas;
drop table if exists public.planilla_config;
delete from public.role_permissions where permission_key = 'planilla:manage';
delete from public.permissions where key = 'planilla:manage';
commit;
