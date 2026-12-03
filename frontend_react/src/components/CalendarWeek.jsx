import { useEffect, useRef, useState } from "react";
import { reservationStatuses } from "../data/reservationStatuses";
import { shiftDate, weekDays, weekLabel } from "../utils/calendar";
import { formatFullDate } from "../utils/format";
import "./CalendarWeek.css";

const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

// Semana de Reservas y Mis reservas: lunes a domingo del día elegido, con todas sus sesiones.
// sesiones: ya filtradas por quien la usa. Flechas → onNavigate(fecha); "Hoy" → onToday() (vuelve a esta semana y
// muestra las sesiones de hoy; sin onToday, solo vuelve a esta semana); clic en el número de un día →
// onSelectDate(fecha); clic en una sesión → onOpen(sesion) (abre su detalle). activeDate: día destacado (el filtrado).
// En celular la semana parte plegada: una franja con los 7 días y cuántas sesiones tiene cada uno, para llegar rápido
// a la lista de reservas. "Ver sesiones de la semana" la despliega. En pantallas grandes siempre se ve completa.
export default function CalendarWeek({ sesiones, selectedDate, activeDate = "", today, onNavigate, onToday, onSelectDate, onOpen }) {
  const [open, setOpen] = useState(false);
  // "Hoy" se ilumina un instante al apretarlo (aunque ya se esté en esta semana) y vuelve a su color.
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef(null);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  function goToday() {
    setFlash(true);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(false), 350);
    if (onToday) onToday(); else onNavigate(today);
  }
  const week = weekDays(selectedDate);
  const ordered = [...sesiones].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));

  return (
    <section className={`calendar-month calendar-week${open ? "" : " is-collapsed"}`} aria-labelledby="calendar-week-title">
      <div className="calendar-month-header">
        <h2 id="calendar-week-title" aria-live="polite">{weekLabel(week)}</h2>
        <div className="calendar-navigation">
          <button type="button" className="reservation-button reservation-button-secondary" onClick={() => onNavigate(shiftDate(selectedDate, -7))} aria-label="Semana anterior">‹</button>
          <button type="button" className={`reservation-button reservation-button-secondary${flash ? " is-flash" : ""}`}
            title="Ir a esta semana y ver las sesiones de hoy" onClick={goToday}>Hoy</button>
          <button type="button" className="reservation-button reservation-button-secondary" onClick={() => onNavigate(shiftDate(selectedDate, 7))} aria-label="Semana siguiente">›</button>
        </div>
      </div>
      <div className="calendar-scroll">
        <div className="calendar-grid">
          {weekdays.map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
          {week.map(({ fecha, day }, index) => {
            const events = ordered.filter((item) => item.fecha === fecha);
            return (
              <div className={`calendar-day${fecha === activeDate ? " calendar-day-selected" : ""}`} key={fecha}>
                <button type="button" className={`calendar-day-number${fecha === today ? " calendar-today" : ""}`} aria-pressed={fecha === activeDate}
                  aria-label={`${formatFullDate(fecha)}, ${events.length} sesiones`} onClick={() => onSelectDate(fecha)}>
                  {/* El nombre del día solo se ve en celular, donde la semana es una lista hacia abajo */}
                  <span className="calendar-day-name" aria-hidden="true">{weekdays[index]}</span>{day}
                  {/* Solo en la franja plegada del celular */}
                  <span className={`calendar-day-count${events.length ? "" : " is-empty"}`} aria-hidden="true">{events.length || "·"}</span>
                </button>
                {events.map((sesion) => (
                  <button type="button" className={`calendar-event ${sesion.estado.toLowerCase()}`} key={sesion.id} onClick={() => onOpen(sesion)}
                    title={`${sesion.tatuador} · ${sesion.puesto} · ${sesion.horaInicio}–${sesion.horaFin} · ${sesion.estado}${sesion.total > 1 ? ` · sesión ${sesion.numero} de ${sesion.total}` : ""}`}>
                    <span className="calendar-event-time">{sesion.horaInicio}–{sesion.horaFin}</span>
                    <span className="calendar-event-place">{sesion.puesto}</span>
                    <strong>{sesion.tatuador}</strong>
                  </button>
                ))}
                {events.length === 0 && <p className="calendar-day-empty">Sin sesiones</p>}
              </div>
            );
          })}
        </div>
      </div>
      <button type="button" className="calendar-week-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Ocultar sesiones de la semana" : `Ver sesiones de la semana (${week.reduce((total, { fecha }) => total + ordered.filter((item) => item.fecha === fecha).length, 0)})`}
        <span aria-hidden="true">{open ? " ▴" : " ▾"}</span>
      </button>
      <div className="calendar-legend" aria-label="Estados de reservas">
        {reservationStatuses.map(({ estado }) => <span key={estado} className={`reserva-estado ${estado.toLowerCase()}`}>{estado}</span>)}
      </div>
    </section>
  );
}
