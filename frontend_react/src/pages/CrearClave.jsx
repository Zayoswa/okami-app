import { useState } from "react";
import { useNavigate } from "react-router-dom";
import okamiLogo from "../assets/okami.svg";
import { authRequest } from "../services/authService";
import { homeForUser, roleLabel } from "../utils/access";
import { PASSWORD_MAX, PASSWORD_MIN, newPasswordError, passwordLengthHint } from "../utils/password";
import "./Login.css";
import Notice from "../components/Notice";
import PasswordInput from "../components/PasswordInput";

// Primer inicio de sesión de una cuenta pendiente (entró con la contraseña temporal que le dio el administrador).
// Crea su propia contraseña, escrita dos veces; al apretar "Crear" la cuenta queda activa con su rol y entra a la app.
// Mientras no lo haga, el backend le niega el resto de la app.
export default function CrearClave({ user, setUser, onLogout }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hint = passwordLengthHint(password);
  const mismatch = confirmation.length > 0 && confirmation !== password;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const problem = newPasswordError(password, confirmation);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try {
      const active = await authRequest("/auth/activar", {
        method: "POST",
        body: JSON.stringify({ password, confirmacion: confirmation }),
      });
      setUser(active);
      navigate(homeForUser(active), { replace: true });
    } catch (cause) {
      setError(cause.message);
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <img src={okamiLogo} alt="Okami" className="login-logo" />
        <h1>Crea tu contraseña</h1>
        <p className="login-subtitle">
          Hola {user.name}. Entraste con una contraseña temporal: crea la tuya para activar tu cuenta
          como {roleLabel(user.role).toLowerCase()}.
        </p>
        {error && <Notice tone="danger" className="notice--compact notice--block">{error}</Notice>}
        <form className="login-form" onSubmit={submit} noValidate>
          <label>Nueva contraseña
            <PasswordInput autoComplete="new-password" autoFocus required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX}
              value={password} onChange={e => { setPassword(e.target.value); setError(""); }} aria-describedby="crear-clave-hint" />
            <small id="crear-clave-hint" className={hint.tone === "error" ? "hint-error" : hint.tone === "ok" ? "hint-ok" : ""}>{hint.text}</small>
          </label>
          <label>Repetir contraseña
            <PasswordInput autoComplete="new-password" required maxLength={PASSWORD_MAX}
              value={confirmation} onChange={e => { setConfirmation(e.target.value); setError(""); }} aria-describedby="crear-clave-repetir" />
            <small id="crear-clave-repetir" className={mismatch ? "hint-error" : confirmation && !mismatch ? "hint-ok" : ""}>
              {mismatch ? "No coincide con la nueva contraseña" : confirmation ? "✓ Coinciden" : "Escríbela de nuevo"}
            </small>
          </label>
          <button disabled={busy}>{busy ? "Creando…" : "Crear"}</button>
        </form>
        <button type="button" className="login-secondary" onClick={onLogout} disabled={busy}>Salir</button>
      </section>
    </main>
  );
}
