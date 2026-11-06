// Mapea el campo "Tipo de Asistencia" de Jira (customfield_11048, ej.
// "RutasWin", "GesMobile", "Portal Matutano") a un sistema/aplicación del
// catálogo. Centralizado aquí (como client/src/mapeoEstadoJira.js) para que
// agregar equivalencias sea un cambio en un solo lugar.
//
// 1) Coincidencia por NOMBRE normalizado (sin mayúsculas, espacios ni tildes):
//    "RutasWin" = RUTASWIN, "GesMobile" = GESMOBILE, "Ahora" = AHORA...
//    Si mañana se crea en el catálogo un sistema con el mismo nombre (ej. KAIS),
//    se detecta solo, sin tocar este archivo.
// 2) Si no coincide, EQUIVALENCIAS declaradas a mano (nombre Jira -> nombre
//    del sistema en el catálogo).
// 3) Si tampoco: null = "sin aplicación". Nunca rompe la importación. Valores
//    como "Solicitud enviada por correo electrónico" o "2.Certificación
//    Release (Tester)" no son aplicaciones y caen aquí.

const EQUIVALENCIAS = {
  portalmatutano: 'PORTAL',
};

function normalizar(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // quita tildes
    .replace(/[^a-zA-Z0-9]/g, '') // quita espacios y signos
    .toLowerCase();
}

// sistemas: [{ id, nombre }] del catálogo. Devuelve el sistema o null.
export function sistemaDeTipoAsistencia(valorJira, sistemas) {
  if (!valorJira) return null;
  const clave = normalizar(valorJira);
  const porNombre = sistemas.find((s) => normalizar(s.nombre) === clave);
  if (porNombre) return porNombre;
  const equivalente = EQUIVALENCIAS[clave];
  if (equivalente) return sistemas.find((s) => normalizar(s.nombre) === normalizar(equivalente)) ?? null;
  return null;
}
