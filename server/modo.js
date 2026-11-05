// Módulo "Proyecto por Cliente": separa los datos de cada modo.
// El frontend manda el modo en la cabecera X-Modo (ver client/src/api.js).
// Misma regla que usePermisos.esModoCliente en el frontend: solo el PM elige
// modo; cualquier otro usuario trabaja SIEMPRE en modo CLIENTE, diga lo que
// diga la cabecera.

export function modoDe(req) {
  if (req.usuario && req.usuario.rol !== 'PM') return 'CLIENTE';
  return req.header('X-Modo') === 'CLIENTE' ? 'CLIENTE' : 'PRODUCTO';
}

// Fragmento SQL para filtrar proyectos según el modo. `alias` es el alias de
// la tabla proyecto en la consulta (ej. 'p'). Producto = sin cliente.
export function condicionModo(req, alias = 'p') {
  return modoDe(req) === 'CLIENTE'
    ? `${alias}.cliente_id IS NOT NULL`
    : `${alias}.cliente_id IS NULL`;
}
