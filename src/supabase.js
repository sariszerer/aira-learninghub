import { createClient } from '@supabase/supabase-js'
import { buildUser } from './permissions.js'
import { fecha } from './lib/fechas.js'
import { tiposDe } from './lib/minuta.js'
import { almacenDeArchivos } from './lib/almacen.js'
import { datosDelPdf } from './lib/adjuntos.js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://wxsxtevvxepgjfxphdxt.supabase.co'
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind4c3h0ZXZ2eGVwZ2pmeHBoZHh0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY4MzQ5NDcsImV4cCI6MjEwMjQxMDk0N30.AlyZM8R9wMCYBaTvYV6QfDSJC5Y5l2m46OZ43P2Im0Y'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
const almacen = almacenDeArchivos(supabase)

export const auth = {
  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },
  async signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  },
  async getSession() {
    const { data } = await supabase.auth.getSession()
    return data.session
  },
  onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange(callback)
  },
}

export async function getAppUser(authUserId) {
  // Trae el rol y sus permisos en la misma consulta. Si la fila no tiene
  // role_id todavia, buildUser cae a la matriz del codigo: durante la
  // transicion las dos fuentes conviven y la de codigo es el respaldo.
  const { data, error } = await supabase
    .from('users')
    .select('*, roles(*, role_permissions(permission_key))')
    .eq('auth_id', authUserId)
    .single()
  if (error) return null
  // buildUser adjunta permisos y alcance desde la matriz en código. En la Fase 2
  // esto pasa a leerse de las tablas roles/role_permissions.
  return buildUser(dbUserToApp(data), data.roles)
}

export function dbUserToApp(u) {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role,
    specialty: u.specialty, title: u.title, avatarBg: u.avatar_bg,
    school: u.school, assignedChildId: u.assigned_child_id, authId: u.auth_id,
    licenseNo: u.license_no, firma: u.firma || null,
    telefono: u.telefono || "",
    whatsappOptIn: u.whatsapp_opt_in === true,
    whatsappOptInAt: u.whatsapp_opt_in_at || null,
    debeCambiarClave: u.debe_cambiar_clave === true,
    activo: u.activo !== false,
    // Como aparece en los titulos del calendario ("Mavi"): sin esto la agenda
    // no se reconoce como suya y no se le puede decir que le falta registrar.
    aliasAgenda: u.alias_agenda || [],
  }
}
export function dbRoleToApp(r) {
  return {
    id: r.id, nombre: r.nombre, scope: r.scope, home: r.home,
    esClinico: !!r.es_clinico, etiqueta: r.etiqueta, color: r.color,
    esSistema: !!r.es_sistema,
    permisos: (r.role_permissions || []).map((rp) => rp.permission_key),
  }
}
export function dbChildToApp(c) {
  return {
    id: c.id, name: c.name, lastName: c.last_name, birthDate: c.birth_date,
    admissionDate: c.admission_date, specialties: c.specialties || [],
    tipo: c.tipo || 'nino', acudienteDe: c.acudiente_de || null,
    assignedSpecialists: c.assigned_specialists || [], avatarBg: c.avatar_bg,
    // La columna existe desde siempre y nunca se mapeaba: la app trataba a los
    // 44 pacientes como si no tuvieran estado.
    status: c.status,
    nextSession: c.next_session, nextSessionTime: c.next_session_time,
    recordNo: c.record_no, school: c.school, referralReason: c.referral_reason,
    dischargeDate: c.discharge_date, dischargeReason: c.discharge_reason,
    parentContact: c.parent_contact || {}, packageStart: c.package_start,
    packageNum: c.package_num || 1,
    age: c.birth_date ? Math.floor((new Date() - new Date(c.birth_date)) / (365.25*86400000)) : null,
  }
}
export function dbEvolutionReportToApp(r) {
  return { id: r.id, childId: r.child_id, specialty: r.specialty,
    specialistId: r.specialist_id, fromDate: r.from_date, toDate: r.to_date,
    generatedDate: r.generated_date, generatedBy: r.generated_by,
    content: r.content || {}, createdAt: r.created_at }
}
// El reporte para la familia. No guarda el texto: guarda que se hizo, de que
// periodo y con cuantas sesiones. De ahi sale la alerta "van N sesiones desde
// el ultimo reporte", que es para lo que el centro lo mira.
export function dbParentReportToApp(r) {
  return { id: r.id, childId: r.child_id, generatedDate: r.generated_date,
    fromDate: r.from_date, toDate: r.to_date, sessionCount: r.session_count,
    createdAt: r.created_at }
}
export function dbTamizajeToApp(t) {
  return { id: t.id, studentId: t.student_id, fecha: t.fecha, instrumento: t.instrumento,
    aplicadoPor: t.aplicado_por, resultado: t.resultado, areasAlerta: t.areas_alerta || [],
    observaciones: t.observaciones, recomendacion: t.recomendacion, detalle: t.detalle || {} }
}
export function dbEstudianteToApp(e) {
  return { id: e.id, schoolId: e.school_id, childId: e.child_id, tutorId: e.tutor_id,
    name: e.name, lastName: e.last_name, grade: e.grade, startDate: e.start_date,
    nivel: e.nivel, ruta: e.ruta || 'sin_evaluar', fechaRuta: e.fecha_ruta,
    activo: e.activo !== false, notas: e.notas }
}
export function dbTutorToApp(t) {
  return { id: t.id, name: t.name, role: t.role, schoolId: t.school_id, school: t.school,
    assignedChildId: t.assigned_child_id, avatarBg: t.avatar_bg,
    startDate: t.start_date, activo: t.activo !== false, userId: t.user_id || null,
    cedula: t.cedula, telefono: t.telefono, email: t.email }
}
export function dbObjectiveToApp(o) {
  return { id: o.id, childId: o.child_id, name: o.name, area: o.area,
    status: o.status, specialistId: o.specialist_id, createdDate: o.created_date,
    gasBaseline: o.gas_baseline, gasTarget: o.gas_target, gasCurrent: o.gas_current,
    methodology: o.methodology }
}
export function dbSessionToApp(s) {
  return { id: s.id, childId: s.child_id, specialistId: s.specialist_id,
    specialty: s.specialty, date: s.date, duration: s.duration,
    objectivesWorked: s.objectives_worked || [], activities: s.activities || [],
    observation: s.observation, nextSteps: s.next_steps, createdAt: s.created_at,
    attendance: s.attendance || 'asistio',
    modalidad: s.modalidad || '', conEspecialista: s.con_especialista || null }
}
// PostgREST devuelve como mucho 1000 filas. Para pagos eso no es un detalle:
// una linea pagada que no llega se volveria a ofrecer como pendiente.
async function leerTodo(tabla, orden) {
  const filas = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from(tabla).select('*').order(orden).range(de, de + 999)
    if (error) throw error
    filas.push(...data)
    if (data.length < 1000) return filas
  }
}
export function dbDocumentToApp(d) {
  return { id: d.id, childId: d.child_id, type: d.type, title: d.title,
    date: d.date, authorId: d.author_id, notes: d.notes, fields: d.fields || {},
    tutorId: d.tutor_id || null,
    schoolId: d.school_id, studentId: d.student_id }
}
// Un documento cuyo archivo se quedo en la base: `archivoAparte` es su id y el
// PDF se pide al abrirlo.
function dbDocumentoConArchivo(d) {
  return { ...dbDocumentToApp(d), fields: { archivoAparte: d.id, pdfName: d.archivo_nombre } }
}
const SIN_EL_ARCHIVO = 'id,child_id,type,title,date,author_id,notes,school_id,student_id,tutor_id,archivo_nombre'
// Un UPDATE que RLS rechaza no da error: devuelve cero filas y ya.
//
// Es la forma mas callada de perder un cambio. El aviso sale, la pantalla
// muestra el dato nuevo — el store ya lo puso — y al recargar vuelve el
// viejo. Con .select('id') la respuesta trae las filas que de verdad se
// tocaron, y si no hay ninguna se convierte en un error que llega al usuario.
//
// Cero filas tambien puede ser que la fila ya no exista. Las dos cosas
// significan lo mismo para quien esta delante: no se guardo.
function exigirQueTocaraAlgo(filas, error, queEra) {
  if (error) throw error
  if (!filas || filas.length === 0) {
    throw new Error(`No se guardó ${queEra}. Puede que no tengas permiso para editarlo o que ya no exista.`)
  }
}

export function dbMeetingToApp(m) {
  return { id: m.id, childId: m.child_id, date: m.date, type: tiposDe(m.type),
    participants: m.participants, summary: m.summary, agreements: m.agreements, createdBy: m.created_by }
}
export function dbSchoolToApp(s) {
  return { id: s.id, name: s.name, contact: s.contact, phone: s.phone, email: s.email,
    contractStart: s.contract_start, contractEnd: s.contract_end,
    assignedSpecialists: s.assigned_specialists || [], specialty: s.specialty,
    students: s.students || [], notes: s.notes, programa: s.programa || 'tutoria' }
}
export function dbGabineteSessionToApp(s) {
  return { id: s.id, schoolId: s.school_id, specialistId: s.specialist_id,
    specialty: s.specialty, date: s.date, participants: s.participants,
    duration: s.duration, area: s.area, notes: s.notes }
}
export function dbTutorReportToApp(r) {
  return { id: r.id, tutorId: r.tutor_id, childId: r.child_id, date: r.date,
    school: r.school, logros: r.logros, dificultades: r.dificultades,
    solicitudes: r.solicitudes, objetivoStatus: r.objetivo_status || {} }
}

export const db = {
  async getUsers() {
    const { data, error } = await supabase.from('users').select('*').order('name')
    if (error) throw error
    return data.map(dbUserToApp)
  },
  async updateUser(id, updates) {
    const m = {}
    if ('name' in updates) m.name = updates.name
    if ('email' in updates) m.email = updates.email
    // El acceso (permisos y qué pacientes se ven) lo decide role_id, no role: RLS
    // lee role_id. Guardar solo `role` cambiaba la etiqueta y dejaba el acceso
    // como estaba — a María Virginia la pusieron Dirección clínica y siguió
    // viendo solo sus asignados. Los tres roles que ofrece la pantalla tienen
    // por id su misma clave.
    if ('role' in updates) { m.role = updates.role; m.role_id = updates.role }
    if ('specialty' in updates) m.specialty = updates.specialty
    if ('title' in updates) m.title = updates.title
    if ('avatarBg' in updates) m.avatar_bg = updates.avatarBg
    if ('school' in updates) m.school = updates.school
    if ('telefono' in updates) m.telefono = updates.telefono
    // La fecha la pone el servidor cuando el si cambia a verdadero, no la
    // pantalla: lo que hace falta probar es CUANDO lo acepto, y una fecha que
    // manda el cliente no prueba nada.
    if ('whatsappOptIn' in updates) {
      m.whatsapp_opt_in = updates.whatsappOptIn
      m.whatsapp_opt_in_at = updates.whatsappOptIn ? new Date().toISOString() : null
    }
    if ('assignedChildId' in updates) m.assigned_child_id = updates.assignedChildId
    if ('activo' in updates) m.activo = updates.activo
    if ('licenseNo' in updates) m.license_no = updates.licenseNo
    if ('firma' in updates) m.firma = updates.firma
    if ('debeCambiarClave' in updates) m.debe_cambiar_clave = updates.debeCambiarClave
    const { data, error } = await supabase.from('users').update(m).eq('id', id).select('id')
    exigirQueTocaraAlgo(data, error, 'el usuario')
  },
  // ── Roles ────────────────────────────────────────────────────────────────
  async getRoles() {
    const { data, error } = await supabase
      .from('roles')
      .select('*, role_permissions(permission_key)')
      .order('es_sistema', { ascending: false })
      .order('nombre')
    if (error) throw error
    return data.map(dbRoleToApp)
  },

  async insertRole(rol) {
    const { error } = await supabase.from('roles').insert({
      id: rol.id, nombre: rol.nombre, scope: rol.scope, home: rol.home,
      es_clinico: rol.esClinico, etiqueta: rol.etiqueta, color: rol.color,
      es_sistema: false,
    })
    if (error) throw error
  },

  async updateRole(id, rol) {
    const { data, error } = await supabase.from('roles').update({
      nombre: rol.nombre, scope: rol.scope, home: rol.home,
      es_clinico: rol.esClinico, etiqueta: rol.etiqueta, color: rol.color,
    }).eq('id', id).select('id')
    exigirQueTocaraAlgo(data, error, 'el rol')
  },

  async deleteRole(id) {
    const { error } = await supabase.from('roles').delete().eq('id', id)
    if (error) throw error
  },

  // Reemplaza el conjunto entero en vez de calcular altas y bajas: son 34
  // claves como maximo y asi no hay forma de que el estado quede a medias si
  // una de las dos operaciones falla.
  async setRolePermissions(roleId, claves) {
    const { error: errBorrar } = await supabase
      .from('role_permissions').delete().eq('role_id', roleId)
    if (errBorrar) throw errBorrar
    if (!claves.length) return
    const { error } = await supabase.from('role_permissions')
      .insert(claves.map((k) => ({ role_id: roleId, permission_key: k })))
    if (error) throw error
  },

  // El alta pasa por una Edge Function porque crear el usuario de auth exige la
  // clave service_role, que no puede estar en el navegador.
  // El correo es la credencial de acceso y vive tambien en auth.users, que solo
  // se toca con service_role. Por eso pasa por una funcion edge y no por un
  // update normal.
  // Reenvia el enlace para establecer contraseña. Va por funcion edge porque
  // mandar el correo en nombre de otra persona exige service_role: desde el
  // navegador solo se puede pedir recuperacion para uno mismo.
  // soloEnlace devuelve el enlace en vez de enviarlo por correo. Es la salida
  // mientras no haya SMTP propio: Supabase limita a dos correos por hora.
  // Tres modos: correo (por defecto), soloEnlace y claveTemporal.
  // last_sign_in_at vive en auth.users, un esquema al que el cliente no llega.
  // La funcion expone solo esa columna y solo a quien gestiona usuarios.
  async getUltimosAccesos() {
    const { data, error } = await supabase.rpc('ultimos_accesos')
    if (error) throw error
    return Object.fromEntries((data || []).map((f) => [f.user_id, f.ultimo_acceso]))
  },
  async enviarInvitacion(id, { soloEnlace = false, claveTemporal = null } = {}) {
    const { data, error } = await supabase.functions.invoke('enviar-invitacion', {
      body: { id, soloEnlace, claveTemporal },
    })
    if (error) {
      let detalle = null
      try { detalle = (await error.context?.json())?.error } catch { /* sin cuerpo */ }
      throw new Error(detalle || error.message)
    }
    return data
  },
  async cambiarCorreo(id, email) {
    const { data, error } = await supabase.functions.invoke('cambiar-correo', { body: { id, email } })
    if (error) {
      let detalle = null
      try { detalle = (await error.context?.json())?.error } catch { /* sin cuerpo */ }
      throw new Error(detalle || error.message)
    }
    return data
  },
  async crearEspecialista(datos) {
    const { data, error } = await supabase.functions.invoke('crear-especialista', { body: datos })
    if (error) {
      // El cuerpo del error trae el mensaje util; el de supabase-js es generico.
      let detalle = null
      try { detalle = (await error.context?.json())?.error } catch { /* sin cuerpo */ }
      throw new Error(detalle || error.message)
    }
    return data
  },
  // Sin filtro por rol: desde la fase 3 el alcance lo aplica RLS del lado del
  // servidor, para cualquier rol y no solo para el que se llama 'specialist'.
  // El filtro que habia aqui solo miraba ese nombre, asi que un rol nuevo con
  // alcance 'asignados' no lo activaba — y era evadible con un curl.
  async getChildren() {
    const { data, error } = await supabase.from('children').select('*').order('name')
    if (error) throw error
    return data.map(dbChildToApp)
  },
  // Borra el paciente y, en cascada desde la base, sus sesiones, objetivos,
  // documentos, reuniones y reportes. Irreversible: la unica proteccion real
  // esta en la confirmacion de la interfaz, que obliga a escribir el nombre.
  async deleteChild(id) {
    await almacen.borrandoCon(async () => {
      const { error } = await supabase.from('children').delete().eq('id', id)
      if (error) throw error
    })
  },
  async updateChild(id, updates) {
    const m = {}
    if ('name' in updates) m.name = updates.name
    if ('lastName' in updates) m.last_name = updates.lastName
    if ('packageStart' in updates) m.package_start = fecha(updates.packageStart)
    if ('packageNum' in updates) m.package_num = updates.packageNum
    if ('nextSession' in updates) m.next_session = fecha(updates.nextSession)
    if ('birthDate' in updates) m.birth_date = fecha(updates.birthDate)
    if ('admissionDate' in updates) m.admission_date = fecha(updates.admissionDate)
    if ('parentContact' in updates) m.parent_contact = updates.parentContact
    // status, specialties y assignedSpecialists faltaban en la lista blanca:
    // la interfaz los podia cambiar y el cambio no llegaba nunca a la base.
    if ('status' in updates) m.status = updates.status
    if ('specialties' in updates) m.specialties = updates.specialties
    if ('assignedSpecialists' in updates) m.assigned_specialists = updates.assignedSpecialists
    if ('avatarBg' in updates) m.avatar_bg = updates.avatarBg
    if ('recordNo' in updates) m.record_no = updates.recordNo
    if ('school' in updates) m.school = updates.school
    if ('referralReason' in updates) m.referral_reason = updates.referralReason
    if ('dischargeDate' in updates) m.discharge_date = fecha(updates.dischargeDate)
    if ('dischargeReason' in updates) m.discharge_reason = updates.dischargeReason
    if ('acudienteDe' in updates) m.acudiente_de = updates.acudienteDe
    const { data, error } = await supabase.from('children').update(m).eq('id', id).select('id')
    exigirQueTocaraAlgo(data, error, 'el paciente')
  },
  async insertChild(c) {
    const { error } = await supabase.from('children').insert({
      id: c.id, name: c.name, last_name: c.lastName, birth_date: fecha(c.birthDate),
      admission_date: fecha(c.admissionDate), specialties: c.specialties,
      tipo: c.tipo || 'nino', acudiente_de: c.acudienteDe ?? null,
      assigned_specialists: c.assignedSpecialists, avatar_bg: c.avatarBg,
      next_session: fecha(c.nextSession), next_session_time: c.nextSessionTime,
      parent_contact: c.parentContact, package_start: fecha(c.packageStart), package_num: c.packageNum || 1,
      record_no: c.recordNo, school: c.school, referral_reason: c.referralReason,
      discharge_date: fecha(c.dischargeDate), discharge_reason: c.dischargeReason,
    })
    if (error) throw error
  },
  // ── Reportes de evolución ────────────────────────────────────────────────
  // Se guarda el contenido entero y no solo el rango: un reporte es la foto de
  // un momento, y recalcularlo meses despues con los objetivos ya cambiados
  // daria un texto distinto al que se firmo.
  async getEvolutionReports() {
    const { data, error } = await supabase
      .from('evolution_reports').select('*').order('generated_date', { ascending: false })
    if (error) throw error
    return data.map(dbEvolutionReportToApp)
  },
  async insertEvolutionReport(r) {
    const { error } = await supabase.from('evolution_reports').insert({
      id: r.id, child_id: r.childId, specialty: r.specialty,
      specialist_id: r.specialistId, from_date: fecha(r.fromDate), to_date: fecha(r.toDate),
      generated_date: fecha(r.generatedDate), generated_by: r.generatedBy,
      content: r.content || {},
    })
    if (error) throw error
  },
  async getParentReports() {
    const { data, error } = await supabase
      .from('parent_reports').select('*').order('generated_date', { ascending: false })
    if (error) throw error
    return data.map(dbParentReportToApp)
  },
  async insertParentReport(r) {
    const { error } = await supabase.from('parent_reports').insert({
      id: r.id, child_id: r.childId, generated_date: fecha(r.generatedDate),
      from_date: fecha(r.fromDate), to_date: fecha(r.toDate),
      session_count: r.sessionCount ?? null,
    })
    if (error) throw error
  },
  async deleteEvolutionReport(id) {
    const { error } = await supabase.from('evolution_reports').delete().eq('id', id)
    if (error) throw error
  },
  async getObjectives() {
    const { data, error } = await supabase.from('objectives').select('*').order('created_at')
    if (error) throw error
    return data.map(dbObjectiveToApp)
  },
  async upsertObjective(o) {
    const { error } = await supabase.from('objectives').upsert({
      id: o.id, child_id: o.childId, name: o.name, area: o.area,
      status: o.status, specialist_id: o.specialistId, created_date: fecha(o.createdDate),
      gas_baseline: o.gasBaseline ?? null, gas_target: o.gasTarget ?? null,
      gas_current: o.gasCurrent ?? null, methodology: o.methodology ?? null,
    })
    if (error) throw error
  },
  async deleteObjective(id) {
    const { error } = await supabase.from('objectives').delete().eq('id', id)
    if (error) throw error
  },
  async getSessions() {
    const { data, error } = await supabase.from('sessions').select('*').order('date', { ascending: false })
    if (error) throw error
    return data.map(dbSessionToApp)
  },
  async insertSession(s) {
    const { error } = await supabase.from('sessions').insert({
      id: s.id, child_id: s.childId, specialist_id: s.specialistId,
      specialty: s.specialty, date: fecha(s.date), duration: s.duration,
      objectives_worked: s.objectivesWorked, activities: s.activities,
      observation: s.observation, next_steps: s.nextSteps,
      attendance: s.attendance || 'asistio',
      // Vacio se guarda como null: '' y null significan lo mismo aqui — la dio
      // una sola persona — y dos formas de decir lo mismo en una columna
      // obligan a comprobar las dos en cada consulta.
      modalidad: s.modalidad?.trim() || null,
      con_especialista: s.conEspecialista || null,
    })
    if (error) throw error
  },
  async updateSession(s) {
    const { data, error } = await supabase.from('sessions').update({
      child_id: s.childId, specialist_id: s.specialistId,
      specialty: s.specialty, date: fecha(s.date), duration: s.duration,
      objectives_worked: s.objectivesWorked, activities: s.activities,
      observation: s.observation, next_steps: s.nextSteps,
      attendance: s.attendance || 'asistio',
      modalidad: s.modalidad?.trim() || null,
      con_especialista: s.conEspecialista || null,
    }).eq('id', s.id).select('id')
    exigirQueTocaraAlgo(data, error, 'la sesión')
  },
  // ── Planilla ──────────────────────────────────────────────────────────────
  // RLS decide cuanto vuelve: la terapeuta recibe lo suyo, administracion todo.
  async getPlanilla() {
    const [config, personas, ninos, cobros, lineas, planillas] = await Promise.all([
      leerTodo('planilla_config', 'id'), leerTodo('planilla_personas', 'user_id'),
      leerTodo('planilla_ninos', 'child_id'), leerTodo('planilla_cobros', 'ref'),
      leerTodo('planilla_lineas', 'ref'), leerTodo('planillas', 'desde'),
    ])
    return {
      config: config[0]?.valor || null,
      personas: personas.map((p) => ({ userId: p.user_id, enPlanilla: p.en_planilla, porcentaje: p.porcentaje, tarifas: p.tarifas })),
      tiposDeNino: ninos.map((n) => ({ childId: n.child_id, tipoCobro: n.tipo_cobro })),
      cobros: cobros.map((c) => ({ ref: c.ref, specialistId: c.specialist_id, cobrada: c.cobrada, excluida: c.excluida, tipoCobro: c.tipo_cobro })),
      lineas: lineas.map((l) => ({ ref: l.ref, planillaId: l.planilla_id, specialistId: l.specialist_id, fecha: l.fecha, concepto: l.concepto, monto: Number(l.monto) })),
      planillas: planillas.map((p) => ({ id: p.id, desde: p.desde, hasta: p.hasta, total: Number(p.total), cerradaEn: p.cerrada_en })),
    }
  },
  async guardarConfigPlanilla(valor) {
    const { error } = await supabase.from('planilla_config').upsert({ id: 'actual', valor, updated_at: new Date().toISOString() })
    if (error) throw error
  },
  async guardarPersonaPlanilla(p) {
    const { error } = await supabase.from('planilla_personas').upsert({ user_id: p.userId, en_planilla: p.enPlanilla, porcentaje: p.porcentaje ?? null, tarifas: p.tarifas ?? null })
    if (error) throw error
  },
  async guardarTipoDeNino(childId, tipoCobro) {
    const { error } = await supabase.from('planilla_ninos').upsert({ child_id: childId, tipo_cobro: tipoCobro })
    if (error) throw error
  },
  async guardarCobros(cobros) {
    const { error } = await supabase.from('planilla_cobros').upsert(cobros.map((c) => ({
      ref: c.ref, specialist_id: c.specialistId, cobrada: !!c.cobrada, excluida: !!c.excluida,
      tipo_cobro: c.tipoCobro || null, updated_at: new Date().toISOString(),
    })))
    if (error) throw error
  },
  async cerrarPlanilla(desde, hasta, lineas) {
    const { error } = await supabase.rpc('cerrar_planilla', { p_desde: desde, p_hasta: hasta, p_lineas: lineas })
    if (error) throw error
  },
  async borrarPlanilla(id) {
    const { data, error } = await supabase.from('planillas').delete().eq('id', id).select('id')
    exigirQueTocaraAlgo(data, error, 'la planilla')
  },

  // Dos consultas para no arrastrar los PDF: en base64 pesan megas y todos
  // juntos tumbaban la carga de la aplicacion.
  async getDocuments() {
    const [enteros, conArchivo] = await Promise.all([
      supabase.from('documents').select('*').is('archivo_nombre', null),
      supabase.from('documents').select(SIN_EL_ARCHIVO).not('archivo_nombre', 'is', null),
    ])
    if (enteros.error || conArchivo.error) throw enteros.error || conArchivo.error
    return [...enteros.data.map(dbDocumentToApp), ...conArchivo.data.map(dbDocumentoConArchivo)]
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  },
  async getArchivoDeDocumento(id) {
    const { data, error } = await supabase.from('documents').select('fields').eq('id', id).single()
    if (error) throw error
    return data.fields || {}
  },
  // El PDF de un documento, este donde este: en Storage (Blob) o, si todavia es
  // de los de antes, dentro de la fila (data URL).
  async getArchivo(campos) {
    const f = campos.archivoAparte ? await this.getArchivoDeDocumento(campos.archivoAparte) : campos
    return f.pdfPath ? almacen.bajar(f.pdfPath) : datosDelPdf(f)
  },
  async insertDocument(d) {
    const { error } = await supabase.from('documents').insert({
      id: d.id, child_id: d.childId ?? null, school_id: d.schoolId ?? null,
      student_id: d.studentId ?? null, tutor_id: d.tutorId ?? null,
      type: d.type, title: d.title,
      date: fecha(d.date), author_id: d.authorId, notes: d.notes, fields: await almacen.guardar(d),
    })
    if (error) throw error
  },
  async updateDocument(d) {
    // Sin el archivo en la mano no se escribe `fields`: lo borraria.
    const campos = d.fields?.archivoAparte ? {} : { fields: await almacen.guardar(d) }
    const { data, error } = await supabase.from('documents').update({
      child_id: d.childId, type: d.type, title: d.title,
      date: fecha(d.date), author_id: d.authorId, notes: d.notes,
      ...campos,
    }).eq('id', d.id).select('id')
    exigirQueTocaraAlgo(data, error, 'el documento')
  },
  async getMeetings() {
    const { data, error } = await supabase.from('meetings').select('*').order('date', { ascending: false })
    if (error) throw error
    return data.map(dbMeetingToApp)
  },
  async insertMeeting(m) {
    const { error } = await supabase.from('meetings').insert({
      id: m.id, child_id: m.childId, date: fecha(m.date), type: tiposDe(m.type),
      participants: m.participants, summary: m.summary,
      agreements: m.agreements, created_by: m.createdBy,
    })
    if (error) throw error
  },
  // No lleva created_by: quien la registro no cambia porque otra persona la
  // corrija, y la politica meetings_update se apoya en ese campo para decidir
  // quien puede tocarla.
  async updateMeeting(m) {
    const { data, error } = await supabase.from('meetings').update({
      child_id: m.childId, date: fecha(m.date), type: tiposDe(m.type),
      participants: m.participants, summary: m.summary, agreements: m.agreements,
    }).eq('id', m.id).select('id')
    exigirQueTocaraAlgo(data, error, 'la minuta')
  },
  async getSchools() {
    const { data, error } = await supabase.from('schools').select('*').order('name')
    if (error) throw error
    return data.map(dbSchoolToApp)
  },
  // ── Gabinete: estudiantes y tutoras ──────────────────────────────────────
  async getEstudiantesGabinete() {
    const { data, error } = await supabase
      .from('gabinete_estudiantes').select('*').order('name')
    if (error) throw error
    return data.map(dbEstudianteToApp)
  },
  async upsertEstudianteGabinete(e) {
    const { error } = await supabase.from('gabinete_estudiantes').upsert({
      id: e.id, school_id: e.schoolId, child_id: e.childId ?? null,
      tutor_id: e.tutorId ?? null, name: e.name, last_name: e.lastName ?? null,
      grade: e.grade ?? null, start_date: fecha(e.startDate),
      nivel: e.nivel ?? null, ruta: e.ruta || 'sin_evaluar',
      fecha_ruta: fecha(e.fechaRuta),
      activo: e.activo !== false, notas: e.notas ?? null,
    })
    if (error) throw error
  },
  async deleteEstudianteGabinete(id) {
    await almacen.borrandoCon(async () => {
      const { error } = await supabase.from('gabinete_estudiantes').delete().eq('id', id)
      if (error) throw error
    })
  },
  // ── Tamizajes ─────────────────────────────────────────────────────────────
  async getTamizajes() {
    const { data, error } = await supabase.from('tamizajes').select('*').order('fecha', { ascending: false })
    if (error) throw error
    return data.map(dbTamizajeToApp)
  },
  async upsertTamizaje(t) {
    const { error } = await supabase.from('tamizajes').upsert({
      id: t.id, student_id: t.studentId, fecha: fecha(t.fecha),
      instrumento: t.instrumento ?? null, aplicado_por: t.aplicadoPor ?? null,
      resultado: t.resultado || 'pendiente', areas_alerta: t.areasAlerta || [],
      observaciones: t.observaciones ?? null, recomendacion: t.recomendacion ?? null,
      detalle: t.detalle || {},
    })
    if (error) throw error
  },
  async getTutores() {
    const { data, error } = await supabase.from('tutors').select('*').order('name')
    if (error) throw error
    return data.map(dbTutorToApp)
  },
  async upsertTutor(t) {
    const { error } = await supabase.from('tutors').upsert({
      id: t.id, name: t.name, role: t.role ?? 'shadow', school_id: t.schoolId ?? null,
      school: t.school ?? null, assigned_child_id: t.assignedChildId ?? null,
      avatar_bg: t.avatarBg ?? null, start_date: fecha(t.startDate),
      user_id: t.userId ?? null,
      cedula: t.cedula || null, telefono: t.telefono || null, email: t.email || null,
      activo: t.activo !== false,
    })
    if (error) throw error
  },

  async deleteSchool(id) {
    // Las sesiones y documentos del colegio se van con el por cascade. Es
    // deliberado: un colegio sin contrato no deja historial clinico de ningun
    // paciente, solo su propio expediente de gabinete.
    await almacen.borrandoCon(async () => {
      const { error } = await supabase.from('schools').delete().eq('id', id)
      if (error) throw error
    })
  },
  async insertSchool(s) {
    const { error } = await supabase.from('schools').insert({
      id: s.id, name: s.name, contact: s.contact, phone: s.phone, email: s.email,
      programa: s.programa || 'tutoria',
      contract_start: fecha(s.contractStart), contract_end: fecha(s.contractEnd),
      assigned_specialists: s.assignedSpecialists, specialty: s.specialty,
      students: s.students || [], notes: s.notes,
    })
    if (error) throw error
  },
  async getGabineteSessions() {
    const { data, error } = await supabase.from('gabinete_sessions').select('*').order('date', { ascending: false })
    if (error) throw error
    return data.map(dbGabineteSessionToApp)
  },
  async insertGabineteSession(s) {
    const { error } = await supabase.from('gabinete_sessions').insert({
      id: s.id, school_id: s.schoolId, specialist_id: s.specialistId,
      specialty: s.specialty, date: fecha(s.date), participants: s.participants,
      duration: s.duration, area: s.area, notes: s.notes,
    })
    if (error) throw error
  },
  async getTutorReports() {
    const { data, error } = await supabase.from('tutor_reports').select('*').order('date', { ascending: false })
    if (error) throw error
    return data.map(dbTutorReportToApp)
  },
  async insertTutorReport(r) {
    const { error } = await supabase.from('tutor_reports').insert({
      id: r.id, tutor_id: r.tutorId, child_id: r.childId, date: fecha(r.date),
      school: r.school, logros: r.logros, dificultades: r.dificultades,
      solicitudes: r.solicitudes, objetivo_status: r.objetivoStatus || {},
    })
    if (error) throw error
  },
  // Public (no login) consent-signature flow: a specialist generates a one-time
  // link with a random token stored inside the anamnesis document's fields;
  // the parent opens that link (no account needed) and signs there.
  async getDocumentByConsentToken(token) {
    // Security-definer RPC rather than a direct select: the previous public RLS
    // policy matched every document with a consentToken, not just this one, so
    // any anonymous caller could read all pending consent forms. The RPC narrows
    // it to the exact token presented.
    const { data, error } = await supabase.rpc('get_consent_by_token', { p_token: token })
    if (error) throw error
    const row = Array.isArray(data) ? data[0] : data
    return row ? dbDocumentToApp(row) : null
  },
  async saveConsentSignature(token, signatureDataUrl) {
    // Runs through a security-definer RPC (not a direct table update): once the
    // token is cleared, the row is no longer visible under the public RLS
    // policy, and Postgres blocks a direct UPDATE from writing a row it can no
    // longer see back to the caller. The RPC does the lookup+update internally
    // with elevated privileges, sidestepping that restriction safely.
    const { data, error } = await supabase.rpc('sign_consent', { p_token: token, p_signature_data: signatureDataUrl })
    if (error) throw error
    if (data === false) throw new Error('Token inválido o ya usado')
  },
}
