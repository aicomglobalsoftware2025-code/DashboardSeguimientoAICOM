import { Router } from 'express';
import { db } from '../db.js';
import { identidad } from '../middleware/identidad.js';

export const avancesRouter = Router();

// Lista fija en código (no catálogo editable), a propósito.
const TIPOS_AVANCE_VALIDOS = ['Avance', 'Bloqueo', 'Riesgo', 'Nota'];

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

  const { texto, fecha, tipo } = req.body;
  if (tipo !== undefined && !TIPOS_AVANCE_VALIDOS.includes(tipo)) {
    return res.status(400).json({ error: `tipo debe ser uno de: ${TIPOS_AVANCE_VALIDOS.join(', ')}` });
  }

  db.prepare('UPDATE avance SET texto = ?, fecha = ?, tipo = ? WHERE id = ?')
    .run(texto ?? existente.texto, fecha ?? existente.fecha, tipo ?? existente.tipo, req.params.id);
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
