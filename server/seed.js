// Carga datos de ejemplo. Se puede correr varias veces: primero limpia las
// tablas (DELETE, respetando el orden por las FK) y vuelve a insertar.
// Analogía: como un script .sql de "datos de prueba" que corres a mano en SSMS
// cada vez que quieres resetear tu entorno de desarrollo.
import { db } from './db.js';

const limpiar = db.transaction(() => {
  db.exec(`
    DELETE FROM incidencia;
    DELETE FROM avance;
    DELETE FROM tarea;
    DELETE FROM proyecto_sistema;
    DELETE FROM proyecto;
    DELETE FROM sistema;
    DELETE FROM responsable;
    DELETE FROM estado;
  `);
});

const sembrar = db.transaction(() => {
  limpiar();

  // --- Catálogo de estados (colores del CLAUDE.md) ---
  const insertEstado = db.prepare('INSERT INTO estado (nombre, color, orden) VALUES (?, ?, ?)');
  const estados = {
    Finalizado: insertEstado.run('Finalizado', '#4CAF50', 1).lastInsertRowid,
    'En Curso': insertEstado.run('En Curso', '#E8820E', 2).lastInsertRowid,
    Pendiente: insertEstado.run('Pendiente', '#9AA0A6', 3).lastInsertRowid,
    Pruebas: insertEstado.run('Pruebas', '#7E57C2', 4).lastInsertRowid,
    'Stand By': insertEstado.run('Stand By', '#17A2B8', 5).lastInsertRowid,
  };
  const ESTADO_PENDIENTE_ID = estados.Pendiente;

  // --- Catálogo de responsables ---
  const insertResponsable = db.prepare(
    'INSERT INTO responsable (nombre, correo, rol, color, activo) VALUES (?, ?, ?, ?, 1)'
  );
  const responsables = {
    Paul: insertResponsable.run('Paul', 'paul@agsoft.es', 'RESPONSABLE', '#1E88E5').lastInsertRowid,
    Rafa: insertResponsable.run('Rafa', 'rafa@agsoft.es', 'RESPONSABLE', '#8D6E63').lastInsertRowid,
    Sandra: insertResponsable.run('Sandra', 'sandra@agsoft.es', 'RESPONSABLE', '#D81B60').lastInsertRowid,
    QA: insertResponsable.run('QA', 'qa@agsoft.es', 'RESPONSABLE', '#00897B').lastInsertRowid,
    'Jose Eduardo': insertResponsable.run('Jose Eduardo', 'jose.holguin@agsoft.es', 'PM', '#C2185B').lastInsertRowid,
  };

  // --- Sistemas ---
  const insertSistema = db.prepare('INSERT INTO sistema (nombre, orden) VALUES (?, ?)');
  const sistemas = {
    GESMOBILE: insertSistema.run('GESMOBILE', 1).lastInsertRowid,
    AHORA: insertSistema.run('AHORA', 2).lastInsertRowid,
    PORTAL: insertSistema.run('PORTAL', 3).lastInsertRowid,
    RUTASWIN: insertSistema.run('RUTASWIN', 4).lastInsertRowid,
    GCONNECTOR: insertSistema.run('GCONNECTOR', 5).lastInsertRowid,
  };

  const insertProyecto = db.prepare('INSERT INTO proyecto (nombre, inicio, fin, orden) VALUES (?, ?, ?, ?)');
  const vincular = db.prepare('INSERT INTO proyecto_sistema (proyecto_id, sistema_id) VALUES (?, ?)');
  const insertTarea = db.prepare(`
    INSERT INTO tarea (proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, orden)
    VALUES (@proyecto_id, @sistema_id, @tarea_padre_id, @titulo, @responsable_id, @estado_id, @inicio, @fin, @prioridad, @orden)
  `);

  // --- Proyecto VERI-FACTU: GESMOBILE + AHORA ---
  const veriFactuId = insertProyecto.run('VERI-FACTU', '2026-08-01', '2026-08-31', 1).lastInsertRowid;
  vincular.run(veriFactuId, sistemas.GESMOBILE);
  vincular.run(veriFactuId, sistemas.AHORA);

  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Adaptar generación de factura a formato VERI*FACTU', responsable_id: responsables.Paul,
    estado_id: estados['En Curso'], inicio: '2026-08-03', fin: '2026-08-21', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Registro de eventos de facturación (hash encadenado)', responsable_id: responsables.Rafa,
    estado_id: ESTADO_PENDIENTE_ID, inicio: '2026-08-17', fin: '2026-08-28', prioridad: 2, orden: 2,
  });
  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Exponer endpoint de consulta de facturas para AEAT', responsable_id: responsables.Sandra,
    estado_id: ESTADO_PENDIENTE_ID, inicio: '2026-08-10', fin: '2026-08-24', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Pruebas de integración con entorno de pruebas AEAT', responsable_id: responsables.QA,
    estado_id: estados.Pruebas, inicio: '2026-08-24', fin: '2026-08-31', prioridad: 3, orden: 2,
  });

  // --- Proyecto RECODIFICACIÓN: GESMOBILE + AHORA + PORTAL ---
  // Rango del proyecto deliberadamente más angosto que sus tareas (que van de
  // 08-01 a 09-04): sirve para probar que el eje de tiempo se EXTIENDE en
  // ambas direcciones en vez de recortar tareas.
  const recodId = insertProyecto.run('RECODIFICACIÓN', '2026-08-10', '2026-08-20', 2).lastInsertRowid;
  vincular.run(recodId, sistemas.GESMOBILE);
  vincular.run(recodId, sistemas.AHORA);
  vincular.run(recodId, sistemas.PORTAL);

  const tareaPadreId = insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Migrar tablas de codificación a nuevo estándar', responsable_id: responsables.Paul,
    estado_id: estados['En Curso'], inicio: '2026-08-01', fin: '2026-08-25', prioridad: 1, orden: 1,
  }).lastInsertRowid;
  // Subtareas: heredan proyecto_id y sistema_id del padre.
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: tareaPadreId,
    titulo: 'Script de migración de datos históricos', responsable_id: responsables.Rafa,
    estado_id: estados.Finalizado, inicio: '2026-08-01', fin: '2026-08-05', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: tareaPadreId,
    titulo: 'Validar integridad post-migración', responsable_id: responsables.QA,
    estado_id: estados['En Curso'], inicio: '2026-08-18', fin: '2026-08-25', prioridad: 2, orden: 2,
  });
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Actualizar pantallas de mantenimiento de códigos', responsable_id: responsables.Sandra,
    estado_id: ESTADO_PENDIENTE_ID, inicio: '2026-08-26', fin: '2026-09-02', prioridad: 2, orden: 2,
  });

  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Adaptar API de consulta a nueva codificación', responsable_id: responsables.Rafa,
    estado_id: ESTADO_PENDIENTE_ID, inicio: '2026-08-19', fin: '2026-08-27', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Revisar reportes que usan códigos antiguos', responsable_id: responsables.Paul,
    estado_id: ESTADO_PENDIENTE_ID, inicio: '2026-08-28', fin: '2026-09-04', prioridad: 3, orden: 2,
  });

  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.PORTAL, tarea_padre_id: null,
    titulo: 'Actualizar filtros de búsqueda con nuevos códigos', responsable_id: responsables.Sandra,
    estado_id: estados['Stand By'], inicio: '2026-08-20', fin: '2026-08-29', prioridad: 2, orden: 1,
  });

  console.log('Datos de ejemplo insertados correctamente.');
});

sembrar();
