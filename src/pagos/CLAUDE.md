# pagos/
> L2 | Padre: la raiz del repositorio (no hay CLAUDE.md de raiz)

Registro al dia y planilla quincenal. El pago depende de que la sesion este registrada: eso es lo que motiva el registro.
Las reglas del dinero viven solo en `../lib/planilla.js`; los permisos, en `migrations/2026-12-28-planilla.sql`.

## Miembros
MiQuincena.jsx: ruta /quincena, lo que puede ganar quien esta dentro, pendientes (agenda + incompletas) y expedientes incompletos
RegistroRapido.jsx: registrar o completar una sesion desde un pendiente, con las partes que exige la planilla
AvisoQuincena.jsx: tarjeta del inicio de especialista que lleva a /quincena
PlanillaPanel.jsx: ruta /planilla (`planilla:manage`), totales por terapeuta, CSV, cerrar y reabrir quincenas
DetalleTerapeuta.jsx: confirmar cobros, excluir conceptos y cambiar paquete/individual
AjustesPlanilla.jsx: tarifas, porcentaje, inicio, quien cobra por sesion, ninos individuales
datos.js: une stores, agenda y calculo; reutiliza `sesionesPendientes` de la funcion de cumplimiento

[PROTOCOL]: Actualizar este encabezado al cambiar, luego revisar CLAUDE.md
