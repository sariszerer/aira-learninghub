# pagos/
> L2 | Padre: la raiz del repositorio (no hay CLAUDE.md de raiz)

Registro al dia y planilla quincenal. El pago depende de que la sesion este registrada: eso es lo que motiva el registro.
Las reglas del dinero viven solo en `../lib/planilla.js`; los permisos, en `migrations/2026-12-28-planilla.sql`.
La tarifa de una persona es la general con lo propio de `planilla_personas` encima (`reglaDe`); Un tipo sin precio no le aplica a la persona. Quien tiene precio de IS y TO marca el tipo al subir la evaluacion (`fields.tipoEvaluacion`).

## Miembros
MiQuincena.jsx: ruta /quincena, lo que puede ganar quien esta dentro, pendientes (agenda + incompletas) y expedientes incompletos
MisTarifas.jsx: en la tarjeta principal de /quincena, el porcentaje y los precios que le aplican a quien mira; nunca los de otra persona
RegistroRapido.jsx: registrar o completar una sesion desde un pendiente, con las partes que exige la planilla
AvisoQuincena.jsx: tarjeta del inicio de especialista que lleva a /quincena
PlanillaPanel.jsx: ruta /planilla (`planilla:manage`), totales por terapeuta, CSV, cerrar y reabrir quincenas
DetalleTerapeuta.jsx: confirmar cobros, excluir conceptos y cambiar el tipo de cobro (paquete/individual, evaluacion/IS y TO)
AjustesPlanilla.jsx: tarifas y porcentaje (generales y por persona), inicio, quien cobra por sesion, ninos individuales
datos.js: une stores, agenda y calculo; reutiliza `sesionesPendientes` de la funcion de cumplimiento

[PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
