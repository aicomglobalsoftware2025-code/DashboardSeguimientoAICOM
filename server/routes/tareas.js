import { Router } from 'express';
import { db } from '../db.js';
import { identidad } from '../middleware/identidad.js';
import { condicionModo } from '../modo.js';

export const tareasRouter = Router();

function idEstadoPorNombre(nombre) {
  const fila = db.prepare('SELECT id FROM estado WHERE nombre = ?').get(nombre);
  return fila?.id ?? null;
}
function idEstadoPendiente() {
  return idEstadoPorNombre('Pendiente');
}

// Mismo formato que datetime('now') de SQLite ('YYYY-MM-DD HH:MM:SS'), para
// poder comparar/ordenar estado_cambiado_en como texto sin conversión.
function fechaHoraActualSQL() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

// Centraliza CUÁNDO se actualiza estado_cambiado_en: solo si estado_id
// realmente cambió, nunca por cualquier otra edición de la tarea. Las 3 vías
// que pueden cambiar el estado (chip del grid vía PUT, "trabajando ahora" al
// soltar, e importación de Jira) deben pasar por aquí.
function valorEstadoCambiadoEn(estadoIdActual, estadoIdNuevo, valorPrevio) {
  return estadoIdNuevo !== estadoIdActual ? fechaHoraActualSQL() : valorPrevio;
}

// Regla del sistema de una tarea (antes era una FK compuesta, ver db.js):
//  - sin sistema (null): siempre válido;
//  - el proyecto TIENE sistemas vinculados: debe ser uno de ellos;
//  - el proyecto NO tiene ninguno: vale cualquier sistema del catálogo.
// Devuelve el mensaje de error, o null si es válido. Único punto de la regla
// (lo usan crear y editar tarea).
function errorSistemaDeTarea(proyectoId, sistemaId) {
  if (sistemaId === null || sistemaId === undefined || !proyectoId) return null;
  if (!db.prepare('SELECT 1 FROM sistema WHERE id = ?').get(sistemaId)) return 'El sistema indicado no existe.';
  const vinculados = db.prepare('SELECT sistema_id FROM proyecto_sistema WHERE proyecto_id = ?').all(proyectoId).map((f) => f.sistema_id);
  if (vinculados.length && !vinculados.includes(Number(sistemaId))) {
    return 'Ese sistema no está vinculado al proyecto de la tarea.';
  }
  return null;
}

// Listas fijas en código (no catálogos editables), a propósito.
const TIPOS_AVANCE_VALIDOS = ['Avance', 'Bloqueo', 'Riesgo', 'Nota'];
const RESULTADOS_SOLTAR_VALIDOS = ['terminada', 'pausar', 'sigue'];
const ESTADOS_PAUSA_VALIDOS = ['Pendiente', 'Stand By'];

// "Mi día": tareas En Curso del usuario logueado + su último avance (de
// referencia, para reportar sin tener que abrir la bitácora a buscarlo).
// Una consulta chica de "último avance" por tarea (no una subconsulta
// correlacionada) porque el universo es siempre pequeño: las tareas En
// Curso de UNA sola persona, nunca toda la tabla.
tareasRouter.get('/mi-dia', identidad, (req, res) => {
  const tareas = db.prepare(`
    SELECT t.id, t.titulo, t.proyecto_id, t.creado_en, p.nombre AS proyecto_nombre
    FROM tarea t
    JOIN proyecto p ON p.id = t.proyecto_id
    JOIN estado e ON e.id = t.estado_id
    WHERE t.responsable_id = ? AND e.nombre = 'En Curso' AND ${condicionModo(req)}
    ORDER BY p.nombre, t.titulo
  `).all(req.usuario.id);

  const ultimoAvanceStmt = db.prepare(`
    SELECT fecha, texto, tipo FROM avance WHERE tarea_id = ? ORDER BY fecha DESC, id DESC LIMIT 1
  `);
  const resultado = tareas.map((t) => ({ ...t, ultimoAvance: ultimoAvanceStmt.get(t.id) ?? null }));

  res.json(resultado);
});

// Condición compartida por /mi-daily y /daily-equipo: qué tareas entran al
// daily (por ESTADO actual, no por avances). Finalizado se filtra además por
// estado_cambiado_en >= ?desde (el último día laborable, que calcula el
// frontend) para no arrastrar cerradas históricas; las demás secciones van
// sin filtro de fecha. El frontend agrupa por estado_nombre (ver
// client/src/dailyEquipo.js — misma lógica de agrupamiento para ambos).
const CONDICION_DAILY = `
  (
    e.nombre IN ('En Curso', 'Pendiente', 'Stand By', 'Pruebas')
    OR (e.nombre = 'Finalizado' AND t.estado_cambiado_en >= ?)
  )
`;

// "Generar mi daily": tareas del usuario logueado.
tareasRouter.get('/mi-daily', identidad, (req, res) => {
  const { desde } = req.query;
  if (!desde) return res.status(400).json({ error: 'desde es obligatorio (YYYY-MM-DD)' });

  const tareas = db.prepare(`
    SELECT t.jira_key, t.titulo, t.es_libre, e.nombre AS estado_nombre
    FROM tarea t
    JOIN estado e ON e.id = t.estado_id
    LEFT JOIN proyecto p ON p.id = t.proyecto_id
    WHERE t.responsable_id = ? AND ${CONDICION_DAILY} AND (t.es_libre = 1 OR ${condicionModo(req)})
    ORDER BY t.titulo
  `).all(req.usuario.id, desde);

  res.json(tareas);
});

// "Tablero de Dailies": la MISMA condición de arriba, pero para TODOS los
// responsables a la vez (sin filtrar por usuario) — es transparencia de
// equipo a propósito, no un dato sensible por persona, así que solo exige
// estar logueado (sin soloPM). El frontend agrupa por responsable_id.
tareasRouter.get('/daily-equipo', identidad, (req, res) => {
  const { desde } = req.query;
  if (!desde) return res.status(400).json({ error: 'desde es obligatorio (YYYY-MM-DD)' });

  const tareas = db.prepare(`
    SELECT t.responsable_id, t.jira_key, t.titulo, t.es_libre, e.nombre AS estado_nombre
    FROM tarea t
    JOIN estado e ON e.id = t.estado_id
    LEFT JOIN proyecto p ON p.id = t.proyecto_id
    WHERE t.responsable_id IS NOT NULL AND ${CONDICION_DAILY} AND (t.es_libre = 1 OR ${condicionModo(req)})
    ORDER BY t.responsable_id, t.titulo
  `).all(desde);

  res.json(tareas);
});

// Tareas libres del usuario logueado (checklist personal en "Mi día"): sin
// proyecto ni fechas de cronograma, solo estado_id y fecha_matricula.
tareasRouter.get('/mis-libres', identidad, (req, res) => {
  const filas = db.prepare(`
    SELECT t.*, e.nombre AS estado_nombre, e.color AS estado_color
    FROM tarea t
    JOIN estado e ON e.id = t.estado_id
    WHERE t.responsable_id = ? AND t.es_libre = 1
    ORDER BY t.fecha_matricula DESC, t.id DESC
  `).all(req.usuario.id);
  res.json(filas);
});

// Para el modal "Sincronizar con Jira": además de saber cuáles issues ya
// tienen tarea creada (anti-duplicados), trae su estado local actual para
// que el frontend detecte cuáles cambiaron de estado en Jira.
tareasRouter.get('/jira-importadas', (req, res) => {
  const filas = db.prepare(`
    SELECT t.id, t.jira_key, t.titulo, t.estado_id, t.proyecto_id, t.sistema_id, p.cliente_id, e.nombre AS estado_nombre,
      -- Para avisar antes de borrar una ya eliminada en Jira: el DELETE
      -- arrastra (ON DELETE CASCADE) sus avances y subtareas.
      (SELECT COUNT(*) FROM avance a WHERE a.tarea_id = t.id) AS num_avances,
      (SELECT COUNT(*) FROM tarea s WHERE s.tarea_padre_id = t.id) AS num_subtareas
    FROM tarea t
    JOIN estado e ON e.id = t.estado_id
    LEFT JOIN proyecto p ON p.id = t.proyecto_id
    WHERE t.jira_key IS NOT NULL
  `).all();
  res.json(filas);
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
    WHERE t.fin IS NOT NULL AND e.nombre != 'Finalizado' AND t.es_libre = 0 AND ${condicionModo(req)}
    ORDER BY t.fin ASC
  `).all();
  res.json(filas);
});

// "Trabajando ahora": foco del día del usuario, distinto del estado En Curso
// (que es planificación). Devuelve SIEMPRE las del usuario logueado — no hay
// vista de "de todos" pedida, y las reglas de marcar/soltar son personales.
tareasRouter.get('/trabajando-ahora', identidad, (req, res) => {
  const filas = db.prepare(`
    SELECT t.id, t.titulo, t.proyecto_id, p.nombre AS proyecto_nombre
    FROM tarea t
    JOIN proyecto p ON p.id = t.proyecto_id
    WHERE t.responsable_id = ? AND t.trabajando_ahora = 1
    ORDER BY t.id
  `).all(req.usuario.id);
  res.json(filas);
});

tareasRouter.post('/:id/marcar-trabajando', identidad, (req, res) => {
  const tarea = db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id);
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });

  if (tarea.responsable_id !== req.usuario.id) {
    return res.status(403).json({ error: 'Solo el responsable de la tarea puede marcarla como "trabajando ahora".' });
  }
  const estadoTarea = db.prepare('SELECT nombre FROM estado WHERE id = ?').get(tarea.estado_id);
  if (estadoTarea?.nombre !== 'En Curso') {
    return res.status(400).json({ error: 'Solo se puede marcar una tarea en estado "En Curso".' });
  }

  if (tarea.trabajando_ahora) {
    return res.json(tarea); // ya estaba marcada: no-op idempotente, no es error
  }

  // Máximo 2 por usuario: no se bloquea en seco, se informa cuáles tiene
  // marcadas para que el frontend ofrezca soltar una primero.
  const marcadas = db.prepare('SELECT id, titulo FROM tarea WHERE responsable_id = ? AND trabajando_ahora = 1').all(req.usuario.id);
  if (marcadas.length >= 2) {
    return res.status(409).json({
      error: 'Ya tienes 2 tareas marcadas como "trabajando ahora". Suelta una antes de marcar otra.',
      tareasMarcadas: marcadas,
    });
  }

  db.prepare('UPDATE tarea SET trabajando_ahora = 1 WHERE id = ?').run(req.params.id);
  res.json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id));
});

// Flujo riguroso al soltar: qué pasó con la tarea decide su estado final.
tareasRouter.post('/:id/soltar-trabajando', identidad, (req, res) => {
  const tarea = db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id);
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });

  if (tarea.responsable_id !== req.usuario.id) {
    return res.status(403).json({ error: 'Solo el responsable de la tarea puede soltarla.' });
  }
  if (!tarea.trabajando_ahora) {
    return res.status(400).json({ error: 'Esta tarea no está marcada como "trabajando ahora".' });
  }

  const { resultado, estadoPausa } = req.body;
  if (!RESULTADOS_SOLTAR_VALIDOS.includes(resultado)) {
    return res.status(400).json({ error: `resultado debe ser uno de: ${RESULTADOS_SOLTAR_VALIDOS.join(', ')}` });
  }

  let nuevoEstadoId = tarea.estado_id; // 'sigue': se queda En Curso tal cual
  if (resultado === 'terminada') {
    nuevoEstadoId = idEstadoPorNombre('Finalizado');
  } else if (resultado === 'pausar') {
    if (!ESTADOS_PAUSA_VALIDOS.includes(estadoPausa)) {
      return res.status(400).json({ error: `estadoPausa debe ser uno de: ${ESTADOS_PAUSA_VALIDOS.join(', ')}` });
    }
    nuevoEstadoId = idEstadoPorNombre(estadoPausa);
  }

  const nuevoEstadoCambiadoEn = valorEstadoCambiadoEn(tarea.estado_id, nuevoEstadoId, tarea.estado_cambiado_en);
  db.prepare('UPDATE tarea SET trabajando_ahora = 0, estado_id = ?, estado_cambiado_en = ? WHERE id = ?').run(nuevoEstadoId, nuevoEstadoCambiadoEn, req.params.id);
  res.json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id));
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
    proyecto_id, sistema_id = null, tarea_padre_id = null,
    titulo, responsable_id = null, estado_id = null,
    inicio = null, fin = null, prioridad = null, jira_key = null, orden = 0,
    es_libre = false, fecha_matricula = null,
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

  if (es_libre) {
    // Una tarea libre no cuelga de proyecto ni sistema ni tiene fechas de
    // cronograma: se fuerza aquí, sin confiar en lo que mande el cliente.
    proyecto_id = null;
    sistema_id = null;
    inicio = null;
    fin = null;
    fecha_matricula = fecha_matricula || new Date().toISOString().slice(0, 10);
  } else {
    // sistema_id es opcional (proyectos "sin sistema" no tienen ninguno para
    // vincular) — la FK compuesta ya valida que, SI viene, sea un par
    // (proyecto_id, sistema_id) realmente vinculado.
    if (!proyecto_id) {
      return res.status(400).json({ error: 'proyecto_id es obligatorio' });
    }
    fecha_matricula = null;
  }

  const errorSistema = errorSistemaDeTarea(proyecto_id, sistema_id);
  if (errorSistema) return res.status(400).json({ error: errorSistema });

  // Pendiente es el estado por defecto de una tarea nueva.
  if (!estado_id) estado_id = idEstadoPendiente();

  try {
    const ahora = fechaHoraActualSQL();
    const info = db.prepare(`
      INSERT INTO tarea (proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, estado_cambiado_en, es_libre, fecha_matricula, creado_en)
      VALUES (@proyecto_id, @sistema_id, @tarea_padre_id, @titulo, @responsable_id, @estado_id, @inicio, @fin, @prioridad, @jira_key, @orden, @estado_cambiado_en, @es_libre, @fecha_matricula, @creado_en)
    `).run({ proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, estado_cambiado_en: ahora, es_libre: es_libre ? 1 : 0, fecha_matricula, creado_en: ahora });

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
    titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, sistema_id,
  } = req.body;

  // Punto fino (Paso 4): esta misma ruta sirve para varias cosas con
  // permisos distintos. Abierto a cualquier logueado: estado_id (y
  // prioridad/jira_key/orden, sin restricción explícita). Solo PM: título,
  // responsable_id y fechas (incluye el arrastre de barras, que también usa
  // este PUT). Se distingue por qué campos TRAE el body, no por su valor
  // merge-eado con lo existente.
  // Excepción: el dueño de una tarea LIBRE puede editar su propio título
  // (checklist ágil, sin permisos de PM) — pero nada más de la lista de PM.
  const esPropiaLibre = existente.es_libre === 1 && existente.responsable_id === req.usuario.id;
  const CAMPOS_SOLO_PM = ['titulo', 'responsable_id', 'inicio', 'fin', 'sistema_id'];
  const camposDePMEnBody = CAMPOS_SOLO_PM.filter((campo) => req.body[campo] !== undefined);
  const esExcepcionTituloLibre = esPropiaLibre && camposDePMEnBody.length === 1 && camposDePMEnBody[0] === 'titulo';
  if (camposDePMEnBody.length > 0 && req.usuario.rol !== 'PM' && !esExcepcionTituloLibre) {
    return res.status(403).json({ error: 'No tienes permiso para cambiar título, responsable, fechas o sistema de esta tarea (requiere rol PM).' });
  }

  // Cambiar el SISTEMA de una tarea (clasificarla, o dejarla "sin sistema")
  // sí se permite, solo PM. Reglas: una subtarea no elige sistema (lo hereda
  // del padre); una tarea libre no tiene sistema; al cambiar el de una tarea
  // raíz, sus subtareas se mueven con ella en la MISMA transacción. La FK
  // compuesta (proyecto_id, sistema_id) sigue validando que el sistema esté
  // vinculado al proyecto. El proyecto de una tarea NO se cambia desde aquí.
  const cambiaSistema = sistema_id !== undefined && (sistema_id ?? null) !== existente.sistema_id;
  if (cambiaSistema && existente.tarea_padre_id) {
    return res.status(400).json({ error: 'Una subtarea hereda el sistema de su tarea padre; cambia el de la tarea padre.' });
  }
  if (cambiaSistema && existente.es_libre) {
    return res.status(400).json({ error: 'Una tarea libre no se asocia a un sistema.' });
  }
  const nuevoSistemaId = cambiaSistema ? (sistema_id ?? null) : existente.sistema_id;
  if (cambiaSistema) {
    const errorSistema = errorSistemaDeTarea(existente.proyecto_id, nuevoSistemaId);
    if (errorSistema) return res.status(400).json({ error: errorSistema });
  }

  const nuevoEstadoId = estado_id ?? existente.estado_id;
  const nuevoEstadoCambiadoEn = valorEstadoCambiadoEn(existente.estado_id, nuevoEstadoId, existente.estado_cambiado_en);

  const actualizar = db.transaction(() => {
    db.prepare(`
      UPDATE tarea SET
        titulo = ?, responsable_id = ?, estado_id = ?, inicio = ?, fin = ?, prioridad = ?, jira_key = ?, orden = ?, estado_cambiado_en = ?, sistema_id = ?
      WHERE id = ?
    `).run(
      titulo ?? existente.titulo,
      responsable_id === undefined ? existente.responsable_id : responsable_id,
      nuevoEstadoId,
      inicio ?? existente.inicio,
      fin ?? existente.fin,
      prioridad ?? existente.prioridad,
      jira_key ?? existente.jira_key,
      orden ?? existente.orden,
      nuevoEstadoCambiadoEn,
      nuevoSistemaId,
      req.params.id
    );
    if (cambiaSistema) {
      db.prepare('UPDATE tarea SET sistema_id = ? WHERE tarea_padre_id = ?').run(nuevoSistemaId, req.params.id);
    }
  });

  try {
    actualizar();
    res.json(db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id));
  } catch (e) {
    res.status(400).json({ error: 'responsable_id o estado_id inválido.' });
  }
});

// Borra la tarea y (por ON DELETE CASCADE) sus subtareas y avances. Solo PM,
// salvo la excepción del dueño de una tarea LIBRE borrando la suya propia.
tareasRouter.delete('/:id', identidad, (req, res) => {
  const tarea = db.prepare('SELECT * FROM tarea WHERE id = ?').get(req.params.id);
  if (!tarea) return res.status(404).json({ error: 'Tarea no encontrada' });

  const esPropiaLibre = tarea.es_libre === 1 && tarea.responsable_id === req.usuario.id;
  if (req.usuario.rol !== 'PM' && !esPropiaLibre) {
    return res.status(403).json({ error: 'No tienes permiso para borrar esta tarea (requiere rol PM).' });
  }

  db.prepare('DELETE FROM tarea WHERE id = ?').run(req.params.id);
  res.status(204).end();
});
