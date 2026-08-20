# Base de datos — Tablero de Seguimiento

Motor: **SQLite** vía `better-sqlite3`. Archivo físico: `server/data/db.sqlite`
(ruta absoluta calculada en `server/db.js` como
`path.join(__dirname, 'data', 'db.sqlite')`). La conexión se abre una sola vez
al arrancar el proceso (`server/db.js`) y se comparte (import) desde todas las
rutas — no hay pool de conexiones, es un único archivo y un único proceso Node.

Al abrir la conexión se ejecuta `db.pragma('foreign_keys = ON')`: las claves
foráneas SÍ se validan en tiempo de ejecución (a diferencia del default de
SQLite, que las trae apagadas).

Este documento describe el **esquema real** tal como quedó en el archivo
`.sqlite` después de correr todas las migraciones de `server/db.js` (verificado
consultando `sqlite_master` directamente, no solo leyendo el código — hay
diferencias entre ambos, señaladas más abajo donde corresponde).

---

## Catálogos vs. datos

| Tabla | Tipo | Quién la edita |
|---|---|---|
| `sistema` | Catálogo | Nadie por UI todavía (ver `docs/03-endpoints.md`, endpoints sin restricción) |
| `estado` | Catálogo global (de TAREA) | PM, desde Administración → Estados |
| `responsable` | Catálogo global (= usuarios) | PM, desde Administración → Responsables |
| `proyecto` | Datos | PM (crear/editar/borrar) |
| `proyecto_sistema` | Datos (tabla puente N:M) | PM, indirectamente al vincular sistemas a un proyecto |
| `tarea` | Datos | Cualquier logueado (crear, cambiar estado); PM para título/responsable/fechas/borrar |
| `avance` | Datos (bitácora) | Cualquier logueado (crear); autor o PM (editar/borrar) |
| `incidencia` | **Sin uso** | — (ver nota abajo) |

---

## Tablas

### `sistema` (catálogo)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | INTEGER | NO | autoincrement |
| `nombre` | TEXT | NO | — |
| `orden` | INTEGER | NO | `0` |

- **PK:** `id`.
- **UNIQUE:** `nombre`.
- Sin FK, sin CHECK.
- Ejemplos reales (seed): GESMOBILE, AHORA, PORTAL, RUTASWIN, GCONNECTOR.

### `proyecto` (datos)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | INTEGER | NO | autoincrement |
| `nombre` | TEXT | NO | — |
| `orden` | INTEGER | NO | `0` |
| `inicio` | TEXT (ISO) | SÍ | — |
| `fin` | TEXT (ISO) | SÍ | — |
| `responsable_id` | INTEGER | SÍ | — |
| `estado` | TEXT | NO | `'Activo'` |

- **PK:** `id`.
- **UNIQUE:** `nombre`.
- **FK:** `responsable_id` → `responsable(id)`.
- **CHECK esperado en código pero NO presente en la base real:**
  `server/db.js` define `estado` con
  `CHECK (estado IN ('Activo','Inactivo','Finalizado'))` en el `CREATE TABLE`
  para una base **nueva desde cero**. Pero en la base actual, `estado` se
  agregó más tarde vía `ALTER TABLE ... ADD COLUMN` (porque la tabla ya
  existía), y SQLite no permite agregar un CHECK con `ALTER TABLE` — por eso
  la columna real quedó **sin CHECK a nivel de motor**. La validación de los 3
  valores (`Activo`/`Inactivo`/`Finalizado`) existe **solo en código**
  (`ESTADOS_PROYECTO_VALIDOS` en `server/routes/proyectos.js`).
- `inicio`/`fin`: rango base del cronograma, los define el PM.
- `estado`: nace siempre `Activo` (el `POST` ignora cualquier `estado` que le
  manden). Es un catálogo/nivel **distinto** del estado de tarea.

### `proyecto_sistema` (datos — tabla puente N:M)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `proyecto_id` | INTEGER | NO | — |
| `sistema_id` | INTEGER | NO | — |

- **PK compuesta:** (`proyecto_id`, `sistema_id`).
- **FK:** `proyecto_id` → `proyecto(id)` `ON DELETE CASCADE`; `sistema_id` →
  `sistema(id)` `ON DELETE CASCADE`.
- El **tipo de proyecto** (propio/general/sin sistema) se deriva contando filas
  aquí para un `proyecto_id`: 0 = sin sistema, 1 = propio, >1 = general. No hay
  columna "tipo" en ninguna tabla.
- Esta tabla es la base de la **FK compuesta** que usa `tarea` (ver abajo):
  garantiza que una tarea no pueda quedar en un sistema que su proyecto no
  tiene vinculado.

### `estado` (catálogo global de tareas)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | INTEGER | NO | autoincrement |
| `nombre` | TEXT | NO | — |
| `color` | TEXT (hex) | NO | — |
| `orden` | INTEGER | NO | `0` |

- **PK:** `id`. **UNIQUE:** `nombre`.
- Semilla (`server/seed.js`): Finalizado (`#4CAF50`), En Curso (`#E8820E`),
  Pendiente (`#9AA0A6`), Pruebas (`#7E57C2`), Stand By (`#17A2B8`).
- **Pendiente** es el default de una tarea nueva (resuelto por nombre en
  código, no por id fijo — ver `idEstadoPendiente()` en `tareas.js`).
- Aplica **solo** a tareas (pinta las barras del cronograma). No confundir con
  `proyecto.estado`.
- Borrar un estado en uso falla por la FK `tarea.estado_id` (`NOT NULL
  REFERENCES estado(id)`, sin `ON DELETE`) — el `DELETE` lo captura y devuelve
  400 en vez de un error 500 crudo.

### `responsable` (catálogo global = usuarios)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | INTEGER | NO | autoincrement |
| `nombre` | TEXT | NO | — |
| `correo` | TEXT | NO | — |
| `rol` | TEXT | NO | — |
| `color` | TEXT (hex) | NO | — |
| `activo` | INTEGER (bool 0/1) | NO | `1` |

- **PK:** `id`. **UNIQUE:** `correo`.
- **CHECK real (sí presente en la base):** `rol IN ('PM', 'RESPONSABLE')`.
- `correo` es la identidad de login (sin contraseña); la búsqueda es
  case-insensitive (`lower(correo) = lower(?)` en `identidad.js`).
- `activo = 0`: el usuario no puede iniciar sesión (`identidad.js` lo rechaza)
  aunque su fila siga existiendo (para no romper FKs de tareas/avances viejos).

### `tarea` (datos — la tabla central)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | INTEGER | NO | autoincrement |
| `proyecto_id` | INTEGER | **SÍ** | — |
| `sistema_id` | INTEGER | SÍ | — |
| `tarea_padre_id` | INTEGER | SÍ | — |
| `titulo` | TEXT | NO | — |
| `responsable_id` | INTEGER | SÍ | — |
| `estado_id` | INTEGER | NO | — |
| `inicio` | TEXT (ISO) | SÍ | — |
| `fin` | TEXT (ISO) | SÍ | — |
| `prioridad` | INTEGER | SÍ | — |
| `jira_key` | TEXT | SÍ | — |
| `orden` | INTEGER | NO | `0` |
| `trabajando_ahora` | INTEGER (bool 0/1) | NO | `0` |
| `estado_cambiado_en` | TEXT (datetime) | SÍ* | — (sin default a nivel BD)* |
| `es_libre` | INTEGER (bool 0/1) | NO | `0` |
| `fecha_matricula` | TEXT (ISO) | SÍ | — |
| `creado_en` | TEXT (datetime) | SÍ* | — (sin default a nivel BD)* |

`*` — **Nota importante (código vs. base real):** `server/db.js` declara
`estado_cambiado_en` y `creado_en` como `NOT NULL DEFAULT (datetime('now'))`
en el `CREATE TABLE` para una base **nueva**. Pero en esta base ambas columnas
se agregaron después vía `ALTER TABLE ADD COLUMN` (porque `datetime('now')` no
es una constante válida como default de `ALTER TABLE` en SQLite), así que en
la realidad son `TEXT` nullable **sin** default de motor. La aplicación
siempre les pone un valor al escribir (`fechaHoraActualSQL()` en
`tareas.js`), así que en la práctica nunca quedan `NULL` en filas creadas por
la app — pero el motor no lo obliga.

- **PK:** `id`.
- **FK:**
  - `proyecto_id` → `proyecto(id)`.
  - `sistema_id` → `sistema(id)`.
  - `tarea_padre_id` → `tarea(id)` `ON DELETE CASCADE` (self-reference; borrar
    el padre borra sus subtareas).
  - `responsable_id` → `responsable(id)`.
  - `estado_id` → `estado(id)` (`NOT NULL`).
  - **FK compuesta:** (`proyecto_id`, `sistema_id`) →
    `proyecto_sistema(proyecto_id, sistema_id)`. Garantiza que si una tarea
    tiene sistema, ese par ya esté vinculado.
- **CHECK real:** `es_libre = 1 OR proyecto_id IS NOT NULL` — una tarea sin
  proyecto solo es válida si es "libre" (checklist personal, ver más abajo).
- **Índices:**
  - `idx_tarea_proyecto_sistema` sobre (`proyecto_id`, `sistema_id`).
  - `idx_tarea_padre` sobre `tarea_padre_id`.
  - `idx_tarea_jira_key` — **único parcial**: `ON tarea(jira_key) WHERE
    jira_key IS NOT NULL` (anti-duplicados de Jira; deja pasar múltiples
    `NULL`, que es lo normal en tareas creadas a mano).
- **Jerarquía:** solo un nivel (`tarea_padre_id` no encadena más allá de
  padre→hijo). Una subtarea hereda `proyecto_id`/`sistema_id` del padre.
- **`trabajando_ahora`:** foco del día del usuario (distinto de `estado_id`,
  que es planificación). Regla de máximo 2 por usuario vive solo en código
  (`server/routes/tareas.js`), no en la base.
- **`estado_cambiado_en`:** se actualiza SOLO cuando cambia `estado_id`
  (función `valorEstadoCambiadoEn()` centralizada en `tareas.js`); no se toca
  con otras ediciones (título, fechas, etc.).
- **`es_libre` / `fecha_matricula`:** tareas "libres" — checklist personal sin
  proyecto ni cronograma (ver Mi día). `fecha_matricula` es cuándo se anotó.
- **`creado_en`:** fecha real de creación, fija desde que nace la tarea (nunca
  se vuelve a tocar). Filas anteriores a esta columna quedaron con un valor
  centinela pasado (`'2000-01-01 00:00:00'`) puesto por la migración, para no
  aparentar "creadas hoy".
- **`jira_key`:** marca de "ya migrada desde Jira" (evita reimportar
  duplicados vía el índice único parcial de arriba).

### `avance` (datos — bitácora por tarea)

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | INTEGER | NO | autoincrement |
| `tarea_id` | INTEGER | NO | — |
| `fecha` | TEXT (ISO) | NO | `date('now')` |
| `texto` | TEXT | NO | — |
| `autor_id` | INTEGER | NO | — |
| `creado_en` | TEXT (datetime) | NO | `datetime('now')` |
| `tipo` | TEXT | NO | `'Avance'` |

- **PK:** `id`.
- **FK:** `tarea_id` → `tarea(id)` `ON DELETE CASCADE`; `autor_id` →
  `responsable(id)`.
- **CHECK esperado en código pero NO presente en la base real:**
  `server/db.js` define `tipo` con `CHECK (tipo IN ('Avance','Bloqueo',
  'Riesgo','Nota'))` en el `CREATE TABLE` de una base nueva, pero en esta base
  `tipo` se agregó vía `ALTER TABLE` (mismo motivo/limite de SQLite que
  arriba), así que **no hay CHECK real**. Los 4 valores válidos se validan
  solo en código (`TIPOS_AVANCE_VALIDOS`, duplicado en `server/routes/tareas.js`
  y `server/routes/avances.js`).
- **Índice:** `idx_avance_tarea` sobre `tarea_id`.
- `autor_id` sale siempre de la sesión del usuario logueado (`req.usuario`),
  nunca del body — nadie puede registrar un avance a nombre de otro.

### `incidencia` — **tabla sin uso**

Existe en el esquema (`CREATE TABLE incidencia (id, sistema_id, jira_key,
titulo, estado, prioridad, url)`, con FK a `sistema` y `jira_key` `UNIQUE`),
pero **no la usa ninguna ruta ni ningún componente**. Es un remanente del
diseño original; las incidencias importadas de Jira se crean como filas de
`tarea` (con `jira_key`), no de `incidencia`. No borrarla sin revisar que
sigue sin referencias.

---

## Diagrama de relaciones (texto)

```
sistema ──┐
          │ (N:M vía proyecto_sistema)
proyecto ─┘
   │  responsable_id → responsable
   │
   ├──< proyecto_sistema >── sistema
   │      (proyecto_id, sistema_id)
   │
   └──< tarea
          proyecto_id      → proyecto        (nullable; NULL solo si es_libre=1)
          sistema_id       → sistema         (nullable)
          (proyecto_id, sistema_id) → proyecto_sistema   [FK compuesta]
          tarea_padre_id   → tarea           (self, subtarea de 1 nivel)
          responsable_id   → responsable
          estado_id        → estado          (NOT NULL)
             │
             └──< avance
                    tarea_id  → tarea
                    autor_id  → responsable

incidencia (huérfana, sin uso): sistema_id → sistema
```

Lectura: `sistema` y `proyecto` se relacionan N:M a través de
`proyecto_sistema`; `tarea` cuelga de `proyecto` (opcionalmente de `sistema` y
de otra `tarea` como padre) y siempre de un `estado` y, si aplica, de un
`responsable`; `avance` cuelga de `tarea` y de un `responsable` como autor.
