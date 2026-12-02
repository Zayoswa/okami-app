import { reservationStatus } from "./sessions.js";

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

// Conteo de cada pestaña sobre las reservas ya filtradas por búsqueda, fecha y puesto.
export function tabCounts(reservas, today, now) {
  return Object.fromEntries(RESERVATION_TABS.map(({ id }) => [id, reservas.filter((reserva) => matchesTab(id, reserva, today, now)).length]));
}
