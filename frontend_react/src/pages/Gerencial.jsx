import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useReservations from "../hooks/useReservations";
import { authRequest } from "../services/authService";
import { RENT_STATUS, formatMonth, formatMonthShort, rentDetail } from "../utils/arriendos";
import RentKpis from "../components/RentKpis";
import LoadingScreen from "../components/LoadingScreen";
import BarList from "../components/charts/BarList";
import ColumnChart from "../components/charts/ColumnChart";
import { DataTable, SessionList, SimpleLegend } from "../components/DashboardParts";
import { hoursLabel } from "../utils/chartLabels";
import { timeInSantiago, todayInSantiago } from "../utils/calendar";
import {
  artistLeaderboard, artistRanking, averageTicket, hoursByPuesto, rangeSummary, rentByModality, sessionsToClose, upcomingSessions,
} from "../utils/dashboard";
import { formatPrice, formatPriceCompact } from "../utils/format";
import {
  PERIOD_PRESETS, activePreset, customMonthOptions, monthsBetween, periodLabel, periodMonths, periodNoun, periodRange, shiftPeriod,
} from "../utils/period";
import "./Gerencial.css";

import Notice from "../components/Notice";
const HISTORY_MONTHS = 6;

// Arriendo del mes y de los `historyMonths` meses que terminan en él (para el gráfico). Se vuelve a pedir al cambiar
// de mes o de cantidad, o cuando cambian las sesiones (refreshKey), porque los turnos y días del Rotativo y Guest dependen de ellas.
function useRent(mes, historyMonths, refreshKey) {
  const key = `${mes}|${historyMonths}`;
  const [state, setState] = useState({ key: null, data: null, history: null, error: "" });
  useEffect(() => {
    let active = true;
    Promise.all([
      authRequest(`/api/arriendos?mes=${encodeURIComponent(mes)}`),
      authRequest(`/api/arriendos/historial?hasta=${encodeURIComponent(mes)}&meses=${historyMonths}`),
    ])
      .then(([data, history]) => { if (active) setState({ key, data, history, error: "" }); })
      .catch((cause) => { if (active) setState((current) => ({ ...current, error: cause.message })); });
    return () => { active = false; };
  }, [key, mes, historyMonths, refreshKey]);
  return state.key === key ? state : { ...state, data: null, history: null };
}

const RENT_PAGE_SIZE = 6;
const RENT_VIEWS = [
  { id: "por-cobrar", label: "Por cobrar", match: (fila) => fila.saldo > 0 },
  { id: "pagados", label: "Pagados", match: (fila) => fila.saldo <= 0 },
  { id: "todos", label: "Todos", match: () => true },
];
const TOP_PUESTOS = 6;

// "Personalizado": desde qué mes y hasta qué mes (ambos incluidos). Parte con los meses que se están viendo.
// Esc o "Cancelar" lo cierran sin cambiar nada.
function CustomPeriod({ id, today, meses, onApply, onClose }) {
  const options = customMonthOptions(today);
  const inList = (value, fallback) => (options.some((item) => item.value === value) ? value : fallback);
  const [desde, setDesde] = useState(inList(meses[0], options.at(-1).value));
  const [hasta, setHasta] = useState(inList(meses.at(-1), options[0].value));
  const invalid = desde > hasta;
  return (
    <form id={id} className="period-custom" aria-label="Período personalizado"
      onSubmit={(event) => { event.preventDefault(); if (!invalid) onApply(desde, hasta); }}
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
      <label>Desde
        <select value={desde} onChange={(event) => setDesde(event.target.value)} autoFocus>
          {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label>Hasta
        <select value={hasta} onChange={(event) => setHasta(event.target.value)}>
          {options.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <div className="period-custom-actions">
        <button type="button" className="reservation-button reservation-button-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="reservation-button">Aplicar</button>
      </div>
      {invalid && <p className="period-custom-error" role="alert">"Desde" tiene que ser antes de "Hasta".</p>}
    </form>
  );
}

// Cobro de cada tatuador en el mes: barra de lo pagado frente a lo que debe, de mayor a menor saldo.
// Pestañas (por cobrar / pagados / todos) y de a 6 por página, para que no sea una lista larga.
function RentByArtist({ filas }) {
  const [view, setView] = useState("por-cobrar");
  const [page, setPage] = useState(1);
  if (!filas.length) return <p className="gerencial-empty">No hay tatuadores con arriendo en el mes.</p>;

  const ordered = [...filas].sort((a, b) => b.saldo - a.saldo || a.tatuador.localeCompare(b.tatuador, "es"));
  const counts = Object.fromEntries(RENT_VIEWS.map((item) => [item.id, ordered.filter(item.match).length]));
  const visible = ordered.filter(RENT_VIEWS.find((item) => item.id === view).match);
  const totalPages = Math.max(1, Math.ceil(visible.length / RENT_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = visible.slice((currentPage - 1) * RENT_PAGE_SIZE, currentPage * RENT_PAGE_SIZE);
  const chooseView = (id) => { setView(id); setPage(1); };

  return <>
    <div className="gerencial-tabs" role="group" aria-label="Tatuadores por estado del arriendo">
      {RENT_VIEWS.map((item) => (
        <button key={item.id} type="button" aria-pressed={view === item.id} onClick={() => chooseView(item.id)}
          className={`gerencial-tab gerencial-tab--${item.id}${view === item.id ? " is-active" : ""}`}>
          {item.label}<span className="gerencial-tab-count">{counts[item.id]}</span>
        </button>
      ))}
    </div>
    {pageItems.length === 0
      ? <p className="gerencial-empty">{view === "por-cobrar" ? "Todos los tatuadores pagaron su arriendo del mes." : "Ningún tatuador ha completado su pago del mes."}</p>
      : (
        <ul className="rent-artists">
          {pageItems.map((fila) => {
            const status = RENT_STATUS[fila.estado] ?? RENT_STATUS.pendiente;
            const share = fila.cargo > 0 ? Math.min(100, (fila.pagado / fila.cargo) * 100) : 0;
            return (
              <li key={fila.tatuadorId}>
                <div className="rent-artists-head">
                  <span className="rent-artists-name">{fila.tatuador}<small>{fila.modalidad ?? "Sin modalidad"} · {rentDetail(fila)}</small></span>
                  <span className={`rent-status rent-status--${status.tone}`}>{status.label}</span>
                </div>
                <div className="rent-artists-bar" role="img" aria-label={`${fila.tatuador}: pagó ${formatPrice(fila.pagado)} de ${formatPrice(fila.cargo)}`}>
                  <span style={{ width: `${share}%` }} />
                </div>
                <p className="rent-artists-amount">
                  <strong>{formatPrice(fila.pagado)}</strong> / {formatPrice(fila.cargo)}
                  {fila.saldo > 0 && <span className="rent-artists-due"> · debe {formatPrice(fila.saldo)}</span>}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    {totalPages > 1 && (
      <nav className="gerencial-pagination" aria-label="Páginas de cobro por tatuador">
        <button type="button" className="reservation-button reservation-button-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
        <span aria-live="polite">Página {currentPage} de {totalPages}</span>
        <button type="button" className="reservation-button reservation-button-secondary" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Siguiente</button>
      </nav>
    )}
  </>;
}

// Dashboard gerencial (solo admin). Lo principal es el arriendo que pagan los tatuadores, el ingreso del
// estudio; después la operación (sesiones por cerrar, próximas, uso de los puestos) y, al final, las ventas.
export default function Gerencial({ user }) {
  const { reservas, archivadas, sesiones, puestos, loading, error, reload, changeSessionStatus } = useReservations(user);
  // Para las ventas también cuentan las sesiones completadas de reservas borradas (historial).
  const conHistorial = useMemo(() => [...reservas, ...archivadas], [reservas, archivadas]);
  const today = todayInSantiago();
  // Período elegido (hoy, semana, este mes, mes pasado o personalizado: desde un mes hasta otro). Ventas, tatuadores y
  // uso de puestos usan su rango exacto; el arriendo se cobra por mes, así que muestra el mes del período (con varios
  // meses, el último y la suma de todos). El gráfico "Arriendo por mes" muestra los meses elegidos (o los 6 últimos).
  const [period, setPeriod] = useState(() => PERIOD_PRESETS.find((item) => item.id === "mes").make(today));
  const [customOpen, setCustomOpen] = useState(false);
  const { desde, hasta } = periodRange(period);
  const meses = periodMonths(period);
  const mes = meses.at(-1);
  const label = periodLabel(period);
  const noun = periodNoun(period);
  const preset = activePreset(period, today);
  const historyMonths = period.tipo === "meses" && meses.length > 1 ? meses.length : HISTORY_MONTHS;
  const rent = useRent(mes, historyMonths, reservas);
  const rentPeriodo = rent.history?.filter((item) => meses.includes(item.periodo)) ?? [];
  const rentSuma = (campo) => rentPeriodo.reduce((total, item) => total + item[campo], 0);

  const filas = useMemo(() => rent.data?.filas ?? [], [rent.data]);
  const conSaldo = filas.filter((fila) => fila.saldo > 0).length;
  const porModalidad = useMemo(() => rentByModality(filas), [filas]);
  const horas = useMemo(() => hoursByPuesto(sesiones, puestos, desde, hasta), [sesiones, puestos, desde, hasta]);
  const usados = horas.filter((item) => item.horas > 0);
  const sinUso = horas.filter((item) => item.horas === 0);
  const totalHoras = horas.reduce((sum, item) => sum + item.horas, 0);
  const hora = timeInSantiago();
  const porCerrar = useMemo(() => sessionsToClose(sesiones, today, hora), [sesiones, today, hora]);
  const proximas = useMemo(() => upcomingSessions(sesiones, today, hora, 7), [sesiones, today, hora]);
  const ventas = useMemo(() => rangeSummary(conHistorial, desde, hasta), [conHistorial, desde, hasta]);
  const ticket = useMemo(() => averageTicket(reservas), [reservas]);
  const ranking = useMemo(() => artistRanking(conHistorial, desde, hasta, { desde, hasta }), [conHistorial, desde, hasta]);
  const leaderboard = useMemo(() => artistLeaderboard(reservas, desde, hasta), [reservas, desde, hasta]);
  const [allPuestos, setAllPuestos] = useState(false);
  const puestosVisibles = allPuestos ? usados : usados.slice(0, TOP_PUESTOS);

  return (
    <section className="gerencial-page">
      <h1>Dashboard gerencial</h1>
      <p className="dashboard-description">
        El arriendo que pagan los tatuadores según su modalidad es el ingreso principal del estudio.
      </p>

      {loading && <LoadingScreen message="Cargando métricas…" />}
      {error && <Notice tone="danger" action={<button type="button" className="reservation-button reservation-button-secondary" onClick={reload}>Reintentar</button>}>{error}</Notice>}

      {!loading && !error && <>
        {/* Filtro de período: una sola fila, arriba de todo lo que afecta */}
        <div className="gerencial-period">
          <div className="period-presets" role="group" aria-label="Período del dashboard">
            {PERIOD_PRESETS.map((item) => (
              <button key={item.id} type="button" aria-pressed={preset === item.id} onClick={() => { setPeriod(item.make(today)); setCustomOpen(false); }}
                className={`period-preset${preset === item.id ? " is-active" : ""}`}>{item.label}</button>
            ))}
            <button type="button" aria-pressed={preset === "meses"} aria-expanded={customOpen} aria-controls="period-custom"
              onClick={() => setCustomOpen((value) => !value)} className={`period-preset${preset === "meses" ? " is-active" : ""}`}>
              Personalizado <span aria-hidden="true">▾</span>
            </button>
          </div>
          {customOpen && (
            <CustomPeriod id="period-custom" today={today} meses={period.tipo === "meses" ? meses : [mes]}
              onApply={(desdeMes, hastaMes) => { setPeriod(monthsBetween(desdeMes, hastaMes)); setCustomOpen(false); }}
              onClose={() => setCustomOpen(false)} />
          )}
          <div className="period-nav" role="group" aria-label="Moverse en el tiempo">
            <button type="button" className="reservation-button reservation-button-secondary" onClick={() => setPeriod(shiftPeriod(period, -1))} aria-label="Período anterior">‹</button>
            <p className="gerencial-period-label" aria-live="polite">{label}</p>
            <button type="button" className="reservation-button reservation-button-secondary" onClick={() => setPeriod(shiftPeriod(period, 1))} aria-label="Período siguiente">›</button>
          </div>
        </div>

        <section className="gerencial-rent" aria-labelledby="gerencial-rent-title">
          <header className="gerencial-rent-header">
            <h2 id="gerencial-rent-title">Arriendo de {formatMonth(mes)}</h2>
            {period.tipo === "meses" && rentPeriodo.length > 0 && (
              <p className="gerencial-rent-extra">En los {meses.length} meses: <strong>{formatPrice(rentSuma("pagado"))}</strong> cobrado de {formatPrice(rentSuma("cargo"))}</p>
            )}
            {(period.tipo === "dia" || period.tipo === "semana") && <p className="gerencial-rent-extra">El arriendo se cobra por mes</p>}
          </header>
          {rent.error
            ? <p className="gerencial-empty">{rent.error}</p>
            : <RentKpis totales={rent.data?.totales ?? null} tatuadores={filas.length} conSaldo={conSaldo} pendingLink={`/arriendos?mes=${mes}`} />}
        </section>

        {/* Arriendo: cómo va el mes frente a los anteriores, por modalidad y por tatuador */}
        <div className="gerencial-grid gerencial-grid--rent">
          <article className="chart-card">
            <header>
              <h2>Arriendo por mes</h2>
              <p>{period.tipo === "meses" ? label : `Últimos ${HISTORY_MONTHS} meses hasta ${formatMonth(mes)}`} · cobrado frente a lo estimado</p>
            </header>
            {rent.history ? <>
              <SimpleLegend items={[{ label: "Cobrado", className: "simple-legend-swatch--bar" }, { label: "Estimado", className: "simple-legend-swatch--target" }]} />
              <ColumnChart
                ariaLabel={`Arriendo cobrado y estimado de los últimos ${historyMonths} meses`}
                seriesLabel="Cobrado"
                targetLabel="estimado"
                format={formatPrice}
                formatAxis={formatPriceCompact}
                data={rent.history.map((item) => ({
                  key: item.periodo,
                  label: formatMonthShort(item.periodo),
                  tooltipLabel: formatMonth(item.periodo),
                  value: item.pagado,
                  target: item.cargo,
                  // Con varios meses todos son del período: se destaca el último, el del arriendo de arriba
                  highlight: item.periodo === mes,
                }))}
              />
              <DataTable caption="Arriendo por mes" columns={["Mes", "Estimado", "Cobrado", "Pendiente"]}
                rows={rent.history.map((item) => [formatMonth(item.periodo), formatPrice(item.cargo), formatPrice(item.pagado), formatPrice(item.pendiente)])} />
            </> : !rent.error && <p className="gerencial-empty">Cargando…</p>}
          </article>

          <article className="chart-card">
            <header>
              <h2>Arriendo por modalidad</h2>
              <p>Estimado de {formatMonth(mes)} según la modalidad de cada tatuador</p>
            </header>
            {porModalidad.some((item) => item.cargo > 0) ? <>
              <BarList ariaLabel="Arriendo estimado por modalidad" format={formatPrice}
                data={porModalidad.filter((item) => item.cargo > 0).map((item) => ({
                  key: item.modalidad, label: `${item.modalidad} (${item.tatuadores})`, value: item.cargo,
                }))} />
              <DataTable caption="Arriendo por modalidad" columns={["Modalidad", "Tatuadores", "Estimado", "Cobrado"]}
                rows={porModalidad.map((item) => [item.modalidad, item.tatuadores, formatPrice(item.cargo), formatPrice(item.pagado)])} />
            </> : <p className="gerencial-empty">{rent.data ? "No hay arriendo estimado este mes." : "Cargando…"}</p>}

            {/* Leaderboard: los tatuadores con más trabajo del período, en la misma tarjeta */}
            <section className="leaderboard" aria-labelledby="leaderboard-title">
              <h3 id="leaderboard-title">Tatuadores {noun}</h3>
              <p className="leaderboard-help">Sesiones completadas y agendadas · {label}</p>
              {leaderboard.length ? (
                <ol className="leaderboard-list">
                  {leaderboard.map((item, index) => (
                    <li key={item.id} className={index < 3 ? `leaderboard-item leaderboard-item--${index + 1}` : "leaderboard-item"}>
                      <span className="leaderboard-rank" aria-hidden="true">{index + 1}</span>
                      <span className="leaderboard-name">{item.nombre}
                        <small>{item.sesiones} {item.sesiones === 1 ? "sesión" : "sesiones"} · {item.completadas} {item.completadas === 1 ? "completada" : "completadas"}</small>
                      </span>
                      <span className="leaderboard-amount">{formatPrice(item.monto)}</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="gerencial-empty">No hay sesiones en este período.</p>}
            </section>
          </article>

          <article className="chart-card chart-card--wide">
            <header className="chart-card-header--link">
              <div>
                <h2>Cobro por tatuador</h2>
                <p>Lo pagado frente a lo que debe en {formatMonth(mes)}</p>
              </div>
              <Link to={`/arriendos?mes=${mes}`} className="gerencial-rent-link">Ver arriendos</Link>
            </header>
            {rent.data ? <RentByArtist key={mes} filas={filas} /> : !rent.error && <p className="gerencial-empty">Cargando…</p>}
          </article>
        </div>

        {/* Operación: lo que hay que hacer ahora (cerrar sesiones), lo que viene y el uso de los puestos */}
        <section className="gerencial-ops" aria-labelledby="gerencial-ops-title">
          <h2 id="gerencial-ops-title" className="gerencial-section-title">Operación del estudio</h2>
          <div className="gerencial-grid gerencial-grid--ops">
            <article className="chart-card">
              <header>
                <h2>Sesiones por cerrar</h2>
                <p>Ya terminaron y siguen como Programadas</p>
              </header>
              <p className={`gerencial-count${porCerrar.length ? " gerencial-count--alert" : ""}`}>{porCerrar.length}</p>
              <SessionList items={porCerrar} empty="Todas las sesiones pasadas están cerradas."
                onClose={(item, estado) => changeSessionStatus(item.reservaId, item.id, estado)} />
            </article>

            <article className="chart-card">
              <header>
                <h2>Próximas sesiones</h2>
                <p>Programadas para los próximos 7 días</p>
              </header>
              <SessionList items={proximas} empty="No hay sesiones programadas en los próximos 7 días." />
            </article>

            <article className="chart-card">
              <header>
                <h2>Uso de los puestos</h2>
                <p>Horas agendadas · {label} · {hoursLabel(totalHoras)} en total{!allPuestos && usados.length > TOP_PUESTOS ? " · los más usados" : ""}</p>
              </header>
              {usados.length
                ? <BarList ariaLabel="Horas agendadas por puesto en el período" format={hoursLabel}
                  data={puestosVisibles.map((item) => ({ key: item.id, label: item.nombre, value: item.horas }))} />
                : <p className="gerencial-empty">No hay sesiones agendadas en este período.</p>}
              {usados.length > TOP_PUESTOS && (
                <button type="button" className="gerencial-more" aria-expanded={allPuestos} onClick={() => setAllPuestos((value) => !value)}>
                  {allPuestos ? "Ver solo los más usados" : `Ver los ${usados.length} puestos con horas`}
                </button>
              )}
              {sinUso.length > 0 && (
                <p className="gerencial-note">
                  Sin sesiones: {sinUso.map((item) => item.nombre.replace("Puesto ", "")).join(", ")} ({sinUso.length} {sinUso.length === 1 ? "puesto" : "puestos"})
                </p>
              )}
            </article>
          </div>
        </section>

        {/* Ventas: referencia, al final y compacto. Cada tatuador ve las suyas en detalle en "Mi panel". */}
        <section className="gerencial-sales" aria-labelledby="gerencial-sales-title">
          <h2 id="gerencial-sales-title" className="gerencial-section-title">Ventas de los tatuadores <span>(referencia)</span></h2>
          <div className="gerencial-sales-grid">
            <div className="gerencial-sales-kpis">
              <article className="kpi kpi--compact">
                <p className="kpi-label">Vendido {noun}</p>
                <p className="kpi-value">{formatPrice(ventas.ganancias)}</p>
                <p className="kpi-delta">{ventas.completadas} sesiones completadas</p>
              </article>
              <article className="kpi kpi--compact">
                <p className="kpi-label">Por realizar {noun}</p>
                <p className="kpi-value">{formatPrice(ventas.porCobrar)}</p>
                <p className="kpi-delta">{ventas.programadas} sesiones programadas</p>
              </article>
              <article className="kpi kpi--compact">
                <p className="kpi-label">Ticket promedio</p>
                <p className="kpi-value">{formatPrice(ticket)}</p>
                <p className="kpi-delta">Precio medio por reserva</p>
              </article>
            </div>
            <article className="chart-card">
              <header>
                <h2>Ventas por tatuador</h2>
                <p>Sesiones completadas · {label}</p>
              </header>
              {ranking.some((item) => item.ganancias > 0) ? (
                <div className="ranking-scroll">
                  <table className="ranking-table ranking-table--compact">
                    <thead>
                      <tr>
                        <th scope="col">Tatuador</th>
                        <th scope="col" className="ranking-num">Vendido</th>
                        <th scope="col" className="ranking-num">Sesiones</th>
                        <th scope="col" className="ranking-num">Promedio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ranking.filter((item) => item.ganancias > 0).map((item) => (
                        <tr key={item.id}>
                          <td><span className="ranking-name">{item.nombre}</span></td>
                          <td className="ranking-num ranking-strong">{formatPrice(item.ganancias)}</td>
                          <td className="ranking-num">{item.sesiones}</td>
                          <td className="ranking-num">{formatPrice(item.promedioSesion)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="gerencial-empty">No hay sesiones completadas en este período.</p>}
            </article>
          </div>
        </section>
      </>}
    </section>
  );
}
