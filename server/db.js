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
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    orden  INTEGER NOT NULL DEFAULT 0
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

  CREATE TABLE IF NOT EXISTS tarea (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    proyecto_id    INTEGER NOT NULL,
    sistema_id     INTEGER NOT NULL,
    tarea_padre_id INTEGER REFERENCES tarea(id) ON DELETE CASCADE,
    titulo         TEXT NOT NULL,
    responsable    TEXT,
    estado         TEXT NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente', 'en_curso', 'finalizado', 'bloqueado')),
    inicio         TEXT,
    fin            TEXT,
    prioridad      INTEGER,
    jira_key       TEXT,
    orden          INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (proyecto_id, sistema_id) REFERENCES proyecto_sistema(proyecto_id, sistema_id)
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
`);
