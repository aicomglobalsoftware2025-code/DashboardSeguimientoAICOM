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
