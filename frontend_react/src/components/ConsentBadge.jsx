import { folioLabel } from "../utils/consentimientos";
import "./ConsentBadge.css";

// Estado del consentimiento informado de una reserva: "Consentimiento folio 000012" (verde) o "Sin generar"
// (amarillo). Solo se muestra cuando la API entrega el dato (reservas con cliente visible para quien mira).
// compact: versión corta para tablas ("✓ 000012" / "Sin generar").
export default function ConsentBadge({ reserva, compact = false }) {
  if (!reserva || !("consentimiento" in reserva)) return null;
  const consentimiento = reserva.consentimiento;
  if (!consentimiento) {
    return <span className="consent-badge consent-badge--missing" title="El consentimiento de esta reserva aún no se genera">Sin generar</span>;
  }
  return (
    <span className="consent-badge consent-badge--ok" title={`Consentimiento folio ${folioLabel(consentimiento.folio)}`}>
      <span aria-hidden="true">✓</span>{compact ? folioLabel(consentimiento.folio) : `Consentimiento folio ${folioLabel(consentimiento.folio)}`}
      {consentimiento.total > 1 && <span className="consent-badge-extra"> (+{consentimiento.total - 1})</span>}
    </span>
  );
}
