import { useEffect, useMemo, useState } from "react";
import { authRequest } from "../services/authService";
import { reservationsRepository } from "../services/reservationsRepository";
import LoadingScreen from "../components/LoadingScreen";
import { flattenSessions, isArchived } from "../utils/sessions";
import { todayInSantiago, timeInSantiago } from "../utils/calendar";
import { PUESTO_TIPOS, maxTitulares, puestoBlockReason, puestoDay, puestoOccupancy, titularPuesto, upcomingSessions } from "../utils/puestos";
import { formatShortWeekdayDate } from "../utils/format";
import PuestoTipoBadge from "../components/PuestoTipoBadge";
import PuestoEditModal from "../components/PuestoEditModal";
import ReservationModal from "../components/ReservationModal";
import useConfirm from "../hooks/useConfirm";
import useAutoRefresh from "../hooks/useAutoRefresh";
import "./Espacios.css";

import Notice from "../components/Notice";
const isHabilitado = (estado) => String(estado ?? "").trim().toLowerCase() === "habilitado";

// Lista de sesiones para los avisos: "mié 18-11 · 10:00–13:00 · Jaimito". Muestra hasta 5.
function sessionItems(sesiones, withArtist) {
  const items = sesiones.slice(0, 5).map((item) =>
    `${formatShortWeekdayDate(item.fecha)} · ${item.horaInicio}–${item.horaFin}${withArtist ? ` · ${item.tatuador}` : ""}`);
  if (sesiones.length > 5) items.push(`y ${sesiones.length - 5} más`);
  return items;
}

const sessionCount = (total) => `${total} ${total === 1 ? "sesión agendada" : "sesiones agendadas"}`;

// Admin y recepción: estado de cada espacio y quién lo está usando en este momento.
// La tarjeta muestra el estado; tipo, estado y titulares se cambian en la ventana "Editar"
// (con avisos para no pasar a Mantenimiento un espacio con una sesión en curso sin saberlo).
export default function Espacios({ user }) {
  const [puestos, setPuestos] = useState([]);
  const [estados, setEstados] = useState([]);
  const [sesiones, setSesiones] = useState([]);
  const [tatuadores, setTatuadores] = useState([]);
  const [occupancyError, setOccupancyError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(() => new Date());
  const [editingId, setEditingId] = useState(null);
  // Tatuador: Espacios de solo lectura; "Agendar aquí" abre Crear reserva con ese puesto elegido.
  const readOnly = user?.role === "tatuador";
  const [catalogos, setCatalogos] = useState({ tatuadores: [] });
  const [bookingId, setBookingId] = useState(null);
  const [confirm, confirmModal] = useConfirm();

  async function load() {
    const [rows, states, catalogs] = await Promise.all([
      // La lista de estados solo sirve para editar (y la API la reserva a admin y recepción).
      authRequest("/api/puestos"), readOnly ? Promise.resolve([]) : authRequest("/api/puestos/estados"), reservationsRepository.catalogs(),
    ]);
    setPuestos(rows);
    setEstados(states);
    setTatuadores(catalogs.tatuadores ?? []);
    setCatalogos(catalogs);
    // Si fallan las reservas, los espacios se siguen mostrando; solo falta la ocupación.
    try {
      // Las reservas del historial (borradas) no ocupan puestos.
      setSesiones(flattenSessions((await reservationsRepository.list(user)).filter((reserva) => !isArchived(reserva))));
      setOccupancyError("");
    } catch {
      setOccupancyError("No se pudo cargar la ocupación actual de los espacios.");
    }
  }

  useEffect(() => {
    Promise.resolve().then(load).catch((cause) => setError(cause.message)).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recarga en segundo plano cada minuto y al volver a la pestaña (pausada mientras se guarda un cambio).
  useAutoRefresh(load, { enabled: !loading && !savingId });

  // Actualiza "ahora" cada minuto para que la ocupación no quede desfasada.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const fecha = todayInSantiago(now);
  const hora = timeInSantiago(now);
  const items = useMemo(
    () => puestos.map((puesto) => ({ puesto, ...puestoOccupancy(sesiones, puesto.id, fecha, hora) })),
    [puestos, sesiones, fecha, hora],
  );
  const habilitados = items.filter(({ puesto }) => puesto.disponible).length;
  const ocupados = items.filter(({ actual }) => actual).length;

  // Tatuadores activos que todavía no son titulares de ningún puesto (cada uno tiene como máximo uno).
  const libres = useMemo(() => {
    const ocupados = new Set(puestos.flatMap((puesto) => (puesto.titulares ?? []).map((titular) => String(titular.id))));
    return tatuadores.filter((tatuador) => !ocupados.has(String(tatuador.id)));
  }, [puestos, tatuadores]);

  // Guarda un cambio y recarga el listado; el mensaje de error viene del servidor (cupo, titular repetido, etc.).
  // Devuelve true si el cambio se guardó.
  async function run(puestoId, request, success) {
    if (savingId) return false;
    setSavingId(puestoId); setError(""); setMessage("");
    try {
      await request();
      setMessage(success);
      try { await load(); } catch { setError("El cambio se guardó, pero no se pudo actualizar el listado. Recarga la página."); }
      return true;
    } catch (cause) {
      setError(cause.message);
      return false;
    } finally {
      setSavingId("");
    }
  }

  const puestoPath = (puesto) => `/api/puestos/${encodeURIComponent(puesto.id)}`;

  // Sesiones del puesto que aún no terminan, calculadas al momento de confirmar. null si no se cargaron las reservas.
  const pendingSessions = (puesto) => occupancyError
    ? null
    : upcomingSessions(sesiones, puesto.id, todayInSantiago(), timeInSantiago());

  async function changeType(puesto, tipo) {
    const titulares = puesto.titulares ?? [];
    if (titulares.length > maxTitulares(tipo)) {
      setMessage("");
      setError(`${puesto.nombre} tiene ${titulares.length} titular(es) y un puesto ${tipo} admite ${maxTitulares(tipo)}. Quita titulares antes de cambiar el tipo.`);
      return;
    }
    // Al pasar de un puesto abierto a Full/Compartido (solo titulares) o a Guest (solo tatuadores Guest),
    // avisa de las sesiones ya agendadas que no cumplirían la regla nueva.
    const restringe = (maxTitulares(puesto.tipo) === 0 && maxTitulares(tipo) > 0) || (tipo === "Guest" && puesto.tipo !== "Guest");
    if (restringe) {
      const ids = new Set(titulares.map((titular) => String(titular.id)));
      const modalidades = new Map(tatuadores.map((item) => [String(item.id), String(item.modalidad ?? "").toLowerCase()]));
      const cumple = (item) => tipo === "Guest" ? modalidades.get(String(item.tatuadorId)) === "guest" : ids.has(String(item.tatuadorId));
      const ajenas = pendingSessions(puesto)?.filter((item) => !cumple(item)) ?? null;
      if (ajenas === null || ajenas.length) {
        const ok = await confirm(ajenas === null ? {
          title: `Cambiar ${puesto.nombre} a ${tipo}`,
          message: `No se pudo comprobar si ${puesto.nombre} tiene sesiones agendadas.`,
          question: `¿Cambiarlo a ${tipo} de todos modos?`,
          confirmLabel: `Cambiar a ${tipo}`,
        } : {
          title: `Cambiar ${puesto.nombre} a ${tipo}`,
          message: `${puesto.nombre} tiene ${sessionCount(ajenas.length)} de tatuadores que no son ${tipo === "Guest" ? "Guest" : "sus titulares"}:`,
          items: sessionItems(ajenas, true),
          note: `Si lo cambias a ${tipo}, esas sesiones se mantienen en este puesto, pero no se podrán agendar sesiones nuevas de esos tatuadores. Puedes moverlas a otro puesto desde Reservas.`,
          question: "¿Cambiar el tipo de todos modos?",
          confirmLabel: `Cambiar a ${tipo}`,
        });
        if (!ok) return;
      }
    }
    run(puesto.id, () => authRequest(puestoPath(puesto), { method: "PATCH", body: JSON.stringify({ tipo }) }),
      `${puesto.nombre} ahora es ${tipo}.`);
  }

  function addTitular(puesto, tatuadorId) {
    if (!tatuadorId) return;
    const nombre = tatuadores.find((item) => String(item.id) === String(tatuadorId))?.nombre ?? "El tatuador";
    run(puesto.id, () => authRequest(`${puestoPath(puesto)}/titulares`, { method: "POST", body: JSON.stringify({ tatuadorId }) }),
      `${nombre} es titular de ${puesto.nombre}.`);
  }

  async function removeTitular(puesto, titular) {
    const propias = pendingSessions(puesto)?.filter((item) => String(item.tatuadorId) === String(titular.id)) ?? null;
    const base = {
      title: "Quitar titular",
      question: `¿Quitar a ${titular.nombre} como titular de ${puesto.nombre}?`,
      confirmLabel: "Quitar titular",
      tone: "danger",
    };
    const ok = await confirm(propias === null
      ? { ...base, message: `No se pudo comprobar si ${titular.nombre} tiene sesiones agendadas en ${puesto.nombre}.` }
      : propias.length
        ? {
          ...base,
          message: `${titular.nombre} tiene ${sessionCount(propias.length)} en ${puesto.nombre}:`,
          items: sessionItems(propias, false),
          note: "Si lo quitas como titular, esas sesiones se mantienen en este puesto. Puedes moverlas a otro puesto desde Reservas.",
        }
        : base);
    if (!ok) return;
    run(puesto.id, () => authRequest(`${puestoPath(puesto)}/titulares/${encodeURIComponent(titular.id)}`, { method: "DELETE" }),
      `${titular.nombre} ya no es titular de ${puesto.nombre}.`);
  }

  async function changeState({ puesto, actual }, estadoId) {
    if (savingId) return;
    const estado = estados.find((item) => String(item.id) === String(estadoId))?.estado ?? "";
    if (actual && !isHabilitado(estado)) {
      const ok = await confirm({
        title: `Cambiar ${puesto.nombre} a ${estado}`,
        message: `${puesto.nombre} está ocupado ahora por ${actual.tatuador} hasta las ${actual.horaFin}.`,
        note: "La sesión en curso se conserva, pero no se podrán agendar sesiones nuevas.",
        question: `¿Cambiar a ${estado} de todos modos?`,
        confirmLabel: `Cambiar a ${estado}`,
      });
      if (!ok) return;
    }
    await run(puesto.id, () => authRequest(puestoPath(puesto), { method: "PATCH", body: JSON.stringify({ estadoId: Number(estadoId) }) }),
      `${puesto.nombre} quedó en estado ${estado}.`);
  }

  // Puesto que se está editando: se busca en `items` para mostrar siempre los datos recién recargados.
  const editingItem = editingId ? items.find(({ puesto }) => String(puesto.id) === String(editingId)) ?? null : null;
  const propio = readOnly ? titularPuesto(puestos, user.id) : null;
  const modalidad = catalogos.tatuadores?.find((item) => String(item.id) === String(user?.id))?.modalidad ?? "";
  const ordenados = propio ? [...items].sort((a, b) => (b.puesto.id === propio.id) - (a.puesto.id === propio.id)) : items;

  async function saveBooking(reserva) {
    await reservationsRepository.save(user, reserva);
    const nombre = puestos.find((puesto) => String(puesto.id) === String(bookingId))?.nombre ?? "el puesto";
    setMessage(`Reserva creada en ${nombre}.`);
    try { await load(); } catch { /* se ve en la próxima recarga */ }
  }

  return (
    <section className="espacios-page">
      <h1>Espacios</h1>
      <p className="dashboard-description">
        {readOnly
          ? "Qué puestos están libres ahora y cómo viene su día. En los que puedes usar, «Agendar aquí» abre una reserva con ese puesto."
          : "Estado de cada puesto: si acepta sesiones, si está ocupado ahora y quién es su titular. Con «Editar» se cambia el tipo, el estado y los titulares."}
      </p>
      {error && !editingItem && <Notice tone="danger">{error}</Notice>}
      {message && !editingItem && <Notice tone="ok">{message}</Notice>}

      {loading ? <LoadingScreen message="Cargando espacios…" /> : <>
        <ul className="espacios-summary" aria-label="Resumen de espacios">
          <li>{items.length} espacios</li>
          <li className="espacios-summary-ok">{habilitados} habilitados</li>
          <li className="espacios-summary-off">{items.length - habilitados} no disponibles</li>
          <li className="espacios-summary-busy">{ocupados} ocupados ahora</li>
        </ul>
        {occupancyError && <Notice tone="warning">{occupancyError}</Notice>}

        <ul className="espacios-grid">
          {ordenados.map((item) => {
            const { puesto, actual, proxima } = item;
            const titulares = puesto.titulares ?? [];
            const max = maxTitulares(puesto.tipo);
            const dia = puestoDay(sesiones, puesto.id, fecha, hora);
            // Franja de color: rojo si no acepta sesiones, amarillo si está ocupado ahora, verde si está libre.
            const estado = !puesto.disponible ? "off" : actual ? "busy" : "free";
            return (
              <li key={puesto.id} className={`espacio-card espacio-card--${estado}${propio && propio.id === puesto.id ? " espacio-card--mine" : ""}`}>
                <div className="espacio-card-band">
                  <h2>{puesto.nombre}</h2>
                  <span>{estado === "off" ? puesto.estado : estado === "busy" ? "Ocupado" : "Libre"}</span>
                </div>

                <div className="espacio-card-body">
                  {propio && propio.id === puesto.id && <span className="espacio-card-mine" title="Eres titular de este puesto">Tu puesto</span>}
                  <p className="espacio-now">
                    {estado === "off" ? "No acepta sesiones nuevas"
                      : actual ? <><strong>{actual.tatuador}</strong> · hasta las {actual.horaFin}</>
                        : proxima ? <>Próxima <strong>{proxima.horaInicio}</strong> · {proxima.tatuador}</>
                          : "Sin más sesiones hoy"}
                  </p>

                  <div className="espacio-day" role="img"
                    aria-label={dia.sesiones ? `Hoy: ${dia.bloques.map((bloque) => bloque.label).join("; ")}` : "Hoy no tiene sesiones"}>
                    {dia.bloques.map((bloque) => (
                      <span key={bloque.id} className={`espacio-day-block espacio-day-block--${bloque.tono}`}
                        style={{ left: `${bloque.left}%`, width: `${bloque.width}%` }} title={bloque.label} />
                    ))}
                    {dia.ahora !== null && <span className="espacio-day-now" style={{ left: `${dia.ahora}%` }} />}
                  </div>
                  <p className="espacio-day-scale"><span>{dia.desde}</span><span>{dia.sesiones === 1 ? "1 sesión hoy" : `${dia.sesiones} sesiones hoy`}</span><span>{dia.hasta}</span></p>

                  <p className="espacio-holder">
                    <PuestoTipoBadge tipo={puesto.tipo} />
                    <span>
                      {max === 0 ? (puesto.tipo === "Guest" ? "Solo tatuadores Guest" : "Sin titular")
                        : titulares.length ? titulares.map((titular) => titular.nombre).join(", ") : "Titular sin asignar"}
                    </span>
                  </p>

                  <div className="espacio-card-footer">
                    {readOnly ? (() => {
                      // Solo se agenda donde el tatuador puede: habilitado, y si tiene titulares o es Guest, que le corresponda.
                      const motivo = puestoBlockReason(puesto, user.id, modalidad);
                      return motivo
                        ? <span className="espacio-card-reason">{motivo === "Solo titulares" ? "Solo su titular" : motivo === "Solo Guest" ? "Solo tatuadores Guest" : `En ${motivo.toLowerCase()}`}</span>
                        : (
                          <button type="button" className="reservation-button" onClick={() => { setMessage(""); setBookingId(puesto.id); }}
                            aria-label={`Agendar en ${puesto.nombre}`}>
                            Agendar aquí
                          </button>
                        );
                    })() : (
                      <button type="button" className="reservation-button reservation-button-secondary" disabled={Boolean(savingId)}
                        onClick={() => { setError(""); setMessage(""); setEditingId(puesto.id); }}
                        aria-label={`Editar ${puesto.nombre}`}>
                        Editar
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Leyenda: colores de la franja y del día, y tipos de puesto */}
        <div className="espacios-legends">
          <ul className="espacios-legend" aria-label="Colores de la franja y del día">
            <li><span className="espacios-legend-swatch espacios-legend-swatch--free" />Libre</li>
            <li><span className="espacios-legend-swatch espacios-legend-swatch--busy" />Ocupado ahora</li>
            <li><span className="espacios-legend-swatch espacios-legend-swatch--off" />No disponible</li>
            <li className="espacios-legend-sep" aria-hidden="true" />
            <li><span className="espacios-legend-dot espacio-day-block--completada" />Completada</li>
            <li><span className="espacios-legend-dot espacio-day-block--programada" />Programada</li>
            <li><span className="espacios-legend-dot espacio-day-block--pendiente" />Sin cerrar</li>
            <li><span className="espacios-legend-now" />Ahora</li>
          </ul>
          <ul className="espacios-tipos" aria-label="Tipos de puesto">
            {PUESTO_TIPOS.map((tipo) => (
              <li key={tipo.id} title={tipo.descripcion}><PuestoTipoBadge tipo={tipo.id} /><span>{tipo.descripcion}</span></li>
            ))}
          </ul>
        </div>
      </>}

      {editingItem && (
        <PuestoEditModal item={editingItem} estados={estados} libres={libres} saving={Boolean(savingId)}
          error={error} message={message}
          onChangeType={changeType} onChangeState={changeState} onAddTitular={addTitular} onRemoveTitular={removeTitular}
          onClose={() => { setEditingId(null); setError(""); }} />
      )}
      {bookingId && (
        <ReservationModal puestos={puestos} catalogos={catalogos} user={user} reserva={null} sesiones={sesiones}
          initialDate={fecha} initialPuesto={bookingId} onSave={saveBooking} onClose={() => setBookingId(null)} />
      )}
      {confirmModal}
    </section>
  );
}
