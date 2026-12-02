import { useEffect, useState } from "react";
import useModalDialog from "../hooks/useModalDialog";
import Notice from "./Notice";
import ConfirmModal from "./ConfirmModal";
import { authRequest } from "../services/authService";
import { todayInSantiago } from "../utils/calendar";
import { formatDate } from "../utils/format";
import { formatRut, typedRut } from "../utils/rut";
import { CONSENT_LIMITS, TATTOO_TYPES, ageOn, consentError, consentPayload, emptyConsent, fromReservation, isMinor } from "../utils/consentimientos";
import "./ReservationModal.css";
import "./ConsentModal.css";

// Formulario del consentimiento informado. Se puede partir desde una reserva (copia cliente, tatuador, zona y diseño).
// - tatuadores: [{ id, nombre }] (admin y recepción eligen; el tatuador solo puede ser él mismo).
// - reservas: reservas visibles con cliente (las propias para un tatuador).
// onSaved(consentimiento) recibe lo que devuelve la API (con su folio) para abrir el PDF.
export default function ConsentModal({ user, tatuadores, reservas, initialReservaId = "", onSaved, onClose }) {
  const dialogRef = useModalDialog();
  const today = todayInSantiago();
  const isArtist = user.role === "tatuador";
  const [form, setForm] = useState(() => {
    const base = emptyConsent(today, isArtist ? String(user.id) : "");
    return fromReservation(base, reservas.find((item) => item.id === initialReservaId));
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // RUT del tatuador: sale de su perfil (lo registra administración o recepción en Usuarios) y no se edita aquí.
  const [artistRut, setArtistRut] = useState({ id: "", rut: "", failed: false });
  const minor = isMinor(form);
  const age = ageOn(form.clienteNacimiento, form.fecha);

  // RUT del tatuador (de su perfil) y su nacimiento y teléfono (de su último consentimiento, para no escribirlos cada vez).
  useEffect(() => {
    if (!form.tatuadorId) return undefined;
    let active = true;
    authRequest(`/api/consentimientos/tatuador/${encodeURIComponent(form.tatuadorId)}`)
      .then((data) => {
        if (!active) return;
        const rut = formatRut(data.rut ?? "");
        setArtistRut({ id: form.tatuadorId, rut, failed: false });
        setForm((current) => current.tatuadorId !== form.tatuadorId ? current : {
          ...current,
          tatuadorRut: rut,
          tatuadorNacimiento: current.tatuadorNacimiento || (data.nacimiento ?? ""),
          tatuadorTelefono: current.tatuadorTelefono || (data.telefono ?? ""),
        });
      })
      .catch(() => { if (active) setArtistRut({ id: form.tatuadorId, rut: "", failed: true }); });
    return () => { active = false; };
  }, [form.tatuadorId]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function chooseArtist(id) {
    setForm((current) => ({ ...current, tatuadorId: id, tatuadorRut: "", tatuadorNacimiento: "", tatuadorTelefono: "" }));
    setError("");
  }

  function chooseReservation(id) {
    setForm((current) => fromReservation(current, reservas.find((item) => item.id === id)));
    setError("");
  }

  // Guardar: primero se revisa el formulario y luego se avisa que la firma es obligatoria antes de tatuar;
  // el documento se crea solo si se confirma ("Crear documento"). "Volver atrás" deja el formulario como estaba.
  function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const problem = consentError(form, today);
    if (problem) {
      setError(problem);
      return;
    }
    setConfirming(true);
  }

  async function save() {
    setConfirming(false);
    setSaving(true);
    try {
      const saved = await authRequest("/api/consentimientos", { method: "POST", body: JSON.stringify(consentPayload(form)) });
      onSaved(saved);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo guardar el consentimiento.");
      setSaving(false);
    }
  }

  const rutState = !form.tatuadorId ? "none" : artistRut.id !== form.tatuadorId ? "loading"
    : artistRut.failed ? "failed" : artistRut.rut ? "ok" : "missing";
  const rutHint = {
    none: "Se completa al elegir el tatuador.",
    loading: "Buscando el RUT registrado…",
    ok: "Registrado en su perfil: no se cambia aquí.",
    missing: "Sin RUT registrado. Administración o recepción debe agregarlo en Usuarios › Editar.",
    failed: "No se pudo cargar el RUT del tatuador. Cierra el formulario y vuelve a intentarlo.",
  }[rutState];
  const field = (name) => ({ value: form[name], onChange: (event) => update(name, event.target.value) });
  const rutField = (name) => ({
    value: form[name], onChange: (event) => update(name, typedRut(event.target.value)),
    onBlur: () => update(name, formatRut(form[name])), maxLength: 11, placeholder: "11222333-K", autoComplete: "off",
  });

  return (
    <dialog ref={dialogRef} className="reservation-modal reservation-editor consent-modal" aria-labelledby="consent-title"
      onCancel={(event) => { if (saving || confirming) event.preventDefault(); else onClose(); }} aria-busy={saving}>
      {confirming && (
        <ConfirmModal
          className="signature-warning"
          title={<>
            {/* Triángulo rojo relleno con el signo de exclamación en blanco: más visible que el carácter ⚠ */}
            <svg className="signature-warning-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M10.3 2.9a2 2 0 0 1 3.4 0l9.1 15.6A2 2 0 0 1 21.1 21.5H2.9a2 2 0 0 1-1.7-3l9.1-15.6Z" fill="currentColor" />
              <rect x="10.75" y="8" width="2.5" height="7" rx="1.25" fill="#fff" />
              <circle cx="12" cy="17.9" r="1.45" fill="#fff" />
            </svg>
            Firma obligatoria antes del tatuaje
          </>}
          question="¿Crear el documento ahora?"
          confirmLabel="Crear documento"
          cancelLabel="Volver atrás"
          onResult={(ok) => (ok ? save() : setConfirming(false))}
        >
          <ol className="signature-warning-steps">
            <li><strong>Al crear el documento</strong> se exige la <strong className="signature-warning-key">firma inmediata</strong> del consentimiento informado.</li>
            <li>El cliente debe firmar <strong className="signature-warning-key">antes de comenzar</strong> el procedimiento del tatuaje.</li>
          </ol>
          <p className="signature-warning-alert" role="note">
            <strong>Evadir la firma trae sanciones</strong> para el <strong>tatuador</strong> por parte del estudio.
          </p>
        </ConfirmModal>
      )}
      <form className="reservation-form" onSubmit={handleSubmit} noValidate>
        <div className="editor-header">
          <div>
            <h2 id="consent-title">Nuevo consentimiento informado</h2>
            <p className="reservation-modal-description">Al guardar se asigna un folio y se abre el PDF listo para imprimir y firmar.</p>
          </div>
          <button type="button" className="reservation-modal-close" onClick={onClose} disabled={saving} aria-label="Cerrar formulario">×</button>
        </div>

        <fieldset className="editor-body" disabled={saving}>
          {/* 1. Reserva y fecha */}
          <section className="editor-step" aria-labelledby="consent-step-1">
            <h3 id="consent-step-1" className="editor-step-title"><span className="editor-step-number" aria-hidden="true">1</span>Reserva y fecha</h3>
            <div className="reservation-form-row">
              <label>Reserva (opcional)
                <select value={form.reservaId} onChange={(event) => chooseReservation(event.target.value)}>
                  <option value="">Sin reserva</option>
                  {reservas.map((item) => (
                    <option key={item.id} value={item.id}>{item.cliente} · {item.tatuador}{item.proxima ? ` · ${formatDate(item.proxima)}` : ""}</option>
                  ))}
                </select>
                <small className="editor-hint">Copia el cliente, el tatuador, la zona y el diseño.</small>
              </label>
              <label>Fecha
                <input type="date" max={today} required {...field("fecha")} />
              </label>
            </div>
          </section>

          {/* 2. Tatuador */}
          <section className="editor-step" aria-labelledby="consent-step-2">
            <h3 id="consent-step-2" className="editor-step-title"><span className="editor-step-number" aria-hidden="true">2</span>Tatuador</h3>
            <div className="reservation-form-row">
              {isArtist ? <label>Tatuador<input value={user.name} readOnly /></label> : (
                <label>Tatuador
                  <select value={form.tatuadorId} onChange={(event) => chooseArtist(event.target.value)} required>
                    <option value="" disabled>Selecciona un tatuador</option>
                    {tatuadores.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                  </select>
                </label>
              )}
              <label>RUT del tatuador
                <input value={form.tatuadorRut} readOnly tabIndex={-1} placeholder={rutState === "loading" ? "Cargando…" : "—"}
                  aria-describedby="consent-artist-rut" aria-invalid={rutState === "missing" || rutState === "failed"}
                  className={rutState === "missing" || rutState === "failed" ? "input-invalid" : ""} />
                <small id="consent-artist-rut" className={`editor-hint${rutState === "missing" || rutState === "failed" ? " hint-error" : ""}`}>{rutHint}</small>
              </label>
            </div>
            <div className="reservation-form-row">
              <label>Fecha de nacimiento (opcional)<input type="date" max={today} {...field("tatuadorNacimiento")} /></label>
              <label>Teléfono (opcional)<input type="tel" maxLength={CONSENT_LIMITS.telefono} placeholder="+56 9 1234 5678" {...field("tatuadorTelefono")} /></label>
            </div>
          </section>

          {/* 3. Cliente */}
          <section className="editor-step" aria-labelledby="consent-step-3">
            <h3 id="consent-step-3" className="editor-step-title"><span className="editor-step-number" aria-hidden="true">3</span>Cliente</h3>
            <div className="reservation-form-row">
              <label>Nombre<input maxLength={CONSENT_LIMITS.nombre} placeholder="Camila Rojas" autoComplete="off" required {...field("clienteNombre")} /></label>
              <label>RUT<input required {...rutField("clienteRut")} /></label>
            </div>
            <div className="reservation-form-row">
              <label>Fecha de nacimiento
                <input type="date" max={today} required {...field("clienteNacimiento")} />
                <small className={`editor-hint${minor ? " hint-error" : ""}`}>
                  {age === null ? "Con ella se calcula la edad." : minor ? `${age} años: menor de edad, necesita representante.` : `${age} años.`}
                </small>
              </label>
              <label>Teléfono (opcional)<input type="tel" maxLength={CONSENT_LIMITS.telefono} placeholder="+56 9 1234 5678" {...field("clienteTelefono")} /></label>
            </div>
            <label>Dirección (opcional)<input maxLength={CONSENT_LIMITS.direccion} placeholder="Calle 123, comuna" {...field("clienteDireccion")} /></label>
          </section>

          {/* 4. Representante: solo si el cliente es menor de edad */}
          {minor && (
            <section className="editor-step consent-guardian" aria-labelledby="consent-step-4">
              <h3 id="consent-step-4" className="editor-step-title"><span className="editor-step-number" aria-hidden="true">4</span>Representante legal</h3>
              <p className="editor-hint">El cliente tiene {age} años: el representante debe estar presente y firmar.</p>
              <div className="reservation-form-row">
                <label>Nombre<input maxLength={CONSENT_LIMITS.nombre} autoComplete="off" required {...field("representanteNombre")} /></label>
                <label>RUT<input required {...rutField("representanteRut")} /></label>
              </div>
              <div className="reservation-form-row">
                <label>Fecha de nacimiento (opcional)<input type="date" max={today} {...field("representanteNacimiento")} /></label>
                <label>Teléfono (opcional)<input type="tel" maxLength={CONSENT_LIMITS.telefono} {...field("representanteTelefono")} /></label>
              </div>
            </section>
          )}

          {/* 5. Trabajo a realizar */}
          <section className="editor-step" aria-labelledby="consent-step-5">
            <h3 id="consent-step-5" className="editor-step-title"><span className="editor-step-number" aria-hidden="true">{minor ? 5 : 4}</span>Trabajo a realizar</h3>
            <label>Descripción
              <textarea rows={2} maxLength={CONSENT_LIMITS.descripcion} placeholder="Rosa en línea fina con sombreado suave" required {...field("descripcion")} />
              <small className="editor-hint">{form.descripcion.length} / {CONSENT_LIMITS.descripcion} caracteres (lo que cabe en el PDF).</small>
            </label>
            <div className="reservation-form-row">
              <label>Zona del cuerpo<input maxLength={CONSENT_LIMITS.zonaCuerpo} placeholder="Antebrazo derecho" required {...field("zonaCuerpo")} /></label>
              <label>Tipo de tatuaje
                <select {...field("tipoTatuaje")}>
                  {TATTOO_TYPES.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
                </select>
              </label>
            </div>
            <label>Condiciones médicas y otros comentarios (opcional)
              <textarea rows={2} maxLength={CONSENT_LIMITS.condiciones} placeholder="Alergias, medicamentos, enfermedades de la piel…" {...field("condiciones")} />
              <small className="editor-hint">{form.condiciones.length} / {CONSENT_LIMITS.condiciones} caracteres. Si queda vacío, el PDF dice «Sin condiciones informadas».</small>
            </label>
          </section>
        </fieldset>

        <div className="editor-footer consent-footer">
          {error && <Notice tone="danger" className="notice--compact">{error}</Notice>}
          <div className="reservation-modal-actions">
            <button type="button" className="reservation-button reservation-button-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="submit" className="reservation-button" disabled={saving}>{saving ? "Guardando…" : "Guardar y ver PDF"}</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
