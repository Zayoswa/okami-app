import { keySession, reservationStatus } from "./sessions.js";

// Pestañas de Reservas: cada una muestra su conteo y filtra la tabla.
// "Por cerrar": reservas con alguna sesión que ya terminó y sigue Programada (hay que marcarla Completada o Cancelada).
export const RESERVATION_TABS = [
  { id: "todas", label: "Todas" },
  { id: "programadas", label: "Programadas" },
  { id: "por-cerrar", label: "Por cerrar" },
  { id: "completadas", label: "Completadas" },
  { id: "canceladas", label: "Canceladas" },
];

// Sesiones de la reserva que ya terminaron y siguen Programadas. today = "YYYY-MM-DD", now = "HH:MM" (Santiago).
export function sessionsToClose(reserva, today, now) {
  return (reserva.sesiones ?? []).filter((sesion) => sesion.estado === "Programada"
    && (sesion.fecha < today || (sesion.fecha === today && sesion.horaFin <= now)));
}

export function matchesTab(tab, reserva, today, now) {
  switch (tab) {
    case "programadas": return reservationStatus(reserva) === "Programada";
    case "por-cerrar": return sessionsToClose(reserva, today, now).length > 0;
    case "completadas": return reservationStatus(reserva) === "Completada";
    case "canceladas": return reservationStatus(reserva) === "Cancelada";
    default: return true;
  }
}

// Órdenes de la lista que puede elegir el usuario.
export const RESERVATION_ORDERS = [
  { id: "sesion", label: "Por fecha de sesión" },
  { id: "agregadas", label: "Últimas agregadas" },
];

// Orden fijo de la lista (la API no garantiza uno). Por defecto ("sesion"):
// 1. las que tienen una sesión por delante, de la más próxima a la más lejana;
// 2. las que ya pasaron, de la más reciente a la más antigua;
// 3. las que no tienen sesiones.
// Con la misma fecha y hora: por tatuador, luego por cliente y al final por id, para que nunca cambien de lugar.
// "agregadas": primero las que se acaban de ingresar en esta pestaña (recientes: ids, la última primero), así una reserva
// recién creada siempre queda arriba; después, de la creada más recientemente a la más antigua (fechaCreacion).
export function sortReservations(reservas, today, orden = "sesion", recientes = []) {
  const text = (value) => String(value ?? "");
  if (orden === "agregadas") {
    const rank = (reserva) => { const index = recientes.indexOf(String(reserva.id)); return index === -1 ? Infinity : index; };
    // Se compara el instante (no el texto): la fecha puede venir con distinto formato o zona horaria.
    const created = (reserva) => Date.parse(reserva.fechaCreacion ?? "") || 0;
    return [...reservas].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b))
      || created(b) - created(a) || text(a.id).localeCompare(text(b.id)));
  }
  const keyed = reservas.map((reserva) => {
    const clave = keySession(reserva, today);
    return { reserva, grupo: !clave ? 2 : clave.tipo === "proxima" ? 0 : 1, cuando: clave ? `${clave.sesion.fecha} ${clave.sesion.horaInicio}` : "" };
  });
  return keyed.sort((a, b) => a.grupo - b.grupo
    || (a.grupo === 0 ? a.cuando.localeCompare(b.cuando) : b.cuando.localeCompare(a.cuando))
    || text(a.reserva.tatuador).localeCompare(text(b.reserva.tatuador), "es")
    || text(a.reserva.cliente).localeCompare(text(b.reserva.cliente), "es")
    || text(a.reserva.id).localeCompare(text(b.reserva.id)))
    .map(({ reserva }) => reserva);
}

// Conteo de cada pestaña sobre las reservas ya filtradas por búsqueda, fecha y puesto.
export function tabCounts(reservas, today, now) {
  return Object.fromEntries(RESERVATION_TABS.map(({ id }) => [id, reservas.filter((reserva) => matchesTab(id, reserva, today, now)).length]));
}
