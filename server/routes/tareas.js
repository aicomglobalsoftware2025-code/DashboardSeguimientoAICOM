import { Router } from 'express';
import { db } from '../db.js';
import { identidad, soloPM } from '../middleware/identidad.js';

export const tareasRouter = Router();

function idEstadoPendiente() {
  const fila = db.prepare("SELECT id FROM estado WHERE nombre = 'Pendiente'").get();
  return fila?.id ?? null;
}

// Lista fija en código (no catálogo editable), a propósito.
const TIPOS_AVANCE_VALIDOS = ['Avance', 'Bloqueo', 'Riesgo', 'Nota'];

// Fase 1 - parte 2: para que el modal de "Importar de Jira" pueda marcar de
// antemano cuáles issues ya tienen tarea creada (antes de intentar nada).
tareasRouter.get('/jira-keys', (req, res) => {
  const filas = db.prepare('SELECT jira_key FROM tarea WHERE jira_key IS NOT NULL').all();
  res.json(filas.map((f) => f.jira_key));
});

// Pantalla "Por vencer": todas las tareas con fecha fin (sin fin no pueden
// vencer), excluyendo Finalizado. El semáforo (vencida/por vencer/a tiempo)
// se calcula en el frontend contra la fecha de HOY del navegador, igual que
// la marca de "hoy" del cronograma — aquí solo se entregan los datos crudos.
tareasRouter.get('/por-vencer', identidad, (req, res) => {
  const filas = db.prepare(`
    SELECT
      t.id, t.titulo, t.fin, t.proyecto_id, t.responsable_id,
      p.nombre AS proyecto_nombre,
      r.nombre AS responsable_nombre, r.color AS responsable_color,
      e.nombre AS estado_nombre, e.color AS estado_color
    FROM tarea t
    JOIN proyecto p ON p.id = t.proyecto_id
    LEFT JOIN responsable r ON r.id = t.responsable_id
    JOIN estado e ON e.id = t.estado_id
    WHERE t.fin IS NOT NULL AND e.nombre != 'Finalizado'
    ORDER BY t.fin ASC
  `).all();
  res.json(filas);
});

// Bitácora de avances de una tarea (feed tipo "daily"). Protegido con
// identidad: hace falta saber quién pide/escribe para aplicar el permiso
// autor-o-PM en editar/borrar (ver server/routes/avances.js).
tareasRouter.get('/:id/avances', identidad, (req, res) => {
  const filas = db.prepare(`
    SELECT a.*, r.nombre AS autor_nombre, r.color AS autor_color
    FROM avance a
    JOIN responsable r ON r.id = a.autor_id
    WHERE a.tarea_id = ?
    ORDER BY a.fecha DESC, a.id DESC
  `).all(req.params.id);
  res.json(filas);
});

// autor_id SIEMPRE sale de la sesión (req.usuario), nunca del body: así
// nadie puede registrar un avance a nombre de otra persona.
tareasRouter.post('/:id/avances', identidad, (req, res) => {
  const tarea = db.prepare('SELECT id FROM tarea WHERE id = ?').get(req.params.id);
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });

  const texto = (req.body.texto || '').trim();
  if (!texto) return res.status(400).json({ error: 'texto es obligatorio' });
  const fecha = req.body.fecha || new Date().toISOString().slice(0, 10);

  const tipo = req.body.tipo || 'Avance';
  if (!TIPOS_AVANCE_VALIDOS.includes(tipo)) {
    return res.status(400).json({ error: `tipo debe ser uno de: ${TIPOS_AVANCE_VALIDOS.join(', ')}` });
  }

  const info = db.prepare(`
    INSERT INTO avance (tarea_id, fecha, texto, tipo, autor_id)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.params.id, fecha, texto, tipo, req.usuario.id);

  const creado = db.prepare(`
    SELECT a.*, r.nombre AS autor_nombre, r.color AS autor_color
    FROM avance a JOIN responsable r ON r.id = a.autor_id
    WHERE a.id = ?
  `).get(info.lastInsertRowid);
  res.status(201).json(creado);
});

// Abierto a cualquier usuario logueado: crear una tarea (con sus fechas
// iniciales) no es "editar fechas" en el sentido restringido a PM — eso
// aplica solo a REPROGRAMAR una tarea ya existente (ver el PUT abajo).
tareasRouter.post('/', identidad, (req, res) => {
  let {
    proyecto_id, sistema_id, tarea_padre_id = null,
    titulo, responsable_id = null, estado_id = null,
    inicio = null, fin = null, prioridad = null, jira_key = null, orden = 0,
  } = req.body;

  if (!titulo) return res.status(400).json({ error: 'titulo es obligatorio' });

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

  // Pendiente es el estado por defecto de una tarea nueva.
  if (!estado_id) estado_id = idEstadoPendiente();

  try {
    const info = db.prepare(`
      INSERT INTO tarea (proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden)
      VALUES (@proyecto_id, @sistema_id, @tarea_padre_id, @titulo, @responsable_id, @estado_id, @inicio, @fin, @prioridad, @jira_key, @orden)
    `).run({ proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden });

    res.status(201).json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (e.message.includes('tarea.jira_key')) {
      return res.status(400).json({ error: `Ya existe una tarea con la clave de Jira "${jira_key}".` });
    }
    // Puede caer aquí por otros dos motivos: (proyecto_id, sistema_id) no
    // vinculado en proyecto_sistema, o responsable_id/estado_id inexistentes.
    res.status(400).json({ error: 'Datos inválidos: revisa que el sistema esté vinculado al proyecto y que responsable/estado existan.' });
  }
});

tareasRouter.put('/:id', identidad, (req, res) => {
  const existente = db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Tarea no encontrada' });

  const {
    titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden,
  } = req.body;

  // Punto fino (Paso 4): esta misma ruta sirve para varias cosas con
  // permisos distintos. Abierto a cualquier logueado: estado_id (y
  // prioridad/jira_key/orden, sin restricción explícita). Solo PM: título,
  // responsable_id y fechas (incluye el arrastre de barras, que también usa
  // este PUT). Se distingue por qué campos TRAE el body, no por su valor
  // merge-eado con lo existente.
  const CAMPOS_SOLO_PM = ['titulo', 'responsable_id', 'inicio', 'fin'];
  const cambiaCampoDePM = CAMPOS_SOLO_PM.some((campo) => req.body[campo] !== undefined);
  if (cambiaCampoDePM && req.usuario.rol !== 'PM') {
    return res.status(403).json({ error: 'No tienes permiso para cambiar título, responsable o fechas de esta tarea (requiere rol PM).' });
  }

  // No se permite mover una tarea de proyecto/sistema desde aquí: si hace
  // falta, se borra y se crea de nuevo. Evita romper la regla de herencia
  // de subtareas y la FK compuesta.
  try {
    db.prepare(`
      UPDATE tarea SET
        titulo = ?, responsable_id = ?, estado_id = ?, inicio = ?, fin = ?, prioridad = ?, jira_key = ?, orden = ?
      WHERE id = ?
    `).run(
      titulo ?? existente.titulo,
      responsable_id === undefined ? existente.responsable_id : responsable_id,
      estado_id ?? existente.estado_id,
      inicio ?? existente.inicio,
      fin ?? existente.fin,
      prioridad ?? existente.prioridad,
      jira_key ?? existente.jira_key,
      orden ?? existente.orden,
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id));
  } catch (e) {
    res.status(400).json({ error: 'responsable_id o estado_id inválido.' });
  }
});

// Borra la tarea y (por ON DELETE CASCADE) sus subtareas y avances. Ahora
// solo PM (antes estaba abierto a todos).
tareasRouter.delete('/:id', identidad, soloPM, (req, res) => {
  db.prepare('DELETE FROM tarea WHERE id = ?').run(req.params.id);
  res.status(204).end();
});
