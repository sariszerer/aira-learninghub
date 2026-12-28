// Catálogo cerrado de permisos. El código solo puede verificar capacidades que
// conoce por nombre, así que esta lista vive aquí y no en la base: la Fase 2 la
// siembra en la tabla `permissions`, pero esta sigue siendo la fuente.
export const PERMISSIONS = [
  { key: 'patient:view',            grupo: 'Pacientes',          descripcion: 'Ver fichas de pacientes' },
  { key: 'patient:create',          grupo: 'Pacientes',          descripcion: 'Dar de alta pacientes' },
  { key: 'patient:edit',            grupo: 'Pacientes',          descripcion: 'Editar datos del paciente' },
  // Aparte de patient:edit a proposito. La lista de especialistas asignados no
  // es un dato del paciente: es el control de acceso a su expediente. Quien la
  // edita decide quien entra, y eso es de direccion.
  { key: 'patient:assign',          grupo: 'Pacientes',          descripcion: 'Asignar especialistas a un paciente' },
  { key: 'patient:close',           grupo: 'Pacientes',          descripcion: 'Cerrar proceso clínico' },
  // Distinto de patient:close: cerrar conserva la historia, borrar la elimina
  // junto con sesiones, objetivos, documentos y reportes. Es para el expediente
  // creado por error, no para el paciente que termina su tratamiento.
  { key: 'patient:delete',          grupo: 'Pacientes',          descripcion: 'Borrar pacientes y todo su expediente' },
  { key: 'patient:renew_package',   grupo: 'Pacientes',          descripcion: 'Renovar paquete de sesiones' },

  { key: 'session:view',            grupo: 'Sesiones',           descripcion: 'Ver sesiones' },
  { key: 'session:create',          grupo: 'Sesiones',           descripcion: 'Registrar sesiones' },
  { key: 'session:edit:own',        grupo: 'Sesiones',           descripcion: 'Editar sus propias sesiones' },
  { key: 'session:edit:any',        grupo: 'Sesiones',           descripcion: 'Editar sesiones de cualquiera' },

  { key: 'objective:view',          grupo: 'Objetivos',          descripcion: 'Ver objetivos' },
  { key: 'objective:create',        grupo: 'Objetivos',          descripcion: 'Crear objetivos' },
  { key: 'objective:edit:own',      grupo: 'Objetivos',          descripcion: 'Editar y borrar sus objetivos' },
  { key: 'objective:edit:any',      grupo: 'Objetivos',          descripcion: 'Editar y borrar objetivos de cualquiera' },

  { key: 'document:view',           grupo: 'Documentos',         descripcion: 'Ver documentos' },
  { key: 'document:create',         grupo: 'Documentos',         descripcion: 'Subir documentos' },
  { key: 'document:edit:own',       grupo: 'Documentos',         descripcion: 'Editar sus propios documentos' },
  { key: 'document:edit:any',       grupo: 'Documentos',         descripcion: 'Editar documentos de cualquiera' },

  { key: 'anamnesis:view',          grupo: 'Clínico',            descripcion: 'Ver anamnesis' },
  { key: 'anamnesis:edit',          grupo: 'Clínico',            descripcion: 'Editar anamnesis' },
  { key: 'workplan:view',           grupo: 'Clínico',            descripcion: 'Ver plan de trabajo' },
  { key: 'workplan:create',         grupo: 'Clínico',            descripcion: 'Crear plan de trabajo' },
  // Genera texto con IA a partir del expediente (sin nombres): cuesta dinero y
  // manda texto clinico a un tercero, por eso no va implicito en objective:*.
  { key: 'suggestion:generate',     grupo: 'Clínico',            descripcion: 'Pedir sugerencias clínicas a la IA' },

  { key: 'report:view',             grupo: 'Reportes',           descripcion: 'Ver reportes' },
  { key: 'report:evolution:generate', grupo: 'Reportes',         descripcion: 'Generar reporte de evolución' },
  { key: 'report:history:generate', grupo: 'Reportes',           descripcion: 'Generar historial clínico completo' },
  { key: 'report:parent:generate',  grupo: 'Reportes',           descripcion: 'Generar reporte para padres' },

  { key: 'meeting:view',            grupo: 'Interdisciplinario', descripcion: 'Ver reuniones' },
  { key: 'meeting:create',          grupo: 'Interdisciplinario', descripcion: 'Registrar reuniones' },
  // Una minuta sale del centro: va al colegio y al especialista externo. Un
  // nombre mal escrito o un acuerdo que falta no es un detalle interno, y
  // hasta ahora no habia forma de corregirlo.
  { key: 'meeting:edit:own',        grupo: 'Interdisciplinario', descripcion: 'Editar sus propias minutas' },
  { key: 'meeting:edit:any',        grupo: 'Interdisciplinario', descripcion: 'Editar minutas de cualquiera' },
  { key: 'guidelines:view',         grupo: 'Interdisciplinario', descripcion: 'Ver pautas interdisciplinarias' },
  // La agenda del centro lleva los titulos de las citas de TODOS los pacientes,
  // asi que no la ve quien tiene alcance de un solo nino.
  { key: 'calendar:view',           grupo: 'Interdisciplinario', descripcion: 'Ver la agenda del centro' },

  { key: 'gabinete:view',           grupo: 'Gabinete',           descripcion: 'Acceder al panel de gabinete' },
  { key: 'gabinete:session:create', grupo: 'Gabinete',           descripcion: 'Registrar sesiones de gabinete' },
  { key: 'school:create',           grupo: 'Gabinete',           descripcion: 'Dar de alta colegios' },
  // Aparte de gabinete:session:create a propósito: el registro de supervisión
  // evalúa a la tutora, y quien es evaluada no edita su evaluación. Verla sí.
  { key: 'gabinete:supervision:write', grupo: 'Gabinete',        descripcion: 'Escribir el registro de supervisión' },

  { key: 'tutorreport:view',        grupo: 'Tutores',            descripcion: 'Ver reportes de tutor' },
  { key: 'tutorreport:create',      grupo: 'Tutores',            descripcion: 'Crear reportes de tutor' },

  { key: 'user:manage',             grupo: 'Administración',     descripcion: 'Gestionar usuarios' },
  { key: 'role:manage',             grupo: 'Administración',     descripcion: 'Crear y modificar roles' },
  { key: 'whatsapp:manage',         grupo: 'Administración',     descripcion: 'Conectar el WhatsApp del centro' },
  { key: 'reminders:manage',        grupo: 'Administración',     descripcion: 'Ver y configurar el agente de cumplimiento' },
  { key: 'opportunity:manage',      grupo: 'Administración',     descripcion: 'Ver y decidir oportunidades de relaciones públicas' },
  { key: 'content:manage',          grupo: 'Administración',     descripcion: 'Usar el agente de contenido educativo' },
  // Solo administracion: la planilla dice cuanto gana cada persona.
  { key: 'planilla:manage',         grupo: 'Administración',     descripcion: 'Ver y cerrar la planilla de pagos' },
]

// Qué campo identifica al dueño, por tipo de recurso. El tipo se deduce del
// prefijo del permiso: 'session:edit' -> 'session'.
const OWNER_FIELD = {
  session: 'specialistId',
  document: 'authorId',
  objective: 'specialistId',
  meeting: 'createdBy',
}

function isOwner(user, action, resource) {
  if (!resource) return false
  const field = OWNER_FIELD[action.split(':')[0]]
  return field ? resource[field] === user.id : false
}

// Punto de entrada único de autorización en el cliente.
// Resuelve tanto permisos simples ('gabinete:view') como pares own/any
// ('session:edit' -> session:edit:any | session:edit:own + propiedad).
export function can(user, action, resource) {
  if (!user?.permissions) return false
  const p = user.permissions
  if (p.has(action)) return true
  if (p.has(`${action}:any`)) return true
  if (p.has(`${action}:own`) && isOwner(user, action, resource)) return true
  return false
}

// El alcance es independiente de los permisos: responde "qué pacientes", no
// "qué acciones". Un scope desconocido no ve nada — falla cerrado, igual que can().
export function visibleChildren(user, children) {
  if (!user || !Array.isArray(children)) return []
  switch (user.scope) {
    case 'todos':     return children
    case 'asignados': return children.filter(c => c.assignedSpecialists?.includes(user.id))
    case 'un_nino':   return user.assignedChildId != null
      ? children.filter(c => c.id === user.assignedChildId)
      : []
    default:          return []
  }
}

export function canSeeChild(user, child) {
  if (!child) return false
  return visibleChildren(user, [child]).length === 1
}

const TODAS_LAS_LECTURAS = [
  'patient:view', 'session:view', 'objective:view', 'document:view',
  'anamnesis:view', 'workplan:view', 'report:view', 'meeting:view',
]

// Los 4 roles actuales, derivados uno a uno de los checks de App.jsx.
// La Fase 2 los siembra como filas con es_sistema = true; hasta entonces esta
// es la única fuente. Cambiar algo aquí cambia permisos en producción.
//
// patient:renew_package se asigna a admin, dirección clínica y especialista
// porque el cableado (onRenewPackage) existe, pero hoy no tiene punto de uso
// en la interfaz: no hay botón en App.jsx que lo invoque y el estado
// confirmRenew está muerto. Nadie ejerce esta capacidad todavía.
export const ROLES = {
  admin: {
    nombre: 'Administración', etiqueta: 'Admin', color: 'amberDeep',
    scope: 'todos', home: 'admin', esClinico: false,
    permisos: [
      ...TODAS_LAS_LECTURAS,
      'patient:create', 'patient:edit', 'patient:close', 'patient:renew_package',
      'patient:delete', 'patient:assign',
      // Admin SI registra sesiones. La exclusion venia de App.jsx:3850 y era un
      // supuesto equivocado sobre esta clinica: la directora ha impartido 19
      // sesiones de Funciones Ejecutivas. Sin este permiso no podia registrar
      // su propio trabajo.
      'session:create', 'session:edit:any',
      'objective:create', 'objective:edit:any',
      'document:create', 'document:edit:any',
      'anamnesis:edit', 'workplan:create',
      'report:evolution:generate', 'report:history:generate', 'report:parent:generate',
      'meeting:create', 'meeting:edit:any', 'guidelines:view', 'calendar:view',
      'gabinete:view', 'gabinete:session:create', 'school:create',
      'gabinete:supervision:write',
      // sin tutorreport:create — el único punto de creación es TutorAiraHome,
      // que solo se monta para shadow
      'user:manage', 'role:manage',
      'suggestion:generate', 'whatsapp:manage', 'reminders:manage',
      'opportunity:manage', 'content:manage', 'planilla:manage',
    ],
  },

  clinical_director: {
    nombre: 'Dirección clínica', etiqueta: 'Dir. Clínica', color: 'brandBright',
    scope: 'todos', home: 'clinico', esClinico: true,
    permisos: [
      ...TODAS_LAS_LECTURAS,
      // tutorreport:view: hoy solo ClinicalDirectorHome muestra reportes de tutor
      'tutorreport:view',
      'patient:edit', 'patient:close', 'patient:renew_package', 'patient:delete',
      'patient:assign',
      'session:create', 'session:edit:any',
      'objective:create', 'objective:edit:any',
      'document:create', 'document:edit:any',
      'anamnesis:edit', 'workplan:create',
      'report:evolution:generate', 'report:history:generate', 'report:parent:generate',
      'meeting:create', 'meeting:edit:any', 'guidelines:view', 'calendar:view',
      'gabinete:view', 'gabinete:session:create', 'school:create',
      'gabinete:supervision:write',
      'suggestion:generate', 'reminders:manage', 'content:manage',
      // sin tutorreport:create — el único punto de creación es TutorAiraHome,
      // que solo se monta para shadow
    ],
  },

  specialist: {
    nombre: 'Especialista', etiqueta: 'Especialista', color: 'inkFaint',
    scope: 'asignados', home: 'especialista', esClinico: true,
    permisos: [
      ...TODAS_LAS_LECTURAS,
      // Edita el expediente del nino que atiende, pero NO quien mas lo ve: eso
      // es patient:assign y se queda en direccion.
      'patient:edit', 'patient:close', 'patient:renew_package',
      'session:create', 'session:edit:own',
      'objective:create', 'objective:edit:own',
      'document:create', 'document:edit:own',
      'anamnesis:edit', 'workplan:create',
      // sin report:history:generate — el documento lo restringe a
      // "Administrador y Direccion Clinica unicamente"
      'report:evolution:generate', 'report:parent:generate',
      'meeting:create', 'meeting:edit:own', 'calendar:view',
      'suggestion:generate',
    ],
  },

  shadow: {
    nombre: 'Tutor AIRA', etiqueta: 'Tutor AIRA', color: 'inkFaint',
    scope: 'un_nino', home: 'tutor', esClinico: false,
    // Cambio de comportamiento aprobado: cierra el hueco de shadow, que hoy
    // podría ejercer 8 capacidades de escritura solo por ausencia de check en
    // App.jsx, no por diseño: cerrar procesos (patient:close), renovar
    // paquetes (patient:renew_package), generar reportes (report:evolution:generate,
    // report:parent:generate), subir o editar sus documentos (document:create,
    // document:edit:own — DocumentsSection:2661), crear plan de trabajo
    // (workplan:create — bypass del canAdd en PlanTrabajoTab:3763) y registrar
    // reuniones (meeting:create — InterdisciplinaryTab:3654). shadow queda
    // solo con las 8 lecturas de TODAS_LAS_LECTURAS más sus reportes de tutor.
    permisos: [
      ...TODAS_LAS_LECTURAS,
      'tutorreport:view', 'tutorreport:create',
      // Entra al gabinete SOLO A LEER, y RLS lo estrecha a su estudiante a
      // traves de tutors.user_id. Lo necesita para el registro de supervision,
      // que es la devolucion que direccion le hace sobre su trabajo: no lo
      // escribe — para eso esta gabinete:supervision:write — pero tiene que
      // poder leerlo. Sin el vinculo en tutors.user_id no ve nada.
      'gabinete:view',
    ],
  },
}

// Convierte la fila de public.users en el objeto que consume can()/visibleChildren().
//
// `filaRol` es la fila de public.roles con sus permisos, tal como la devuelve
// getAppUser. Cuando llega, MANDA ELLA: es la fuente que la fase 4 permitira
// editar desde la aplicacion.
//
// La matriz ROLES de abajo queda como respaldo para el caso en que un usuario
// aun no tenga role_id — durante la transicion las dos conviven, y sin ese
// respaldo un usuario sin migrar se quedaria sin ver nada.
//
// Un rol que no esta en ninguna de las dos produce un usuario sin permisos ni
// alcance: falla cerrado.
export function buildUser(dbUser, filaRol) {
  if (filaRol) {
    const permisos = (filaRol.role_permissions || []).map((rp) => rp.permission_key)
    return {
      ...dbUser,
      permissions: new Set(permisos),
      scope: filaRol.scope,
      home: filaRol.home,
      esClinico: !!filaRol.es_clinico,
      etiqueta: filaRol.etiqueta,
      color: filaRol.color,
    }
  }

  const rol = ROLES[dbUser?.role]
  return {
    ...dbUser,
    permissions: new Set(rol ? rol.permisos : []),
    scope: rol ? rol.scope : null,
    home: rol ? rol.home : null,
    esClinico: rol ? rol.esClinico : false,
    etiqueta: rol ? rol.etiqueta : null,
    color: rol ? rol.color : null,
  }
}

// ¿Esta persona atiende pacientes? Es decir: ¿tiene sentido ofrecerla para
// asignar a un expediente, y contarle carga en los paneles?
//
// No es lo mismo que "su rol es clinico". El rol admin es Administracion y
// es_clinico: false a proposito — pero la directora SI atiende: tiene
// especialidad (Pautas de Crianza) y 19 sesiones impartidas. Con el filtro
// es_clinico a secas nunca aparecia en la lista de asignacion, asi que no se
// podia asignar a si misma los expedientes que ella misma lleva, y su carga
// era invisible en el panel.
//
// La regla vive aqui, en una sola funcion, y no como `u.role === 'admin'`
// repetido en cada pantalla. Un admin sin especialidad (la cuenta de prueba)
// no atiende a nadie y se queda fuera.
export function atiendePacientes(u) {
  if (!u) return false
  if (ROLES[u.role]?.esClinico) return true
  return u.role === 'admin' && !!(u.specialty || '').trim()
}
