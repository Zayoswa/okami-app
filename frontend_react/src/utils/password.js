// Contraseña propia que crea una cuenta nueva en su primer inicio de sesión (la misma regla que valida el backend).
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 16;

// "" si la contraseña y su repetición sirven; si no, el mensaje para mostrar.
export function newPasswordError(password, confirmation) {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    return `La contraseña debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres.`;
  }
  if (!password.trim()) return "La contraseña no puede ser solo espacios.";
  if (password !== confirmation) return "Las contraseñas no coinciden.";
  return "";
}

// Ayuda bajo el campo mientras se escribe.
export function passwordLengthHint(password) {
  if (!password) return { text: `Entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres`, tone: "" };
  if (password.length < PASSWORD_MIN) return { text: `Faltan ${PASSWORD_MIN - password.length} caracteres`, tone: "error" };
  return { text: `✓ ${password.length} de ${PASSWORD_MAX} caracteres`, tone: "ok" };
}
