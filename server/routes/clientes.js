import { Router } from 'express';
import { db } from '../db.js';
import { identidad, soloPM } from '../middleware/identidad.js';
import { condicionEsAsistencia } from '../asistencias.js';

export const clientesRouter = Router();

// Nombre del proyecto contenedor de asistencias sueltas de cada cliente.
// Centralizado aquí: se usa al crear y al renombrar el cliente.
const nombreContenedor = (nombreCliente) => `Asistencias – ${nombreCliente}`;

// Lista de clientes + id de su proyecto contenedor (útil para el Paso 3/4).
clientesRouter.get('/', identidad, (req, res) => {
  res.json(db.prepare(`
    SELECT c.*, p.id AS proyecto_asistencias_id
    FROM cliente c
    LEFT JOIN proyecto p ON p.cliente_id = c.id AND p.es_asistencias = 1
    ORDER BY c.orden, c.nombre
  `).all());
});

// "Solo lo asignado" (Paso 5): ids de proyectos de cliente que un no-PM puede
// ver — es responsable del proyecto o tiene alguna tarea/subtarea en él.
// Devuelve null para el PM (= ve todo). Compartido por /tablero y /:id/tareas.
function proyectosVisiblesPara(usuario) {
  if (usuario.rol === 'PM') return null;
  return new Set(db.prepare(`
    SELECT DISTINCT p.id
    FROM proyecto p
    LEFT JOIN tarea t ON t.proyecto_id = p.id AND t.es_libre = 0
    WHERE p.cliente_id IS NOT NULL
      AND (p.responsable_id = @usuarioId OR t.responsable_id = @usuarioId)
  `).all({ usuarioId: usuario.id }).map((f) => f.id));
}

// Inicio del módulo por Cliente: clientes ACTIVOS + sus proyectos + cuántas
// tareas hay en cada estado por proyecto (para la barra de avance). Una
// consulta para proyectos+conteos y se arma el árbol en JS (como en
// /responsables/equipo), en vez de una consulta por cliente.
clientesRouter.get('/tablero', identidad, (req, res) => {
  const clientes = db.prepare('SELECT * FROM cliente WHERE activo = 1 ORDER BY orden, nombre').all();

  // Paso 5 — "solo lo asignado": un no-PM ve solo los proyectos donde es
  // responsable del proyecto o tiene alguna tarea/subtarea, y los conteos
  // (barra y pendientes) cuentan SOLO sus tareas. El PM ve todo.
  const esPM = req.usuario.rol === 'PM';
  const filtroTarea = esPM ? '' : 'AND t.responsable_id = @usuarioId';
  const params = { usuarioId: req.usuario.id };
  const argsTarea = esPM ? [] : [params]; // sin parámetros nombrados si es PM
  const visibles = proyectosVisiblesPara(req.usuario);

  const filas = db.prepare(`
    SELECT
      p.id, p.nombre, p.estado, p.cliente_id, p.es_asistencias, p.orden,
      e.id AS estado_id, e.nombre AS estado_nombre, e.color AS estado_color, e.orden AS estado_orden,
      COUNT(t.id) AS cantidad
    FROM proyecto p
    LEFT JOIN tarea t ON t.proyecto_id = p.id AND t.es_libre = 0 ${filtroTarea}
    LEFT JOIN estado e ON e.id = t.estado_id
    WHERE p.cliente_id IS NOT NULL
    GROUP BY p.id, e.id
    ORDER BY p.es_asistencias DESC, p.orden, p.nombre, e.orden
  `).all(...argsTarea);

  // Pendientes (todo lo NO Finalizado) separados en asistencias de Jira vs
  // tareas de proyecto (ver server/asistencias.js).
  const pendientes = new Map(db.prepare(`
    SELECT
      t.proyecto_id,
      SUM(CASE WHEN ${condicionEsAsistencia('t')} THEN 1 ELSE 0 END) AS asistencias,
      SUM(CASE WHEN ${condicionEsAsistencia('t')} THEN 0 ELSE 1 END) AS tareas
    FROM tarea t
    JOIN proyecto p ON p.id = t.proyecto_id
    JOIN estado e ON e.id = t.estado_id
    WHERE p.cliente_id IS NOT NULL AND t.es_libre = 0 AND e.nombre != 'Finalizado' ${filtroTarea}
    GROUP BY t.proyecto_id
  `).all(...argsTarea).map((f) => [f.proyecto_id, f]));

  const proyectos = new Map();
  for (const f of filas) {
    if (visibles && !visibles.has(f.id)) continue;
    if (!proyectos.has(f.id)) {
      proyectos.set(f.id, {
        id: f.id, nombre: f.nombre, estado: f.estado, cliente_id: f.cliente_id,
        es_asistencias: f.es_asistencias, porEstado: [], totalTareas: 0,
        asistenciasPendientes: pendientes.get(f.id)?.asistencias ?? 0,
        tareasPendientes: pendientes.get(f.id)?.tareas ?? 0,
      });
    }
    if (f.estado_id) {
      const p = proyectos.get(f.id);
      p.porEstado.push({ id: f.estado_id, nombre: f.estado_nombre, color: f.estado_color, orden: f.estado_orden, cantidad: f.cantidad });
      p.totalTareas += f.cantidad;
    }
  }

  const resultado = clientes.map((c) => ({
    ...c,
    proyectos: [...proyectos.values()].filter((p) => p.cliente_id === c.id),
  }));
  // Un no-PM solo ve clientes donde tiene al menos un proyecto visible.
  res.json(esPM ? resultado : resultado.filter((c) => c.proyectos.length > 0));
});

// Cronograma unificado del cliente: todas las tareas de todos sus proyectos
// (contenedor de asistencias primero), agrupadas por proyecto, con subtareas
// anidadas. Mismo formato que /api/sistemas/:id/tareas. Un no-PM solo recibe
// los proyectos donde participa (403 si no participa en ninguno).
clientesRouter.get('/:id/tareas', identidad, (req, res) => {
  const cliente = db.prepare('SELECT * FROM cliente WHERE id = ?').get(req.params.id);
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado' });

  const visibles = proyectosVisiblesPara(req.usuario);
  const proyectos = db.prepare(`
    SELECT * FROM proyecto WHERE cliente_id = ?
    ORDER BY es_asistencias DESC, orden, nombre
  `).all(req.params.id).filter((p) => !visibles || visibles.has(p.id));
  if (visibles && proyectos.length === 0) {
    return res.status(403).json({ error: 'No tienes tareas asignadas en este cliente.' });
  }

  const ids = proyectos.map((p) => p.id);
  const todasLasTareas = ids.length
    ? db.prepare(`
        SELECT * FROM tarea
        WHERE es_libre = 0 AND proyecto_id IN (${ids.map(() => '?').join(',')})
        ORDER BY proyecto_id, orden, id
      `).all(...ids)
    : [];

  // Anida subtareas dentro de su tarea padre (un solo nivel).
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

  res.json({
    cliente,
    proyectos,
    tareasPorProyecto: proyectos.map((p) => ({ proyecto: p, tareas: tareasRaiz.filter((t) => t.proyecto_id === p.id) })),
  });
});

// Crear cliente + su proyecto contenedor en UNA transacción (como BEGIN TRAN
// en SQL Server): si falla cualquiera de los dos INSERT, no queda nada a medias.
const crearClienteConContenedor = db.transaction((nombre, organizacion_jira, activo, orden) => {
  const info = db.prepare(
    'INSERT INTO cliente (nombre, organizacion_jira, activo, orden) VALUES (?, ?, ?, ?)'
  ).run(nombre, organizacion_jira, activo, orden);
  db.prepare(
    'INSERT INTO proyecto (nombre, cliente_id, es_asistencias) VALUES (?, ?, 1)'
  ).run(nombreContenedor(nombre), info.lastInsertRowid);
  return info.lastInsertRowid;
});

clientesRouter.post('/', identidad, soloPM, (req, res) => {
  const nombre = req.body.nombre?.trim();
  const organizacion_jira = req.body.organizacion_jira?.trim() || null;
  const { activo = 1, orden = 0 } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });

  try {
    const id = crearClienteConContenedor(nombre, organizacion_jira, activo ? 1 : 0, orden);
    res.status(201).json(db.prepare('SELECT * FROM cliente WHERE id = ?').get(id));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un cliente (o un proyecto "${nombreContenedor(nombre)}") con ese nombre.` });
    }
    res.status(400).json({ error: e.message });
  }
});

// Renombrar el cliente renombra también su contenedor (misma transacción).
const actualizarCliente = db.transaction((id, nombre, organizacion_jira, activo, orden, renombrar) => {
  db.prepare('UPDATE cliente SET nombre = ?, organizacion_jira = ?, activo = ?, orden = ? WHERE id = ?')
    .run(nombre, organizacion_jira, activo, orden, id);
  if (renombrar) {
    db.prepare('UPDATE proyecto SET nombre = ? WHERE cliente_id = ? AND es_asistencias = 1')
      .run(nombreContenedor(nombre), id);
  }
});

clientesRouter.put('/:id', identidad, soloPM, (req, res) => {
  const existente = db.prepare('SELECT * FROM cliente WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Cliente no encontrado' });

  const nombre = req.body.nombre?.trim() || existente.nombre;
  const organizacion_jira = req.body.organizacion_jira === undefined
    ? existente.organizacion_jira
    : (req.body.organizacion_jira?.trim() || null);
  const activo = req.body.activo === undefined ? existente.activo : (req.body.activo ? 1 : 0);
  const orden = req.body.orden ?? existente.orden;

  try {
    actualizarCliente(req.params.id, nombre, organizacion_jira, activo, orden, nombre !== existente.nombre);
    res.json(db.prepare('SELECT * FROM cliente WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un cliente (o un proyecto "${nombreContenedor(nombre)}") con ese nombre.` });
    }
    res.status(400).json({ error: e.message });
  }
});

// Borra los proyectos del cliente (incluido el contenedor) y luego el cliente.
// Si algún proyecto tiene tareas, la FK tarea.proyecto_id lo impide y la
// transacción se revierte entera: no se pierde nada.
const borrarCliente = db.transaction((id) => {
  db.prepare('DELETE FROM proyecto WHERE cliente_id = ?').run(id);
  db.prepare('DELETE FROM cliente WHERE id = ?').run(id);
});

clientesRouter.delete('/:id', identidad, soloPM, (req, res) => {
  try {
    borrarCliente(req.params.id);
    res.status(204).end();
  } catch (e) {
    res.status(400).json({ error: 'No se puede borrar: el cliente tiene proyectos o asistencias con tareas. Puedes marcarlo como inactivo.' });
  }
});
