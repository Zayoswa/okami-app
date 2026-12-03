import { useEffect, useMemo, useRef, useState } from "react";
import { authRequest } from "../services/authService";
import { reservationsRepository } from "../services/reservationsRepository";
import LoadingScreen from "../components/LoadingScreen";
import Notice from "../components/Notice";
import AddArtistModal from "../components/AddArtistModal";
import EditUserModal from "../components/EditUserModal";
import UserDetailPanel from "../components/UserDetailPanel";
import TempPasswordModal from "../components/TempPasswordModal";
import useConfirm from "../hooks/useConfirm";
import { timeInSantiago, todayInSantiago } from "../utils/calendar";
import { roleLabel } from "../utils/access";
import { artistMonthStats, matchesName, titularPuestoOf } from "../utils/userProfile";
import "./Tatuadores.css";

// Iniciales para el avatar: "Ana María Pérez" -> "AP".
function initials(nombre) {
  const words = String(nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words[0][0] + (words.length > 1 ? words.at(-1)[0] : "")).toUpperCase();
}

const TABS = [
  { id: "activos", label: "Activos", empty: "No hay usuarios con acceso." },
  { id: "inactivos", label: "Inactivos", empty: "No hay usuarios desactivados." },
];

// Orden en el listado: recepción y luego tatuadores.
const ROLE_ORDER = { recepcion: 0, tatuador: 1 };

// Qué usuarios ve cada rol en el listado: el admin ve tatuadores y recepción; recepción solo tatuadores.
const VISIBLE_ROLES = {
  admin: ["recepcion", "tatuador"],
  recepcion: ["tatuador"],
};

const monthName = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" });

// Admin y recepción: lista de usuarios a la izquierda y la ficha del elegido a la derecha
// (en celular, la ficha va debajo de la lista). Registrar cuentas y activar o desactivar su acceso;
// recepción cambia el acceso de tatuadores; el admin, también el de recepción (lo valida el backend).
// Solo el admin puede borrar definitivamente a un tatuador inactivo y ve el arriendo del mes en la ficha.
export default function Tatuadores({ user }) {
  const [users, setUsers] = useState([]);
  const [modalities, setModalities] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState("activos");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  // Contraseña temporal recién generada (alta o nueva clave), que se muestra una sola vez.
  const [credential, setCredential] = useState(null);
  // Datos de la ficha (reservas, puestos y arriendo): si fallan, la lista igual funciona.
  const [extra, setExtra] = useState({ reservas: null, puestos: [], rent: null });
  const [confirm, confirmModal] = useConfirm();
  const detailRef = useRef(null);
  const layoutRef = useRef(null);
  const isAdmin = user?.role === "admin";
  const canDelete = isAdmin;
  const today = todayInSantiago();

  async function load() {
    const [rows, modes, rolDisponible] = await Promise.all([authRequest("/api/usuarios/"), authRequest("/api/modalidad/"), authRequest("/api/rol/")]);
    setUsers(rows
      .filter(row => row.role in ROLE_ORDER)
      .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.nombre.localeCompare(b.nombre, "es")));
    setModalities(modes);
    setRoles(rolDisponible);
  }
  useEffect(() => {
    Promise.resolve().then(load).catch(cause => setError(cause.message)).finally(() => setLoading(false));
    let active = true;
    Promise.allSettled([
      reservationsRepository.list(),
      reservationsRepository.puestos(),
      isAdmin ? authRequest(`/api/arriendos?mes=${encodeURIComponent(todayInSantiago().slice(0, 7))}`) : Promise.resolve(null),
    ]).then(([reservas, puestos, rent]) => {
      if (!active) return;
      setExtra({
        reservas: reservas.status === "fulfilled" ? reservas.value : null,
        puestos: puestos.status === "fulfilled" ? puestos.value : [],
        rent: rent.status === "fulfilled" ? rent.value : null,
      });
    });
    return () => { active = false; };
  }, [isAdmin]);

  const modalityName = useMemo(() => new Map(modalities.map(m => [String(m.id), m.nombre])), [modalities]);
  const visibleRoles = VISIBLE_ROLES[user?.role] ?? [];
  const listed = users.filter(row => visibleRoles.includes(row.role));
  const activos = listed.filter(row => row.activo);
  const inactivos = listed.filter(row => !row.activo);
  const visibles = (tab === "activos" ? activos : inactivos).filter(row => matchesName(row.nombre, search));
  // El elegido; si no hay ninguno (o quedó fuera del filtro), el primero de la lista.
  const selected = visibles.find(row => row.id === selectedId) ?? visibles[0] ?? null;

  // Contador por modalidad de los tatuadores activos (para ver de un vistazo cómo está compuesto el estudio).
  const modalityCounts = new Map();
  for (const row of activos.filter(item => item.role === "tatuador")) {
    const name = modalityName.get(String(row.modalidad)) ?? "Sin modalidad";
    modalityCounts.set(name, (modalityCounts.get(name) ?? 0) + 1);
  }
  const byModality = [...modalityCounts].sort((a, b) => b[1] - a[1]);

  function choose(row) {
    setSelectedId(row.id);
    // En celular la ficha está debajo de la lista: se lleva a la vista.
    if (window.matchMedia("(max-width: 900px)").matches) {
      setTimeout(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    }
  }

  // Ejecuta un cambio y recarga el listado. reloadError: mensaje si el cambio se hizo pero no se pudo recargar.
  async function run(request, reloadError) {
    setBusy(true); setError(""); setMessage("");
    try {
      setMessage(await request());
      try { await load(); } catch { setError(reloadError); }
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }

  async function toggle(row) {
    if (busy) return;
    const ok = await confirm({
      title: `${row.activo ? "Desactivar" : "Activar"} acceso`,
      message: row.activo
        ? `${row.nombre} no podrá iniciar sesión y pasará a la pestaña Inactivos.`
        : `${row.nombre} podrá volver a iniciar sesión y pasará a la pestaña Activos.`,
      note: row.role === "tatuador" ? "Sus reservas se conservan." : undefined,
      confirmLabel: row.activo ? "Desactivar" : "Activar",
      tone: row.activo ? "danger" : "warning",
    });
    if (!ok) return;
    await run(async () => {
      await authRequest(`/api/usuarios/${row.id}/actividad`, { method: "PATCH", body: JSON.stringify({ activo: !row.activo }) });
      return `Acceso de ${row.nombre} ${row.activo ? "desactivado" : "activado"}.`;
    }, "El acceso cambió. Recarga para actualizar el listado.");
  }

  async function remove(row) {
    if (busy) return;
    const ok = await confirm({
      title: `Borrar a ${row.nombre}`,
      message: `Se eliminará a ${row.nombre} del sistema de forma definitiva. Esta acción no se puede deshacer.`,
      items: [
        "Su cuenta: ya no podrá iniciar sesión",
        "Todas sus reservas y sesiones",
        "Sus puestos como titular y su historial de modalidad",
      ],
      note: "Se conservan, solo con su nombre: los consentimientos informados (respaldo legal), los pagos de arriendo y el registro de Actividad.",
      question: `¿Borrar definitivamente a ${row.nombre}?`,
      confirmLabel: "Borrar definitivamente",
      tone: "danger",
    });
    if (!ok) return;
    await run(async () => {
      const data = await authRequest(`/api/usuarios/${row.id}`, { method: "DELETE" });
      return data.message;
    }, "Se borró al tatuador, pero no se pudo actualizar el listado. Recarga la página.");
  }

  async function saved(text) {
    setEditing(null); setError(""); setMessage(text);
    try { await load(); } catch { setError("El cambio se guardó, pero no se pudo actualizar el listado. Recarga la página."); }
  }

  async function created(text, nueva) {
    setAdding(false); setError(""); setMessage(text); setTab("activos");
    if (nueva?.claveTemporal) setCredential({ ...nueva, titulo: "Cuenta creada" });
    try { await load(); } catch { setError("El usuario se registró, pero no se pudo actualizar el listado. Recarga la página."); }
  }

  // Contraseña temporal nueva: para una cuenta pendiente que perdió la primera, o para alguien que olvidó su
  // contraseña (no hay correo de recuperación). La cuenta queda pendiente hasta que cree una nueva.
  async function newTemporaryPassword(row) {
    if (busy) return;
    const ok = await confirm({
      title: row.clave_temporal ? "Nueva contraseña temporal" : "Restablecer contraseña",
      message: row.clave_temporal
        ? `Se generará otra contraseña temporal para ${row.nombre}. La anterior dejará de servir.`
        : `Se generará una contraseña temporal para ${row.nombre} y su contraseña actual dejará de servir. Al entrar deberá crear una nueva.`,
      confirmLabel: "Generar",
      tone: "warning",
    });
    if (!ok) return;
    await run(async () => {
      const data = await authRequest(`/api/usuarios/${row.id}/clave-temporal`, { method: "POST" });
      setCredential({ nombre: row.nombre, claveTemporal: data.claveTemporal,
        titulo: row.clave_temporal ? "Nueva contraseña temporal" : "Contraseña restablecida" });
      return data.message;
    }, "Se generó la contraseña, pero no se pudo actualizar el listado. Recarga la página.");
  }

  const counts = { activos: activos.length, inactivos: inactivos.length };
  const emptyText = search.trim() ? "Nadie coincide con la búsqueda." : TABS.find(item => item.id === tab).empty;

  // Botones de la ficha (los mismos permisos que antes tenían las tarjetas).
  const actions = selected && (selected.role === "tatuador" || isAdmin) && (
    <>
      {selected.activo && (
        <button type="button" disabled={busy} onClick={() => newTemporaryPassword(selected)}
          className="reservation-button reservation-button-secondary"
          title={selected.clave_temporal ? "Genera otra contraseña temporal" : "Para quien olvidó su contraseña: genera una temporal"}>
          {selected.clave_temporal ? "Nueva contraseña temporal" : "Restablecer contraseña"}
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => { setMessage(""); setEditing(selected); }}
        className="reservation-button reservation-button-secondary">
        Editar
      </button>
      <button type="button" disabled={busy} onClick={() => toggle(selected)}
        className={`reservation-button ${selected.activo ? "reservation-button-danger" : "reservation-button-secondary"}`}>
        {selected.activo ? "Desactivar acceso" : "Activar acceso"}
      </button>
      {selected.role === "tatuador" && !selected.activo && canDelete && (
        <button type="button" disabled={busy} onClick={() => remove(selected)} className="reservation-button artist-delete">
          Borrar
        </button>
      )}
    </>
  );

  return (
    <section className="artists-page">
      <div className="page-header">
        <div>
          <h1>{isAdmin ? "Usuarios" : "Tatuadores"}</h1>
          <p className="dashboard-description">
            {isAdmin ? "Registra a los tatuadores y a recepción, y administra su acceso."
              : "Registra a los tatuadores del estudio y administra su acceso."}
          </p>
        </div>
        <button type="button" className="reservation-button artists-add" onClick={() => { setMessage(""); setAdding(true); }}
          disabled={loading || roles.length === 0}>
          {isAdmin ? "Agregar usuario" : "Agregar tatuador"}
        </button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {message && <Notice tone="ok">{message}</Notice>}

      {!loading && byModality.length > 0 && (
        <p className="artists-summary">
          <strong>{activos.filter(row => row.role === "tatuador").length} tatuadores activos</strong>
          {byModality.map(([name, count]) => <span key={name} className="user-chip">{name} {count}</span>)}
        </p>
      )}

      <div className="artists-toolbar">
        <div className="artists-tabs" role="tablist" aria-label="Usuarios por acceso">
          {TABS.map(item => (
            <button key={item.id} type="button" role="tab" id={`artists-tab-${item.id}`} aria-controls="artists-panel"
              aria-selected={tab === item.id} className={`artists-tab artists-tab-${item.id}${tab === item.id ? " artists-tab-active" : ""}`}
              onClick={() => setTab(item.id)}>
              {item.label}
              {!loading && <span className="artists-tab-count">{counts[item.id]}</span>}
            </button>
          ))}
        </div>
        <label className="artists-search">
          <span className="artists-sr">Buscar por nombre</span>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nombre" maxLength={60} />
        </label>
      </div>

      <div id="artists-panel" role="tabpanel" aria-labelledby={`artists-tab-${tab}`}>
        {loading ? <LoadingScreen message="Cargando usuarios…" />
          : visibles.length === 0 ? <p className="artists-empty">{emptyText}</p>
          : (
            <div className="users-layout" ref={layoutRef}>
              <ul className="users-list" aria-label="Usuarios">
                {visibles.map(row => {
                  const puesto = row.role === "tatuador" ? titularPuestoOf(extra.puestos, row.id) : null;
                  const detalle = row.role === "tatuador"
                    ? [modalityName.get(String(row.modalidad)) ?? "Sin modalidad", puesto?.nombre].filter(Boolean).join(" · ")
                    : "Recepción";
                  const isSelected = selected?.id === row.id;
                  return (
                    <li key={row.id}>
                      <button type="button" className={`users-row${isSelected ? " is-selected" : ""}`} aria-pressed={isSelected} onClick={() => choose(row)}>
                        <span className={`users-avatar users-avatar--${row.role}${row.activo ? "" : " is-off"}`} aria-hidden="true">{initials(row.nombre)}</span>
                        <span className="users-row-text">
                          <strong>{row.nombre}</strong>
                          <span>{row.role === "tatuador" ? `${roleLabel(row.role)} · ${detalle}` : detalle}</span>
                        </span>
                        {row.clave_temporal && row.activo
                          ? <span className="users-pending" title="Todavía no crea su contraseña">Pendiente</span>
                          : <span className={`users-dot${row.activo ? " is-on" : " is-off"}`} title={row.activo ? "Acceso habilitado" : "Acceso desactivado"} aria-label={row.activo ? "Acceso habilitado" : "Acceso desactivado"} />}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div className="users-detail" ref={detailRef}>
                {/* Solo en celular (la ficha queda debajo de la lista): vuelve arriba, a la lista */}
                {selected && (
                  <button type="button" className="users-detail-back"
                    onClick={() => layoutRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                    ‹ Volver a la lista
                  </button>
                )}
                {selected && (
                  <UserDetailPanel
                    person={selected}
                    initials={initials(selected.nombre)}
                    modalidad={modalityName.get(String(selected.modalidad))}
                    puesto={selected.role === "tatuador" ? titularPuestoOf(extra.puestos, selected.id) : null}
                    stats={selected.role === "tatuador" && extra.reservas ? artistMonthStats(extra.reservas, selected.id, today, timeInSantiago()) : null}
                    rent={extra.rent?.filas?.find(fila => String(fila.tatuadorId) === String(selected.id)) ?? null}
                    monthLabel={monthName.format(new Date(`${today.slice(0, 7)}-15T12:00:00Z`)).replace(/^./, (c) => c.toUpperCase())}
                    actions={actions}
                  />
                )}
              </div>
            </div>
          )}
      </div>

      {adding && <AddArtistModal title={isAdmin ? "Agregar usuario" : "Agregar tatuador"}
        roles={roles.filter(r => visibleRoles.includes(r.nombre.trim().toLowerCase()))} modalities={modalities} onCreated={created} onClose={() => setAdding(false)} />}
      {editing && <EditUserModal person={editing} modalities={modalities}
        roles={isAdmin ? roles.filter(r => visibleRoles.includes(r.nombre.trim().toLowerCase())) : []}
        onSaved={saved} onClose={() => setEditing(null)} />}
      {credential && <TempPasswordModal credential={credential} onClose={() => setCredential(null)} />}
      {confirmModal}
    </section>
  );
}
