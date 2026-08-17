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

## Roles y permisos (IMPLEMENTADO — Paso 4)

Dos roles, definidos en el catálogo de responsables (`responsable.rol`):
**PM** y **RESPONSABLE**.

### Login por correo, sin contraseña
- Pantalla de login que pide el **correo**; se valida contra el catálogo
  `responsable`. Si no existe → mensaje "Correo no registrado, contacta al PM" y
  no deja entrar.
- **Sesión recordada** en el navegador (localStorage): al reabrir entra directo;
  las rutas protegidas redirigen a /login si no hay sesión; entrar a /login ya
  logueado redirige a Inicio.
- El menú lateral muestra el usuario logueado y un botón **"Salir"** (limpia
  sesión y vuelve a login).
- Estado de sesión global (composable/store) con el usuario actual y su rol,
  legible desde cualquier componente. Chequeo de rol centralizado (ej. `esPM`).
- (Nombre del componente de login: confirmar nombre real en el repo.)

### Matriz de permisos (aplicada en FRONTEND + BACKEND)
**Solo PM puede:**
- Editar **fechas** de tarea (`inicio`/`fin`), incluido el arrastre de barras.
- **Editar** tarea: `titulo` y `responsable_id`.
- **Eliminar** tarea.
- Crear / editar / eliminar **proyecto**.
- Administrar catálogos **estado** y **responsable**.
- Ver la sección **Administración** del menú lateral.

**RESPONSABLE (y PM) pueden:**
- **Crear** tarea.
- Cambiar el **estado** de una tarea (`estado_id`).
- Registrar **avances**/comentarios (ver "Bitácora de avances").

Nota sobre el PUT de tarea: es una ruta que sirve para varios campos. El backend
permite a RESPONSABLE cambiar `estado_id`, pero rechaza (403) si intenta cambiar
`titulo`, `responsable_id`, `inicio` o `fin` (esos son solo PM).

### Seguridad de backend — control de acceso interno (decisión consciente)
- El frontend envía la identidad del usuario en cada petición mediante una
  **cabecera HTTP** (confirmar nombre real, p. ej. `X-Usuario-Correo`). Un
  **middleware** la resuelve contra `responsable`, obtiene el rol y lo deja en
  `req.usuario`. Sin usuario válido → 401. Operación no permitida para el rol → 403.
- Esto es **control de acceso para un equipo interno de confianza**, NO seguridad
  contra atacantes: al no haber contraseña, la cabecera puede falsificarse. Es una
  decisión consciente, coherente con el login sin contraseña, y suficiente para el
  contexto (herramienta interna, ~19 personas, sin datos sensibles; reemplaza un
  Excel que no tenía ninguna seguridad).
- **Reforzar** (contraseña/token real) SOLO si la app se expone fuera de la red
  interna, crece mucho, o pasa a manejar datos sensibles.

---

## Stack técnico

- **Frontend:** Vue 3 + Vite. **Siempre Composition API con `<script setup>`.**
- **Backend:** Node.js + Express (API REST).
- **Base de datos:** SQLite (`server/db.sqlite`) con `better-sqlite3`.
- **Integración:** Jira Cloud REST API v3 (Fase 1, ver sección). Windows, VS Code, Node v24.
- **Puertos:** backend `http://localhost:3001`, frontend (Vite) `http://localhost:5173`.
- **Secretos:** credenciales de Jira en `.env` (NO en el repo; `.env` está en
  `.gitignore`, hay `.env.example` de plantilla). Node 24 lee `.env` y usa `fetch`
  de forma nativa — sin dependencias extra para esto.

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
  .env                  <- credenciales Jira (NO en repo)
  .env.example          <- plantilla de claves
  package.json          <- levanta client + server (concurrently)
  server/
    index.js
    db.js               <- conexión + tablas
    seed.js
    routes/             <- una ruta por recurso; middleware de identidad/rol; ruta jira
  client/
    src/
      components/
        AppLayout.vue         <- layout con menú lateral "PROYECTOS AICOM" (colapsable) + usuario/Salir
        GridSeguimiento.vue   <- grid de cronograma REUTILIZABLE (ver nota abajo)
        FilaTarea.vue
        CeldaBarra.vue
      views/
        ListaSistemas.vue     <- Inicio: 3 zonas + filtro de estado + "Crear proyecto"
        DetalleProyecto.vue   <- cronograma de UN proyecto (usa GridSeguimiento)
        DetalleSistema.vue    <- lista de proyectos del sistema + botón cronograma
      composables/            <- incluye sesión/usuario actual y chequeo de rol
      fechas.js               <- helpers de rango/ventana de tiempo
      api.js                  <- todas las llamadas envían la cabecera de identidad
```

---

## Modelo de datos

**sistema**: `id`, `nombre`, `orden`

**proyecto**: `id`, `nombre`, `inicio` (ISO), `fin` (ISO), `orden`, `responsable_id`
(FK nullable a responsable), `estado` (`Activo` | `Inactivo` | `Finalizado`)
- `inicio`/`fin` los define el PM y marcan el rango base del cronograma.
- `responsable_id`: responsable del proyecto (opcional); chip de color junto al nombre.
- `estado`: **columna explícita y manual** (no derivada). Un proyecto nuevo nace
  siempre en `Activo` (el POST ignora cualquier estado que le manden). El estado
  se cambia solo desde "Editar proyecto"; el PUT lo valida contra los 3 valores.
  - `Activo` = en gestión, visible en el listado.
  - `Inactivo` = pausado; se oculta del listado por defecto, pero no está terminado.
  - `Finalizado` = terminado; se oculta del listado por defecto.
  - **Nota:** el estado de PROYECTO es un catálogo distinto del estado de TAREA.
    No se unifican: viven en niveles diferentes.
  - *Pendiente futuro (no urgente):* sugerir cerrar el proyecto cuando todas sus
    tareas estén Finalizadas (solo sugerir). No implementado aún.

**proyecto_sistema** (puente N:M, 0..N): `proyecto_id` (FK), `sistema_id` (FK) — PK compuesta
- El **tipo** de proyecto se deriva contando estas filas: 0 = sin sistema,
  1 = propio, >1 = general.

**estado** (catálogo GLOBAL de TAREAS): `id`, `nombre`, `color` (hex), `orden`
- Semilla: Finalizado, En Curso, Pendiente, Pruebas, Stand By.
- **Pendiente** es el estado por defecto de una tarea nueva.
- Aplica solo a tareas (pinta las barras). No confundir con el `estado` de proyecto.

**responsable** (catálogo GLOBAL = usuarios): `id`, `nombre`, `correo` (para
login), `rol` (`PM` | `RESPONSABLE`), `color` (hex distintivo), `activo`

**tarea**: `id`, `proyecto_id` (FK), `sistema_id` (FK, nullable si el proyecto es
sin sistema), `tarea_padre_id` (FK a `tarea`, nullable → subtarea),
`titulo`, `responsable_id` (FK), `estado_id` (FK), `inicio` (ISO, nullable),
`fin` (ISO, nullable), `prioridad` (int, nullable), `jira_key` (nullable),
`orden`
- Regla: si la tarea tiene `sistema_id`, el par (`proyecto_id`, `sistema_id`)
  debe existir en `proyecto_sistema`.
- Una subtarea hereda `proyecto_id` y `sistema_id` del padre; solo un nivel.
- Una tarea sin `inicio`/`fin` no dibuja barra (y no es arrastrable).
- `jira_key`: si la tarea vino importada de Jira, guarda su clave (ej. "AHORA-123").
  Es la **marca de "ya migrada"** que evita reimportar duplicados (ver Fase 1).

**avance** (bitácora de seguimiento por tarea): `id`, `tarea_id` (FK),
`fecha` (ISO, por defecto hoy, editable), `texto`, `autor_id` (FK a responsable),
`creado_en`
- Bitácora tipo "daily" por tarea; deja evidencia del seguimiento (ver sección).

**incidencia** (tabla del diseño original — **NO se usa** en la implementación
actual de Jira; las incidencias importadas se crean como `tarea`, ver Fase 1).

---

## Colores (SEPARAR marca, estado de tarea y estado de proyecto)

### Marca (menús, botones, encabezados)
- Primario (magenta): `#C2185B`  ·  Primario suave: `#FCE4EC`
- Texto principal: `#232629`  ·  Texto secundario/gris: `#6B7280`
- Fondo/superficies: `#FFFFFF` y `#F7F7F9`

### Estado de TAREA (catálogo `estado.color`)
- Finalizado `#4CAF50` (verde) · En Curso `#E8820E` (naranja) · Pendiente `#9AA0A6`
  (gris) · Pruebas `#7E57C2` (morado) · Stand By `#17A2B8` (teal)

### Estado de PROYECTO (chip propio, distinto de los de tarea)
- Activo: azul `#2563EB`, texto blanco.
- Inactivo: ámbar `#D97706`, texto blanco.
- Finalizado: gris claro `#E5E7EB`, texto gris `#6B7280`.

---

## Interfaz (pocas pantallas, menú lateral)

**Menú vertical** (`AppLayout.vue`, título **"PROYECTOS AICOM"**, colores de marca,
**colapsable**) con:
- **Seguimiento de Proyectos** → Inicio (las 3 zonas).
- **Administración** → Estados, Responsables, Crear proyecto. **Solo PM.**
Abajo: usuario logueado + botón **"Salir"**. El ítem activo se resalta.

### Inicio (Seguimiento) — estilo DevOps
Tres zonas en orden: **Sistemas** (con sus propios, `COUNT(sistema)=1`),
**Proyectos generales** (`>1`), **Sin sistema** (`0`). Cada tarjeta muestra su
**chip de estado**. Botón **"+ Crear proyecto"** (solo PM) con selector múltiple
de sistemas (0..N) + atajo "+ Nuevo proyecto" por sistema. **Filtro de estado**
("No finalizados" por defecto). Filtros por Sistema/Proyecto: APLAZADOS con criterio.

### Vista de Seguimiento — grid reutilizable (`GridSeguimiento.vue`)
Usado por la vista de un proyecto y por el cronograma unificado de sistema.
- Columnas fijas: Tarea, Asignado (chip), Estado (chip), Inicio, Fin.
- Título en **una línea** con ellipsis + tooltip; nunca parte palabras.
- Jerarquía: padre en **negrita**, subtareas **indentadas** (~24px, un nivel).
- Cabecera del cronograma: chip de estado del proyecto + rango de fechas.
- Escala mes/día L-V; barra por color de estado, llena el alto de la fila.
- Marca de "hoy" resaltada (no parte la barra).
- **Toggle "Ver todo / Solo mis tareas":** filtra por `responsable_id` = usuario
  logueado; muestra el padre si alguna subtarea es suya; por defecto "Ver todo".
- **Clic en una tarea → abre el drawer de bitácora de avances** (ver sección).

#### Eje de tiempo — VENTANA MÓVIL
- Por defecto: hoy − 14 a hoy + 14 (solo L-V), rueda con la fecha.
- Filtro de rango: "±2 semanas (hoy)" [default], "Este mes", "Rango del/los
  proyecto(s)" (se extiende: un proyecto = su inicio→fin; sistema = min→max de todos).
- Recorte, no ocultar: barra fuera de ventana se recorta al borde; no desaparece.

#### Cronograma unificado de un sistema
Botón "Ver cronograma del sistema" en `DetalleSistema.vue`: todas las tareas de
los proyectos vinculados (incl. generales que toquen el sistema), **agrupadas por
proyecto**.

#### Arrastre de barras (reprogramar fechas) — solo PM
Gestos: cuerpo = mueve inicio+fin (misma duración); borde derecho = solo `fin`;
borde izquierdo = solo `inicio`. Snap a día L-V. `fin` nunca antes de `inicio`.
Persiste con `PUT /api/tareas/:id` (optimista; revierte si falla). Restringido a
PM en frontend y backend (403 si no es PM).

#### Bitácora de avances por tarea (drawer)
Clic en una tarea abre un **panel lateral derecho** con su bitácora tipo "daily":
- Muestra el historial de `avance` ordenado por fecha (más reciente arriba), cada
  uno con texto, fecha y autor (chip de color).
- Campo para **agregar un avance** (texto + fecha por defecto hoy). `autor_id` se
  toma del usuario logueado. Cualquier usuario logueado puede agregar.
- **Editar/borrar un avance:** permitido al **autor** del avance O al **PM**;
  aplicado en frontend (botones visibles solo si corresponde) y backend (403 si no).
- Endpoints: `GET/POST /api/tareas/:id/avances`, `PUT/DELETE /api/avances/:id`.

#### Otros comportamientos del grid
- Proyecto general (visto como proyecto): tareas agrupadas por sistema.
- Al crear tarea: lista de responsables, estado por defecto Pendiente, el rango se
  pinta con el color del estado.
- Edición ágil, sin modales pesados donde se pueda.

### Calidad visual
Limpio y denso como hoja de cálculo; colorido por estados; rápido de leer y editar.

---

## Fase 1 — Integración con Jira Cloud (IMPLEMENTADO)

**Objetivo real (aclarado en construcción):** NO es un espejo de solo lectura.
Se **importan** issues de Jira y se **convierten en tareas** del tablero, que a
partir de ahí viven con vida propia (Jira ya no las actualiza). Es la Opción
"copiar una vez y gestionar aquí".

**Flujo:** dentro de un sistema (ej. AHORA) hay un proyecto tipo "INCIDENTES" con
un **botón JIRA**. Pide el **correo del assignee** (la persona cuyas tareas traer)
y el **tipo de espacio**: **Asistencias** o **Tareas** (dos proyectos distintos de
Jira, con project keys propios). Trae los issues **pendientes** (no cerrados) de
esa persona. Se muestran para que el usuario **seleccione cuáles convertir** en
tarea del proyecto; al confirmar, se crean como `tarea` con su `jira_key`.

**Anti-duplicados:** solo trae/permite subir las que **aún no se han migrado**.
Las ya importadas se muestran marcadas pero **no se pueden volver a subir** (se
detecta por `jira_key` ya existente en `tarea`). Probado con Asistencias y Tareas.

**Técnico:**
- Autenticación Jira: email del dueño del token + API token (Basic auth), todo en
  `.env`. El correo de autenticación es distinto del correo del assignee que pide
  el botón.
- Endpoint de Jira usa `{JIRA_URL}/rest/api/3/search/jql` (la instancia YA migró
  al endpoint nuevo; NO usar el clásico). Formato nuevo: paginación por
  `nextPageToken`, especificar `fields`.
- El endpoint de Jira está **protegido con el middleware de identidad** (exige
  sesión; no es puerta lateral).
- La tabla `incidencia` del diseño original NO se usa; las incidencias son tareas.

---

## Orden de construcción

1. **[HECHO] Catálogos globales:** Estados y Responsables.
2. **[HECHO] Vista de Seguimiento estilo Excel:** grid mes/día L-V, ventana móvil,
   marca de hoy, grid reutilizable, cronograma unificado por sistema, arrastre de
   barras, título una línea, jerarquía padre/subtarea.
3. **[HECHO] Inicio DevOps + creación/administración de proyectos + menú lateral:**
   3 zonas, "+ Crear proyecto" (0..N sistemas), menú "PROYECTOS AICOM" colapsable,
   estado de proyecto (guardado + filtro + chip). Filtros Sistema/Proyecto aplazados.
4. **[HECHO] Login por correo + permisos por rol:** login sin contraseña con sesión
   recordada; permisos en frontend + backend; gates activados (arrastre solo-PM,
   Administración solo-PM, editar/eliminar tarea solo-PM).
5. **[HECHO] Fase 1 — Jira:** importar issues (Asistencias/Tareas) → crear tareas
   con `jira_key` → anti-duplicados con selección. Ver sección "Fase 1".
6. **[HECHO] Bitácora de avances por tarea** (drawer). Ver sección en el grid.
7. **[PENDIENTE] Fase 2:** botón "Generar resumen" de los avances del día por
   proyecto, para enviarlo por correo.

### Pendientes sueltos / decisiones
- **[HECHO] "Ver todo / Ver solo mis tareas"** (toggle en el cronograma).
- **[RESUELTO] Crear otra tarea seguida precargando datos** (ya funciona).
- **[DESCARTADA conscientemente] Participantes por proyecto (Idea B):** el toggle
  "ver mis tareas" cubrió la necesidad (era enfoque, no confidencialidad). NO
  reintroducir salvo requisito real de confidencialidad.
- **[FUTURO] Comentario de avance por DÍA en el grid:** clic en un día concreto de
  una barra para ver/agregar el avance de esa fecha (distinto del drawer general de
  bitácora, que ya existe). Evaluar si hace falta.

---

## Reglas de trabajo

- Trabaja en **pasos pequeños**; al terminar cada uno, **detente, explica qué
  hiciste y cómo verificarlo**, y espera mi OK.
- No instales dependencias sin decirme para qué sirven.
- No adelantes pasos futuros.
- Ante una decisión de diseño con más de una opción razonable, **pregúntame**.
- **Un cambio, un propósito:** no mezcles un arreglo y una feature nueva.
- **"Verificado por lógica" ≠ "se ve bien":** lo visual/flujos se confirman en el
  navegador, no solo con pruebas de cálculo.