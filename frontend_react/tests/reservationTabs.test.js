import test from "node:test";
import assert from "node:assert/strict";
import { matchesTab, sessionsToClose, sortReservations, tabCounts } from "../src/utils/reservationTabs.js";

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

test("la lista va en orden: próximas primero (la más cercana arriba), después las pasadas (la más reciente arriba)", () => {
  const at = (fecha, horaInicio, estado = "Programada") => ({ id: `${fecha}-${horaInicio}`, fecha, horaInicio, horaFin: "23:00", estado });
  const rows = [
    { id: "pasada-antigua", tatuador: "Ana", sesiones: [at("2026-11-01", "10:00", "Completada")] },
    { id: "lejana", tatuador: "Ana", sesiones: [at("2026-12-20", "10:00")] },
    { id: "sin-sesiones", tatuador: "Ana", sesiones: [] },
    { id: "hoy-tarde", tatuador: "Ana", sesiones: [at(TODAY, "16:00")] },
    { id: "pasada-reciente", tatuador: "Ana", sesiones: [at("2026-12-01", "12:00", "Completada")] },
    { id: "hoy-temprano", tatuador: "Ana", sesiones: [at(TODAY, "09:00")] },
    // Ya tuvo una sesión, pero la que manda es la próxima
    { id: "con-proxima", tatuador: "Ana", sesiones: [at("2026-11-20", "10:00", "Completada"), at("2026-12-05", "10:00")] },
  ];
  assert.deepEqual(sortReservations(rows, TODAY).map(({ id }) => id),
    ["hoy-temprano", "hoy-tarde", "con-proxima", "lejana", "pasada-reciente", "pasada-antigua", "sin-sesiones"]);
});

test("con la misma fecha y hora el orden es estable: tatuador, luego cliente", () => {
  const s = [{ id: "s", fecha: "2026-12-10", horaInicio: "10:00", horaFin: "12:00", estado: "Programada" }];
  const rows = [
    { id: "3", tatuador: "Bruno", cliente: "Ana", sesiones: s },
    { id: "2", tatuador: "Ana", cliente: "Zoe", sesiones: s },
    { id: "1", tatuador: "Ana", cliente: "Carla", sesiones: s },
  ];
  assert.deepEqual(sortReservations(rows, TODAY).map(({ id }) => id), ["1", "2", "3"]);
  assert.deepEqual(sortReservations([...rows].reverse(), TODAY).map(({ id }) => id), ["1", "2", "3"], "no depende del orden de la API");
});

test("ordenar por últimas agregadas pone arriba la reserva creada más recientemente", () => {
  const rows = [
    { id: "a", fechaCreacion: "2026-11-01T12:00:00Z", sesiones: [] },
    { id: "b", fechaCreacion: "2026-12-02T09:30:00Z", sesiones: [] },
    { id: "c", fechaCreacion: "2026-11-20T18:00:00Z", sesiones: [] },
  ];
  assert.deepEqual(sortReservations(rows, TODAY, "agregadas").map(({ id }) => id), ["b", "c", "a"]);
});

test("últimas agregadas compara el instante aunque venga con otra zona horaria", () => {
  const rows = [
    { id: "a", fechaCreacion: "2026-12-02T20:00:00-03:00", sesiones: [] }, // 23:00 UTC
    { id: "b", fechaCreacion: "2026-12-02T22:00:00+00:00", sesiones: [] },
    { id: "c", sesiones: [] }, // sin fecha: al final
  ];
  assert.deepEqual(sortReservations(rows, TODAY, "agregadas").map(({ id }) => id), ["a", "b", "c"]);
});

test("una reserva recién ingresada queda primera en últimas agregadas, aunque otras tengan fechas posteriores", () => {
  const rows = [
    { id: "demo-futura", fechaCreacion: "2026-12-09T12:00:00Z", sesiones: [] }, // dato demo con fecha adelantada
    { id: "nueva", fechaCreacion: "2026-12-03T10:00:00Z", sesiones: [] },
    { id: "anterior", fechaCreacion: "2026-12-03T09:00:00Z", sesiones: [] },
  ];
  assert.deepEqual(sortReservations(rows, TODAY, "agregadas", ["nueva", "anterior"]).map(({ id }) => id), ["nueva", "anterior", "demo-futura"]);
  assert.deepEqual(sortReservations(rows, TODAY, "agregadas").map(({ id }) => id), ["demo-futura", "nueva", "anterior"], "sin recientes, por fecha");
});
