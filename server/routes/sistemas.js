import { Router } from 'express';
import { db } from '../db.js';

export const sistemasRouter = Router();

sistemasRouter.get('/', (req, res) => {
  const sistemas = db.prepare('SELECT * FROM sistema ORDER BY orden, nombre').all();
  res.json(sistemas);
});

sistemasRouter.post('/', (req, res) => {
  const { nombre, orden = 0 } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });

  try {
    const info = db.prepare('INSERT INTO sistema (nombre, orden) VALUES (?, ?)').run(nombre, orden);
    const sistema = db.prepare('SELECT * FROM sistema WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(sistema);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

sistemasRouter.put('/:id', (req, res) => {
  const { nombre, orden } = req.body;
  const existente = db.prepare('SELECT * FROM sistema WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Sistema no encontrado' });

  db.prepare('UPDATE sistema SET nombre = ?, orden = ? WHERE id = ?').run(
    nombre ?? existente.nombre,
    orden ?? existente.orden,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM sistema WHERE id = ?').get(req.params.id));
});

sistemasRouter.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM sistema WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

// Cronograma unificado del sistema: todas las tareas (de todos sus
// proyectos vinculados, incluidos los generales) agrupadas por proyecto.
sistemasRouter.get('/:id/tareas', (req, res) => {
  const sistema = db.prepare('SELECT * FROM sistema WHERE id = ?').get(req.params.id);
  if (!sistema) return res.status(404).json({ error: 'Sistema no encontrado' });

  const proyectos = db.prepare(`
    SELECT p.* FROM proyecto p
    JOIN proyecto_sistema ps ON ps.proyecto_id = p.id
    WHERE ps.sistema_id = ? AND p.cliente_id IS NULL
    ORDER BY p.orden, p.nombre
  `).all(req.params.id);

  // tarea.sistema_id ya está garantizado válido por la FK compuesta al
  // crearse, así que basta filtrar por sistema_id sin volver a unir contra
  // proyecto_sistema.
  const todasLasTareas = db.prepare(`
    SELECT t.* FROM tarea t
    JOIN proyecto p ON p.id = t.proyecto_id
    WHERE t.sistema_id = ? AND t.es_libre = 0 AND p.cliente_id IS NULL
    ORDER BY t.proyecto_id, t.orden, t.id
  `).all(req.params.id);

  // Anida subtareas dentro de su tarea padre (un solo nivel, según CLAUDE.md).
  const subtareasPorPadre = new Map();
  for (const t of todasLasTareas) {
    if (t.tarea_padre_id) {
      if (!subtareasPorPadre.has(t.tarea_padre_id)) subtareasPorPadre.set(t.tarea_padre_id, []);
      subtareasPorPadre.get(t.tarea_padre_id).push(t);
    }
  }
  const tareasRaiz = todasLasTareas
    .filter((t) => !t.tarea_padre_id)
    .map((t) => ({ ...t, subtareas: subtareasPorPadre.get(t.id) ?? [] }));

  const tareasPorProyecto = proyectos.map((p) => ({
    proyecto: p,
    tareas: tareasRaiz.filter((t) => t.proyecto_id === p.id),
  }));

  res.json({ sistema, proyectos, tareasPorProyecto });
});
