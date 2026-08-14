import { Router } from 'express';
import { db } from '../db.js';

export const tareasRouter = Router();

const ESTADOS_VALIDOS = ['pendiente', 'en_curso', 'finalizado', 'bloqueado'];

tareasRouter.post('/', (req, res) => {
  let {
    proyecto_id, sistema_id, tarea_padre_id = null,
    titulo, responsable = null, estado = 'pendiente',
    inicio = null, fin = null, prioridad = null, jira_key = null, orden = 0,
  } = req.body;

  if (!titulo) return res.status(400).json({ error: 'titulo es obligatorio' });
  if (!ESTADOS_VALIDOS.includes(estado)) {
    return res.status(400).json({ error: `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}` });
  }

  // Una subtarea hereda proyecto_id/sistema_id de su padre y no puede
  // cambiar de sistema respecto a él (regla de CLAUDE.md).
  if (tarea_padre_id) {
    const padre = db.prepare('SELECT * FROM tarea WHERE id = ?').get(tarea_padre_id);
    if (!padre) return res.status(400).json({ error: 'tarea_padre_id no existe' });
    proyecto_id = padre.proyecto_id;
    sistema_id = padre.sistema_id;
  }

  if (!proyecto_id || !sistema_id) {
    return res.status(400).json({ error: 'proyecto_id y sistema_id son obligatorios' });
  }

  try {
    const info = db.prepare(`
      INSERT INTO tarea (proyecto_id, sistema_id, tarea_padre_id, titulo, responsable, estado, inicio, fin, prioridad, jira_key, orden)
      VALUES (@proyecto_id, @sistema_id, @tarea_padre_id, @titulo, @responsable, @estado, @inicio, @fin, @prioridad, @jira_key, @orden)
    `).run({ proyecto_id, sistema_id, tarea_padre_id, titulo, responsable, estado, inicio, fin, prioridad, jira_key, orden });

    res.status(201).json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    // La FK compuesta (proyecto_id, sistema_id) -> proyecto_sistema cae aquí
    // si el sistema no está vinculado al proyecto.
    res.status(400).json({ error: 'proyecto_id/sistema_id inválido: ese sistema no está vinculado al proyecto.' });
  }
});

tareasRouter.put('/:id', (req, res) => {
  const existente = db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Tarea no encontrada' });

  const {
    titulo, responsable, estado, inicio, fin, prioridad, jira_key, orden,
  } = req.body;

  if (estado && !ESTADOS_VALIDOS.includes(estado)) {
    return res.status(400).json({ error: `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}` });
  }

  // No se permite mover una tarea de proyecto/sistema desde aquí: si hace
  // falta, se borra y se crea de nuevo. Evita romper la regla de herencia
  // de subtareas y la FK compuesta.
  db.prepare(`
    UPDATE tarea SET
      titulo = ?, responsable = ?, estado = ?, inicio = ?, fin = ?, prioridad = ?, jira_key = ?, orden = ?
    WHERE id = ?
  `).run(
    titulo ?? existente.titulo,
    responsable ?? existente.responsable,
    estado ?? existente.estado,
    inicio ?? existente.inicio,
    fin ?? existente.fin,
    prioridad ?? existente.prioridad,
    jira_key ?? existente.jira_key,
    orden ?? existente.orden,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id));
});

// Borra la tarea y (por ON DELETE CASCADE) sus subtareas.
tareasRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM tarea WHERE id = ?').run(req.params.id);
  res.status(204).end();
});
