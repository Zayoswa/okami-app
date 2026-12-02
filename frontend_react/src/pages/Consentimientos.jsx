import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ConsentModal from "../components/ConsentModal";
import LoadingScreen from "../components/LoadingScreen";
import Notice from "../components/Notice";
import { authRequest } from "../services/authService";
import { openConsentPdf } from "../services/consentPdf";
import { reservationsRepository } from "../services/reservationsRepository";
import { todayInSantiago } from "../utils/calendar";
import { folioLabel } from "../utils/consentimientos";
import { formatDate } from "../utils/format";
import { normalizeRut } from "../utils/rut";
import { isArchived } from "../utils/sessions";
import "./Consentimientos.css";

// Consentimiento informado: admin, recepción y tatuador (este último solo ve y crea los de sus clientes).
// ?reserva=<id> abre el formulario con los datos de esa reserva (botón "Consentimiento" del detalle de una reserva).
export default function Consentimientos({ user }) {
  const [params, setParams] = useSearchParams();
  const [consentimientos, setConsentimientos] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [tatuadores, setTatuadores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState(null);
  const [search, setSearch] = useState("");
  // Búsqueda por RUT o folio: la lista no trae el RUT del cliente (no se muestra), así que la hace el servidor.
  const [serverMatches, setServerMatches] = useState({ query: "", ids: new Set() });
  const [creating, setCreating] = useState(() => params.has("reserva"));
  const [opening, setOpening] = useState("");
  const initialReservaId = params.get("reserva") ?? "";

  useEffect(() => {
    let active = true;
    Promise.all([authRequest("/api/consentimientos"), reservationsRepository.list(), reservationsRepository.catalogs()])
      .then(([lista, todas, catalogos]) => {
        if (!active) return;
        const today = todayInSantiago();
        setConsentimientos(lista);
        // Solo reservas con datos del cliente (las propias para un tatuador) y no borradas; las próximas primero.
        setReservas(todas.filter((item) => item.cliente && !isArchived(item)).map((item) => {
          const fechas = (item.sesiones ?? []).map((sesion) => sesion.fecha).sort();
          return { ...item, proxima: fechas.find((fecha) => fecha >= today) ?? fechas.at(-1) ?? "" };
        }).sort((a, b) => (a.proxima < today) - (b.proxima < today) || a.proxima.localeCompare(b.proxima)));
        setTatuadores(catalogos.tatuadores ?? []);
      })
      .catch((loadError) => { if (active) setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los consentimientos."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const rutQuery = /^[\d.\-kK ]+$/.test(search.trim()) && normalizeRut(search).length >= 3 ? normalizeRut(search) : "";

  useEffect(() => {
    if (!rutQuery) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      authRequest(`/api/consentimientos?q=${encodeURIComponent(rutQuery)}`)
        .then((rows) => { if (active) setServerMatches({ query: rutQuery, ids: new Set(rows.map((row) => row.id)) }); })
        .catch(() => { if (active) setServerMatches({ query: rutQuery, ids: new Set() }); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [rutQuery]);

  const visibles = useMemo(() => {
    const text = search.trim().toLowerCase();
    if (!text) return consentimientos;
    return consentimientos.filter((item) => item.cliente.toLowerCase().includes(text)
      || item.tatuador.toLowerCase().includes(text)
      || folioLabel(item.folio).includes(text)
      || (rutQuery && serverMatches.query === rutQuery && serverMatches.ids.has(item.id)));
  }, [consentimientos, search, rutQuery, serverMatches]);

  // Abre el PDF en una pestaña nueva (desde ahí se imprime o se descarga).
  async function openPdf(consentimiento) {
    setOpening(consentimiento.id);
    setError("");
    try {
      await openConsentPdf(consentimiento);
    } catch (pdfError) {
      setError(pdfError.message);
    } finally {
      setOpening("");
    }
  }

  function closeForm() {
    setCreating(false);
    if (params.has("reserva")) setParams({}, { replace: true });
  }

  function saved(consentimiento) {
    closeForm();
    setConsentimientos((current) => [consentimiento, ...current]);
    setMessage(consentimiento);
  }

  if (loading) return <LoadingScreen message="Cargando consentimientos…" />;

  return (
    <section className="consent-page">
      <div className="consent-header page-header">
        <div>
          <h1>Consentimientos</h1>
          <p className="dashboard-description">
            Consentimiento informado del cliente (DS 304/2002). Se guarda con un folio y se imprime listo para firmar.
          </p>
        </div>
        <button type="button" className="reservation-button" onClick={() => { setMessage(null); setCreating(true); }}>Nuevo consentimiento</button>
      </div>

      {message && (
        <Notice tone="ok" action={(
          <button type="button" className="reservation-button" onClick={() => openPdf(message)} disabled={opening === message.id}>
            {opening === message.id ? "Abriendo…" : "Abrir PDF"}
          </button>
        )}>
          Consentimiento folio {folioLabel(message.folio)} de {message.cliente} guardado. Ábrelo para imprimirlo o enviarlo.
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}

      <div className="consent-filters" role="search">
        <label>Buscar
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cliente, RUT, tatuador o folio" maxLength={60} />
        </label>
      </div>

      {visibles.length === 0 ? (
        <p className="empty-state">{search ? "No hay consentimientos que coincidan con la búsqueda." : "Todavía no hay consentimientos. Crea el primero con «Nuevo consentimiento»."}</p>
      ) : (
        <div className="consent-table-wrap">
          <table className="consent-table">
            <thead>
              <tr>
                <th scope="col">Folio</th>
                <th scope="col">Fecha</th>
                <th scope="col">Cliente</th>
                {user.role !== "tatuador" && <th scope="col">Tatuador</th>}
                <th scope="col">Trabajo</th>
                <th scope="col"><span className="consent-sr-only">PDF</span></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((item) => (
                <tr key={item.id}>
                  <td className="consent-folio">{folioLabel(item.folio)}</td>
                  <td className="consent-date"><time dateTime={item.fecha}>{formatDate(item.fecha)}</time></td>
                  <td className="consent-client-cell">
                    <span className="consent-client">{item.cliente}{item.menorDeEdad && <span className="consent-minor">Menor de edad</span>}</span>
                  </td>
                  {user.role !== "tatuador" && <td data-label="Tatuador">{item.tatuador}</td>}
                  <td data-label="Trabajo">
                    <span>{item.zonaCuerpo}</span>
                    <span className="consent-sub">{item.tipoTatuaje}</span>
                  </td>
                  <td className="consent-actions">
                    <button type="button" className="reservation-button reservation-button-secondary" onClick={() => openPdf(item)} disabled={opening === item.id}
                      aria-label={`Abrir el PDF del consentimiento folio ${folioLabel(item.folio)} de ${item.cliente}`}>
                      {opening === item.id ? "Abriendo…" : "PDF"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {creating && (
        <ConsentModal user={user} tatuadores={tatuadores} reservas={reservas} initialReservaId={initialReservaId}
          onSaved={saved} onClose={closeForm} />
      )}
    </section>
  );
}
