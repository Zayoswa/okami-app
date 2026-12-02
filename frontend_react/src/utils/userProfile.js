import { flattenSessions, isArchived } from "./sessions.js";

// Datos de la ficha de un tatuador en Usuarios, calculados con las reservas que ya trae la app.
// today = "YYYY-MM-DD" y now = "HH:MM" (hora de Santiago). month = "YYYY-MM".
export function artistMonthStats(reservas, artistId, today, now) {
  const propias = reservas.filter((reserva) => String(reserva.tatuadorId) === String(artistId) && !isArchived(reserva));
  const sesiones = flattenSessions(propias).filter((sesion) => sesion.estado !== "Cancelada");
  const month = today.slice(0, 7);
  const delMes = sesiones.filter((sesion) => sesion.fecha.startsWith(month));
  const proxima = sesiones
    .filter((sesion) => sesion.estado === "Programada" && (sesion.fecha > today || (sesion.fecha === today && sesion.horaInicio > now)))
    .sort((a, b) => `${a.fecha} ${a.horaInicio}`.localeCompare(`${b.fecha} ${b.horaInicio}`))[0] ?? null;
  return {
    sesionesMes: delMes.length,
    completadasMes: delMes.filter((sesion) => sesion.estado === "Completada").length,
    programadasMes: delMes.filter((sesion) => sesion.estado === "Programada").length,
    reservasActivas: propias.filter((reserva) => (reserva.sesiones ?? []).some((sesion) => sesion.estado === "Programada")).length,
    proxima,
  };
}

// Puesto del que el tatuador es titular (Full o Compartido), o null.
export function titularPuestoOf(puestos, artistId) {
  return puestos.find((puesto) => (puesto.titulares ?? []).some((titular) => String(titular.id) === String(artistId))) ?? null;
}

// Filtra por nombre (sin distinguir mayúsculas ni tildes).
export function matchesName(nombre, search) {
  const plain = (value) => String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
  const text = plain(search);
  return !text || plain(nombre).includes(text);
}
