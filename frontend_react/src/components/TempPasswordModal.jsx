import { useState } from "react";
import useModalDialog from "../hooks/useModalDialog";

// Muestra una sola vez la contraseña temporal de una cuenta pendiente, para entregársela a la persona.
// Después no se puede volver a ver (solo generar otra desde su ficha).
//   credential   { nombre, email, claveTemporal, titulo }
//   onClose()    "Listo" (también con Escape o la ×)
export default function TempPasswordModal({ credential, onClose }) {
  const dialogRef = useModalDialog();
  const [copied, setCopied] = useState("");

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("error");
    }
  }

  const instrucciones = `Hola ${credential.nombre}, tu cuenta en Okami está lista.\n`
    + (credential.email ? `Correo: ${credential.email}\n` : "")
    + `Contraseña temporal: ${credential.claveTemporal}\n`
    + "Al entrar por primera vez te pedirá crear tu propia contraseña (de 6 a 16 caracteres).";

  return (
    <dialog ref={dialogRef} className="reservation-modal artists-modal temp-password-modal" aria-labelledby="temp-password-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="reservation-modal-header">
        <h2 id="temp-password-title">{credential.titulo ?? "Cuenta creada"}</h2>
        <button type="button" className="reservation-modal-close" onClick={onClose} aria-label="Cerrar">×</button>
      </div>
      <p className="reservation-modal-description">
        Entrégale a <strong>{credential.nombre}</strong> esta contraseña temporal. Su cuenta queda
        <strong> pendiente</strong> hasta que entre con ella y cree su propia contraseña.
      </p>

      {credential.email && (
        <p className="temp-password-row">
          <span>Correo</span>
          <strong>{credential.email}</strong>
        </p>
      )}
      <p className="temp-password-row">
        <span>Contraseña temporal</span>
        <code className="temp-password-value" aria-label="Contraseña temporal">{credential.claveTemporal}</code>
        <button type="button" className="reservation-button reservation-button-secondary" onClick={() => copy(credential.claveTemporal, "clave")}>
          {copied === "clave" ? "✓ Copiada" : "Copiar"}
        </button>
      </p>
      <small className={copied === "error" ? "hint-error" : ""}>
        {copied === "error" ? "No se pudo copiar: anótala a mano." : "Solo se muestra ahora. Si se pierde, genera otra desde su ficha."}
      </small>

      <div className="reservation-modal-actions">
        <button type="button" className="reservation-button reservation-button-secondary" onClick={() => copy(instrucciones, "mensaje")}>
          {copied === "mensaje" ? "✓ Mensaje copiado" : "Copiar mensaje para enviar"}
        </button>
        <button type="button" className="reservation-button" onClick={onClose}>Listo</button>
      </div>
    </dialog>
  );
}
