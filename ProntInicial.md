# Prompt inicial — Fase 0 (pégalo en Claude Code)

Vamos a construir la Fase 0 del proyecto descrito en `CLAUDE.md`. Lee ese
archivo primero y respeta todas sus reglas (español, analogías con C#, explicar
el porqué antes de ejecutar, Composition API con `<script setup>`, trabajar por
checkpoints deteniéndote a que yo verifique).

**Objetivo de la Fase 0:** un tablero web donde yo pueda crear proyectos,
secciones y tareas, marcar su estado y sus fechas, y ver un timeline que se
dibuja automáticamente a partir de esas fechas (sin pintar celdas a mano).

Trabaja en estos checkpoints **en orden**. Al final de cada uno, detente,
explícame qué hiciste, cómo lo verifico, y espera mi OK antes de seguir.

---

### Checkpoint 1 — Esqueleto del proyecto
- Crea la estructura de carpetas de `CLAUDE.md`.
- Configura el `package.json` raíz para levantar backend (Express) y frontend
  (Vite) juntos con un solo comando (usa `concurrently`).
- Configura el proxy de Vite para que `/api` apunte a Express.
- Criterio de aceptación: `npm run dev` levanta ambos y veo una página Vue
  vacía que puede llamar a un endpoint `GET /api/ping` de prueba.

### Checkpoint 2 — Base de datos y API
- Implementa `server/db.js` con SQLite (`better-sqlite3`) creando las tablas
  sistema, proyecto, proyecto_sistema, tarea e incidencia según `CLAUDE.md`
  (respeta las FK y la regla de que (proyecto_id, sistema_id) de una tarea
  exista en proyecto_sistema).
- Implementa `server/seed.js` con datos de ejemplo realistas:
  - Sistemas: GESMOBILE, AHORA, PORTAL, RUTASWIN, GCONNECTOR.
  - Un proyecto simple **"VERI-FACTU"** vinculado a GESMOBILE y AHORA, con 2-3
    tareas por sistema.
  - Un proyecto transversal **"RECODIFICACIÓN"** vinculado a GESMOBILE, AHORA y
    PORTAL, con varias tareas por sistema y al menos una tarea con 2 subtareas.
  - Responsables de ejemplo (Paul, Rafa, Sandra, QA), estados variados y fechas
    de este mes.
- Implementa los endpoints REST de `CLAUDE.md` (incidencia queda para Fase 1).
- Criterio de aceptación: puedo probar los endpoints (dame los comandos o una
  colección para Postman) y veo los datos semilla, incluida una tarea con sus
  subtareas anidadas y un proyecto con sus tareas agrupadas por sistema.

### Checkpoint 3 — Vista Proyecto
- Una lista de proyectos con filtro por sistema (dropdown de sistemas).
- Al abrir un proyecto: sus tareas **agrupadas por sistema** (un grupo por cada
  sistema vinculado al proyecto). Dentro de cada tarea, sus subtareas anidadas.
- Cada tarea/subtarea muestra título, responsable, chip de estado con su color
  y fechas. Debo poder crear/editar/borrar tareas y subtareas, cambiar estado,
  y vincular/desvincular sistemas al proyecto desde la UI.
- Criterio de aceptación: los cambios persisten (recargo y siguen ahí) y una
  tarea nueva solo puede asignarse a un sistema que esté vinculado al proyecto.

### Checkpoint 4 — Vista Timeline
- Dentro de un proyecto, una vista que a partir de las fechas `inicio`/`fin`
  dibuja automáticamente una barra por tarea sobre una escala de días/semanas,
  con las tareas agrupadas por sistema (mismo criterio que la vista Proyecto).
- La escala se calcula sola (min de inicios, max de fines). El color de la barra
  = color del estado.
- Criterio de aceptación: si cambio una fecha en la vista Proyecto, la barra se
  reposiciona sola al volver al Timeline. Cero celdas pintadas a mano.

---

Empieza por el Checkpoint 1. Antes de escribir código, explícame en 3-4 líneas
qué vas a hacer y por qué, y dime qué dependencias vas a instalar y para qué.