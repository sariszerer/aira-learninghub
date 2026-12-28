# supabase/functions/

Edge Functions de AIRA (Deno). Se despliegan con la CLI de Supabase, que empaqueta `_shared/`.

## Funciones
- `calendario/` — agenda del centro para el navegador (`calendar:view`). Lee Google con la cuenta de servicio.
- `crear-especialista/`, `cambiar-correo/`, `enviar-invitacion/` — altas y accesos del equipo (service_role).
- `whatsapp/` — webhook de WhatsApp QR, sin verify_jwt, autenticado por la cabecera `x-aira-token`. Solo guarda mensajes del equipo; lo de las familias se descarta.
- `whatsapp-conexion/` — QR, código de vinculación, estado, desconexión y prueba (`whatsapp:manage`).
- `recordatorios/` — agente de cumplimiento: agenda contra sesiones registradas, avisos en 3 niveles. Lo llaman pg_cron (`x-aira-cron`) o el panel (`reminders:manage`).
- `sugerencias/` — sugerencias clínicas de IA por paciente (`suggestion:generate` + `can_see_child`). Seudonimiza antes de enviar.
- `oportunidades/` — búsqueda web de oportunidades de RR. PP. en segundo plano (`opportunity:manage` o cron).
- `blog-publicar/` — avisa al Deploy Hook de Vercel para reconstruir el sitio público tras publicar un artículo (`content:manage`). Sin el secreto `SITIO_DEPLOY_HOOK` responde `configurado:false`.
- `preguntar/` — chat de dirección (`reminders:manage`): Claude contesta con dos herramientas de solo lectura (actividad por especialista y ficha de un expediente) leídas con la sesión de quien pregunta. Los niños viajan como claves [N01] y vuelven con nombre. Reutiliza el cálculo de `src/lib/actividad.js`.
- `contenido/` — análisis y adaptación de Good Inside y Conscious Discipline en la voz de AIRA (`content:manage`), en segundo plano.

## _shared/
- `http.ts` — CORS, `json`, `servir`, `exigirPermiso` (sesión + `has_perm`), `clienteServicio`, `esCron`, `enSegundoPlano`.
- `whatsappQr.ts` — cliente del servidor de WhatsApp QR de AIRA (ionos2). Usa el token de la instancia, no la llave maestra.
- `telefono.ts` — normaliza números y remitentes de WhatsApp (puro, probado).
- `cumplimiento.ts` — lee títulos «Niño - Terapeuta», detecta sesiones sin registrar, niveles y mensajes (puro, probado). Lo importa también el navegador (`src/pagos/datos.js`): sin APIs de Deno.
- `seudonimo.ts` — quita nombres de un texto antes de mandarlo a la IA, y `crearClaves` cambia nombres de niños por claves [N01] y de vuelta (puro, probado).
- `google.ts` — token de la cuenta de servicio y lectura del calendario.
- `claude.ts` — Claude Haiku 5.5 (sin `fallbacks`: Haiku no los tiene); `pedirResultado` entrega por herramienta con esquema estricto y búsqueda web básica opcional; `conversar` es el chat con herramientas propias.
- `canales.ts` — correo (Resend) y llamada (Twilio). Se activan solos al poner sus secretos.

## Secretos
`WHATSAPP_QR_TOKEN`, `WHATSAPP_QR_WEBHOOK_TOKEN`, `AIRA_CRON_TOKEN`, `ANTHROPIC_API_KEY`, `GOOGLE_SERVICE_ACCOUNT_JSON`. Para el blog: `SITIO_DEPLOY_HOOK`. Opcionales: `RESEND_API_KEY` + `CORREO_REMITENTE`, `TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN` + `TWILIO_NUMERO`.

Las pruebas de `_shared/*.test.ts` corren con vitest junto al resto (`npm test`).
