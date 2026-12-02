import { useState } from "react";
import { authRequest } from "../services/authService";
import useModalDialog from "../hooks/useModalDialog";
import Notice from "./Notice";
import { formatRut, normalizeRut, rutValidationError, typedRut } from "../utils/rut";

// Ventana para editar el rol (tatuador / recepción, solo admin), la modalidad y el RUT de un tatuador.
// El RUT lo registra administración o recepción: el tatuador no lo cambia y su consentimiento lo toma de aquí.
//   person             usuario de la tarjeta: { id, nombre, role, modalidad, rut }
//   roles              roles que se pueden elegir (vacío: el rol no se edita, por ejemplo para recepción)
//   modalities         catálogo de modalidades
//   onSaved(message)   se guardó: el padre recarga el listado y cierra la ventana
//   onClose()          cancelar (también con Escape o la ×)
// Los errores del servidor (titular de un puesto, sesiones programadas, etc.) se muestran aquí sin cerrar.
export default function EditUserModal({ person, roles, modalities, onSaved, onClose }) {
  const dialogRef = useModalDialog();
  const rolActual = roles.find(r => r.nombre.trim().toLowerCase() === person.role);
  const [rol, setRol] = useState(rolActual ? String(rolActual.id) : "");
  const [modalidad, setModalidad] = useState(person.modalidad ? String(person.modalidad) : "");
  const [rut, setRut] = useState(formatRut(person.rut ?? ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const canEditRole = roles.length > 0;
  const rolElegido = roles.find(r => String(r.id) === rol);
  const nuevoRol = rolElegido ? rolElegido.nombre.trim().toLowerCase() : person.role;
  const cambiaRol = nuevoRol !== person.role;
  const cambiaModalidad = nuevoRol === "tatuador" && modalidad !== String(person.modalidad ?? "");
  const cambiaRut = nuevoRol === "tatuador" && normalizeRut(rut) !== (person.rut ?? "");
  const sinCambios = !cambiaRol && !cambiaModalidad && !cambiaRut;
  const rutStatus = rut.trim() ? rutValidationError(rut) : null;

  function close() {
    if (!busy) onClose();
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || sinCambios) return;
    if (nuevoRol === "tatuador" && rutValidationError(rut)) {
      setError(rut.trim() ? rutValidationError(rut).replace(" del cliente", "") : "Ingresa el RUT del tatuador.");
      return;
    }
    setBusy(true); setError("");
    const hechos = [];
    try {
      if (cambiaRol) {
        await authRequest(`/api/usuarios/${person.id}/rol`, {
          method: "PATCH",
          body: JSON.stringify({ rol: Number(rol), modalidad: nuevoRol === "tatuador" && modalidad ? Number(modalidad) : null }),
        });
        hechos.push(`ahora es ${nuevoRol === "tatuador" ? "tatuador" : "recepción"}`);
      } else if (cambiaModalidad) {
        await authRequest(`/api/usuarios/${person.id}/modalidad`, {
          method: "PATCH",
          body: JSON.stringify({ modalidad: Number(modalidad) }),
        });
        const nombre = modalities.find(m => String(m.id) === modalidad)?.nombre ?? "la nueva modalidad";
        hechos.push(`ahora tiene modalidad ${nombre}`);
      }
      if (cambiaRut) {
        await authRequest(`/api/usuarios/${person.id}/rut`, { method: "PATCH", body: JSON.stringify({ rut: normalizeRut(rut) }) });
        hechos.push(person.rut ? "tiene su RUT corregido" : "tiene su RUT registrado");
      }
      onSaved(`${person.nombre} ${hechos.join(" y ")}.`);
    } catch (cause) {
      // Si una parte ya se guardó (por ejemplo, el rol), se recarga el listado para no mostrar datos viejos.
      if (hechos.length) {
        onSaved(`${person.nombre} ${hechos.join(" y ")}, pero no se pudo guardar el resto: ${cause.message}`);
        return;
      }
      setError(cause.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="reservation-modal artists-modal" aria-labelledby="edit-user-title"
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <div className="reservation-modal-header">
        <h2 id="edit-user-title">Editar a {person.nombre}</h2>
        <button type="button" className="reservation-modal-close" onClick={close} aria-label="Cerrar">×</button>
      </div>
      <p className="reservation-modal-description">
        {canEditRole ? "Cambia su rol en el estudio o, si es tatuador, su modalidad de arriendo y su RUT." : "Cambia su modalidad de arriendo y su RUT."}
      </p>

      <form className="artists-form" onSubmit={submit}>
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="artists-form-row">
          {canEditRole && (
            <label>Rol
              <select required value={rol} onChange={e => { setRol(e.target.value); setError(""); }}>
                {roles.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
              </select>
            </label>
          )}
          {nuevoRol === "tatuador" && (
            <label>Modalidad
              <select required value={modalidad} onChange={e => { setModalidad(e.target.value); setError(""); }}>
                <option value="">Seleccionar</option>
                {modalities.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
              </select>
            </label>
          )}
        </div>
        {nuevoRol === "tatuador" && (
          <label>RUT del tatuador
            <input required value={rut} onChange={e => { setRut(typedRut(e.target.value)); setError(""); }} onBlur={() => setRut(formatRut(rut))}
              maxLength={11} placeholder="11222333-K" autoComplete="off" aria-describedby="edit-rut-hint" aria-invalid={Boolean(rutStatus)}
              className={rutStatus === "" ? "input-valid" : rutStatus ? "input-invalid" : ""} />
            <small id="edit-rut-hint" className={rutStatus ? "hint-error" : ""}>
              {rutStatus ? rutStatus.replace(" del cliente", "") : person.rut ? "Va automático en sus consentimientos." : "Sin RUT registrado: sin él no se pueden crear sus consentimientos."}
            </small>
          </label>
        )}
        {cambiaRol && person.role === "tatuador" && (
          <small>Al pasar a recepción deja de tener modalidad y arriendo. Si es titular de un puesto o tiene sesiones programadas, primero hay que resolverlas.</small>
        )}
        {cambiaModalidad && !cambiaRol && <small>El arriendo se calcula con la nueva modalidad desde este mes.</small>}
        <div className="reservation-modal-actions">
          <button type="button" className="reservation-button reservation-button-secondary" onClick={close} disabled={busy}>Cancelar</button>
          <button type="submit" className="reservation-button" disabled={busy || sinCambios}>{busy ? "Guardando…" : "Guardar cambios"}</button>
        </div>
      </form>
    </dialog>
  );
}
