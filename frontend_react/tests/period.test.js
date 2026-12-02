import test from "node:test";
import assert from "node:assert/strict";
import {
  activePreset, customMonthOptions, monthsBetween, PERIOD_PRESETS, periodLabel, periodMonths, periodNoun, periodRange, shiftPeriod,
} from "../src/utils/period.js";

const today = "2026-12-02"; // miércoles
const presets = { hoy: { tipo: "dia", ancla: today }, semana: { tipo: "semana", ancla: today } };
const preset = (id) => presets[id] ?? PERIOD_PRESETS.find((item) => item.id === id).make(today);

test("cada acceso rápido cubre su rango", () => {
  assert.deepEqual(periodRange(preset("hoy")), { desde: "2026-12-02", hasta: "2026-12-02" });
  assert.deepEqual(periodRange(preset("semana")), { desde: "2026-11-30", hasta: "2026-12-06" });
  assert.deepEqual(periodRange(preset("mes")), { desde: "2026-12-01", hasta: "2026-12-31" });
  assert.deepEqual(periodRange(preset("mes-pasado")), { desde: "2026-11-01", hasta: "2026-11-30" });
});

const lastMonths = (fecha, n) => monthsBetween(shiftMonthLocal(fecha.slice(0, 7), -(n - 1)), fecha.slice(0, 7));
function shiftMonthLocal(mes, offset) {
  const [year, month] = mes.split("-").map(Number);
  const total = year * 12 + month - 1 + offset;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

test("personalizado: el usuario elige desde y hasta qué mes", () => {
  assert.deepEqual(periodRange(monthsBetween("2026-10", "2026-12")), { desde: "2026-10-01", hasta: "2026-12-31" });
  assert.deepEqual(periodRange(monthsBetween("2026-12", "2026-07")), { desde: "2026-07-01", hasta: "2026-12-31" }, "al revés se ordena");
  assert.equal(monthsBetween("2026-05", "2026-05").n, 1);
  assert.equal(periodMonths(monthsBetween("2026-01", "2026-12")).length, 12);
  assert.equal(periodNoun(monthsBetween("2026-07", "2026-12")), "de los 6 meses");
  const options = customMonthOptions(today);
  assert.equal(options[0].value, "2026-12");
  assert.equal(options.at(-1).value, "2025-01");
});

test("varios meses cruzan el año y el arriendo usa sus meses", () => {
  const enero = lastMonths("2027-01-15", 3);
  assert.deepEqual(periodRange(enero), { desde: "2026-11-01", hasta: "2027-01-31" });
  assert.deepEqual(periodMonths(enero), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(periodMonths(preset("semana")), ["2026-12"]);
});

test("las flechas mueven el período según su tipo", () => {
  assert.equal(shiftPeriod(preset("hoy"), -1).ancla, "2026-12-01");
  assert.deepEqual(periodRange(shiftPeriod(preset("semana"), 1)), { desde: "2026-12-07", hasta: "2026-12-13" });
  assert.deepEqual(periodRange(shiftPeriod(preset("mes"), -1)), periodRange(preset("mes-pasado")));
  assert.deepEqual(periodRange(shiftPeriod(lastMonths(today, 3), -1)), { desde: "2026-07-01", hasta: "2026-09-30" });
  assert.deepEqual(periodRange(shiftPeriod(lastMonths(today, 6), -1)), { desde: "2026-01-01", hasta: "2026-06-30" });
});

test("el acceso rápido activo se reconoce aunque se llegue con las flechas", () => {
  assert.equal(activePreset(shiftPeriod(preset("mes"), -1), today), "mes-pasado");
  assert.equal(activePreset(shiftPeriod(preset("mes"), -2), today), "");
  assert.deepEqual(PERIOD_PRESETS.map((item) => item.id), ["mes", "mes-pasado"], "sin Hoy ni Semana");
  assert.equal(activePreset(shiftPeriod(lastMonths(today, 4), -1), today), "meses");
});

test("el texto de varios meses repite el año solo si cambia", () => {
  assert.equal(periodLabel(lastMonths(today, 3)), "octubre – diciembre de 2026");
  assert.equal(periodLabel(lastMonths("2027-01-10", 3)), "noviembre de 2026 – enero de 2027");
});
