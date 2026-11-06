import { Router } from 'express';
import { db } from '../db.js';
import { identidad, soloPM } from '../middleware/identidad.js';
import { esAsistencia } from '../asistencias.js';

export const proyectosRouter = Router();

const ESTADOS_PROYECTO_VALIDOS = ['Activo', 'Inactivo', 'Finalizado'];

// GET /api/proyectos  (?sistema_id= para filtrar)
proyectosRouter.get('/', (req, res) => {
  const { sistema_id } = req.query;

  let proyectos;
  if (sistema_id) {
    proyectos = db.prepare(`
      SELECT p.* FROM proyecto p
      JOIN proyecto_sistema ps ON ps.proyecto_id = p.id
      WHERE ps.sistema_id = ? AND p.cliente_id IS NULL
      ORDER BY p.orden, p.nombre
    `).all(sistema_id);
  } else {
    // Módulo por Producto: los proyectos de cliente (cliente_id con valor)
    // viven en su propio módulo y no deben aparecer en Inicio/Sistemas.
    proyectos = db.prepare('SELECT * FROM proyecto WHERE cliente_id IS NULL ORDER BY orden, nombre').all();

    // Para la pantalla de Inicio (zonas Sistemas/Generales/Sin sistema) hace
    // falta saber a CUÁLES sistemas está vinculado cada proyecto, no solo
    // cuántos. Una sola consulta a proyecto_sistema + agrupar en JS evita
    // hacer una query por proyecto.
    const vinculos = db.prepare('SELECT proyecto_id, sistema_id FROM proyecto_sistema').all();
    const sistemaIdsPorProyecto = new Map();
    for (const v of vinculos) {
      if (!sistemaIdsPorProyecto.has(v.proyecto_id)) sistemaIdsPorProyecto.set(v.proyecto_id, []);
      sistemaIdsPorProyecto.get(v.proyecto_id).push(v.sistema_id);
    }
    proyectos = proyectos.map((p) => ({ ...p, sistemaIds: sistemaIdsPorProyecto.get(p.id) ?? [] }));
  }
  res.json(proyectos);
});

// GET /api/proyectos/:id  -> proyecto + sistemas vinculados + tareas agrupadas por sistema
proyectosRouter.get('/:id', identidad, (req, res) => {
  const proyecto = db.prepare(`
    SELECT p.*, c.nombre AS cliente_nombre
    FROM proyecto p LEFT JOIN cliente c ON c.id = p.cliente_id
    WHERE p.id = ?
  `).get(req.params.id);
  if (!proyecto) return res.status(404).json({ error: 'Proyecto no encontrado' });

  // Paso 5 — "solo lo asignado": un no-PM trabaja siempre en modo Cliente y
  // solo abre proyectos de cliente donde es responsable o tiene tareas
  // (mismo criterio que /api/clientes/tablero). El PM abre cualquiera.
  if (req.usuario.rol !== 'PM') {
    const participa = proyecto.cliente_id && (
      proyecto.responsable_id === req.usuario.id ||
      db.prepare('SELECT 1 FROM tarea WHERE proyecto_id = ? AND responsable_id = ? AND es_libre = 0 LIMIT 1')
        .get(proyecto.id, req.usuario.id)
    );
    if (!participa) return res.status(403).json({ error: 'No tienes tareas asignadas en este proyecto.' });
  }

  const sistemas = db.prepare(`
    SELECT s.* FROM sistema s
    JOIN proyecto_sistema ps ON ps.sistema_id = s.id
    WHERE ps.proyecto_id = ?
    ORDER BY s.orden, s.nombre
  `).all(req.params.id);

  const todasLasTareas = db.prepare(`
    SELECT * FROM tarea WHERE proyecto_id = ? AND es_libre = 0 ORDER BY orden, id
  `).all(req.params.id);

  // Anida subtareas dentro de su tarea padre (un solo nivel, según CLAUDE.md).
  const subtareasPorPadre = new Map();
  for (const t of todasLasTareas) {
    if (t.tarea_padre_id) {
      if (!subtareasPorPadre.has(t.tarea_padre_id)) subtareasPorPadre.set(t.tarea_padre_id, []);
      subtareasPorPadre.get(t.tarea_padre_id).push(t);
    }
  }
  let tareasRaiz = todasLasTareas
    .filter((t) => !t.tarea_padre_id)
    .map((t) => ({ ...t, subtareas: subtareasPorPadre.get(t.id) ?? [] }));

  // Módulo por Cliente: las asistencias de Jira van en su propio grupo, al
  // principio, separadas de las tareas del proyecto (que siguen agrupadas
  // por producto). Los proyectos por Producto no pasan por aquí.
  // Dentro de las asistencias, un grupo por aplicación (orden del catálogo)
  // y al final las que no tienen ninguna (sistema null = "Otros" en la UI).
  let gruposAsistencias = [];
  if (proyecto.cliente_id) {
    const asistencias = tareasRaiz.filter(esAsistencia);
    tareasRaiz = tareasRaiz.filter((t) => !esAsistencia(t));
    if (asistencias.length) {
      const catalogo = db.prepare('SELECT * FROM sistema ORDER BY orden, nombre').all();
      gruposAsistencias = [
        ...catalogo
          .map((s) => ({ sistema: s, tipo: 'asistencias', tareas: asistencias.filter((t) => t.sistema_id === s.id) }))
          .filter((g) => g.tareas.length),
        { sistema: null, tipo: 'asistencias', tareas: asistencias.filter((t) => t.sistema_id === null) },
      ].filter((g) => g.tareas.length);
    }
  }

  // Agrupa las tareas raíz por sistema, respetando el orden de sistemas
  // vinculados. Un proyecto "sin sistema" (0 vinculados) no tiene por dónde
  // agrupar sus tareas — todas tienen sistema_id NULL — así que se arma un
  // único grupo explícito para que el grid tenga dónde mostrarlas y ofrecer
  // "+ agregar tarea".
  // Proyecto SIN sistemas vinculados: sus tareas pueden usar cualquier
  // sistema del catálogo (ver errorSistemaDeTarea en tareas.js), así que se
  // agrupan por el sistema de cada tarea + un grupo final "sin sistema"
  // (siempre presente, para poder crear tareas ahí).
  let tareasPorSistema;
  if (sistemas.length > 0) {
    tareasPorSistema = sistemas.map((s) => ({ sistema: s, tareas: tareasRaiz.filter((t) => t.sistema_id === s.id) }));
  } else {
    const idsUsados = [...new Set(tareasRaiz.map((t) => t.sistema_id).filter((id) => id !== null))];
    const sistemasUsados = idsUsados.length
      ? db.prepare(`SELECT * FROM sistema WHERE id IN (${idsUsados.map(() => '?').join(',')}) ORDER BY orden, nombre`).all(...idsUsados)
      : [];
    tareasPorSistema = [
      ...sistemasUsados.map((s) => ({ sistema: s, tareas: tareasRaiz.filter((t) => t.sistema_id === s.id) })),
      { sistema: null, tareas: tareasRaiz.filter((t) => t.sistema_id === null) },
    ];
  }

  // Módulo por Cliente: las asistencias importadas de Jira entran sin
  // producto (sistema_id NULL). Si el proyecto YA tiene productos, esas
  // tareas no caerían en ningún grupo y quedarían invisibles — se agregan en
  // un grupo final "sin sistema". En proyectos por Producto nunca ocurre.
  const sinProducto = tareasRaiz.filter((t) => t.sistema_id === null);
  if (sistemas.length > 0 && sinProducto.length > 0) {
    tareasPorSistema.push({ sistema: null, tareas: sinProducto });
  }
  tareasPorSistema.unshift(...gruposAsistencias);

  res.json({ ...proyecto, sistemas, tareasPorSistema });
});

proyectosRouter.post('/', identidad, soloPM, (req, res) => {
  const { nombre, inicio = null, fin = null, responsable_id = null, orden = 0, cliente_id = null } = req.body;
  if (!nombre) return res.status(400).json({ error: 'nombre es obligatorio' });
  // Módulo por Cliente: un proyecto con cliente_id es de ese cliente. El
  // contenedor de asistencias (es_asistencias) NO se crea por aquí, solo
  // junto con el cliente (routes/clientes.js).
  if (cliente_id && !db.prepare('SELECT id FROM cliente WHERE id = ?').get(cliente_id)) {
    return res.status(400).json({ error: 'cliente_id inválido' });
  }
  // Un proyecto nuevo SIEMPRE nace 'Activo': no se acepta 'estado' del
  // cliente aquí (ni se incluye en el INSERT), usa el DEFAULT de la columna.

  try {
    const info = db.prepare('INSERT INTO proyecto (nombre, inicio, fin, responsable_id, orden, cliente_id) VALUES (?, ?, ?, ?, ?, ?)').run(nombre, inicio, fin, responsable_id, orden, cliente_id);
    res.status(201).json(db.prepare('SELECT * FROM proyecto WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un proyecto llamado "${nombre}".` });
    }
    res.status(400).json({ error: 'responsable_id inválido, o nombre repetido.' });
  }
});

proyectosRouter.put('/:id', identidad, soloPM, (req, res) => {
  const { nombre, inicio, fin, responsable_id, estado, orden } = req.body;
  const existente = db.prepare('SELECT * FROM proyecto WHERE id = ?').get(req.params.id);
  if (!existente) return res.status(404).json({ error: 'Proyecto no encontrado' });

  // El nombre del contenedor de asistencias lo gobierna su cliente.
  if (existente.es_asistencias && nombre !== undefined && nombre !== existente.nombre) {
    return res.status(400).json({ error: 'El proyecto de asistencias se renombra cambiando el nombre del cliente.' });
  }

  if (estado !== undefined && !ESTADOS_PROYECTO_VALIDOS.includes(estado)) {
    return res.status(400).json({ error: `estado debe ser uno de: ${ESTADOS_PROYECTO_VALIDOS.join(', ')}` });
  }

  try {
    db.prepare('UPDATE proyecto SET nombre = ?, inicio = ?, fin = ?, responsable_id = ?, estado = ?, orden = ? WHERE id = ?').run(
      nombre ?? existente.nombre,
      inicio === undefined ? existente.inicio : inicio,
      fin === undefined ? existente.fin : fin,
      responsable_id === undefined ? existente.responsable_id : responsable_id,
      estado ?? existente.estado,
      orden ?? existente.orden,
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM proyecto WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (e.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: `Ya existe un proyecto llamado "${nombre}".` });
    }
    res.status(400).json({ error: 'responsable_id inválido, o nombre repetido.' });
  }
});

proyectosRouter.delete('/:id', identidad, soloPM, (req, res) => {
  const existente = db.prepare('SELECT es_asistencias FROM proyecto WHERE id = ?').get(req.params.id);
  if (existente?.es_asistencias) {
    return res.status(400).json({ error: 'El proyecto de asistencias solo se borra junto con su cliente.' });
  }
  db.prepare('DELETE FROM proyecto WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

// Vincular un sistema a un proyecto.
proyectosRouter.post('/:id/sistemas', identidad, soloPM, (req, res) => {
  const { sistema_id } = req.body;
  if (!sistema_id) return res.status(400).json({ error: 'sistema_id es obligatorio' });

  try {
    db.prepare('INSERT INTO proyecto_sistema (proyecto_id, sistema_id) VALUES (?, ?)').run(
      req.params.id,
      sistema_id
    );
    res.status(201).json({ proyecto_id: Number(req.params.id), sistema_id: Number(sistema_id) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// Desvincular un sistema de un proyecto.
// Falla si ya hay tareas de ese proyecto en ese sistema — hay que borrar o
// reclasificar esas tareas primero. (Antes lo impedía una FK compuesta; ahora
// se valida aquí, ver la migración en db.js.)
proyectosRouter.delete('/:id/sistemas/:sistemaId', identidad, soloPM, (req, res) => {
  const enUso = db.prepare('SELECT 1 FROM tarea WHERE proyecto_id = ? AND sistema_id = ? LIMIT 1')
    .get(req.params.id, req.params.sistemaId);
  if (enUso) {
    return res.status(400).json({ error: 'No se puede desvincular: hay tareas de este proyecto en ese sistema.' });
  }
  try {
    db.prepare('DELETE FROM proyecto_sistema WHERE proyecto_id = ? AND sistema_id = ?').run(
      req.params.id,
      req.params.sistemaId
    );
    res.status(204).end();
  } catch (e) {
    res.status(400).json({ error: 'No se puede desvincular: hay tareas de este proyecto en ese sistema.' });
  }
});
