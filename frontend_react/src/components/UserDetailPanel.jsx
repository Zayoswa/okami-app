import { formatDate, formatPrice, formatWeekdayDate } from "../utils/format";
import { formatRut } from "../utils/rut";
import { roleLabel } from "../utils/access";

const RENT_STATE = {
  pagado: { label: "Pagado", tone: "ok" },
  parcial: { label: "Pago parcial", tone: "warn" },
  pendiente: { label: "Pendiente", tone: "danger" },
  falta_minimo: { label: "Falta el mínimo", tone: "danger" },
  sin_cargo: { label: "Sin cargo", tone: "muted" },
  sin_modalidad: { label: "Sin modalidad", tone: "muted" },
};

// Ficha del usuario elegido en la lista de Usuarios: datos de la cuenta y, para un tatuador, su mes.
//   person      { id, nombre, role, activo, creado_en, clave_temporal }
//   modalidad   nombre de su modalidad (tatuador)
//   puesto      puesto del que es titular, o null
//   stats       artistMonthStats(...) o null si no se pudieron cargar las reservas
//   rent        su fila de arriendo del mes (solo admin), o null
//   actions     botones (Editar, Desactivar, Borrar) que arma la página
export default function UserDetailPanel({ person, initials, modalidad, puesto, stats, rent, monthLabel, actions }) {
  const isArtist = person.role === "tatuador";
  const rentState = rent ? RENT_STATE[rent.estado] ?? { label: rent.estado, tone: "muted" } : null;
  return (
    <article className="user-detail" aria-labelledby="user-detail-name">
      <header className="user-detail-header">
        <span className={`user-detail-avatar${person.activo ? "" : " user-detail-avatar--off"}`} aria-hidden="true">{initials}</span>
        <div className="user-detail-heading">
          <h2 id="user-detail-name">{person.nombre}</h2>
          <p className="user-detail-tags">
            <span className={`role-badge role-badge--${person.role}`}>{roleLabel(person.role)}</span>
            {isArtist && <span className="user-chip">{modalidad ?? "Sin modalidad"}</span>}
            {isArtist && (person.rut
              ? <span className="user-chip">RUT {formatRut(person.rut)}</span>
              : <span className="user-chip user-chip--warn" title="Sin RUT no se pueden crear sus consentimientos. Agrégalo con Editar.">Sin RUT</span>)}
            {puesto && <span className="user-chip">Titular de {puesto.nombre}</span>}
            {person.clave_temporal && <span className="user-chip user-chip--pending">Pendiente de activación</span>}
          </p>
        </div>
      </header>

      {person.clave_temporal && person.activo ? (
        <p className="user-detail-access is-pending">
          <span aria-hidden="true" />Pendiente: debe entrar con su contraseña temporal y crear la suya
        </p>
      ) : (
        <p className={`user-detail-access${person.activo ? " is-on" : " is-off"}`}>
          <span aria-hidden="true" />{person.activo ? "Acceso habilitado: puede iniciar sesión" : "Acceso desactivado: no puede iniciar sesión"}
        </p>
      )}

      {isArtist && (
        <>
          <h3 className="user-detail-section">{monthLabel}</h3>
          {stats ? (
            <dl className="user-detail-stats">
              <div><dt>Sesiones del mes</dt><dd>{stats.sesionesMes}</dd><span>{stats.completadasMes} completadas · {stats.programadasMes} programadas</span></div>
              <div><dt>Reservas en curso</dt><dd>{stats.reservasActivas}</dd><span>con sesiones programadas</span></div>
              {rent && (
                <div className="user-detail-rent">
                  <dt>Arriendo del mes</dt>
                  <dd>{formatPrice(rent.pagado)}</dd>
                  <span>pagado de {formatPrice(rent.cargo)}</span>
                  <span className={`user-state user-state--${rentState.tone}`}>{rentState.label}</span>
                </div>
              )}
            </dl>
          ) : <p className="user-detail-note">No se pudieron cargar sus sesiones.</p>}

          <h3 className="user-detail-section">Próxima sesión</h3>
          {stats?.proxima ? (
            <p className="user-detail-next">
              <strong>{formatWeekdayDate(stats.proxima.fecha)} · {stats.proxima.horaInicio} – {stats.proxima.horaFin}</strong>
              <span>{stats.proxima.puesto}{stats.proxima.cliente ? ` · ${stats.proxima.cliente}` : ""}</span>
            </p>
          ) : <p className="user-detail-note">No tiene sesiones programadas.</p>}
        </>
      )}

      {!isArtist && (
        <p className="user-detail-note">
          Recepción gestiona las reservas, los espacios, los consentimientos y el acceso de los tatuadores.
        </p>
      )}

      {person.creado_en && <p className="user-detail-since">En el sistema desde el {formatDate(person.creado_en.slice(0, 10))}</p>}

      {actions && <div className="user-detail-actions">{actions}</div>}
    </article>
  );
}
