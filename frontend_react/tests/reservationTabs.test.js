import test from "node:test";
import assert from "node:assert/strict";
import { matchesTab, sessionsToClose, tabCounts } from "../src/utils/reservationTabs.js";

const ses = (id, fecha, horaFin, estado = "Programada") => ({ id, fecha, horaInicio: "10:00", horaFin, estado });
const TODAY = "2026-12-03";
const reservas = [
  { id: "pasada", sesiones: [ses("a", "2026-12-01", "12:00")] },
  { id: "hoy-terminada", sesiones: [ses("b", TODAY, "13:00")] },
  { id: "hoy-en-curso", sesiones: [ses("c", TODAY, "18:00")] },
  { id: "futura", sesiones: [ses("d", "2026-12-10", "12:00")] },
  { id: "completa", sesiones: [ses("e", "2026-11-20", "12:00", "Completada")] },
  { id: "cancelada", sesiones: [ses("f", "2026-11-21", "12:00", "Cancelada")] },
];

test("por cerrar: sesiones que ya terminaron y siguen Programadas", () => {
  assert.equal(sessionsToClose(reservas[0], TODAY, "15:00").length, 1);
  assert.equal(sessionsToClose(reservas[1], TODAY, "15:00").length, 1);
  assert.equal(sessionsToClose(reservas[2], TODAY, "15:00").length, 0);
  assert.deepEqual(reservas.filter((r) => matchesTab("por-cerrar", r, TODAY, "15:00")).map((r) => r.id), ["pasada", "hoy-terminada"]);
});

test("conteo por pestaña", () => {
  assert.deepEqual(tabCounts(reservas, TODAY, "15:00"), { todas: 6, programadas: 4, "por-cerrar": 2, completadas: 1, canceladas: 1 });
});
