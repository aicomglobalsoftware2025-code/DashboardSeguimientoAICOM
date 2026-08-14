# Proyecto: Tablero de Seguimiento

App web interna para dar seguimiento a proyectos y tareas en una pyme de
software (~19 personas). **Reemplaza un Excel tipo Gantt.** La experiencia clave
es una vista tipo hoja de cálculo donde se ve TODO de un vistazo (proyectos,
tareas, responsables, estados y fechas) y cada participante actualiza su avance.
Simple, coloreada por estados, con pocas pantallas.

El trabajo se organiza en **sistemas** (aplicativos: GESMOBILE, AHORA, PORTAL,
RUTASWIN, GCONNECTOR, JIRA...) y **proyectos**. Hay tres tipos de proyecto:
- **Propio:** de un solo sistema.
- **General:** abarca varios sistemas (ej. RECODIFICACIÓN).
- **Sin sistema:** creación nueva que no cuelga de ningún aplicativo.

El tipo se deriva del número de sistemas vinculados (0 = sin sistema, 1 = propio,
>1 = general); no hay una columna "tipo".

---

## Cómo debes comunicarte conmigo (IMPORTANTE)

Soy PM y desarrollador senior (C#, .NET MVC, JS, SQL); nuevo en Vue 3, Vite y el
frontend moderno.
- **Responde siempre en español.**
- **Explica el porqué de cada decisión ANTES de ejecutarla.** Trabaja paso a paso.
- **Usa analogías con C# / .NET / SQL** solo si ayudan a entender algo nuevo.
- **Explica brevemente qué hace cada bloque de código nuevo.**
- **Si detectas un error en mi código, señala primero el problema y luego la solución.**
- **Sé directo.** No repitas lo que ya sé.

---

## Roles y permisos

Dos roles, definidos en el catálogo de responsables:
- **PM:** administra todo — sistemas, proyectos, tareas, catálogos (estados,
  responsables), y **edita fechas**.
- **RESPONSABLE:** puede **crear tareas**, **cambiar el estado** y **registrar
  comentarios/avances** de sus tareas. **NO edita fechas** ni administra catálogos.

**Login sin contraseña:** una pantalla pide el correo; se valida que exista en el
catálogo de responsables; según el rol de ese correo se habilitan las acciones.
Nada de contraseñas.

---

## Stack técnico

- **Frontend:** Vue 3 + Vite. **Siempre Composition API con `<script setup>`.**
- **Backend:** Node.js + Express (API REST).
- **Base de datos:** SQLite (`server/db.sqlite`) con `better-sqlite3`.
- **Integración:** Jira Cloud REST API v3 (Fase 1). Windows, VS Code, Node v24.

### Convenciones de código
- Vue: exclusivamente Composition API + `<script setup>`. Nada de Options API.
- Un componente por archivo `.vue`, PascalCase. JS plano (sin TypeScript).
- Backend: una ruta por recurso en `server/routes/`. Respuestas JSON.
- Fechas en formato ISO `YYYY-MM-DD`.

---

## Estructura del proyecto

```
seguimiento/
  CLAUDE.md
  package.json          <- levanta client + server (concurrently)
  server/
    index.js
    db.js               <- conexión + tablas
    seed.js
    routes/
  client/
    src/
      components/
      views/
      composables/
      api.js
```

---

## Modelo de datos

**sistema**: `id`, `nombre`, `orden`

**proyecto**: `id`, `nombre`, `inicio` (ISO), `fin` (ISO), `orden`
- `inicio`/`fin` los define el PM y marcan el rango base del cronograma.

**proyecto_sistema** (puente N:M, 0..N): `proyecto_id` (FK), `sistema_id` (FK) — PK compuesta

**estado** (catálogo GLOBAL): `id`, `nombre`, `color` (hex), `orden`
- Semilla: Finalizado, En Curso, Pendiente, Pruebas, Stand By.
- **Pendiente** es el estado por defecto de una tarea nueva.

**responsable** (catálogo GLOBAL = usuarios): `id`, `nombre`, `correo` (para
login), `rol` (`PM` | `RESPONSABLE`), `color` (hex distintivo), `activo`

**tarea**: `id`, `proyecto_id` (FK), `sistema_id` (FK, nullable si el proyecto es
sin sistema), `tarea_padre_id` (FK a `tarea`, nullable → subtarea),
`titulo`, `responsable_id` (FK), `estado_id` (FK), `inicio` (ISO, nullable),
`fin` (ISO, nullable), `prioridad` (int, nullable), `jira_key` (nullable, Fase 1),
`orden`
- Regla: si la tarea tiene `sistema_id`, el par (`proyecto_id`, `sistema_id`)
  debe existir en `proyecto_sistema`.
- Una subtarea hereda `proyecto_id` y `sistema_id` del padre; solo un nivel.

**avance** (comentarios de seguimiento por tarea): `id`, `tarea_id` (FK),
`fecha` (ISO, por defecto hoy, editable), `texto`, `autor_id` (FK a responsable),
`creado_en`
- Un "comentario del día" en el timeline = un `avance` con esa `fecha`.

**incidencia** (Fase 1, sincronizada desde Jira, NO editable a mano):
`id`, `sistema_id` (FK), `jira_key`, `titulo`, `estado`, `prioridad`, `url`

---

## Colores (SEPARAR marca de estados)

### Marca (menús, botones, encabezados) — derivada del manual interno
- Primario (magenta): `#C2185B`
- Primario suave (fondos, resaltados): `#FCE4EC`
- Texto principal: `#232629`
- Texto secundario / gris: `#6B7280`
- Fondo / superficies: `#FFFFFF` y `#F7F7F9`
Se aplica en TODAS las pantallas desde el primer paso. Si tienes la imagen del
manual, puedes afinar los tonos a partir de ella.

### Estados (semánticos, del Excel) — viven en el catálogo `estado.color`
- Finalizado: `#4CAF50` (verde)
- En Curso: `#E8820E` (naranja)
- Pendiente: `#9AA0A6` (gris)
- Pruebas: `#7E57C2` (morado)
- Stand By: `#17A2B8` (teal)

---

## Interfaz (pocas pantallas, menú lateral)

**Menú vertical** (barra lateral izquierda, con el título **"PROYECTOS AICOM"** y
los colores de marca) con dos zonas principales: **Seguimiento de Proyectos** y
**Administración** (creación de proyectos + catálogos de Estados y Responsables;
la administración es solo para PM).

### Inicio (Seguimiento) — estilo DevOps
Todos los sistemas con sus proyectos a la vista, en tres zonas:
- Tarjetas de **Sistemas**, cada una con sus **proyectos propios**.
- Zona **"Proyectos generales"** (los que cruzan varios sistemas).
- Zona **"Sin sistema"** (creaciones nuevas).
Arriba, dos **filtros**: por **Sistema** (muestra sus proyectos) y por
**Proyecto** (permite ver un general que abarca varios sistemas).

### Vista de Seguimiento de un proyecto — como el Excel
- **Columnas fijas a la izquierda:** Tarea (subtareas con sangría), Asignado
  (chip con el color del responsable), Estado (chip con el color del estado).
- **Escala de tiempo a la derecha, como el XLS:** **2 filas** — fila superior =
  **MES**, fila inferior = **número de día**, **solo de lunes a viernes**, sin
  agrupar por semana. Cada tarea dibuja una **barra** del `inicio` al `fin`,
  pintada con el **color de su estado** (se calcula sola; nunca se pintan celdas
  a mano).
- **Eje de tiempo (dinámico, no fijo):** para UN proyecto, el eje va de
  `proyecto.inicio` a `proyecto.fin` (las fechas del proyecto mandan). Si alguna
  tarea cae fuera de ese rango, el eje **se extiende** para mostrarla — nunca se
  esconde una tarea. Para la vista de **todos los proyectos de un sistema**, el
  eje va del inicio más temprano al fin más tardío de esos proyectos (con la
  misma extensión). Las columnas mes/día se generan de ese rango.
- Si el proyecto es **general**, las tareas se agrupan por **sistema** (como
  hojas del Excel).
- **Comentario de avance por día:** clic en un día de una tarea permite ver o
  agregar un `avance` con esa fecha.
- Al crear una tarea: sale la lista de **responsables**, el estado por defecto es
  **Pendiente**, y al poner fechas se pinta el rango con el color del estado;
  cambia de color al cambiar el estado.
- **Edición ágil, sin modales pesados** donde se pueda (fila "+ agregar",
  cambiar estado con un clic en el chip, editar celda al hacer clic).

### Calidad visual
Limpio y denso como una hoja de cálculo; colorido por los estados; buen uso del
espacio horizontal; rápido de leer y editar. Que se sienta ágil, no un formulario.

---

## Orden de construcción (no adelantar pasos sin que yo lo pida)

1. **Catálogos globales:** Estados (con color) y Responsables (color, correo,
   rol). Pantallas simples de administración. Aplicar colores de marca.
2. **Vista de Seguimiento estilo Excel** (el corazón): grid mes/día L-V, barras
   por color de estado, comentarios de avance por día. Que quede impecable.
3. **Inicio estilo DevOps + creación/administración de proyectos** (los 3 tipos)
   + **menú lateral vertical** con título "PROYECTOS AICOM" y colores de marca
   llamativos. "Vincular sistema(s)" solo al crear/editar un proyecto, no al
   navegar.
4. **Login por correo + permisos por rol** (PM vs RESPONSABLE).
5. **Fase 1:** incidencias por sistema desde Jira Cloud (JQL → `incidencia`).
6. **Fase 2:** botón "Generar resumen" de los avances del día por proyecto, para
   enviarlo por correo.

---

## Reglas de trabajo

- Trabaja en **pasos pequeños**; al terminar cada uno, **detente, explica qué
  hiciste y cómo verificarlo**, y espera mi OK.
- No instales dependencias sin decirme para qué sirven.
- No adelantes pasos futuros.
- Ante una decisión de diseño con más de una opción razonable, **pregúntame**.