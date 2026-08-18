# Reglas de negocio — Tablero de Seguimiento

Referencia rápida de las reglas y decisiones tomadas en cada funcionalidad,
para no tener que releer el historial completo. Complementa a `claude.md`
(que describe pantallas y arquitectura); este documento se enfoca en el
**por qué** y el **detalle exacto** de cada regla.

---

## "Trabajando ahora" (foco del día)

Distinto del estado **En Curso** (que es planificación): esto marca en qué
tarea(s) está el usuario metido *ahora mismo*.

- **Quién puede marcar una tarea:** solo su propio responsable (no el PM del
  proyecto, no otro compañero).
- **Requisito de estado:** la tarea debe estar en **"En Curso"**. Si no,
  no se ofrece la opción.
- **Máximo 2 tareas marcadas a la vez, por usuario.** Al intentar marcar una
  3ra, NO se bloquea en seco: se muestran las 2 actuales y se pide elegir
  cuál soltar primero. En cuanto se resuelve el soltar, se marca la nueva
  automáticamente.
- **Al soltar, 3 opciones (obligatorio elegir una):**
  1. **Terminada** → el estado pasa a `Finalizado`.
  2. **Pausar** → sub-elección: `Pendiente` o `Stand By`.
  3. **Sigue En Curso, ya no la trabajo ahora** → el estado no cambia, solo
     se quita la marca.
- **Aplica igual sin importar el tipo de proyecto** (propio, general o sin
  sistema) — la regla nunca mira `sistema_id`, solo responsable + estado.
- **Quién puede soltar:** misma regla que marcar, solo el propio responsable.
- **Banner permanente:** se muestra mientras el usuario logueado no tenga
  NINGUNA tarea marcada. Desaparece solo en cuanto marca una.
- Dónde se puede marcar/soltar: en el cronograma (botón en la fila) y en la
  bitácora de la tarea (mismo control, mismo modal de "qué pasó").

---

## Importar de Jira → mapeo de estado

Al crear una tarea desde un issue de Jira, su estado de Jira se traduce al
catálogo interno (antes siempre nacía en "Pendiente" sin importar el estado
real). Mapeo (case-insensitive, centralizado en `mapeoEstadoJira.js`):

| Estado en Jira                              | Estado interno |
|----------------------------------------------|----------------|
| Done                                          | Finalizado     |
| En Tester / In Testing / Testing              | Pruebas        |
| Abierta / Open / To Do                        | Pendiente      |
| Cualquier otro estado "en trabajo" (In Progress, En Curso, etc.) | En Curso |
| No reconocido / vacío / nulo (regla de oro)   | Pendiente (default seguro, nunca rompe la importación) |

Si el nombre resultante no existe en el catálogo del usuario (p. ej. lo
renombraron), se omite `estado_id` y el backend aplica su propio default —
tampoco rompe.

---

## Pantalla "Por vencer" (semáforo)

Qué tareas entran: **todas las que tienen fecha `fin`**, excluyendo estado
`Finalizado`. Las de `Stand By` SÍ se muestran. Sin `fin` no pueden vencer,
así que no entran.

- **Vencida** (rojo fuerte): `fin < hoy`.
- **Por vencer** (ámbar): `hoy ≤ fin ≤ hoy + 7 días`.
- **A tiempo** (normal): `fin > hoy + 7 días`.
- "Hoy" se calcula en el **navegador** (frontend), igual que la marca de
  "hoy" del cronograma — no en el servidor.
- **Orden:** vencidas primero, luego por vencer, luego a tiempo; dentro de
  cada grupo, por `fin` ascendente.
- **Toggle "Mis tareas / Todas":** default **"Mis tareas"** (vista de
  trabajo personal).
- Clic en una fila → navega al proyecto de esa tarea.

---

## Tipos de avance en la bitácora

Lista **fija en código** (no es catálogo editable): `Avance` (default),
`Bloqueo`, `Riesgo`, `Nota`. Colores pensados para que Bloqueo/Riesgo
resalten:

| Tipo     | Fondo     | Texto     |
|----------|-----------|-----------|
| Avance   | `#DBEAFE` | `#1E40AF` |
| Bloqueo  | `#DC2626` | `#FFFFFF` |
| Riesgo   | `#D97706` | `#FFFFFF` |
| Nota     | `#E5E7EB` | `#4B5563` |

Editar/borrar un avance: mismo permiso que ya existía (autor del avance o
PM), sin cambios por esta feature.

---

## Proyectos "sin sistema"

`tarea.sistema_id` puede ser `NULL` cuando el proyecto no tiene ningún
sistema vinculado (0 = sin sistema, 1 = propio, >1 = general — el tipo
siempre se DERIVA, nunca es una columna). Reglas:

- Crear tarea: `sistema_id` es opcional; solo `proyecto_id` es obligatorio.
- El grid arma un único grupo `Sin sistema` cuando el proyecto no tiene
  sistemas vinculados, para poder ofrecer "+ agregar tarea" igual que en
  cualquier otro proyecto.
- Importar de Jira: si el proyecto no tiene sistemas, no se pide elegir
  ninguno (se manda `sistema_id: null` al crear).

---

## Pantalla "Equipo" (carga del equipo)

Vista de **solo lectura**, exclusiva para rol **PM** (front y backend, 403
si no lo es). No permite marcar/desmarcar desde ahí.

- Una tarjeta por **cada responsable activo** (`activo = true`), tenga o no
  tareas marcadas.
- Cada tarjeta lista sus tareas "trabajando ahora" (máximo 2, por la regla
  de arriba) con título + proyecto.
- Si no tiene ninguna marcada: aviso visible `⚠ Sin tarea marcada`.
- **Orden:** primero los que NO tienen nada marcado (para que el PM los
  detecte de un vistazo), luego el resto; alfabético dentro de cada grupo.

---

## Roles y permisos (recordatorio, ver `claude.md` para el detalle completo)

- **PM:** administra sistemas, proyectos, tareas y catálogos; **edita
  fechas** (incluye arrastrar barras).
- **RESPONSABLE:** crea tareas, cambia el estado, registra avances/tipos.
  **NO** edita fechas ni administra catálogos.
- "Trabajando ahora" y sus reglas (marcar/soltar) son **independientes del
  rol** — dependen de ser el responsable de ESA tarea puntual, no del rol
  PM/RESPONSABLE en general (un PM puede marcar sus propias tareas si es su
  responsable, igual que cualquiera).
