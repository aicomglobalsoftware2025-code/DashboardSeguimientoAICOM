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

> **Pendiente (Paso 4):** el arrastre de barras para reprogramar fechas hoy está
> SIEMPRE activo. En el Paso 4 debe restringirse solo al rol PM. Hay un marcador
> `// TODO Paso 4: solo rol PM puede arrastrar fechas` en `CeldaBarra.vue`, justo
> donde arranca el arrastre.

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
        GridSeguimiento.vue   <- grid de cronograma REUTILIZABLE (ver nota abajo)
        FilaTarea.vue
        CeldaBarra.vue
      views/
        DetalleProyecto.vue   <- cronograma de UN proyecto (usa GridSeguimiento)
        DetalleSistema.vue    <- lista de proyectos del sistema + botón cronograma
      composables/
      fechas.js               <- helpers de rango/ventana de tiempo
      api.js
```

---

## Modelo de datos

**sistema**: `id`, `nombre`, `orden`

**proyecto**: `id`, `nombre`, `inicio` (ISO), `fin` (ISO), `orden`, `responsable_id`
(FK nullable a responsable)
- `inicio`/`fin` los define el PM y marcan el rango base del cronograma.
- `responsable_id`: responsable del proyecto (opcional); se muestra como chip de
  color junto al nombre del proyecto.
- **Pendiente (Paso 3):** agregar columna `estado` de proyecto
  (`Activo` | `Inactivo` | `Finalizado`). Decisión ya tomada: **columna explícita
  y manual** (no derivada). Cuando todas las tareas del proyecto estén Finalizadas,
  el sistema puede *sugerir* cerrarlo, pero no lo cierra solo. Un filtro en el
  listado permitirá ver activos / inactivos / finalizados / no-finalizados
  (no-finalizados = activos + inactivos, filtro por defecto).

**proyecto_sistema** (puente N:M, 0..N): `proyecto_id` (FK), `sistema_id` (FK) — PK compuesta
- El **tipo** de proyecto (propio/general/sin-sistema) se deriva contando estas
  filas: 0 = sin sistema, 1 = propio, >1 = general.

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
- Una tarea sin `inicio`/`fin` no dibuja barra (y por tanto no es arrastrable).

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
la administración es solo para PM). *(El menú lateral aún no está construido; va
en el Paso 3.)*

### Inicio (Seguimiento) — estilo DevOps
Todos los sistemas con sus proyectos a la vista, en tres zonas, en este orden:
1. Tarjetas de **Sistemas**, cada una con sus **proyectos propios** dentro
   (`COUNT(sistema) = 1`).
2. Zona **"Proyectos generales"** (`COUNT(sistema) > 1`).
3. Zona **"Sin sistema"** (`COUNT(sistema) = 0`).

Botón global **"+ Crear proyecto"** arriba (color de marca): abre un formulario
con nombre, fechas inicio/fin y un **selector múltiple de sistemas** que puede
quedar vacío. Según cuántos sistemas se marquen, el proyecto cae solo en su zona
(0/1/varios). Se conserva además el atajo **"+ Nuevo proyecto"** dentro de cada
tarjeta de sistema (crea uno propio ya pre-vinculado a ese sistema).

Arriba, dos **filtros** (aún NO construidos, van en el Paso 3): por **Sistema**
(muestra sus proyectos) y por **Proyecto** (permite ver un general que abarca
varios sistemas).

### Vista de Seguimiento — como el Excel (grid reutilizable)
El grid del cronograma vive en un **único componente `GridSeguimiento.vue`**,
reutilizado por la vista de UN proyecto (`DetalleProyecto.vue`) y por el
cronograma unificado de un sistema. Cualquier mejora al grid (barras, arrastre,
etc.) se hace una sola vez y aplica a ambas vistas.

- **Columnas fijas a la izquierda:** Tarea, Asignado (chip con el color del
  responsable), Estado (chip con el color del estado), Inicio, Fin.
- **Título de la tarea:** en **una sola línea**; si no cabe se recorta con "…"
  (`white-space: nowrap` + `text-overflow: ellipsis`) y el texto completo aparece
  en el tooltip (`title`). Nunca parte palabras a la mitad.
- **Jerarquía padre/subtarea:** la tarea **padre** (la que tiene subtareas) se
  muestra en **negrita**; las **subtareas** van **indentadas** a la derecha
  (~24px). Un solo nivel de sangría (el modelo permite solo un nivel).
- **Escala de tiempo a la derecha, como el XLS:** **2 filas** — fila superior =
  **MES**, fila inferior = **número de día**, **solo de lunes a viernes**, sin
  agrupar por semana. Cada tarea dibuja una **barra** del `inicio` al `fin`,
  pintada con el **color de su estado** (se calcula sola; nunca se pintan celdas
  a mano). La barra llena el alto completo de la fila (bloque sólido, no píldora).
- **Marca de "hoy":** la columna del día actual se resalta (color de marca en la
  cabecera y franja suave en las zonas del cuerpo sin barra). La barra NO se parte
  para insertar la marca de hoy (el color del estado manda).

#### Eje de tiempo — VENTANA MÓVIL (regla vigente)
> Reemplaza a la regla anterior (que iba de `proyecto.inicio` a `proyecto.fin`).

- **Por defecto:** ventana móvil de **hoy − 14 días a hoy + 14 días** (solo L-V).
  Rueda con la fecha actual. Es el "seguimiento continuo": lo que hice hace 2
  semanas y lo que viene en 2 semanas.
- **Filtro de rango** (selector arriba del grid) con opciones:
  - **"±2 semanas (hoy)"** — default, ventana fija que recorta.
  - **"Este mes"** — mes actual, ventana fija que recorta.
  - **"Rango del/los proyecto(s)"** — se extiende: para UN proyecto va de su
    `inicio` a su `fin` (y se extiende si una tarea cae fuera); para el cronograma
    unificado de un sistema va del inicio más temprano al fin más tardío de TODOS
    los proyectos incluidos.
- **Recorte, no ocultar:** si una tarea cae parcialmente fuera de la ventana
  visible, su barra se **recorta** al borde del grid; nunca desaparece por estar
  fuera de rango. (Una tarea totalmente fuera de la ventana sí queda sin barra
  visible en esa ventana.)

#### Cronograma unificado de un sistema
Desde la pantalla de un sistema (`DetalleSistema.vue`), botón **"Ver cronograma
del sistema"**: abre el grid con **todas las tareas de los proyectos vinculados a
ese sistema** (vía `proyecto_sistema`, incluidos generales que toquen el sistema),
**agrupadas por proyecto** (una fila-encabezado por proyecto, como hojas del
Excel). Un proyecto individual sigue mostrando solo sus tareas.

#### Arrastre de barras (reprogramar fechas)
Tres gestos sobre la barra (con `pointer` events nativos, sin librerías):
- **Arrastrar el cuerpo/centro:** mueve `inicio` y `fin` juntos (misma duración).
- **Arrastrar el borde derecho:** cambia solo `fin` (extender/acortar).
- **Arrastrar el borde izquierdo:** cambia solo `inicio`.
El desplazamiento en píxeles se traduce a días con **snap** al día L-V más
cercano. Guardas: `fin` nunca antes de `inicio`; tarea sin fechas no arrastrable.
Al soltar se persiste con `PUT /api/tareas/:id` (actualización optimista; si falla,
la barra vuelve a su posición original). **Hoy sin restricción de rol; gate PM en
el Paso 4** (ver marcador en `CeldaBarra.vue`).

#### Otros comportamientos del grid
- Si el proyecto es **general** (visto como proyecto), las tareas se agrupan por
  **sistema**.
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

1. **[HECHO] Catálogos globales:** Estados (con color) y Responsables (color,
   correo, rol). Pantallas simples de administración. Colores de marca aplicados.
2. **[HECHO] Vista de Seguimiento estilo Excel** (el corazón): grid mes/día L-V,
   barras por color de estado, ventana móvil ±2 semanas con filtro de rango,
   marca de hoy. Extras logrados: componente reutilizable `GridSeguimiento.vue`,
   cronograma unificado por sistema, arrastre de barras para reprogramar fechas,
   título en una línea con tooltip, jerarquía padre-negrita / subtarea-indentada.
   *(Pendiente futuro: comentarios de avance por día — aún no implementado.)*
3. **[EN CURSO] Inicio estilo DevOps + creación/administración de proyectos** (los
   3 tipos) + **menú lateral vertical** con título "PROYECTOS AICOM" y colores de
   marca. "Vincular sistema(s)" solo al crear/editar un proyecto, no al navegar.
   - [HECHO] Pantalla de Inicio con las 3 zonas (Sistemas / Generales / Sin sistema).
   - [HECHO] Botón global "+ Crear proyecto" (0..N sistemas) + atajo por sistema.
   - [PENDIENTE] Los 2 filtros (por Sistema / por Proyecto).
   - [PENDIENTE] Menú lateral vertical "PROYECTOS AICOM".
   - [PENDIENTE] Estado de proyecto (columna explícita manual) + filtro
     activos/inactivos/finalizados/no-finalizados.
4. **[PENDIENTE] Login por correo + permisos por rol** (PM vs RESPONSABLE).
   Incluye activar el gate de rol PM en el arrastre de fechas
   (`// TODO Paso 4` en `CeldaBarra.vue`).
5. **[PENDIENTE] Fase 1:** incidencias por sistema desde Jira Cloud (JQL → `incidencia`).
6. **[PENDIENTE] Fase 2:** botón "Generar resumen" de los avances del día por
   proyecto, para enviarlo por correo.

---

## Reglas de trabajo

- Trabaja en **pasos pequeños**; al terminar cada uno, **detente, explica qué
  hiciste y cómo verificarlo**, y espera mi OK.
- No instales dependencias sin decirme para qué sirven.
- No adelantes pasos futuros.
- Ante una decisión de diseño con más de una opción razonable, **pregúntame**.
- **Un cambio, un propósito:** no mezcles un arreglo y una feature nueva en el
  mismo cambio (como un commit limpio).