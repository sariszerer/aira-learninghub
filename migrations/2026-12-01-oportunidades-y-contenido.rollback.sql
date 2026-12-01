drop policy if exists agente_config_editar_estilo on public.agente_config;
delete from public.agente_config where clave in ('contenido_estilo', 'oportunidades_ultima');
delete from public.role_permissions where permission_key in ('opportunity:manage', 'content:manage');
delete from public.permissions where key in ('opportunity:manage', 'content:manage');
drop table if exists public.contenidos;
drop table if exists public.oportunidades;
