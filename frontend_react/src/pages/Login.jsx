import { useState } from "react";
import { useNavigate } from "react-router-dom";
import okamiLogo from "../assets/okami.svg";
import { signIn } from "../services/authService";
import { homeForUser } from "../utils/access";
import "./Login.css";
import Notice from "../components/Notice";
import PasswordInput from "../components/PasswordInput";

export default function Login({ setUser }) {
    const navigate = useNavigate();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [message, setMessage] = useState("");
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (submitting) return;
        setMessage("");
        setSubmitting(true);

        try {
        const user = await signIn(email, password);
        setUser(user);
        navigate(homeForUser(user), { replace: true });

        } catch (error) {
        setMessage(error instanceof Error ? error.message : "No se pudo iniciar sesión.");
        } finally {
        setSubmitting(false);
        }
    }
    return (
        <main className="login-page">
        <section className="login-card">

            <img
            src={okamiLogo}
            alt="Okami"
            className="login-logo"
            />

            <h1>Okami APP</h1>

            <p className="login-subtitle">
            Gestión del estudio
            </p>

            <form className="login-form" onSubmit={handleSubmit}>

            <input
                type="email"
                placeholder="Correo electrónico"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
            />

            <PasswordInput
                placeholder="Contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
            />

            <button type="submit" disabled={submitting}>
                {submitting ? "Entrando…" : "Entrar"}
            </button>

            {message && (
                <Notice tone="danger" className="notice--compact notice--block">{message}</Notice>
            )}

            </form>

            {/* Sin correo de recuperación: la contraseña temporal nueva la genera administración desde Usuarios. */}
            <div className="login-forgot">
                <span>¿Olvidaste tu contraseña?</span>
                <span className="login-help">
                    <button type="button" className="login-help-icon" aria-label="Ayuda: olvidé mi contraseña" aria-describedby="login-forgot-tip">?</button>
                    <span id="login-forgot-tip" role="tooltip" className="login-help-tip">
                        Si olvidaste tu contraseña, contacta a administración para que te genere una contraseña temporal nueva.
                    </span>
                </span>
            </div>

        </section>
        </main>
    );
    } 
