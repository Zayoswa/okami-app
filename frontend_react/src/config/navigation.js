// Módulos de la app. label: texto del menú lateral; name y description: botón de la página Inicio.
// Roles: admin (todo), recepcion (gestiona el estudio, sin Dashboard gerencial ni Arriendos)
// y tatuador (su panel, sus reservas, Espacios de solo lectura y los consentimientos de sus clientes).
// El calendario de la semana está dentro de Reservas y Mis reservas (/calendario redirige ahí).
export const navigation = [
  { id: "inicio", path: "/inicio", label: "Inicio", name: "Inicio", roles: ["admin", "recepcion", "tatuador"] },
  { id: "dashboard", path: "/dashboard", label: "Dashboard", name: "Dashboard", description: "Arriendo del mes, ventas y sesiones por cerrar", roles: ["admin"] },
  { id: "arriendos", path: "/arriendos", label: "Arriendos", name: "Arriendos", description: "Lo que paga cada tatuador y sus pagos", roles: ["admin"] },
  { id: "reservas", path: "/reservas", label: "Reservas", name: "Reservas", description: "La semana y todas las reservas: crear, buscar y cerrar", roles: ["admin", "recepcion"] },
  { id: "mi-panel", path: "/mi-panel", label: "Mi panel", name: "Mi panel", description: "Tus ganancias, sesiones y arriendo del mes", roles: ["tatuador"] },
  { id: "mis-reservas", path: "/mis-reservas", label: "Mis reservas", name: "Mis reservas", description: "Tus reservas y la semana del estudio", roles: ["tatuador"] },
  { id: "tatuadores", path: "/tatuadores", label: "Tatuadores", name: "Tatuadores", description: "Registro, acceso y modalidad", roles: ["admin", "recepcion"],
    // El admin ve tatuadores y recepción, así que para él el módulo se llama Usuarios (la ruta no cambia).
    byRole: { admin: { label: "Usuarios", name: "Usuarios", description: "Tatuadores y recepción: registro y acceso" } } },
  { id: "actividad", path: "/actividad", label: "Actividad", name: "Actividad", description: "Quién hizo qué y cuándo en el estudio", roles: ["admin", "recepcion"] },
  { id: "puestos", path: "/espacios", label: "Espacios", name: "Espacios", description: "Estado, tipo y titulares de los puestos", roles: ["admin", "recepcion", "tatuador"],
    // El tatuador ve Espacios de solo lectura y agenda desde ahí en los puestos que puede usar.
    byRole: { tatuador: { description: "Qué puestos están libres y agenda en uno" } } },
  { id: "consentimientos", path: "/consentimientos", label: "Consentimientos", name: "Consentimientos", description: "Consentimiento informado del cliente, listo para imprimir", roles: ["admin", "recepcion", "tatuador"] },
  // Módulos planificados (sin página todavía). No están en ORDER, así que no aparecen en el menú ni en Inicio;
  // para mostrarlos como "Próximamente", agregar su id en ORDER.
  { id: "alertas", label: "Alertas (Próximamente)", name: "Alertas", comingSoon: true, roles: ["admin", "recepcion"] },
  { id: "documentacion", label: "Documentación (Próximamente)", name: "Documentación", comingSoon: true, roles: ["admin", "recepcion"] },
];

const ORDER = {
  admin: ["inicio", "dashboard", "arriendos", "reservas", "consentimientos", "tatuadores", "puestos", "actividad"],
  recepcion: ["inicio", "reservas", "consentimientos", "tatuadores", "puestos", "actividad"],
  tatuador: ["inicio", "mi-panel", "mis-reservas", "puestos", "consentimientos"],
};

export function modulesForUser(user) {
  const order = ORDER[user?.role] ?? [];
  return order
    .map((id) => navigation.find((module) => module.id === id))
    .filter((module) => module?.roles.includes(user?.role))
    .map((module) => ({ ...module, ...module.byRole?.[user.role] }))
    .sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)));
}

export function canAccessModule(user, moduleId) {
  return navigation.some((module) => module.id === moduleId && module.roles.includes(user?.role));
}
