import useModalDialog from "../hooks/useModalDialog";
import "./ConfirmModal.css";

// Ventana de confirmación de la app (reemplaza a window.confirm del navegador).
//   title        título de la ventana
//   message      texto principal
//   children     contenido propio (con negritas, colores…) en lugar de message, si hace falta más formato
//   className    clase extra para la ventana (por ejemplo, para cambiar su color)
//   items        lista opcional (por ejemplo, sesiones afectadas)
//   note         aclaración opcional bajo la lista
//   question     pregunta final
//   confirmLabel texto del botón de confirmar
//   cancelLabel  texto del botón de cancelar ("Cancelar" por defecto)
//   tone         "warning" (por defecto) o "danger" para acciones que quitan algo
//   hideCancel   solo un botón: un aviso que se cierra con "confirmLabel" (por ejemplo, un error)
// onResult(true | false): el usuario confirmó o canceló (también con Escape o la ×).
export default function ConfirmModal({ title, message, children, className = "", items = [], note, question, confirmLabel = "Confirmar", cancelLabel = "Cancelar", tone = "warning", hideCancel = false, onResult }) {
  const dialogRef = useModalDialog();
  return (
    <dialog ref={dialogRef} className={`reservation-modal confirm-modal confirm-modal--${tone}${className ? ` ${className}` : ""}`}
      aria-labelledby="confirm-modal-title" aria-describedby="confirm-modal-message"
      onCancel={(event) => { event.preventDefault(); onResult(false); }}>
      <div className="reservation-modal-header">
        <h2 id="confirm-modal-title">{title}</h2>
        <button type="button" className="reservation-modal-close" onClick={() => onResult(false)} aria-label="Cerrar">×</button>
      </div>

      <div id="confirm-modal-message" className="confirm-modal-body">
        {message && <p>{message}</p>}
        {children}
        {items.length > 0 && (
          <ul className="confirm-modal-items">
            {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
          </ul>
        )}
        {note && <p className="confirm-modal-note">{note}</p>}
        {question && <p className="confirm-modal-question">{question}</p>}
      </div>

      <div className="reservation-modal-actions">
        {!hideCancel && <button type="button" className="reservation-button reservation-button-secondary" onClick={() => onResult(false)} autoFocus>{cancelLabel}</button>}
        <button type="button" className={`reservation-button${tone === "danger" ? " reservation-button-danger" : ""}`} onClick={() => onResult(true)} autoFocus={hideCancel}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
