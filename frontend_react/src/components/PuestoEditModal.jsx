import useModalDialog from "../hooks/useModalDialog";
import Notice from "./Notice";
import PuestoTipoBadge from "./PuestoTipoBadge";
import { PUESTO_TIPOS, maxTitulares } from "../utils/puestos";

// Ventana "Editar" de un puesto en Espacios: tipo, estado y titulares.
// Cada cambio se guarda al momento con las mismas reglas y confirmaciones de la página
// (onChangeType, onChangeState, onAddTitular, onRemoveTitular); la ventana sigue abierta para ver el resultado.
//   item       { puesto, actual } con los datos ya recargados
//   libres     tatuadores activos que no son titulares de ningún puesto
//   saving     true mientras se guarda un cambio
export default function PuestoEditModal({ item, estados, libres, saving, error, message, onChangeType, onChangeState, onAddTitular, onRemoveTitular, onClose }) {
  const dialogRef = useModalDialog();
  const { puesto } = item;
  const titulares = puesto.titulares ?? [];
  const max = maxTitulares(puesto.tipo);
  const cupo = max - titulares.length;
  // Solo tatuadores sin puesto cuya modalidad coincide con el tipo (Full o Compartido).
  const candidatos = libres.filter((tatuador) => (tatuador.modalidad ?? "").toLowerCase() === puesto.tipo.toLowerCase());

  return (
    <dialog ref={dialogRef} className="reservation-modal puesto-edit" aria-labelledby="puesto-edit-title"
      onCancel={(event) => { if (saving) event.preventDefault(); else onClose(); }}>
      <div className="reservation-modal-header">
        <h2 id="puesto-edit-title">Editar {puesto.nombre}</h2>
        <button type="button" className="reservation-modal-close" onClick={onClose} disabled={saving} aria-label="Cerrar">×</button>
      </div>
      <p className="reservation-modal-description">Cada cambio se guarda al momento.</p>

      {error && <Notice tone="danger" className="notice--compact">{error}</Notice>}
      {message && !error && <Notice tone="ok" className="notice--compact">{message}</Notice>}

      <div className="puesto-edit-grid">
        <label>Tipo
          <select value={puesto.tipo} disabled={saving} onChange={(event) => onChangeType(puesto, event.target.value)}>
            {PUESTO_TIPOS.map((tipo) => <option key={tipo.id} value={tipo.id}>{tipo.id}</option>)}
          </select>
          <small>{PUESTO_TIPOS.find((tipo) => tipo.id === puesto.tipo)?.descripcion}</small>
        </label>
        <label>Estado
          <select value={puesto.estadoId ?? ""} disabled={saving} onChange={(event) => onChangeState(item, event.target.value)}>
            {estados.map((estado) => <option key={estado.id} value={estado.id}>{estado.estado}</option>)}
          </select>
          <small>Si no está Habilitado, no acepta sesiones nuevas.</small>
        </label>
      </div>

      <section className="puesto-edit-titulares" aria-labelledby="puesto-edit-titulares">
        <h3 id="puesto-edit-titulares">Titulares <PuestoTipoBadge tipo={puesto.tipo} /></h3>
        {max === 0 ? (
          <p className="puesto-edit-hint">
            {puesto.tipo === "Guest" ? "Un puesto Guest no tiene titulares: solo lo agendan tatuadores Guest." : "Un puesto Rotativo no tiene titulares: lo usa quien lo agende."}
          </p>
        ) : (
          <>
            {titulares.length ? (
              <ul className="puesto-edit-chips">
                {titulares.map((titular) => (
                  <li key={titular.id}>
                    {titular.nombre}
                    <button type="button" disabled={saving} onClick={() => onRemoveTitular(puesto, titular)}
                      aria-label={`Quitar a ${titular.nombre} de ${puesto.nombre}`}>Quitar</button>
                  </li>
                ))}
              </ul>
            ) : <p className="puesto-edit-hint">Sin titular asignado.</p>}
            {cupo > 0 && (candidatos.length ? (
              <select value="" disabled={saving} onChange={(event) => onAddTitular(puesto, event.target.value)} aria-label={`Agregar titular a ${puesto.nombre}`}>
                <option value="">+ Agregar titular ({cupo === 1 ? "queda 1 cupo" : `quedan ${cupo} cupos`})</option>
                {candidatos.map((tatuador) => <option key={tatuador.id} value={tatuador.id}>{tatuador.nombre}</option>)}
              </select>
            ) : (
              <p className="puesto-edit-hint">No hay tatuadores con modalidad {puesto.tipo} sin puesto. Cambia la modalidad de alguno en Usuarios.</p>
            ))}
          </>
        )}
      </section>

      <div className="reservation-modal-actions">
        <button type="button" className="reservation-button" onClick={onClose} disabled={saving}>Listo</button>
      </div>
    </dialog>
  );
}
