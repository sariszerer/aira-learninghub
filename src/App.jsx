import React, { useEffect, useCallback, useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { auth, getAppUser } from "./supabase.js";
import { can } from "./permissions.js";
import Login from "./Login.jsx";
import { T, FONTS, MobileStyles } from "./theme.js";
import Avisos from "./ui/Avisos.jsx";
import { useAuthStore } from "./store/authStore.js";
import { useDataStore } from "./store/dataStore.js";
import { useCalendarStore } from "./store/calendarStore.js";
import { CargandoAira } from "./ui/index.js";
import Sidebar, { RIEL, PANEL } from "./shell/Sidebar.jsx";
import { SpecialistHome, ClinicalDirectorHome, TutorAiraHome, AdminDashboard } from "./home/index.js";
import PatientRoute from "./patient/PatientRoute.jsx";
import PatientsList from "./patients/PatientsList.jsx";
import SpecialistsList from "./team/SpecialistsList.jsx";
import RolesList from "./team/RolesList.jsx";
import RoleEditor from "./team/RoleEditor.jsx";
import GabinetePanel from "./gabinete/GabinetePanel.jsx";
import EscuelaDetalle from "./gabinete/EscuelaDetalle.jsx";
import ConexionWhatsApp from "./whatsapp/ConexionWhatsApp.jsx";
import CumplimientoPanel from "./agentes/CumplimientoPanel.jsx";
import ActividadPanel from "./agentes/ActividadPanel.jsx";
import PreguntaPanel from "./agentes/PreguntaPanel.jsx";
import MiQuincena from "./pagos/MiQuincena.jsx";
import PlanillaPanel from "./pagos/PlanillaPanel.jsx";
import SugerenciasPanel from "./agentes/SugerenciasPanel.jsx";
import OportunidadesPanel from "./agentes/OportunidadesPanel.jsx";
import ContenidoPanel from "./agentes/ContenidoPanel.jsx";
import ImagenesBlog from "./blog/ImagenesBlog.jsx";
import ArticulosBlog from "./blog/ArticulosBlog.jsx";
import EditorArticulo from "./blog/EditorArticulo.jsx";
import FirmaConsentimientoPublic from "./consent/FirmaConsentimientoPublic.jsx";
import EstablecerContrasena from "./EstablecerContrasena.jsx";
import { esEnlaceDeContrasena } from "./lib/contrasena.js";
import { useEsMovil } from "./lib/pantalla.js";
import LimiteDeError from "./ui/LimiteDeError.jsx";
import { Menu } from "lucide-react";
import { Logo } from "./ui/index.js";

// Raiz de la aplicacion: sesion, enrutado y cascaron. Nada mas.
// Los datos viven en los stores y cada pantalla lee lo que necesita; el estado
// efimero vive en el componente que lo abre.
export default function App() {
  const currentUser = useAuthStore((s) => s.currentUser);
  const authLoading = useAuthStore((s) => s.authLoading);
  const setCurrentUser = useAuthStore((s) => s.setCurrentUser);
  const setAuthLoading = useAuthStore((s) => s.setAuthLoading);

  const loadAll = useDataStore((s) => s.loadAll);
  const markLoaded = useDataStore((s) => s.markLoaded);
  const addGabineteSession = useDataStore((s) => s.addGabineteSession);

  const fetchCalendarEvents = useCalendarStore((s) => s.fetchEvents);

  // La navegacion vive en la URL: / · /gabinete · /paciente/:childId?tab=slug
  const navigate = useNavigate();
  const goHome = useCallback(() => navigate("/"), [navigate]);
  const openChild = useCallback((id) => navigate(`/paciente/${encodeURIComponent(id)}`), [navigate]);

  // Enlace publico para que un padre firme el consentimiento, sin sesion.
  const consentToken = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("firmar")
    : null;

  useEffect(() => {
    // Tiempo limite por si Supabase no responde.
    const timeout = setTimeout(() => setAuthLoading(false), 3000);
    auth.getSession().then(async (session) => {
      clearTimeout(timeout);
      if (session) {
        const appUser = await getAppUser(session.user.id);
        if (appUser) setCurrentUser(appUser);
      }
      setAuthLoading(false);
    }).catch(() => {
      clearTimeout(timeout);
      setAuthLoading(false);
    });
    const { data: { subscription } } = auth.onAuthStateChange(async (event, session) => {
      // El enlace de acceso abre sesion y ademas avisa con este evento. Sin
      // atenderlo la persona entraba una vez y a la siguiente ya no podia,
      // porque nunca llego a poner una contrasena.
      if (event === "PASSWORD_RECOVERY") {
        setEstableciendoClave(true);
        return;
      }
      if (event === "SIGNED_IN" && session) {
        const appUser = await getAppUser(session.user.id);
        if (appUser) setCurrentUser(appUser);
      } else if (event === "SIGNED_OUT") {
        setCurrentUser(null);
        goHome();
      }
    });
    return () => subscription.unsubscribe();
  }, [goHome, setCurrentUser, setAuthLoading]);

  // Los tutores sombra trabajan sobre datos semilla y no consultan la base.
  useEffect(() => {
    if (currentUser && currentUser.home !== "tutor") {
      loadAll(currentUser.role, currentUser.id);
    } else if (currentUser) {
      markLoaded();
    }
  }, [currentUser, loadAll, markLoaded]);

  // Solo la carga inicial. Cambiar de dia o de vista lo resuelve el propio
  // store, que es quien sabe que rango pedir para cada una; tenerlo tambien
  // aqui provocaba dos peticiones por cada clic.
  useEffect(() => {
    if (currentUser && currentUser.home !== "tutor") fetchCalendarEvents();
  }, [currentUser, fetchCalendarEvents]);


  // El plegado del menu vive aqui porque el area de trabajo necesita el ancho
  // para su margen: si viviera dentro del Sidebar, App no podria seguirlo.
  const esMovil = useEsMovil();
  // En movil arranca plegado: abierto tapa la pantalla entera.
  const [menuAbierto, setMenuAbierto] = useState(() => !esMovil);

  // Se mira la URL ademas del evento: si la sesion ya estaba abierta, Supabase
  // procesa el fragmento antes de que este componente se suscriba y el evento
  // se pierde.
  const [estableciendoClave, setEstableciendoClave] = useState(
    () => esEnlaceDeContrasena(window.location.href)
  );

  // Quien entra con una contraseña puesta por la administración pasa por aquí
  // antes que por nada. Sin esto la clave temporal se queda puesta para
  // siempre, y la administración conoce la contraseña de esa persona.
  if (estableciendoClave || currentUser?.debeCambiarClave) {
    return (
      <>
        <Avisos />
        <EstablecerContrasena
          motivo={estableciendoClave ? "enlace" : "temporal"}
          usuario={currentUser}
          onListo={() => setEstableciendoClave(false)}
        />
      </>
    );
  }

  if (consentToken) {
    // Con su propio Avisos: esta pantalla vive fuera del cascaron y sin el, el
    // padre que no dibuja la firma no veria por que no se envia.
    return (
      <>
        <style>{FONTS}</style>
        <MobileStyles />
        <Avisos />
        <FirmaConsentimientoPublic token={consentToken} />
      </>
    );
  }

  if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: T.bg }}>
        <CargandoAira />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <style>{FONTS}</style>
        <MobileStyles />
        <Avisos />
        <Login />
      </>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: T.bg, fontFamily: T.font, color: T.ink }}>
      <style>{FONTS}</style>
      <MobileStyles />

      <Avisos />

      {/* Barra superior de movil: es el unico modo de abrir el menu cuando el
          riel no esta en pantalla. Fija, porque en un movil se hace scroll
          largo y tener que subir del todo para cambiar de seccion cansa. */}
      {esMovil && (
        <header style={{
          position: "fixed", top: 0, left: 0, right: 0, height: 52, zIndex: 18,
          display: "flex", alignItems: "center", gap: 10, padding: "0 12px",
          background: T.surface, borderBottom: `1px solid ${T.border}`,
        }}>
          <button
            onClick={() => setMenuAbierto(true)}
            aria-label="Abrir el menú"
            style={{
              width: 40, height: 40, borderRadius: 10, flexShrink: 0,
              border: `1px solid ${T.border}`, background: T.surface,
              display: "flex", alignItems: "center", justifyContent: "center",
              color: T.ink, cursor: "pointer",
            }}
          >
            <Menu size={19} />
          </button>
          <Logo width={62} />
        </header>
      )}

      <Sidebar abierto={menuAbierto} onAlternar={() => setMenuAbierto((a) => !a)} />

      {/* En movil el menu se superpone y el contenido no se aparta: apartarlo
          dejaria 300px de los 390 de un telefono para la aplicacion. */}
      <main style={{
        marginLeft: esMovil ? 0 : (menuAbierto ? RIEL + PANEL : RIEL),
        paddingTop: esMovil ? 52 : 0,
        minHeight: "100vh",
        transition: "margin-left .18s ease",
      }}>
      <LimiteDeError donde="esta pantalla">
      <Routes>
        <Route path="/" element={
          currentUser.home === "tutor" ? (
            <TutorAiraHome user={currentUser} onOpenChild={openChild} />
          ) : currentUser.home === "especialista" ? (
            <SpecialistHome user={currentUser} onOpenChild={openChild} onVerQuincena={() => navigate("/quincena")} />
          ) : currentUser.home === "clinico" ? (
            <ClinicalDirectorHome user={currentUser} onOpenChild={openChild} />
          ) : currentUser.home === "admin" ? (
            <AdminDashboard onOpenChild={openChild} />
          ) : null
        } />

        <Route path="/gabinete" element={
          can(currentUser, "gabinete:view")
            ? <GabinetePanel />
            : <Navigate to="/" replace />
        } />

        {/* La ficha del colegio es su propia pantalla: se puede enlazar, marcar
            y volver atras con el navegador. */}
        <Route path="/gabinete/:schoolId" element={
          can(currentUser, "gabinete:view")
            ? <EscuelaDetalle onAddSession={addGabineteSession} />
            : <Navigate to="/" replace />
        } />

        <Route path="/paciente/:childId" element={<PatientRoute />} />

        <Route path="/pacientes" element={<PatientsList onOpenChild={openChild} />} />

        <Route path="/especialistas" element={
          can(currentUser, "user:manage")
            ? <SpecialistsList />
            : <Navigate to="/" replace />
        } />

        <Route path="/roles" element={
          can(currentUser, "role:manage") ? <RolesList /> : <Navigate to="/" replace />
        } />
        <Route path="/roles/:roleId" element={
          can(currentUser, "role:manage") ? <RoleEditor /> : <Navigate to="/" replace />
        } />

        {/* Agentes. Cada pantalla exige el permiso que la habilita en el menu. */}
        <Route path="/whatsapp" element={
          can(currentUser, "whatsapp:manage") ? <ConexionWhatsApp /> : <Navigate to="/" replace />
        } />
        <Route path="/cumplimiento" element={
          can(currentUser, "reminders:manage") ? <CumplimientoPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/quincena" element={
          can(currentUser, "session:create") ? <MiQuincena /> : <Navigate to="/" replace />
        } />
        <Route path="/planilla" element={
          can(currentUser, "planilla:manage") ? <PlanillaPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/pregunta" element={
          can(currentUser, "reminders:manage") ? <PreguntaPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/actividad" element={
          can(currentUser, "reminders:manage") ? <ActividadPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/sugerencias" element={
          can(currentUser, "suggestion:generate") ? <SugerenciasPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/oportunidades" element={
          can(currentUser, "opportunity:manage") ? <OportunidadesPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/contenido" element={
          can(currentUser, "content:manage") ? <ContenidoPanel /> : <Navigate to="/" replace />
        } />
        <Route path="/blog" element={
          can(currentUser, "content:manage") ? <ArticulosBlog /> : <Navigate to="/" replace />
        } />
        <Route path="/blog/:id" element={
          can(currentUser, "content:manage") ? <EditorArticulo /> : <Navigate to="/" replace />
        } />
        <Route path="/imagenes" element={
          can(currentUser, "content:manage") ? <ImagenesBlog /> : <Navigate to="/" replace />
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </LimiteDeError>
      </main>
    </div>
  );
}
