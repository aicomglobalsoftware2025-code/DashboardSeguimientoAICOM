// Conexión SQLite + creación de tablas.
// Analogía: esto hace las veces de tu script de migración inicial de SQL Server,
// pero se ejecuta en código cada vez que arranca el servidor (CREATE TABLE IF NOT EXISTS
// no rompe nada si la tabla ya existe).
import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'data', 'db.sqlite');

export const db = new Database(DB_PATH);

// PRAGMA foreign_keys: SQLite trae las FK desactivadas por defecto por
// compatibilidad histórica. Hay que encenderlas explícitamente en cada conexión.
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS sistema (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    orden  INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS proyecto (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre         TEXT NOT NULL UNIQUE,
    inicio         TEXT,
    fin            TEXT,
    responsable_id INTEGER REFERENCES responsable(id),
    estado         TEXT NOT NULL DEFAULT 'Activo' CHECK (estado IN ('Activo', 'Inactivo', 'Finalizado')),
    orden          INTEGER NOT NULL DEFAULT 0
  );

  -- Tabla puente N:M entre proyecto y sistema.
  -- UNIQUE(proyecto_id, sistema_id) es lo que permite que 'tarea' declare una
  -- FK compuesta contra este par: así SQLite rechaza una tarea en un sistema
  -- que no esté vinculado a su proyecto.
  CREATE TABLE IF NOT EXISTS proyecto_sistema (
    proyecto_id INTEGER NOT NULL REFERENCES proyecto(id) ON DELETE CASCADE,
    sistema_id  INTEGER NOT NULL REFERENCES sistema(id) ON DELETE CASCADE,
    PRIMARY KEY (proyecto_id, sistema_id)
  );

  -- Catálogo GLOBAL de estados. Las tareas solo guardan estado_id: cambiar el
  -- color o nombre de un estado aquí se refleja en todas las tareas que lo usan.
  CREATE TABLE IF NOT EXISTS estado (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    color  TEXT NOT NULL,
    orden  INTEGER NOT NULL DEFAULT 0
  );

  -- Catálogo GLOBAL de responsables (= usuarios). 'correo' se usa para el login
  -- sin contraseña del Paso 4; 'rol' define permisos (PM vs RESPONSABLE).
  CREATE TABLE IF NOT EXISTS responsable (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    correo TEXT NOT NULL UNIQUE,
    rol    TEXT NOT NULL CHECK (rol IN ('PM', 'RESPONSABLE')),
    color  TEXT NOT NULL,
    activo INTEGER NOT NULL DEFAULT 1
  );

  -- proyecto_id solo puede ser NULL si es_libre = 1 (tareas libres, sin
  -- proyecto ni cronograma — ver CLAUDE.md). El CHECK lo garantiza a nivel
  -- de base; las rutas no necesitan reforzarlo por su cuenta.
  CREATE TABLE IF NOT EXISTS tarea (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    proyecto_id    INTEGER REFERENCES proyecto(id),
    sistema_id     INTEGER REFERENCES sistema(id), -- NULL si el proyecto es "sin sistema" o si es_libre
    tarea_padre_id INTEGER REFERENCES tarea(id) ON DELETE CASCADE,
    titulo         TEXT NOT NULL,
    responsable_id INTEGER REFERENCES responsable(id),
    estado_id      INTEGER NOT NULL REFERENCES estado(id),
    inicio         TEXT,
    fin            TEXT,
    prioridad      INTEGER,
    jira_key       TEXT,
    orden          INTEGER NOT NULL DEFAULT 0,
    trabajando_ahora INTEGER NOT NULL DEFAULT 0,
    estado_cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
    es_libre       INTEGER NOT NULL DEFAULT 0,
    fecha_matricula TEXT,
    creado_en      TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (es_libre = 1 OR proyecto_id IS NOT NULL),
    FOREIGN KEY (proyecto_id, sistema_id) REFERENCES proyecto_sistema(proyecto_id, sistema_id)
  );

  -- Comentarios de seguimiento por tarea (Paso 2: un "comentario del día" en
  -- el timeline es un avance con esa fecha).
  CREATE TABLE IF NOT EXISTS avance (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    tarea_id  INTEGER NOT NULL REFERENCES tarea(id) ON DELETE CASCADE,
    fecha     TEXT NOT NULL DEFAULT (date('now')),
    texto     TEXT NOT NULL,
    tipo      TEXT NOT NULL DEFAULT 'Avance' CHECK (tipo IN ('Avance', 'Bloqueo', 'Riesgo', 'Nota')),
    autor_id  INTEGER NOT NULL REFERENCES responsable(id),
    creado_en TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS incidencia (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    sistema_id INTEGER NOT NULL REFERENCES sistema(id) ON DELETE CASCADE,
    jira_key   TEXT NOT NULL UNIQUE,
    titulo     TEXT NOT NULL,
    estado     TEXT,
    prioridad  TEXT,
    url        TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_tarea_proyecto_sistema ON tarea(proyecto_id, sistema_id);
  CREATE INDEX IF NOT EXISTS idx_tarea_padre ON tarea(tarea_padre_id);
  CREATE INDEX IF NOT EXISTS idx_avance_tarea ON avance(tarea_id);

  -- Índice único PARCIAL (Fase 1 - parte 2): evita importar el mismo issue de
  -- Jira dos veces. "WHERE jira_key IS NOT NULL" excluye a las tareas
  -- manuales (jira_key null) de la restricción — un CREATE INDEX no
  -- reconstruye la tabla, así que no hace falta migración especial.
  CREATE UNIQUE INDEX IF NOT EXISTS idx_tarea_jira_key ON tarea(jira_key) WHERE jira_key IS NOT NULL;
`);

// Migración ligera para bases de datos creadas antes de que 'proyecto'
// tuviera inicio/fin (CREATE TABLE IF NOT EXISTS no agrega columnas nuevas
// a una tabla que ya existe, así que hay que revisarlo aparte).
const columnasProyecto = db.prepare('PRAGMA table_info(proyecto)').all().map((c) => c.name);
if (!columnasProyecto.includes('inicio')) db.exec('ALTER TABLE proyecto ADD COLUMN inicio TEXT');
if (!columnasProyecto.includes('fin')) db.exec('ALTER TABLE proyecto ADD COLUMN fin TEXT');
if (!columnasProyecto.includes('responsable_id')) db.exec('ALTER TABLE proyecto ADD COLUMN responsable_id INTEGER REFERENCES responsable(id)');
// Sin CHECK aquí: SQLite restringe agregar constraints por ALTER TABLE en
// tablas ya existentes. Los 3 valores válidos se validan en el código de
// las rutas (ver ESTADOS_PROYECTO_VALIDOS en routes/proyectos.js).
if (!columnasProyecto.includes('estado')) db.exec("ALTER TABLE proyecto ADD COLUMN estado TEXT NOT NULL DEFAULT 'Activo'");

// Misma lógica para 'avance.tipo': las filas existentes quedan en 'Avance'
// (el DEFAULT de ALTER TABLE se aplica a todas las filas ya presentes, no
// solo a las nuevas). Sin CHECK aquí por la misma razón de arriba; los 4
// valores válidos se validan en las rutas (ver TIPOS_AVANCE_VALIDOS).
const columnasAvance = db.prepare('PRAGMA table_info(avance)').all().map((c) => c.name);
if (!columnasAvance.includes('tipo')) db.exec("ALTER TABLE avance ADD COLUMN tipo TEXT NOT NULL DEFAULT 'Avance'");

// "Trabajando ahora" (foco del día, distinto del estado En Curso): mismo
// patrón, DEFAULT 0 para que ninguna tarea existente quede marcada sola.
const columnasTarea = db.prepare('PRAGMA table_info(tarea)').all().map((c) => c.name);
if (!columnasTarea.includes('trabajando_ahora')) db.exec('ALTER TABLE tarea ADD COLUMN trabajando_ahora INTEGER NOT NULL DEFAULT 0');

// estado_cambiado_en: registra cuándo cambió por última vez el estado_id de
// la tarea (para el reporte daily). ALTER TABLE no admite un DEFAULT no
// constante como datetime('now'), así que se agrega sin default y se
// completa con un UPDATE aparte para no dejar nulls en las filas existentes.
if (!columnasTarea.includes('estado_cambiado_en')) {
  db.exec('ALTER TABLE tarea ADD COLUMN estado_cambiado_en TEXT');
  db.exec("UPDATE tarea SET estado_cambiado_en = datetime('now') WHERE estado_cambiado_en IS NULL");
}

// tarea.sistema_id debe poder ser NULL (proyectos "sin sistema" — ver
// CLAUDE.md), pero nació NOT NULL. SQLite no permite quitar un NOT NULL con
// ALTER TABLE: hay que reconstruir la tabla completa. Se detecta si hace
// falta mirando PRAGMA table_info (columna "notnull"), así que correr esto
// de nuevo en una base ya migrada no hace nada.
const infoSistemaId = db.prepare('PRAGMA table_info(tarea)').all().find((c) => c.name === 'sistema_id');
if (infoSistemaId?.notnull === 1) {
  db.pragma('foreign_keys = OFF');
  db.transaction(() => {
    db.exec(`
      CREATE TABLE tarea_nueva (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        proyecto_id      INTEGER NOT NULL,
        sistema_id       INTEGER REFERENCES sistema(id),
        tarea_padre_id   INTEGER REFERENCES tarea(id) ON DELETE CASCADE,
        titulo           TEXT NOT NULL,
        responsable_id   INTEGER REFERENCES responsable(id),
        estado_id        INTEGER NOT NULL REFERENCES estado(id),
        inicio           TEXT,
        fin              TEXT,
        prioridad        INTEGER,
        jira_key         TEXT,
        orden            INTEGER NOT NULL DEFAULT 0,
        trabajando_ahora INTEGER NOT NULL DEFAULT 0,
        estado_cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (proyecto_id, sistema_id) REFERENCES proyecto_sistema(proyecto_id, sistema_id)
      );
    `);
    // Columnas explícitas en ambos lados (nunca SELECT *): así el orden real
    // de columnas en el archivo .sqlite existente (que puede diferir del de
    // un CREATE TABLE fresco, por los ALTER TABLE acumulados) no importa.
    db.exec(`
      INSERT INTO tarea_nueva
        (id, proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, trabajando_ahora, estado_cambiado_en)
      SELECT
        id, proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, trabajando_ahora, estado_cambiado_en
      FROM tarea;
    `);
    db.exec('DROP TABLE tarea;');
    db.exec('ALTER TABLE tarea_nueva RENAME TO tarea;');
    // DROP TABLE se lleva sus índices: se recrean igual que en la definición de arriba.
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_tarea_proyecto_sistema ON tarea(proyecto_id, sistema_id);
      CREATE INDEX IF NOT EXISTS idx_tarea_padre ON tarea(tarea_padre_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_tarea_jira_key ON tarea(jira_key) WHERE jira_key IS NOT NULL;
    `);
  })();
  db.pragma('foreign_keys = ON');
}

// Tareas libres (sueltas del día, sin proyecto ni cronograma — ver
// CLAUDE.md): es_libre marca la tarea, fecha_matricula guarda cuándo se
// anotó. Ambos DEFAULT son constantes, así que un ALTER simple basta.
const columnasTareaLibre = db.prepare('PRAGMA table_info(tarea)').all().map((c) => c.name);
if (!columnasTareaLibre.includes('es_libre')) db.exec('ALTER TABLE tarea ADD COLUMN es_libre INTEGER NOT NULL DEFAULT 0');
if (!columnasTareaLibre.includes('fecha_matricula')) db.exec('ALTER TABLE tarea ADD COLUMN fecha_matricula TEXT');

// creado_en: fecha de creación real de la tarea (distinta de
// estado_cambiado_en, que se pisa cada vez que cambia el estado). Sirve para
// que el banner de "Mi día" no exija reportar avance el mismo día en que la
// tarea nació. ALTER TABLE no admite datetime('now') como DEFAULT no
// constante, así que se agrega sin default y se completa aparte. Para las
// filas YA existentes no se conoce la fecha real de creación: se backfillea
// con una fecha claramente pasada (no 'now') para que no aparenten "creadas
// hoy" y desaparezcan del banner justo el día de esta migración.
if (!columnasTareaLibre.includes('creado_en')) {
  db.exec('ALTER TABLE tarea ADD COLUMN creado_en TEXT');
  db.exec("UPDATE tarea SET creado_en = '2000-01-01 00:00:00' WHERE creado_en IS NULL");
}

// tarea.proyecto_id debe poder ser NULL (solo para tareas libres), pero
// nació NOT NULL, y el CHECK (es_libre = 1 OR proyecto_id IS NOT NULL) es un
// constraint de tabla que ALTER TABLE tampoco puede agregar. Mismo patrón de
// reconstrucción que el de sistema_id de arriba, detectado igual por
// PRAGMA table_info — no vuelve a correr en una base ya migrada.
const infoProyectoId = db.prepare('PRAGMA table_info(tarea)').all().find((c) => c.name === 'proyecto_id');
if (infoProyectoId?.notnull === 1) {
  db.pragma('foreign_keys = OFF');
  db.transaction(() => {
    db.exec(`
      CREATE TABLE tarea_nueva (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        proyecto_id      INTEGER REFERENCES proyecto(id),
        sistema_id       INTEGER REFERENCES sistema(id),
        tarea_padre_id   INTEGER REFERENCES tarea(id) ON DELETE CASCADE,
        titulo           TEXT NOT NULL,
        responsable_id   INTEGER REFERENCES responsable(id),
        estado_id        INTEGER NOT NULL REFERENCES estado(id),
        inicio           TEXT,
        fin              TEXT,
        prioridad        INTEGER,
        jira_key         TEXT,
        orden            INTEGER NOT NULL DEFAULT 0,
        trabajando_ahora INTEGER NOT NULL DEFAULT 0,
        estado_cambiado_en TEXT NOT NULL DEFAULT (datetime('now')),
        es_libre         INTEGER NOT NULL DEFAULT 0,
        fecha_matricula  TEXT,
        CHECK (es_libre = 1 OR proyecto_id IS NOT NULL),
        FOREIGN KEY (proyecto_id, sistema_id) REFERENCES proyecto_sistema(proyecto_id, sistema_id)
      );
    `);
    db.exec(`
      INSERT INTO tarea_nueva
        (id, proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, trabajando_ahora, estado_cambiado_en, es_libre, fecha_matricula)
      SELECT
        id, proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, trabajando_ahora, estado_cambiado_en, es_libre, fecha_matricula
      FROM tarea;
    `);
    db.exec('DROP TABLE tarea;');
    db.exec('ALTER TABLE tarea_nueva RENAME TO tarea;');
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_tarea_proyecto_sistema ON tarea(proyecto_id, sistema_id);
      CREATE INDEX IF NOT EXISTS idx_tarea_padre ON tarea(tarea_padre_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_tarea_jira_key ON tarea(jira_key) WHERE jira_key IS NOT NULL;
    `);
  })();
  db.pragma('foreign_keys = ON');
}

// ---------------------------------------------------------------------------
// Módulo "Proyecto por Cliente" (Paso 1). Separado del módulo por Producto:
// un proyecto con cliente_id NULL es "por producto" (todo lo existente); con
// cliente_id es de ese cliente y NO aparece en las pantallas por producto.
// ---------------------------------------------------------------------------

// Catálogo de clientes. organizacion_jira = nombre de la Organización en Jira
// (opcional): se usará para traer solo las asistencias de ese cliente.
db.exec(`
  CREATE TABLE IF NOT EXISTS cliente (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre            TEXT NOT NULL UNIQUE,
    organizacion_jira TEXT,
    activo            INTEGER NOT NULL DEFAULT 1,
    orden             INTEGER NOT NULL DEFAULT 0
  );
`);

// ALTER simples (default constante / NULL): no requieren reconstruir tabla.
// es_asistencias marca el proyecto contenedor "Asistencias – {cliente}" que
// se crea automáticamente con cada cliente (uno por cliente).
const columnasProyectoCliente = db.prepare('PRAGMA table_info(proyecto)').all().map((c) => c.name);
if (!columnasProyectoCliente.includes('cliente_id')) {
  db.exec('ALTER TABLE proyecto ADD COLUMN cliente_id INTEGER REFERENCES cliente(id)');
}
if (!columnasProyectoCliente.includes('es_asistencias')) {
  db.exec('ALTER TABLE proyecto ADD COLUMN es_asistencias INTEGER NOT NULL DEFAULT 0');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_proyecto_cliente ON proyecto(cliente_id)');

// ---------------------------------------------------------------------------
// Sistema de una tarea en proyectos SIN sistemas vinculados.
// Regla nueva: si el proyecto tiene sistemas vinculados, la tarea solo puede
// usar uno de ellos; si no tiene ninguno, puede usar CUALQUIER sistema del
// catálogo. Es una regla condicional que una FK no puede expresar, así que la
// FK compuesta (proyecto_id, sistema_id) -> proyecto_sistema se quita y la
// regla se valida en código (routes/tareas.js, errorSistemaDeTarea). Queda la
// FK simple sistema_id -> sistema(id). Reconstrucción de tabla (SQLite no
// permite quitar una FK con ALTER), detectada por PRAGMA foreign_key_list:
// no vuelve a correr en una base ya migrada.
// ---------------------------------------------------------------------------
const tieneFkCompuesta = db.prepare('PRAGMA foreign_key_list(tarea)').all().some((fk) => fk.table === 'proyecto_sistema');
if (tieneFkCompuesta) {
  db.pragma('foreign_keys = OFF');
  db.transaction(() => {
    db.exec(`
      CREATE TABLE tarea_nueva (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        proyecto_id      INTEGER REFERENCES proyecto(id),
        sistema_id       INTEGER REFERENCES sistema(id),
        tarea_padre_id   INTEGER REFERENCES tarea(id) ON DELETE CASCADE,
        titulo           TEXT NOT NULL,
        responsable_id   INTEGER REFERENCES responsable(id),
        estado_id        INTEGER NOT NULL REFERENCES estado(id),
        inicio           TEXT,
        fin              TEXT,
        prioridad        INTEGER,
        jira_key         TEXT,
        orden            INTEGER NOT NULL DEFAULT 0,
        trabajando_ahora INTEGER NOT NULL DEFAULT 0,
        estado_cambiado_en TEXT,
        es_libre         INTEGER NOT NULL DEFAULT 0,
        fecha_matricula  TEXT,
        creado_en        TEXT,
        CHECK (es_libre = 1 OR proyecto_id IS NOT NULL)
      );
    `);
    db.exec(`
      INSERT INTO tarea_nueva
        (id, proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, trabajando_ahora, estado_cambiado_en, es_libre, fecha_matricula, creado_en)
      SELECT
        id, proyecto_id, sistema_id, tarea_padre_id, titulo, responsable_id, estado_id, inicio, fin, prioridad, jira_key, orden, trabajando_ahora, estado_cambiado_en, es_libre, fecha_matricula, creado_en
      FROM tarea;
    `);
    db.exec('DROP TABLE tarea;');
    db.exec('ALTER TABLE tarea_nueva RENAME TO tarea;');
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_tarea_proyecto_sistema ON tarea(proyecto_id, sistema_id);
      CREATE INDEX IF NOT EXISTS idx_tarea_padre ON tarea(tarea_padre_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_tarea_jira_key ON tarea(jira_key) WHERE jira_key IS NOT NULL;
    `);
    // Verificación de integridad dentro de la transacción: si algo quedó
    // huérfano, se aborta y la base queda como estaba.
    const huerfanos = db.prepare('PRAGMA foreign_key_check(tarea)').all();
    if (huerfanos.length) throw new Error(`Migración tarea: ${huerfanos.length} referencias inválidas`);
  })();
  db.pragma('foreign_keys = ON');
}
