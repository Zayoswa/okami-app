import { useState } from "react";
import { Link } from "react-router-dom";
import useReservations from "../hooks/useReservations";
import CalendarWeek from "../components/CalendarWeek";
import ConsentBadge from "../components/ConsentBadge";
import CreateReservationButton from "../components/CreateReservationButton";
import DeleteReservationModal from "../components/DeleteReservationModal";
import LoadingScreen from "../components/LoadingScreen";
import Notice from "../components/Notice";
import ReservationDetailsModal from "../components/ReservationDetailsModal";
import ReservationModal from "../components/ReservationModal";
import RowActionsMenu from "../components/RowActionsMenu";
import StatusMenu from "../components/StatusMenu";
import { canManageReservation, ownsReservation } from "../utils/access";
import { timeInSantiago, todayInSantiago } from "../utils/calendar";
import { CONSENT_FILTERS, emptyReservationFilters, filterReservationList, reservationArtists } from "../utils/filterReservations";
import { formatDate, formatPrice } from "../utils/format";
import { puestoOccupancy } from "../utils/puestos";
import { RESERVATION_ORDERS, RESERVATION_TABS, matchesTab, sessionsToClose, sortReservations, tabCounts } from "../utils/reservationTabs";
import { completedSessions, isArchived, keySession } from "../utils/sessions";
import "./Reservas.css";

const pageSize = 10;
const RECENT_KEY = "okami.reservas.recientes";

function readRecent() {
  try { return JSON.parse(sessionStorage.getItem(RECENT_KEY)) || []; } catch { return []; }
}

function saveRecent(ids) {
  try { sessionStorage.setItem(RECENT_KEY, JSON.stringify(ids)); } catch { /* sin almacenamiento: solo dura en pantalla */ }
}

// Reservas (admin y recepción, todas) y Mis reservas (tatuador, personal = true). En una sola página:
// - Filtros (búsqueda, fecha y puesto) que valen para todo lo de abajo.
// - La semana (lunes a domingo) con las sesiones de todo el estudio; al tatuador también, para ver qué está
//   ocupado (las de otros llegan sin cliente ni precio). Clic en un día = filtrar la lista por ese día.
// - Pestañas por estado con su conteo (incluida "Por cerrar": sesiones pasadas que siguen Programadas)
//   y una tabla con una fila por reserva.
// Borrar archiva la reserva en la base de datos (no se pierde), pero ya no se muestra en la app.
export default function Reservas({ user, personal = false }) {
  const {
    reservas, sesiones, puestos, catalogos, loading, error, reload,
    saveReservation: persistReservation, deleteReservation: removeReservation,
    changeSessionStatus: persistSessionStatus,
  } = useReservations(user);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReservation, setEditingReservation] = useState(null);
  const [deletingReservation, setDeletingReservation] = useState(null);
  // Solo ids: el detalle siempre muestra los datos actuales (después de un cambio o una recarga).
  // Desde la lista se abre la reserva; desde la semana, la sesión en la que se hizo clic.
  const [viewingId, setViewingId] = useState(null);
  const [viewingSessionId, setViewingSessionId] = useState(null);
  const [message, setMessage] = useState("");
  const [filters, setFilters] = useState(emptyReservationFilters);
  const [tab, setTab] = useState("todas");
  const [page, setPage] = useState(1);
  const [orden, setOrden] = useState("sesion");
  // Reservas ingresadas en esta pestaña del navegador (la última primero): "Últimas agregadas" las pone arriba.
  const [recientes, setRecientes] = useState(readRecent);
  // La recién creada se destaca en la lista.
  const [justCreated, setJustCreated] = useState(null);
  // Celular: cada tarjeta muestra lo clave; avance y precio se abren con "Más detalles" (ids abiertos).
  const [expanded, setExpanded] = useState(() => new Set());

  const today = todayInSantiago();
  const hora = timeInSantiago();
  const [selectedDate, setSelectedDate] = useState(today);
  const scoped = (rows) => personal ? rows.filter((reserva) => ownsReservation(user, reserva)) : rows;
  const scopedReservations = scoped(reservas);
  const viewingReservation = viewingId ? reservas.find((item) => item.id === viewingId) ?? null : null;
  const viewingSession = viewingSessionId ? sesiones.find((item) => item.id === viewingSessionId) ?? null : null;
  // Primero los filtros (cliente, tatuador, consentimiento, fecha); sobre eso, la pestaña. Los conteos de las pestañas
  // respetan los filtros, así que siempre suman lo que se ve.
  const filtered = filterReservationList(scopedReservations, filters);
  const counts = tabCounts(filtered, today, hora);
  // Siempre en un orden fijo: por fecha de sesión (próximas primero) o, si se elige, las últimas agregadas arriba.
  const tabRows = sortReservations(filtered.filter((reserva) => matchesTab(tab, reserva, today, hora)), today, orden, recientes);
  const hasFilters = filters.busqueda.trim() !== "" || filters.tatuador !== "" || filters.consentimiento !== "" || filters.fecha !== "";
  const artists = reservationArtists(scopedReservations);
  const totalPages = Math.max(1, Math.ceil(tabRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleReservations = tabRows.slice(pageStart, pageStart + pageSize);

  // Estado de cada puesto ahora (para la línea de resumen y la lista de puestos del filtro).
  const puestoState = (puesto) => {
    if (!puesto.disponible) return { tone: "off", label: puesto.estado };
    return puestoOccupancy(sesiones, puesto.id, today, hora).actual ? { tone: "busy", label: "Ocupado ahora" } : { tone: "free", label: "Libre" };
  };
  // Semana: sesiones de todo el estudio que coinciden con los filtros (los días los da la semana).
  const weekIds = new Set(filterReservationList(reservas, { ...filters, fecha: "" }).map((reserva) => reserva.id));
  const weekSessions = sesiones.filter((sesion) => weekIds.has(sesion.reservaId));

  // Clic en un día de la semana: la lista muestra ese día (otro clic en el mismo día quita el filtro).
  function selectDay(fecha) {
    setSelectedDate(fecha);
    updateFilter("fecha", filters.fecha === fecha ? "" : fecha);
  }

  // "Hoy": vuelve a la semana actual y la lista muestra las sesiones de hoy.
  function showToday() {
    setSelectedDate(today);
    if (filters.fecha !== today) updateFilter("fecha", today);
  }

  // Elegir una fecha en el filtro también lleva la semana a ese día.
  function changeDateFilter(fecha) {
    updateFilter("fecha", fecha);
    if (fecha) setSelectedDate(fecha);
  }

  const puestoStates = puestos.map((puesto) => ({ puesto, ...puestoState(puesto) }));
  const resumen = { free: 0, busy: 0, off: 0 };
  for (const item of puestoStates) resumen[item.tone] += 1;

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function toggleExpanded(id) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function chooseTab(id) {
    setTab(id);
    setPage(1);
  }

  function clearFilters() {
    setFilters(emptyReservationFilters);
    setPage(1);
  }

  function openReservationModal(reserva = null) {
    setMessage("");
    setEditingReservation(reserva);
    setModalOpen(true);
  }

  function closeDetails() {
    setViewingId(null);
    setViewingSessionId(null);
  }

  function editFromDetails(item) {
    const reserva = item?.reserva ?? item;
    closeDetails();
    openReservationModal(reserva);
  }

  function requestDelete(reserva) {
    setMessage("");
    setDeletingReservation(reserva);
  }

  // Menú de estado de la fila y botones del detalle: guarda el estado de una sesión. Si falla, se muestra ahí.
  async function changeSessionStatus(reserva, sesionId, estado) {
    setMessage("");
    await persistSessionStatus(reserva.id, sesionId, estado);
  }

  async function saveReservation(reserva) {
    await persistReservation(reserva, editingReservation?.id);
    if (!editingReservation) {
      // Recién creada: se ve de inmediato, primera en "Últimas agregadas", sin filtros que la oculten.
      const ids = [String(reserva.id), ...recientes.filter((id) => id !== String(reserva.id))].slice(0, 50);
      setRecientes(ids);
      saveRecent(ids);
      setJustCreated(String(reserva.id));
      setOrden("agregadas");
      setTab("todas");
      setFilters(emptyReservationFilters);
      setPage(1);
    }
    // La semana pasa a la de la reserva guardada (si no incluye el día elegido).
    if (!reserva.sesiones.some((item) => item.fecha === selectedDate)) setSelectedDate(reserva.sesiones[0].fecha);
    setMessage(editingReservation ? "Reserva actualizada correctamente." : "Reserva creada correctamente.");
  }

  async function deleteReservation(reserva) {
    const updated = reservas.filter((item) => item.id !== reserva.id);
    await removeReservation(reserva.id);
    const remaining = filterReservationList(scoped(updated), filters).filter((item) => matchesTab(tab, item, today, hora)).length;
    setPage(Math.min(currentPage, Math.max(1, Math.ceil(remaining / pageSize))));
    setMessage("Reserva borrada.");
  }

  return (
    <div className="reservas-page">
      <div className="reservas-header page-header">
        <div>
          <h1>{personal ? "Mis reservas" : "Reservas"}</h1>
          <p className="reservas-description">
            {personal
              ? "La semana del estudio y tus reservas. Toca un día para ver solo las de ese día."
              : "La semana del estudio y todas las reservas: búscalas, ciérralas y revisa su consentimiento. Toca un día para ver solo las de ese día."}
          </p>
        </div>
        <CreateReservationButton disabled={loading} onClick={() => openReservationModal()} />
      </div>

      {loading && <LoadingScreen message="Cargando reservas y puestos…" />}
      {error && (
        <Notice tone="danger" action={<button type="button" className="reservation-button reservation-button-secondary" onClick={reload}>Reintentar</button>}>{error}</Notice>
      )}

      {!loading && !error && <>
        {/* Filtros por las columnas clave: cliente, tatuador, consentimiento y fecha (el estado va en las pestañas) */}
        <div className={`reservas-toolbar${personal ? " reservas-toolbar--personal" : ""}`} role="search" aria-label="Filtros de reservas">
          <label className="reservas-filter reservas-filter--search">
            <span>Cliente</span>
            <input type="search" value={filters.busqueda} onChange={(event) => updateFilter("busqueda", event.target.value)} placeholder="Buscar por nombre" maxLength={60} />
          </label>
          {!personal && (
            <label className="reservas-filter">
              <span>Tatuador</span>
              <select value={filters.tatuador} onChange={(event) => updateFilter("tatuador", event.target.value)}>
                <option value="">Todos los tatuadores</option>
                {artists.map((artist) => <option key={artist.id} value={artist.id}>{artist.nombre}</option>)}
              </select>
            </label>
          )}
          <label className="reservas-filter">
            <span>Consentimiento</span>
            <select value={filters.consentimiento} onChange={(event) => updateFilter("consentimiento", event.target.value)}
              className={filters.consentimiento === "sin-generar" ? "is-warning" : ""}>
              {CONSENT_FILTERS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <label className="reservas-filter">
            <span>Fecha</span>
            <input type="date" value={filters.fecha} onChange={(event) => changeDateFilter(event.target.value)} />
          </label>
          <button type="button" className="reservation-button reservation-button-secondary reservas-clear" onClick={clearFilters} disabled={!hasFilters}>Limpiar</button>
        </div>

        {/* Puestos ahora, en una línea; el detalle está en Espacios */}
        <p className="reservas-puestos-line">
          <span className="reservas-dot reservas-dot--free" aria-hidden="true" />{resumen.free} libres
          <span className="reservas-dot reservas-dot--busy" aria-hidden="true" />{resumen.busy} ocupados ahora
          <span className="reservas-dot reservas-dot--off" aria-hidden="true" />{resumen.off} no disponibles
          {!personal && <Link to="/espacios" className="reservas-puestos-link">Ver Espacios ›</Link>}
        </p>

        {message && <Notice tone="ok">{message}</Notice>}

        <CalendarWeek sesiones={weekSessions} selectedDate={selectedDate} activeDate={filters.fecha} today={today} onNavigate={setSelectedDate} onToday={showToday} onSelectDate={selectDay}
          onOpen={(sesion) => { setMessage(""); setViewingSessionId(sesion.id); }} />

        {/* Pestañas por estado, con su conteo  */}
        <div className="reservas-tabs" role="tablist" aria-label="Reservas por estado">
          {RESERVATION_TABS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id}
              className={`reservas-tab reservas-tab--${item.id}${tab === item.id ? " is-active" : ""}`}
              onClick={() => chooseTab(item.id)}>
              {item.label}
              <span className="reservas-tab-count">{counts[item.id]}</span>
            </button>
          ))}
        </div>

        <div className="reservas-results-bar">
        <p className="reservas-results" role="status">
          {tabRows.length === 0 ? "Sin reservas" : `${pageStart + 1}–${pageStart + visibleReservations.length} de ${tabRows.length}`}
          {tab !== "todas" && ` · ${RESERVATION_TABS.find((item) => item.id === tab).label}`}
          {filters.consentimiento && ` · Consentimiento ${CONSENT_FILTERS.find((item) => item.id === filters.consentimiento).label.toLowerCase()}`}
          {tab === "por-cerrar" && tabRows.length > 0 && " · Ciérralas desde el botón de estado"}
        </p>
          <label className="reservas-order">
            <span>Ordenar</span>
            <select value={orden} onChange={(event) => { setOrden(event.target.value); setPage(1); }}>
              {RESERVATION_ORDERS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
        </div>

        {tabRows.length === 0 ? (
          <p className="empty-state">
            {scopedReservations.length === 0 ? "No hay reservas registradas."
              : tab === "por-cerrar" && !hasFilters ? "No hay sesiones pendientes de cerrar."
                : "No hay reservas que coincidan con los filtros."}
          </p>
        ) : (
          <div className="reservas-table-wrap">
            <table className="reservas-table">
              <thead>
                <tr>
                  <th scope="col">Tatuador</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Sesión</th>
                  <th scope="col">Avance</th>
                  <th scope="col" className="is-number">Precio</th>
                  <th scope="col">Consentimiento</th>
                  <th scope="col">Estado</th>
                  <th scope="col"><span className="reservas-sr">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleReservations.map((reserva) => {
                  const clave = keySession(reserva, today);
                  const sesionesReserva = reserva.sesiones ?? [];
                  const activas = sesionesReserva.filter((sesion) => sesion.estado !== "Cancelada").length;
                  const hechas = completedSessions(reserva);
                  const porCerrar = sessionsToClose(reserva, today, hora).length;
                  const canManage = canManageReservation(user, reserva);
                  const open = expanded.has(reserva.id);
                  return (
                    <tr key={reserva.id} className={`${porCerrar ? "is-pending" : ""}${open ? " is-expanded" : ""}${String(reserva.id) === justCreated ? " is-new" : ""}`}>
                      <td data-label="Tatuador">
                        <button type="button" className="reservas-client" onClick={() => setViewingId(reserva.id)}>{reserva.tatuador}</button>
                        {reserva.zonaCuerpo && <span className="reservas-sub">{reserva.zonaCuerpo}</span>}
                      </td>
                      <td data-label="Cliente" className="reservas-client-name">{reserva.cliente ?? "—"}</td>
                      <td data-label="Sesión">
                        {clave ? (
                          <>
                            <span className="reservas-when">{formatDate(clave.sesion.fecha)} · {clave.sesion.horaInicio}</span>
                            <span className="reservas-sub">
                              {clave.tipo === "proxima" ? "Próxima" : "Última"} · {clave.sesion.puesto}
                              {porCerrar > 0 && <strong className="reservas-pending"> · {porCerrar} por cerrar</strong>}
                            </span>
                          </>
                        ) : <span className="reservas-sub">Sin sesiones</span>}
                      </td>
                      <td data-label="Avance" className="reservas-extra" id={`reserva-extra-${reserva.id}`}>
                        <span className="reservas-progress" aria-hidden="true">
                          <span style={{ width: `${activas ? (hechas / activas) * 100 : 0}%` }} />
                        </span>
                        <span className="reservas-sub">{hechas} de {activas} {activas === 1 ? "sesión" : "sesiones"}</span>
                      </td>
                      <td data-label="Precio" className="is-number reservas-price reservas-extra">{formatPrice(reserva.precio)}</td>
                      <td data-label="Consentimiento"><ConsentBadge reserva={reserva} compact /></td>
                      <td data-label="Estado">
                        {canManage && !isArchived(reserva)
                          ? <StatusMenu reserva={reserva} onChange={changeSessionStatus} />
                          : <span className="reservas-sub">—</span>}
                      </td>
                      <td className="reservas-actions">
                        <RowActionsMenu label={`Acciones de la reserva de ${reserva.cliente}`} items={[
                          { label: "Ver detalle", onClick: () => setViewingId(reserva.id) },
                          ...(canManage ? [
                            { label: "Editar", onClick: () => openReservationModal(reserva) },
                            { label: "Borrar", tone: "danger", onClick: () => requestDelete(reserva) },
                          ] : []),
                        ]} />
                      </td>
                      {/* Solo en celular: abre o cierra el avance y el precio de la tarjeta */}
                      <td className="reservas-more-cell">
                        <button type="button" className="reservas-more" aria-expanded={open} aria-controls={`reserva-extra-${reserva.id}`}
                          onClick={() => toggleExpanded(reserva.id)}>
                          {open ? "Menos detalles" : "Más detalles"}<span aria-hidden="true">{open ? " ▴" : " ▾"}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <nav className="reservas-pagination" aria-label="Paginación de reservas">
            <button type="button" className="reservation-button reservation-button-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
            <span aria-live="polite">Página {currentPage} de {totalPages}</span>
            <button type="button" className="reservation-button reservation-button-secondary" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Siguiente</button>
          </nav>
        )}
      </>}

      {modalOpen && <ReservationModal catalogos={catalogos} puestos={puestos} user={user} reserva={editingReservation} sesiones={sesiones}
        initialDate={filters.fecha || selectedDate}
        onSave={saveReservation} onClose={() => setModalOpen(false)} />}
      {(viewingSession || viewingReservation) && (
        <ReservationDetailsModal sesion={viewingSession} reserva={viewingSession ? null : viewingReservation}
          canManage={canManageReservation(user, viewingSession?.reserva ?? viewingReservation)}
          onEdit={editFromDetails} onChangeStatus={changeSessionStatus}
          onDelete={(reserva) => { closeDetails(); requestDelete(reserva); }} onClose={closeDetails} />
      )}
      {deletingReservation && <DeleteReservationModal reserva={deletingReservation} onConfirm={deleteReservation} onClose={() => setDeletingReservation(null)} />}
    </div>
  );
}
