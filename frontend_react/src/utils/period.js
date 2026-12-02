// Período del Dashboard: un día, una semana (lunes a domingo), un mes o varios meses seguidos (personalizado:
// el usuario elige desde qué mes y hasta qué mes).
// period = { tipo: "dia" | "semana" | "mes" | "meses", ancla: "YYYY-MM-DD", n?: cantidad de meses (solo en "meses") }
// El ancla es cualquier fecha dentro del período; en "meses" es una fecha del último de los meses.

import { shiftDate, weekDays, weekLabel } from "./calendar.js";
import { formatMonth, monthOf, shiftMonth } from "./arriendos.js";
import { formatFullDate } from "./format.js";

const firstOf = (mes) => `${mes}-01`;
const lastOf = (mes) => shiftDate(firstOf(shiftMonth(mes, 1)), -1);

const DEFAULT_MONTH_COUNT = 3;
// Lo más largo que se puede elegir en "Personalizado" (el historial de arriendo llega hasta 24 meses).
export const MAX_CUSTOM_MONTHS = 24;

// Accesos rápidos fijos, en el orden en que se muestran (después va "Personalizado").
export const PERIOD_PRESETS = [
  { id: "mes", label: "Este mes", make: (today) => ({ tipo: "mes", ancla: today }) },
  { id: "mes-pasado", label: "Mes pasado", make: (today) => ({ tipo: "mes", ancla: firstOf(shiftMonth(monthOf(today), -1)) }) },
];

// Período personalizado: de un mes a otro ("YYYY-MM", ambos incluidos). Si vienen al revés, se ordenan.
export function monthsBetween(desdeMes, hastaMes) {
  const [first, last] = desdeMes <= hastaMes ? [desdeMes, hastaMes] : [hastaMes, desdeMes];
  let n = 1;
  while (shiftMonth(first, n) <= last) n += 1;
  return { tipo: "meses", ancla: firstOf(last), n };
}

// Meses que se ofrecen en "Personalizado": los últimos MAX_CUSTOM_MONTHS hasta el de hoy, del más reciente al más antiguo.
export function customMonthOptions(today) {
  const mes = monthOf(today);
  return Array.from({ length: MAX_CUSTOM_MONTHS }, (_, index) => {
    const value = shiftMonth(mes, -index);
    const label = formatMonth(value);
    return { value, label: label.charAt(0).toUpperCase() + label.slice(1) };
  });
}

// Meses que toca el período, del más antiguo al más reciente (para el arriendo, que se cobra por mes).
// Día y semana usan el mes de su ancla: una semana que cruza de mes muestra el arriendo del mes del ancla.
export function periodMonths({ tipo, ancla, n = DEFAULT_MONTH_COUNT }) {
  const mes = monthOf(ancla);
  if (tipo !== "meses") return [mes];
  return Array.from({ length: n }, (_, index) => shiftMonth(mes, index - n + 1));
}

// Primer y último día del período (incluidos).
export function periodRange(period) {
  const { tipo, ancla } = period;
  if (tipo === "dia") return { desde: ancla, hasta: ancla };
  if (tipo === "semana") {
    const days = weekDays(ancla);
    return { desde: days[0].fecha, hasta: days[6].fecha };
  }
  const months = periodMonths(period);
  return { desde: firstOf(months[0]), hasta: lastOf(months.at(-1)) };
}

// El mismo tipo de período, uno antes (-1) o uno después (+1). Con "meses" se mueve de a n meses.
export function shiftPeriod(period, direction) {
  const { tipo, ancla } = period;
  if (tipo === "dia") return { ...period, ancla: shiftDate(ancla, direction) };
  if (tipo === "semana") return { ...period, ancla: shiftDate(ancla, 7 * direction) };
  const months = tipo === "meses" ? period.n ?? DEFAULT_MONTH_COUNT : 1;
  return { ...period, ancla: firstOf(shiftMonth(monthOf(ancla), months * direction)) };
}

// Acceso rápido marcado: "meses" (Personalizado) siempre que se estén viendo varios meses;
// uno fijo si el período coincide con él (aunque se haya llegado con las flechas); si no, "".
export function activePreset(period, today) {
  if (period.tipo === "meses") return "meses";
  const { desde } = periodRange(period);
  const match = PERIOD_PRESETS.find((preset) => {
    const candidate = preset.make(today);
    return candidate.tipo === period.tipo && periodRange(candidate).desde === desde;
  });
  return match?.id ?? "";
}

// Texto del período: "miércoles, 2 de diciembre de 2026", "30 de noviembre – 6 de diciembre de 2026",
// "diciembre de 2026" u "octubre – diciembre de 2026" (el año se repite solo si cambia).
export function periodLabel(period) {
  if (period.tipo === "dia") return formatFullDate(period.ancla);
  if (period.tipo === "semana") return weekLabel(weekDays(period.ancla));
  const months = periodMonths(period);
  const first = months[0];
  const last = months.at(-1);
  if (first === last) return formatMonth(last);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${sameYear ? formatMonth(first).replace(/ de \d{4}$/, "") : formatMonth(first)} – ${formatMonth(last)}`;
}

// Para frases como "Tatuadores de la semana": "del día", "de la semana", "del mes", "de los 6 meses".
export function periodNoun(period) {
  if (period.tipo === "dia") return "del día";
  if (period.tipo === "semana") return "de la semana";
  if (period.tipo === "meses" && (period.n ?? DEFAULT_MONTH_COUNT) > 1) return `de los ${period.n ?? DEFAULT_MONTH_COUNT} meses`;
  return "del mes";
}
