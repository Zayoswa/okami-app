import { authBlob } from "./authService.js";
import { folioLabel } from "../utils/consentimientos.js";

// Abre el PDF de un consentimiento en una pestaña nueva (desde ahí se imprime o se descarga).
// La pestaña se abre antes de la descarga para que el navegador no la bloquee; si igual se bloquea,
// se descarga el archivo. consentimiento: { id, folio }. Lanza un Error con el mensaje para el usuario.
export async function openConsentPdf(consentimiento) {
  const tab = window.open("", "_blank");
  try {
    const blob = await authBlob(`/api/consentimientos/${encodeURIComponent(consentimiento.id)}/pdf`);
    const url = URL.createObjectURL(blob);
    if (tab) {
      tab.location.href = url;
    } else {
      const link = document.createElement("a");
      link.href = url;
      link.download = `consentimiento-${folioLabel(consentimiento.folio)}.pdf`;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    tab?.close();
    throw error instanceof Error ? error : new Error("No se pudo abrir el PDF.");
  }
}
