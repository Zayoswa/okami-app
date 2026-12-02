import { reservationStatus } from "./sessions.js";

// Ignora mayúsculas y tildes: "jose" encuentra "José".
function plain(value) {
  return String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es-CL");
}

// Filtros del listado de Reservas (siguen las columnas clave de la tabla):
// - busqueda: nombre del cliente;
// - tatuador: id del tatuador ("" = todos);
// - consentimiento: "generado", "sin-generar" o "" (todos). Las reservas sin el dato (de otros tatuadores) no
//   coinciden con ninguno de los dos;
// - fecha: "YYYY-MM-DD", la reserva coincide si tiene una sesión ese día;
// - estado: estado de la reserva (resumen de sus sesiones) o "todos" (lo usan las pestañas).
export const emptyReservationFilters = { busqueda: "", tatuador: "", consentimiento: "", fecha: "", estado: "todos" };

export const CONSENT_FILTERS = [
  { id: "", label: "Todos los consentimientos" },
  { id: "generado", label: "Generado" },
  { id: "sin-generar", label: "Sin generar" },
];

function consentMatches(reserva, consentimiento) {
  if (!consentimiento) return true;
  if (!("consentimiento" in reserva)) return false;
  return consentimiento === "generado" ? Boolean(reserva.consentimiento) : !reserva.consentimiento;
}

export function filterReservationList(reservas, { busqueda = "", tatuador = "", consentimiento = "", fecha = "", estado = "todos" } = {}) {
  const query = plain(busqueda.trim());
  return reservas.filter((reserva) => {
    if (estado !== "todos" && reservationStatus(reserva) !== estado) return false;
    if (tatuador && String(reserva.tatuadorId) !== String(tatuador)) return false;
    if (!consentMatches(reserva, consentimiento)) return false;
    if (fecha && !(reserva.sesiones ?? []).some((sesion) => sesion.fecha === fecha)) return false;
    if (query && !plain(reserva.cliente).includes(query)) return false;
    return true;
  });
}

// Tatuadores que aparecen en las reservas, por nombre: [{ id, nombre }] (para el selector del filtro).
export function reservationArtists(reservas) {
  const artists = new Map();
  for (const reserva of reservas) {
    if (reserva.tatuadorId != null && !artists.has(String(reserva.tatuadorId))) {
      artists.set(String(reserva.tatuadorId), { id: String(reserva.tatuadorId), nombre: reserva.tatuador ?? "Sin nombre" });
    }
  }
  return [...artists.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
