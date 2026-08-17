import { Router } from 'express';
import { db } from '../db.js';
import { identidad, soloPM } from '../middleware/identidad.js';

export const estadosRouter = Router();

estadosRouter.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM estado ORDER BY orden, nombre').all());
});

estadosRouter.post('/', identidad, soloPM, (req, res) => {
  const { nombre, color, orden = 0 } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  if (!color) return res.status(400).json({ error: 'color es obligatorio' });

  try {
    const info = db.prepare('INSERT INTO estado (nombre, color, orden) VALUES (?, ?, ?)').run(nombre, color, orden);
    res.status(201).json(db.prepare('SELECT * FROM estado WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un estado llamado "${nombre}".` });
    }
    res.status(400).json({ error: e.message });
  }
});

estadosRouter.put('/:id', identidad, soloPM, (req, res) => {
  const existente = db.prepare('SELECT * FROM estado WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Estado no encontrado' });

  const { nombre, color, orden } = req.body;
  try {
    db.prepare('UPDATE estado SET nombre = ?, color = ?, orden = ? WHERE id = ?').run(
      nombre ?? existente.nombre,
      color ?? existente.color,
      orden ?? existente.orden,
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM estado WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un estado llamado "${nombre}".` });
    }
    res.status(400).json({ error: e.message });
  }
});

// Si hay tareas usando este estado, la FK (estado_id NOT NULL) impide borrarlo.
estadosRouter.delete('/:id', identidad, soloPM, (req, res) => {
  try {
    db.prepare('DELETE FROM estado WHERE id = ?').run(req.params.id);
    res.status(204).end();
  } catch (e) {
    res.status(400).json({ error: 'No se puede borrar: hay tareas usando este estado.' });
  }
});
