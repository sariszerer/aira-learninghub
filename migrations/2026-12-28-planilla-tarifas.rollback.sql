begin;

delete from public.planilla_personas where user_id in ('u-celilia', 'u-idaira', 'u-neyma', 'u-laura', 'u-milagros');
alter table public.planilla_personas drop column if exists tarifas;

update public.planilla_cobros set tipo_cobro = null where tipo_cobro in ('evaluacion', 'evaluacion_is');
alter table public.planilla_cobros drop constraint if exists planilla_cobros_tipo_cobro_check;
alter table public.planilla_cobros add constraint planilla_cobros_tipo_cobro_check
  check (tipo_cobro in ('paquete', 'individual'));

commit;
