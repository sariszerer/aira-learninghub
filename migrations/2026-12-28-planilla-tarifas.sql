-- 2026-12-28 — Tarifas por persona y evaluacion de Integracion Sensorial y TO.
--
-- Psicologia y fonoaudiologia cobran el 50%; psicologia, ademas, $80 la sesion.
-- Solo Celilia, Idaira y Karelis tienen la evaluacion de Integracion Sensorial
-- y TO ($250).
-- Cifras de Sarita. Lo propio va en la fila de cada persona, que solo lee ella
-- y administracion: nadie ve el porcentaje de otra.
--
-- Karelis no tiene cuenta todavia: al crearla entra al 35% y hay que ponerle
-- los $250 en Planilla > Ajustes.
--
-- Orden de despliegue: base primero, cliente despues.
-- Rollback: 2026-12-28-planilla-tarifas.rollback.sql

begin;

alter table public.planilla_personas add column if not exists tarifas jsonb;

alter table public.planilla_cobros drop constraint if exists planilla_cobros_tipo_cobro_check;
alter table public.planilla_cobros add constraint planilla_cobros_tipo_cobro_check
  check (tipo_cobro in ('paquete', 'individual', 'evaluacion', 'evaluacion_is'));

insert into public.planilla_personas (user_id, en_planilla, porcentaje, tarifas)
values
  ('u-celilia',  true, null, '{"evaluacion_is": 250}'),
  ('u-idaira',   true, null, '{"evaluacion_is": 250}'),  -- direccion clinica: sin fila no entraria
  ('u-neyma',    true, 50,   '{"paquete": 80, "individual": 80}'),
  ('u-laura',    true, 50,   '{"paquete": 80, "individual": 80}'),
  ('u-milagros', true, 50,   null)
on conflict (user_id) do update
  set en_planilla = excluded.en_planilla, porcentaje = excluded.porcentaje, tarifas = excluded.tarifas;

commit;
