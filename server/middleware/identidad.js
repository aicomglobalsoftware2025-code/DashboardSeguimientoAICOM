import { db } from '../db.js';

// Login sin contraseña (ver CLAUDE.md): el frontend manda quién dice ser en
// la cabecera X-Usuario-Correo. Esto es control de acceso para un equipo
// interno de confianza, NO seguridad anti-atacante — la cabecera se puede
// falsificar con cualquier cliente HTTP. Está bien así para esta herramienta.
export function identidad(req, res, next) {
  const correo = req.header('X-Usuario-Correo');
  if (!correo) {
    return res.status(401).json({ error: 'Falta identificarse (cabecera X-Usuario-Correo).' });
  }

  const responsable = db.prepare('SELECT * FROM responsable WHERE lower(correo) = lower(?)').get(correo);
  if (!responsable || !responsable.activo) {
    return res.status(401).json({ error: 'Usuario no reconocido o inactivo.' });
  }

  req.usuario = { id: responsable.id, nombre: responsable.nombre, correo: responsable.correo, rol: responsable.rol };
  next();
}

// Se monta DESPUÉS de identidad en la cadena de middlewares de una ruta, así
// req.usuario ya existe. Para operaciones donde solo PM/todos se decide según
// el CONTENIDO del body (ej. el PUT de tarea), no se usa este middleware —
// se revisa inline dentro del handler.
export function soloPM(req, res, next) {
  if (req.usuario.rol !== 'PM') {
    return res.status(403).json({ error: 'No tienes permiso para esta acción (requiere rol PM).' });
  }
  next();
}
