import { useEffect, useRef, useState } from "react";
import "./RowActionsMenu.css";

// Botón "⋯" con un menú chico de acciones para una fila de tabla (Detalles, Editar, Borrar…).
// items: [{ label, onClick, tone?: "danger" }]. Se cierra al elegir, al hacer clic fuera o con Escape.
export default function RowActionsMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function onKey(event) {
      if (event.key === "Escape") {
        setOpen(false);
        rootRef.current?.querySelector(".row-actions-trigger")?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="row-actions" ref={rootRef}>
      <button type="button" className="row-actions-trigger" aria-haspopup="menu" aria-expanded={open} aria-label={label}
        onClick={() => setOpen((value) => !value)}>⋯</button>
      {open && (
        <ul className="row-actions-menu" role="menu">
          {items.map((item) => (
            <li key={item.label} role="none">
              <button type="button" role="menuitem" className={item.tone === "danger" ? "is-danger" : ""}
                onClick={() => { setOpen(false); item.onClick(); }}>
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
