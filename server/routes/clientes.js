import { Router } from 'express';
import { db } from '../db.js';
import { identidad, soloPM } from '../middleware/identidad.js';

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
