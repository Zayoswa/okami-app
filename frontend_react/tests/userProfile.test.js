import test from "node:test";
import assert from "node:assert/strict";
import { artistMonthStats, matchesName, titularPuestoOf } from "../src/utils/userProfile.js";

const ses = (id, fecha, horaInicio, estado = "Programada") => ({ id, fecha, horaInicio, horaFin: "23:59", estado, puestoId: "1", puesto: "Puesto 1" });
const reservas = [
  { id: "r1", tatuadorId: "t1", sesiones: [ses("a", "2026-12-01", "10:00", "Completada"), ses("b", "2026-12-04", "12:00")] },
  { id: "r2", tatuadorId: "t1", sesiones: [ses("c", "2026-12-02", "09:00", "Cancelada"), ses("d", "2027-01-10", "10:00")] },
  { id: "r3", tatuadorId: "t1", archivadaEn: "2026-12-01", sesiones: [ses("e", "2026-12-03", "10:00")] },
  { id: "r4", tatuadorId: "t2", sesiones: [ses("f", "2026-12-03", "10:00")] },
];

test("sesiones del mes, reservas activas y la próxima sesión de un tatuador", () => {
  const stats = artistMonthStats(reservas, "t1", "2026-12-02", "15:00");
  assert.equal(stats.sesionesMes, 2); // sin la cancelada ni la reserva borrada
  assert.equal(stats.completadasMes, 1);
  assert.equal(stats.programadasMes, 1);
  assert.equal(stats.reservasActivas, 2);
  assert.equal(stats.proxima.id, "b");
});

test("titular de un puesto y búsqueda por nombre sin tildes", () => {
  const puestos = [{ id: "1", titulares: [] }, { id: "10", nombre: "Puesto 10", titulares: [{ id: "t1" }] }];
  assert.equal(titularPuestoOf(puestos, "t1").nombre, "Puesto 10");
  assert.equal(titularPuestoOf(puestos, "t9"), null);
  assert.ok(matchesName("Ignacia Bravo", "ignacia"));
  assert.ok(matchesName("Cristóbal Gajardo", "cristobal"));
  assert.ok(!matchesName("Ignacia Bravo", "pedro"));
});
