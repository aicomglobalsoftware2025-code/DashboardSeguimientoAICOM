import { Router } from 'express';
import { db } from '../db.js';
import { identidad } from '../middleware/identidad.js';

export const avancesRouter = Router();

// Autor del avance o PM: la misma regla para editar y borrar.
function puedeEditar(avance, usuario) {
  return avance.autor_id === usuario.id || usuario.rol === 'PM';
}

avancesRouter.put('/:id', identidad, (req, res) => {
  const existente = db.prepare('SELECT * FROM avance WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Avance no encontrado' });
  if (!puedeEditar(existente, req.usuario)) {
    return res.status(403).json({ error: 'Solo el autor del avance o un PM pueden editarlo.' });
  }

  const { texto, fecha } = req.body;
  db.prepare('UPDATE avance SET texto = ?, fecha = ? WHERE id = ?')
    .run(texto ?? existente.texto, fecha ?? existente.fecha, req.params.id);
  res.json(db.prepare('SELECT * FROM avance WHERE id = ?').get(req.params.id));
});

avancesRouter.delete('/:id', identidad, (req, res) => {
  const existente = db.prepare('SELECT * FROM avance WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Avance no encontrado' });
  if (!puedeEditar(existente, req.usuario)) {
    return res.status(403).json({ error: 'Solo el autor del avance o un PM pueden borrarlo.' });
  }

  db.prepare('DELETE FROM avance WHERE id = ?').run(req.params.id);
  res.status(204).end();
});
