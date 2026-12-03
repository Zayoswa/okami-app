import test from "node:test";
import assert from "node:assert/strict";
import { newPasswordError, passwordLengthHint } from "../src/utils/password.js";

test("la contraseña nueva tiene entre 6 y 16 caracteres", () => {
  assert.equal(newPasswordError("abc123", "abc123"), "");
  assert.equal(newPasswordError("a".repeat(16), "a".repeat(16)), "");
  assert.match(newPasswordError("abc12", "abc12"), /entre 6 y 16/);
  assert.match(newPasswordError("a".repeat(17), "a".repeat(17)), /entre 6 y 16/);
});

test("hay que escribirla dos veces igual", () => {
  assert.match(newPasswordError("abc123", "abc12"), /no coinciden/);
  assert.match(newPasswordError("      ", "      "), /espacios/);
});

test("la ayuda muestra cuánto falta", () => {
  assert.equal(passwordLengthHint("").tone, "");
  assert.deepEqual(passwordLengthHint("abc"), { text: "Faltan 3 caracteres", tone: "error" });
  assert.equal(passwordLengthHint("abcdef").tone, "ok");
});
