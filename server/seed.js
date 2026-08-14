// Carga datos de ejemplo. Se puede correr varias veces: primero limpia las
// tablas (DELETE, respetando el orden por las FK) y vuelve a insertar.
// Analogía: como un script .sql de "datos de prueba" que corres a mano en SSMS
// cada vez que quieres resetear tu entorno de desarrollo.
import { db } from './db.js';

const limpiar = db.transaction(() => {
  db.exec(`
    DELETE FROM incidencia;
    DELETE FROM tarea;
    DELETE FROM proyecto_sistema;
    DELETE FROM proyecto;
    DELETE FROM sistema;
  `);
});

const sembrar = db.transaction(() => {
  limpiar();

  const insertSistema = db.prepare('INSERT INTO sistema (nombre, orden) VALUES (?, ?)');
  const sistemas = {
    GESMOBILE: insertSistema.run('GESMOBILE', 1).lastInsertRowid,
    AHORA: insertSistema.run('AHORA', 2).lastInsertRowid,
    PORTAL: insertSistema.run('PORTAL', 3).lastInsertRowid,
    RUTASWIN: insertSistema.run('RUTASWIN', 4).lastInsertRowid,
    GCONNECTOR: insertSistema.run('GCONNECTOR', 5).lastInsertRowid,
  };

  const insertProyecto = db.prepare('INSERT INTO proyecto (nombre, orden) VALUES (?, ?)');
  const vincular = db.prepare('INSERT INTO proyecto_sistema (proyecto_id, sistema_id) VALUES (?, ?)');
  const insertTarea = db.prepare(`
    INSERT INTO tarea (proyecto_id, sistema_id, tarea_padre_id, titulo, responsable, estado, inicio, fin, prioridad, orden)
    VALUES (@proyecto_id, @sistema_id, @tarea_padre_id, @titulo, @responsable, @estado, @inicio, @fin, @prioridad, @orden)
  `);

  // --- Proyecto VERI-FACTU: GESMOBILE + AHORA ---
  const veriFactuId = insertProyecto.run('VERI-FACTU', 1).lastInsertRowid;
  vincular.run(veriFactuId, sistemas.GESMOBILE);
  vincular.run(veriFactuId, sistemas.AHORA);

  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Adaptar generación de factura a formato VERI*FACTU', responsable: 'Paul',
    estado: 'en_curso', inicio: '2026-08-03', fin: '2026-08-21', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Registro de eventos de facturación (hash encadenado)', responsable: 'Rafa',
    estado: 'pendiente', inicio: '2026-08-17', fin: '2026-08-28', prioridad: 2, orden: 2,
  });
  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Exponer endpoint de consulta de facturas para AEAT', responsable: 'Sandra',
    estado: 'pendiente', inicio: '2026-08-10', fin: '2026-08-24', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: veriFactuId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Pruebas de integración con entorno de pruebas AEAT', responsable: 'QA',
    estado: 'bloqueado', inicio: '2026-08-24', fin: '2026-08-31', prioridad: 3, orden: 2,
  });

  // --- Proyecto RECODIFICACIÓN: GESMOBILE + AHORA + PORTAL ---
  const recodId = insertProyecto.run('RECODIFICACIÓN', 2).lastInsertRowid;
  vincular.run(recodId, sistemas.GESMOBILE);
  vincular.run(recodId, sistemas.AHORA);
  vincular.run(recodId, sistemas.PORTAL);

  const tareaPadreId = insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Migrar tablas de codificación a nuevo estándar', responsable: 'Paul',
    estado: 'en_curso', inicio: '2026-08-01', fin: '2026-08-25', prioridad: 1, orden: 1,
  }).lastInsertRowid;
  // Subtareas: heredan proyecto_id y sistema_id del padre.
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: tareaPadreId,
    titulo: 'Script de migración de datos históricos', responsable: 'Rafa',
    estado: 'finalizado', inicio: '2026-08-01', fin: '2026-08-05', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: tareaPadreId,
    titulo: 'Validar integridad post-migración', responsable: 'QA',
    estado: 'en_curso', inicio: '2026-08-18', fin: '2026-08-25', prioridad: 2, orden: 2,
  });
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.GESMOBILE, tarea_padre_id: null,
    titulo: 'Actualizar pantallas de mantenimiento de códigos', responsable: 'Sandra',
    estado: 'pendiente', inicio: '2026-08-26', fin: '2026-09-02', prioridad: 2, orden: 2,
  });

  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Adaptar API de consulta a nueva codificación', responsable: 'Rafa',
    estado: 'pendiente', inicio: '2026-08-19', fin: '2026-08-27', prioridad: 1, orden: 1,
  });
  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.AHORA, tarea_padre_id: null,
    titulo: 'Revisar reportes que usan códigos antiguos', responsable: 'Paul',
    estado: 'pendiente', inicio: '2026-08-28', fin: '2026-09-04', prioridad: 3, orden: 2,
  });

  insertTarea.run({
    proyecto_id: recodId, sistema_id: sistemas.PORTAL, tarea_padre_id: null,
    titulo: 'Actualizar filtros de búsqueda con nuevos códigos', responsable: 'Sandra',
    estado: 'bloqueado', inicio: '2026-08-20', fin: '2026-08-29', prioridad: 2, orden: 1,
  });

  console.log('Datos de ejemplo insertados correctamente.');
});

sembrar();
