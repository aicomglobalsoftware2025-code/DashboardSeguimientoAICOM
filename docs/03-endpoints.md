# Endpoints de la API

Todos montados bajo `/api` (`server/index.js`). Formato de permiso:

- **Público:** sin middleware `identidad` — no requiere cabecera de sesión.
- **Logueado:** requiere `identidad` (cabecera `X-Usuario-Correo` válida y
  `responsable.activo = 1`) — cualquier rol.
- **Solo PM:** requiere `identidad` + `req.usuario.rol === 'PM'` (vía
  middleware `soloPM` o un chequeo inline equivalente).
- **Mixto (según body/dueño):** requiere `identidad`, pero el permiso exacto
  depende del contenido de la petición o de si el usuario es el dueño del
  recurso — se explica en la fila.

Rutas fuera de los routers de recurso (`server/index.js`):

| Método | Ruta | Qué hace | Permiso |
|---|---|---|---|
| GET | `/api/ping` | Health check (`{ ok, mensaje, hora }`) | Público |
| * | `/api/*` (no matcheada) | 404 JSON `{ error: 'Recurso no encontrado.' }` | Público |

---

## `sistemas.js` → `/api/sistemas`

**Nota:** ninguna ruta de este archivo tiene middleware `identidad` ni
`soloPM` — a diferencia de `estado`/`responsable`/`proyecto`, el catálogo de
sistemas hoy es de acceso completamente libre (crear/editar/borrar un sistema
no exige ni siquiera estar logueado). No hay UI en el frontend para
crear/editar/borrar sistemas todavía (`ListaSistemas.vue` solo lista); estas
rutas existen en la API pero no se ejercitan desde ninguna pantalla.

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/` | Lista todos los sistemas, ordenados por `orden, nombre` | — | Público |
| POST | `/` | Crea un sistema | body: `nombre` (obligatorio), `orden` | Público |
| PUT | `/:id` | Actualiza nombre/orden | body: `nombre`, `orden` | Público |
| DELETE | `/:id` | Borra un sistema | — | Público |
| GET | `/:id/tareas` | Cronograma unificado del sistema: proyectos vinculados + sus tareas (con subtareas anidadas), agrupadas por proyecto. Excluye tareas libres (`es_libre=0`) | — | Público |

---

## `proyectos.js` → `/api/proyectos`

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/` | Lista proyectos. Si va `?sistema_id=`, filtra a los vinculados a ese sistema. Sin filtro, cada proyecto trae además `sistemaIds: []` (para derivar propio/general/sin sistema en el frontend) | query: `sistema_id` opcional | Público |
| GET | `/:id` | Detalle de un proyecto: el proyecto, sus sistemas vinculados, y sus tareas raíz+subtareas agrupadas por sistema (`tareasPorSistema`) | — | Público |
| POST | `/` | Crea un proyecto (nace siempre en estado `Activo`, ignora cualquier `estado` del body) | body: `nombre` (obligatorio), `inicio`, `fin`, `responsable_id`, `orden` | Solo PM |
| PUT | `/:id` | Actualiza nombre/fechas/responsable/**estado**/orden. Valida `estado` contra los 3 valores permitidos | body: `nombre`, `inicio`, `fin`, `responsable_id`, `estado`, `orden` | Solo PM |
| DELETE | `/:id` | Borra el proyecto | — | Solo PM |
| POST | `/:id/sistemas` | Vincula un sistema al proyecto (fila en `proyecto_sistema`) | body: `sistema_id` (obligatorio) | Solo PM |
| DELETE | `/:id/sistemas/:sistemaId` | Desvincula. Falla (400) si ya hay tareas de ese proyecto en ese sistema (la FK compuesta de `tarea` lo impide) | — | Solo PM |

---

## `tareas.js` → `/api/tareas`

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/mi-dia` | Tareas En Curso del usuario logueado + su último avance (para el registro rápido y el banner de "Mi día") | — | Logueado |
| GET | `/mi-daily` | Tareas del usuario para el reporte "Generar mi daily", agrupables en frontend por estado y por `es_libre`. Finalizado se filtra por `estado_cambiado_en >= desde` | query: `desde` (obligatorio, `YYYY-MM-DD`) | Logueado |
| GET | `/mis-libres` | Tareas libres (`es_libre=1`) del usuario logueado | — | Logueado |
| GET | `/jira-importadas` | Todas las tareas con `jira_key` no nulo + su estado local (`id, jira_key, titulo, estado_id, estado_nombre`), para el modal de sincronización con Jira | — | Público |
| GET | `/por-vencer` | Tareas con `fin` no nulo, no Finalizadas, no libres — datos crudos para la pantalla "Por vencer" (el semáforo se calcula en el frontend) | — | Logueado |
| GET | `/trabajando-ahora` | Tareas marcadas `trabajando_ahora=1` del usuario logueado (siempre las propias, no hay vista "de todos") | — | Logueado |
| POST | `/:id/marcar-trabajando` | Marca una tarea como foco del día. Exige que el usuario sea el responsable de la tarea y que su estado sea "En Curso"; máximo 2 marcadas por usuario (409 con la lista de marcadas si ya llegó al tope) | — | Logueado + dueño de la tarea |
| POST | `/:id/soltar-trabajando` | Suelta el foco. Según `resultado`, decide el estado final: `terminada`→Finalizado, `pausar`→`estadoPausa` (Pendiente o Stand By), `sigue`→sin cambio de estado | body: `resultado` (`terminada`\|`pausar`\|`sigue`), `estadoPausa` (si `pausar`) | Logueado + dueño de la tarea |
| GET | `/:id/avances` | Lista la bitácora de una tarea (más reciente primero), con nombre/color del autor | — | Logueado |
| POST | `/:id/avances` | Agrega un avance. `autor_id` sale SIEMPRE de la sesión, nunca del body | body: `texto` (obligatorio), `fecha` (default hoy), `tipo` (default `Avance`) | Logueado |
| POST | `/` | Crea una tarea (o subtarea, si manda `tarea_padre_id` — hereda proyecto/sistema del padre). Si `es_libre`, fuerza `proyecto_id`/`sistema_id`/`inicio`/`fin` a `null` y pone `fecha_matricula` | body: `proyecto_id`* (*obligatorio salvo `es_libre`), `sistema_id`, `tarea_padre_id`, `titulo` (obligatorio), `responsable_id`, `estado_id` (default Pendiente), `inicio`, `fin`, `prioridad`, `jira_key`, `orden`, `es_libre`, `fecha_matricula` | Logueado |
| PUT | `/:id` | Ruta multiuso: cambia los campos que traiga el body. Rechaza (403) si el body incluye `titulo`/`responsable_id`/`inicio`/`fin` y el usuario no es PM — salvo la excepción de que sea una tarea libre propia editando solo `titulo`. `estado_id` (y `prioridad`/`jira_key`/`orden`) los puede cambiar cualquier logueado. Actualiza `estado_cambiado_en` solo si `estado_id` realmente cambia | body: cualquier subconjunto de `titulo`, `responsable_id`, `estado_id`, `inicio`, `fin`, `prioridad`, `jira_key`, `orden` | Mixto: campos de PM solo-PM (salvo excepción de tarea libre propia); `estado_id` libre para cualquier logueado |
| DELETE | `/:id` | Borra la tarea (y por `ON DELETE CASCADE`, sus subtareas y avances) | — | Solo PM, salvo dueño de una tarea libre propia |

---

## `estados.js` → `/api/estados`

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/` | Lista el catálogo de estados, ordenado por `orden, nombre` | — | Público |
| POST | `/` | Crea un estado nuevo | body: `nombre` (obligatorio), `color` (obligatorio), `orden` | Solo PM |
| PUT | `/:id` | Actualiza nombre/color/orden | body: `nombre`, `color`, `orden` | Solo PM |
| DELETE | `/:id` | Borra un estado. Falla (400) si alguna tarea lo está usando (FK) | — | Solo PM |

---

## `responsables.js` → `/api/responsables`

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/` | Lista todos los responsables. **Sin middleware a propósito**: `Login.vue` lo usa para validar el correo antes de que exista sesión | — | Público |
| GET | `/equipo` | "Carga del equipo": una fila por responsable activo con sus tareas `trabajando_ahora=1` (los que no marcaron nada igual aparecen, con lista vacía) | — | Solo PM |
| POST | `/` | Crea un responsable | body: `nombre`, `correo` (obligatorios), `rol` (`PM`\|`RESPONSABLE`, obligatorio), `color` (obligatorio), `activo` (default 1) | Solo PM |
| PUT | `/:id` | Actualiza nombre/correo/rol/color/activo | body: subconjunto de los anteriores | Solo PM |
| DELETE | `/:id` | Borra un responsable. Falla (400) si hay tareas o avances de esa persona (FK) | — | Solo PM |

---

## `avances.js` → `/api/avances`

(Los endpoints de lectura/creación de un avance sobre una tarea específica
viven bajo `/api/tareas/:id/avances`, listados arriba.)

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/resumen` | Datos crudos para "Generar resumen" de avances por rango de fechas y alcance (todos/proyecto/sistema); el texto final se arma en el frontend | query: `desde`, `hasta` (obligatorios), `alcance` (`todos`\|`proyecto`\|`sistema`, obligatorio), `proyectoId` (si alcance=proyecto), `sistemaId` (si alcance=sistema) | Logueado |
| PUT | `/:id` | Edita un avance (texto/fecha/tipo) | body: `texto`, `fecha`, `tipo` | Logueado, solo autor del avance o PM |
| DELETE | `/:id` | Borra un avance | — | Logueado, solo autor del avance o PM |

---

## `jira.js` → `/api/jira`

| Método | Ruta | Qué hace | Parámetros | Permiso |
|---|---|---|---|---|
| GET | `/issues` | Busca en Jira Cloud los issues del `correo` dado en el `espacio` indicado (proyecto Jira distinto según Asistencia/Tarea). Por defecto excluye `statusCategory = Done`; si se manda `clavesSeguidas`, además incluye esas claves aunque estén Done (para detectar transición a Finalizado de tareas ya importadas). Nunca toca la base — solo lee de Jira y devuelve `jira_key, titulo, estado, prioridad, url, creado, vence` | query: `correo` (obligatorio), `espacio` (`asistencia`\|`tarea`, obligatorio), `clavesSeguidas` (opcional, jira_keys separadas por coma) | Logueado |

Requiere `.env` configurado (`JIRA_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`,
`JIRA_PROJECT_KEY_ASISTENCIA`, `JIRA_PROJECT_KEY_TAREA`) — si falta alguna,
responde 500 con `"Jira no está configurado en el servidor"`.
