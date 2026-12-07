# src/agentes/

Pantallas de los agentes. La IA propone y el equipo decide. Los datos se leen directo de la base con RLS (`src/lib/agentes.js`). El trabajo del agente corre en su Edge Function (`src/lib/funciones.js` → `invocar`).

- `CumplimientoPanel.jsx` — `/cumplimiento`. Enciende o apaga el agente, revisa sin enviar (plan y títulos no identificados), envía ahora y muestra el historial con las respuestas.
- `ActividadPanel.jsx` — `/actividad`. Quién ha llenado los expedientes en 7, 14 o 30 días: tabla por especialista y por expediente, y «Copiar resumen». Es un conteo sin IA; el cálculo vive en `src/lib/actividad.js`. Mismo permiso que Cumplimiento (`reminders:manage`).
- `PreguntaPanel.jsx` — `/pregunta`. Chat de dirección («Pregunta a AIRA»): la conversación vive solo en la pantalla y se manda entera a la función `preguntar`, de solo lectura. Mismo permiso que Cumplimiento.
- `SugerenciasPanel.jsx` — `/sugerencias`. Sugerencias pendientes de todos los pacientes que la persona ve, agrupadas por paciente.
- `TarjetaSugerencia.jsx` — una sugerencia. "Incluir en el plan" la convierte en objetivo con `addObjective`; "Descartar" o "Recuperar" cambian su estado.
- `OportunidadesPanel.jsx` — `/oportunidades`. Propuestas → seguimiento con notas fechadas → cerradas.
- `ContenidoPanel.jsx` — `/contenido`. Tema, enlace o texto pegado → análisis y adaptación en la voz de AIRA. Guía de estilo editable.
- `piezas.jsx` — `Aviso`, `Etiqueta`, `TextoLargo`.

Relacionados: `src/patient/tabs/SugerenciasTab.jsx` (pestaña del paciente) y `src/whatsapp/ConexionWhatsApp.jsx` (`/whatsapp`, QR del número del centro).
