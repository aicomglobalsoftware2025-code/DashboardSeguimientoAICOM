import { Router } from 'express';
import { db } from '../db.js';
import { identidad, soloPM } from '../middleware/identidad.js';

export const responsablesRouter = Router();

const ROLES_VALIDOS = ['PM', 'RESPONSABLE'];

// GET queda SIN middleware a propósito: Login.vue lo usa para validar el
// correo antes de que exista sesión — exigir identidad aquí bloquearía el
// login por completo (huevo y gallina).
responsablesRouter.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM responsable ORDER BY nombre').all());
});

responsablesRouter.post('/', identidad, soloPM, (req, res) => {
  const { nombre, correo, rol, color, activo = 1 } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  if (!correo) return res.status(400).json({ error: 'correo es obligatorio' });
  if (!ROLES_VALIDOS.includes(rol)) {
    return res.status(400).json({ error: `rol debe ser uno de: ${ROLES_VALIDOS.join(', ')}` });
  }
  if (!color) return res.status(400).json({ error: 'color es obligatorio' });

  try {
    const info = db.prepare(
      'INSERT INTO responsable (nombre, correo, rol, color, activo) VALUES (?, ?, ?, ?, ?)'
    ).run(nombre, correo, rol, color, activo ? 1 : 0);
    res.status(201).json(db.prepare('SELECT * FROM responsable WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un responsable con el correo "${correo}".` });
    }
    res.status(400).json({ error: e.message });
  }
});

responsablesRouter.put('/:id', identidad, soloPM, (req, res) => {
  const existente = db.prepare('SELECT * FROM responsable WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Responsable no encontrado' });

  const { nombre, correo, rol, color, activo } = req.body;
  if (rol && !ROLES_VALIDOS.includes(rol)) {
    return res.status(400).json({ error: `rol debe ser uno de: ${ROLES_VALIDOS.join(', ')}` });
  }

  try {
    db.prepare('UPDATE responsable SET nombre = ?, correo = ?, rol = ?, color = ?, activo = ? WHERE id = ?').run(
      nombre ?? existente.nombre,
      correo ?? existente.correo,
      rol ?? existente.rol,
      color ?? existente.color,
      activo === undefined ? existente.activo : (activo ? 1 : 0),
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM responsable WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un responsable con el correo "${correo}".` });
    }
    res.status(400).json({ error: e.message });
  }
});

// Si hay tareas o avances usando este responsable, la FK impide borrarlo.
responsablesRouter.delete('/:id', identidad, soloPM, (req, res) => {
  try {
    db.prepare('DELETE FROM responsable WHERE id = ?').run(req.params.id);
    res.status(204).end();
  } catch (e) {
    res.status(400).json({ error: 'No se puede borrar: hay tareas o avances de este responsable.' });
  }
});
