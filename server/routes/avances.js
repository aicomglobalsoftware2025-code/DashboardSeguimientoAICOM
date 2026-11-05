import { Router } from 'express';
import { db } from '../db.js';
import { identidad } from '../middleware/identidad.js';
import { condicionModo } from '../modo.js';

export const avancesRouter = Router();

// Lista fija en código (no catálogo editable), a propósito.
const TIPOS_AVANCE_VALIDOS = ['Avance', 'Bloqueo', 'Riesgo', 'Nota'];

// Autor del avance o PM: la misma regla para editar y borrar.
function puedeEditar(avance, usuario) {
  return avance.autor_id === usuario.id || usuario.rol === 'PM';
}

const ALCANCES_VALIDOS = ['todos', 'proyecto', 'sistema', 'cliente'];

// Fase 2: datos crudos para el botón "Generar resumen" (el texto final se
// arma en el frontend, igual que el semáforo de "Por vencer"). Protegido
// solo con identidad — cualquier usuario logueado puede generar un resumen,
// no es una vista exclusiva de PM.
avancesRouter.get('/resumen', identidad, (req, res) => {
  const { desde, hasta, alcance, proyectoId, sistemaId, clienteId } = req.query;

  if (!desde || !hasta) return res.status(400).json({ error: 'desde y hasta son obligatorios' });
  if (!ALCANCES_VALIDOS.includes(alcance)) {
    return res.status(400).json({ error: `alcance debe ser uno de: ${ALCANCES_VALIDOS.join(', ')}` });
  }
  if (alcance === 'proyecto' && !proyectoId) return res.status(400).json({ error: 'proyectoId es obligatorio para alcance=proyecto' });
  if (alcance === 'sistema' && !sistemaId) return res.status(400).json({ error: 'sistemaId es obligatorio para alcance=sistema' });
  if (alcance === 'cliente' && !clienteId) return res.status(400).json({ error: 'clienteId es obligatorio para alcance=cliente' });

  let filtroExtra = '';
  const params = [desde, hasta];
  if (alcance === 'proyecto') {
    filtroExtra = 'AND t.proyecto_id = ?';
    params.push(proyectoId);
  } else if (alcance === 'sistema') {
    // Mismo criterio que el cronograma unificado de sistema (sistemasRouter):
    // tarea.sistema_id ya identifica el sistema sin necesidad de otro JOIN.
    filtroExtra = 'AND t.sistema_id = ?';
    params.push(sistemaId);
  } else if (alcance === 'cliente') {
    // Módulo por Cliente: todos los proyectos del cliente (incluido su
    // contenedor de asistencias).
    filtroExtra = 'AND p.cliente_id = ?';
    params.push(clienteId);
  }

  // "Solo lo asignado" (Paso 5): un no-PM resume solo sus propias tareas.
  if (req.usuario.rol !== 'PM') {
    filtroExtra += ' AND t.responsable_id = ?';
    params.push(req.usuario.id);
  }

  const filas = db.prepare(`
    SELECT a.fecha, a.texto, a.tipo, t.titulo AS tarea_titulo, t.jira_key, p.nombre AS proyecto_nombre, r.nombre AS autor_nombre
    FROM avance a
    JOIN tarea t ON t.id = a.tarea_id
    JOIN proyecto p ON p.id = t.proyecto_id
    JOIN responsable r ON r.id = a.autor_id
    WHERE a.fecha BETWEEN ? AND ? AND ${condicionModo(req)} ${filtroExtra}
    ORDER BY p.nombre, t.titulo, a.fecha, a.id
  `).all(...params);

  res.json(filas);
});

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
