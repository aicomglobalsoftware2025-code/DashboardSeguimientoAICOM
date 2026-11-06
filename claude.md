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

### Dos módulos separados: Proyecto por Producto / Proyecto por Cliente
- **Por Producto:** todo lo anterior (sistemas → proyectos → tareas). Un proyecto es
  "por producto" si `proyecto.cliente_id IS NULL`.
- **Por Cliente:** **clientes** con sus proyectos (cobrables, con fechas) + un
  proyecto contenedor **"Asistencias – {cliente}"** para las asistencias sueltas de
  Jira. Las tareas referencian el **producto** (= sistema). Mismo grid/cronograma.
- Los módulos están **separados a propósito** (no entorpecer lo existente); se
  unirán en una fase futura. Ver sección "Módulo por Cliente".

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

## Roles y permisos (IMPLEMENTADO)

Dos roles, definidos en el catálogo de responsables (`responsable.rol`):
**PM** y **RESPONSABLE**.

### Login por correo, sin contraseña
- Pantalla de login (`Login.vue`) que pide el **correo**; se valida contra el
  catálogo `responsable`. Si no existe → mensaje "Correo no registrado, contacta
  al PM" y no deja entrar.
- **Sesión recordada** en el navegador (localStorage): al reabrir entra directo;
  rutas protegidas redirigen a /login si no hay sesión; entrar a /login ya
  logueado redirige a Inicio.
- El menú lateral muestra el usuario logueado y botón **"Salir"**.
- Estado de sesión global (composable/store) con usuario actual y rol; chequeo de
  rol centralizado (ej. `esPM`).
- **Tipo de proyecto (modo):** tras validar el correo, el **PM** elige
  "Proyecto por Producto" o "Proyecto por Cliente" (`usuario.modo` en la sesión;
  puede cambiarlo luego con "⇄ Cambiar a…" en el menú). **Los no-PM entran SIEMPRE
  en modo Cliente** (por ahora). Chequeo centralizado: `usePermisos().esModoCliente`.
  Una sesión PM antigua sin modo guardado cae en Producto.

### Matriz de permisos (aplicada en FRONTEND + BACKEND)
**Solo PM puede:**
- Editar **fechas** de tarea (`inicio`/`fin`), incluido el arrastre de barras.
- **Editar** tarea de proyecto: `titulo` y `responsable_id`.
- **Eliminar** tarea de proyecto.
- Cambiar el **sistema/producto** de una tarea (`sistema_id`).
- Crear / editar / eliminar **proyecto**.
- Administrar catálogos **estado**, **responsable** y **cliente**.
- Ver la sección **Administración** del menú lateral y la vista **Equipo**.
- Usar **Asistencias Jira** / "Sincronizar con Jira" en proyectos de cliente.

**RESPONSABLE (y PM) pueden:**
- **Crear** tarea.
- Cambiar el **estado** de una tarea (`estado_id`).
- Registrar **avances**/comentarios.
- **Excepción tareas libres:** el dueño (responsable) de una tarea libre puede
  editar su propio título y borrarla sin ser PM.

Nota sobre el PUT de tarea: ruta multiuso. El backend permite a RESPONSABLE
cambiar `estado_id`, pero rechaza (403) si intenta cambiar `titulo`,
`responsable_id`, `inicio`, `fin` o `sistema_id` (solo PM) — salvo la excepción de
tarea libre.

### "Solo lo asignado" (no-PM, módulo por Cliente — aplicado en BACKEND)
- Un no-PM ve un proyecto de cliente solo si es su **responsable** o tiene **alguna
  tarea/subtarea asignada**; un cliente aparece si tiene ≥1 proyecto visible.
- `GET /api/proyectos/:id` exige identidad: un no-PM recibe **403** en proyectos
  donde no participa (y en cualquier proyecto por Producto).
- Contadores/barra de Inicio y el resumen de avances cuentan **solo sus tareas**.
- En el cronograma arranca en "Solo mis tareas" (puede pasar a "Ver todo").
- Las asistencias importadas entran **sin asignar**: hasta que el PM las asigne,
  ningún responsable las ve.

### Separación de datos por modo
`api.js` envía la cabecera **`X-Modo`** (`PRODUCTO`|`CLIENTE`); `server/modo.js`
(`modoDe`, `condicionModo`) la interpreta — **un no-PM siempre es CLIENTE** aunque la
cabecera diga otra cosa — y filtra por `proyecto.cliente_id IS [NOT] NULL`.
- Filtran por modo: Por vencer, Mi día, mi daily, Dailies, resumen de avances.
  Tareas libres salen en ambos modos. Cronograma de sistema: siempre solo Producto.
- **NO** filtran (a propósito): Trabajando ahora y Equipo (el máximo de 2 es por
  persona, no por modo), `jira-importadas` (anti-duplicados global), mis-libres.

### Seguridad de backend — control de acceso interno (decisión consciente)
- El frontend envía la identidad del usuario en cada petición mediante una
  **cabecera HTTP**. Un **middleware** la resuelve contra `responsable`, obtiene
  el rol y lo deja en `req.usuario`. Sin usuario válido → 401. Operación no
  permitida para el rol → 403.
- Es **control de acceso para equipo interno de confianza**, NO seguridad contra
  atacantes: sin contraseña, la cabecera puede falsificarse. Decisión consciente,
  suficiente para el contexto (interna, ~19 personas, sin datos sensibles).
- **Reforzar** (contraseña/token real) SOLO si la app se expone fuera de la red
  interna, crece mucho, o maneja datos sensibles.

---

## Stack técnico

- **Frontend:** Vue 3 + Vite. **Siempre Composition API con `<script setup>`.**
- **Backend:** Node.js + Express (API REST).
- **Base de datos:** SQLite (`server/data/db.sqlite`) con `better-sqlite3`.
  Respaldos manuales previos a migraciones en `server/data/db.respaldo-*.sqlite`.
- **Integración:** Jira Cloud REST API v3 (ver Fase 1). Windows, VS Code, Node v24.
- **Puertos:** backend `http://localhost:3001`, frontend (Vite) `http://localhost:5173`.
- **Secretos:** credenciales de Jira en `.env` (NO en el repo; en `.gitignore`;
  hay `.env.example`). Node 24 lee `.env` y usa `fetch` nativo — sin dependencias extra.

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
  .env / .env.example
  package.json
  server/
    index.js
    db.js               <- conexión + tablas + migraciones
    seed.js
    modo.js             <- modo Producto/Cliente por petición (cabecera X-Modo)
    asistencias.js      <- regla única "¿es asistencia?" (jira_key con prefijo PA-)
    mapeoAplicacionJira.js <- "Tipo de Asistencia" de Jira -> sistema del catálogo
    middleware/identidad.js <- identidad (cabecera X-Usuario-Correo) + soloPM
    routes/             <- tareas.js, avances.js, proyectos.js, sistemas.js,
                           responsables.js, estados.js, jira.js, clientes.js
    data/db.sqlite      <- base de datos (no versionada)
  client/
    src/
      router.js         <- guard de sesión + meta soloProducto / soloPM
      api.js            <- todas las llamadas envían cabeceras X-Usuario-Correo y X-Modo
      fechas.js         <- helpers de rango/ventana de tiempo
      mapeoEstadoJira.js
      dailyEquipo.js    <- agrupamiento del daily (compartido mi daily / Dailies)
      composables/      <- useSesion (usuario + modo), usePermisos (esPM, esModoCliente),
                           useMiDia, useTrabajandoAhora
      components/
        AppLayout.vue         <- menú lateral "PROYECTOS AICOM" (colapsable) + usuario/Salir
                                 + "⇄ Cambiar a…" (PM). Monta global: BannerTrabajandoAhora,
                                 BannerMiDia, ModalTrabajandoAhora
        GridSeguimiento.vue   <- grid de cronograma REUTILIZABLE
        FilaTarea.vue
        CeldaBarra.vue
        DrawerBitacora.vue
        ChipEstadoProyecto.vue
        FormularioProyecto.vue    <- nuevo proyecto (prop opcional `cliente`)
        BannerMiDia.vue
        BannerTrabajandoAhora.vue
        ModalMiDaily.vue
        ModalTrabajandoAhora.vue
        ModalGenerarResumen.vue
        ModalSincronizarJira.vue  <- sincronizar por responsable (módulo Producto)
        SincronizarAsistencias.vue <- sincronizar por Organización (módulo Cliente)
        ModalDialogo.vue
      views/
        Inicio.vue            <- elige ListaSistemas o ListaClientes según el modo
        ListaSistemas.vue     <- Inicio Producto: 3 zonas + filtro de estado + "Crear proyecto"
        ListaClientes.vue     <- Inicio Cliente: tarjeta por cliente (avance, pendientes, proyectos)
        ClienteCronograma.vue <- cronograma unificado del cliente (proyecto → aplicación + filtro)
        DetalleProyecto.vue   <- cronograma de UN proyecto (usa GridSeguimiento)
        DetalleSistema.vue    <- lista de proyectos del sistema + botón cronograma
        SistemaCronograma.vue <- cronograma unificado del sistema
        PorVencer.vue         <- lista de tareas por vencer (semáforo)
        MiDia.vue             <- vista personal: avances rápidos + tareas libres + daily
        TableroDailies.vue    <- daily de todos los recursos (módulo Producto)
        Equipo.vue            <- tablero por recurso (solo PM)
        AsistenciasJira.vue   <- importar asistencias PA por cliente (solo PM, modo Cliente)
        AdminEstados.vue / AdminResponsables.vue / AdminClientes.vue / Login.vue
```

---

## Modelo de datos

**sistema**: `id`, `nombre`, `orden`

**proyecto**: `id`, `nombre`, `inicio` (ISO), `fin` (ISO), `orden`, `responsable_id`
(FK nullable), `estado` (`Activo` | `Inactivo` | `Finalizado`)
- CHECK real: `estado IN ('Activo','Inactivo','Finalizado')`.
- `estado`: columna explícita y manual. Nace en `Activo` (POST ignora estado
  entrante). Se cambia solo desde "Editar proyecto". Activo=visible;
  Inactivo=pausado (oculto por defecto, retomable); Finalizado=oculto por defecto.
- El estado de PROYECTO es distinto del estado de TAREA (no se unifican).
- *Pendiente futuro (no urgente):* sugerir cerrar proyecto cuando todas sus tareas
  estén Finalizadas. No implementado.
- `cliente_id` (FK nullable → `cliente`): NULL = proyecto **por Producto**; con valor
  = proyecto **de ese cliente** (no aparece en Inicio/Sistemas por Producto).
- `es_asistencias` (INTEGER DEFAULT 0): marca el **contenedor "Asistencias –
  {cliente}"** (uno por cliente, creado junto con el cliente en la misma
  transacción). No se renombra (lo gobierna el nombre del cliente) ni se borra
  suelto (solo junto con su cliente).

**cliente** (catálogo, módulo por Cliente): `id`, `nombre` (UNIQUE),
`organizacion_jira` (nullable — nombre de la Organización en Jira Service
Management, para traer sus asistencias), `activo`, `orden`
- Borrar cliente = borra sus proyectos y luego el cliente (transacción); falla si
  algún proyecto tiene tareas (marcarlo inactivo en su lugar).

**proyecto_sistema** (puente N:M, 0..N): `proyecto_id`, `sistema_id` — PK compuesta.
- El tipo de proyecto se deriva contando filas: 0=sin sistema, 1=propio, >1=general.
- En proyectos de cliente, los sistemas vinculados se llaman **"Productos"** en la UI
  (mismo dato). Se eligen al crear y en "Editar proyecto".
- Desvincular un sistema se rechaza (en código) si hay tareas del proyecto con él.

**estado** (catálogo GLOBAL de TAREAS): `id`, `nombre`, `color` (hex), `orden`
- Semilla: Finalizado, En Curso, Pendiente, Pruebas, Stand By.
- **Pendiente** es el default de una tarea nueva. Aplica solo a tareas (pinta barras).

**responsable** (catálogo GLOBAL = usuarios): `id`, `nombre`, `correo`, `rol`
(`PM` | `RESPONSABLE`), `color`, `activo`
- CHECK real: `rol IN ('PM','RESPONSABLE')`.

**tarea**: `id`, `proyecto_id` (FK, NULLABLE), `sistema_id` (FK, NULLABLE),
`tarea_padre_id` (FK, nullable → subtarea), `titulo`, `responsable_id` (FK),
`estado_id` (FK), `inicio` (ISO, nullable), `fin` (ISO, nullable),
`prioridad` (int, nullable — **oculto en la UI por ahora**, `MOSTRAR_PRIORIDAD` en
`GridSeguimiento.vue`; el dato se conserva), `jira_key` (nullable), `orden`,
`trabajando_ahora` (INTEGER DEFAULT 0),
`estado_cambiado_en` (TEXT DEFAULT datetime('now')),
`es_libre` (INTEGER DEFAULT 0),
`fecha_matricula` (TEXT),
`creado_en` (TEXT DEFAULT datetime('now'))
- **CHECK real:** `es_libre = 1 OR proyecto_id IS NOT NULL` (una tarea con proyecto
  nulo solo es válida si es libre).
- **Índice único parcial** `idx_tarea_jira_key` sobre `jira_key WHERE jira_key IS
  NOT NULL` (anti-duplicados Jira).
- FK simple `sistema_id` → `sistema`. (Hubo una FK compuesta `(proyecto_id,
  sistema_id)` → `proyecto_sistema`; se **quitó** reconstruyendo la tabla porque la
  regla pasó a ser condicional — ver abajo.)
- **Regla del sistema de una tarea** (en código, `errorSistemaDeTarea()` en
  `tareas.js`, usada al crear y al editar):
  - `sistema_id` NULL ("sin sistema") → siempre válido.
  - El proyecto **tiene** sistemas vinculados → solo uno de ellos.
  - El proyecto **no tiene ninguno** → cualquier sistema del catálogo.
- **Cambiar el sistema** de una tarea (PUT `sistema_id`, solo PM): sus subtareas se
  mueven con ella en la misma transacción. Una subtarea no puede cambiarlo (hereda
  del padre); una tarea libre no tiene sistema.
- `estado_cambiado_en`: se actualiza SOLO cuando cambia `estado_id` (vía
  `valorEstadoCambiadoEn()`, centralizado en `tareas.js`; lo tocan 3 flujos: PUT
  normal, soltar-trabajando, e importación Jira). NO cambia con otras ediciones.
- `creado_en`: fecha real de creación, fija desde que nace la tarea (no se toca
  nunca después). Distinta de `estado_cambiado_en`. Base del criterio "al menos 1
  día de creación" del banner de Mi día (ver esa sección). Tareas de antes de esta
  columna quedaron con una fecha sentinela pasada (backfill de migración).
- Subtarea hereda proyecto/sistema del padre; solo un nivel.
- Tarea sin `inicio`/`fin` no dibuja barra ni es arrastrable.
- `jira_key`: marca de "ya migrada" (evita reimportar duplicados).
- **Asistencia vs tarea de proyecto** (derivado, sin columna): es **asistencia** si
  `jira_key` empieza por `{JIRA_PROJECT_KEY_ASISTENCIA}-` (ej. `PA-`); todo lo demás
  (manual o de TA) es tarea de proyecto. Regla única en `server/asistencias.js`.

**avance** (bitácora por tarea): `id`, `tarea_id` (FK), `fecha` (ISO, default hoy),
`texto`, `tipo` (TEXT DEFAULT 'Avance'), `autor_id` (FK), `creado_en`
- `tipo`: lista fija en código (`TIPOS_AVANCE_VALIDOS`): **Avance, Bloqueo, Riesgo,
  Nota**. Sin CHECK en BD (columna agregada por ALTER TABLE); se valida en las rutas.

**incidencia** (tabla del diseño original — **NO se usa**; las incidencias de Jira
se crean como `tarea`).

### Reglas de negocio solo-en-código (no en BD)
- Máximo **2** tareas con `trabajando_ahora=1` por usuario.
- `RESULTADOS_SOLTAR_VALIDOS`: terminada / pausar / sigue.
- `ESTADOS_PAUSA_VALIDOS`: Pendiente / Stand By.
- Editar/borrar avance: permitido al **autor** o al **PM**.
- Editar título/borrar tarea libre: permitido a su **dueño** aunque no sea PM.
- Sistema de una tarea según los sistemas vinculados al proyecto
  (`errorSistemaDeTarea`, ver tabla `tarea`).
- No desvincular un sistema de un proyecto si tiene tareas con él.

---

## Colores

### Marca
Primario magenta `#C2185B` · suave `#FCE4EC` · texto `#232629` · gris `#6B7280` ·
fondos `#FFFFFF`/`#F7F7F9`.

### Estado de TAREA (catálogo `estado.color`)
Finalizado `#4CAF50` · En Curso `#E8820E` · Pendiente `#9AA0A6` · Pruebas `#7E57C2`
· Stand By `#17A2B8`.

### Estado de PROYECTO (chip propio, distinto de los de tarea)
Activo azul `#2563EB` · Inactivo ámbar `#D97706` · Finalizado gris `#E5E7EB`/`#6B7280`.

### Tipo de AVANCE (chip)
Avance azul suave · Bloqueo rojo `#DC2626` · Riesgo ámbar `#D97706` · Nota gris.

---

## Interfaz

**Menú lateral** (`AppLayout.vue`, "PROYECTOS AICOM", colapsable), según el modo:
- **Modo Producto — "Seguimiento de Proyectos":** Inicio, Por vencer, Mi día,
  Dailies, Equipo (solo PM), "⇄ Cambiar a Por Cliente" (solo PM).
- **Modo Cliente — "Proyectos por Cliente":** Inicio, Por vencer, Mi día,
  Asistencias Jira (solo PM), "⇄ Cambiar a Por Producto" (solo PM).
- **Administración (solo PM, ambos modos):** Estados, Responsables, Clientes,
  botón "Crear proyecto" (solo modo Producto).
- Router: rutas `meta.soloProducto` (sistemas, cronograma de sistema, Equipo,
  Dailies) redirigen a Inicio en modo Cliente; `meta.soloPM` (Asistencias Jira)
  redirige si no es PM.
Abajo: usuario logueado + "Salir".

### Inicio (`ListaSistemas.vue`)
Tres zonas: Sistemas (propios, COUNT=1), Proyectos generales (>1), Sin sistema (0).
Cada tarjeta con chip de estado. Botón "+ Crear proyecto" (solo PM, 0..N sistemas)
+ atajo "+ Nuevo proyecto" por sistema. Filtro de estado ("No finalizados" default).
Filtros por Sistema/Proyecto: aplazados con criterio.

### Vista de Seguimiento — grid reutilizable (`GridSeguimiento.vue`)
Usado por vista de proyecto y cronograma de sistema.
- Columnas fijas: Tarea, Asignado (chip), Estado (chip), Inicio, Fin.
- Título en una línea con ellipsis + tooltip; nunca parte palabras.
- Jerarquía: padre en negrita, subtareas indentadas (~24px, un nivel).
- Cabecera: chip de estado del proyecto + rango de fechas.
- Escala mes/día L-V; barra por color de estado, llena el alto de la fila.
- Marca de "hoy" resaltada (no parte la barra).
- **Toggle "Ver todo / Solo mis tareas"** (filtra por responsable; muestra padre
  si alguna subtarea es suya; default "Ver todo", salvo prop `soloMiasAlInicio`
  — activa para no-PM en proyectos de cliente).
- **Grupos:** por sistema vinculado. Proyecto **sin** sistemas vinculados → por el
  sistema de cada tarea + grupo "Sin sistema" (siempre presente). En proyectos de
  cliente con asistencias: sección **"📥 Asistencias Jira"** primero, con **un grupo
  por aplicación** (orden del catálogo) y **"Otros"** (sin aplicación) al final, sin
  "+ agregar" (solo entran desde Jira); luego sección "🛠 Tareas del proyecto" con
  los grupos por producto y "Sin producto". Sin asistencias, sin secciones (como
  siempre). Un grupo puede llevar `sinAgregar: true`.
- **Modal Nueva/Editar tarea:** selector **Sistema** (o "Producto" en clientes) con
  los sistemas vinculados, o TODO el catálogo si el proyecto no tiene ninguno, más
  "— Sin sistema —". Preseleccionado con el grupo. Subtarea: muestra el heredado
  (solo lectura). Props opcionales `sistemas` / `etiquetaSistema`: sin ellas
  (cronograma de sistema) no hay selector.
- **Clic en tarea** → abre drawer de bitácora. (El clic se distingue del arrastre
  por un **umbral de ~6px**: menos = clic/abrir bitácora, más = arrastre.)
- Las **tareas libres NO aparecen** aquí (filtro `es_libre = 0`).

#### Eje de tiempo — ventana móvil
Default hoy −14 a +14 (L-V), rueda con la fecha. Filtro de rango: "±2 semanas"
[default], "Este mes", "Rango del/los proyecto(s)". Barra fuera de ventana se
recorta, no se oculta.

#### Cronograma unificado de sistema (`SistemaCronograma.vue`)
Botón "Ver cronograma del sistema": todas las tareas de proyectos vinculados
(incl. generales que toquen el sistema), agrupadas por proyecto.

#### Arrastre de barras (reprogramar fechas) — solo PM
Cuerpo = mueve inicio+fin; borde derecho = solo fin; borde izquierdo = solo inicio.
Snap a día L-V; fin nunca antes de inicio. Persiste con PUT (optimista, revierte si
falla). Restringido a PM (frontend + backend).

#### Bitácora de avances por tarea (drawer)
Historial de `avance` ordenado por fecha desc, cada uno con texto, fecha, autor y
**tipo** (chip: Avance/Bloqueo/Riesgo/Nota). Agregar avance (texto + fecha default
hoy + tipo, default "Avance"). Autor = usuario logueado. Editar/borrar: autor o PM.
Endpoints: `GET/POST /api/tareas/:id/avances`, `PUT/DELETE /api/avances/:id`.

### Por vencer (`PorVencer.vue`)
Lista de tareas con `fin`, EXCLUYE Finalizadas (Stand By sí se muestra); tareas sin
`fin` no entran. Semáforo: vencida (`fin` < hoy) rojo; por vencer (`fin` en hoy..hoy+7)
ámbar; a tiempo blanco. Orden: más urgentes arriba. Toggle "Mis tareas / Todas".
Excluye tareas libres. Endpoint `GET /api/tareas/por-vencer`.

### Trabajando ahora
Marca en tareas propias + En Curso, máximo 2 por usuario. Al soltar/cambiar,
`ModalTrabajandoAhora` pregunta: Terminada (→Finalizado) / Pausar (→Pendiente o
Stand By) / Sigue En Curso (solo desmarca). Al intentar una 3ª, obliga a soltar una.
`BannerTrabajandoAhora` avisa mientras no haya ninguna marcada.
Endpoints: `GET /api/tareas/trabajando-ahora`, `POST /api/tareas/:id/marcar-trabajando`,
`POST /api/tareas/:id/soltar-trabajando`.

### Equipo (`Equipo.vue`, solo PM)
Tablero por recurso: una tarjeta por responsable activo con sus tareas marcadas
"trabajando ahora" (título + proyecto); los sin marcar salen con aviso.
Endpoint `GET /api/responsables/equipo`.

### Mi día (`MiDia.vue`) — vista personal del recurso
- **Registro rápido de avances:** tus tareas En Curso, cada una con su último
  avance de referencia + campo para escribir el avance de hoy (tipo default
  "Avance"). Endpoint `GET /api/tareas/mi-dia`. Guarda vía POST avance existente.
- **Sección "Mis tareas libres":** tareas sueltas del día (`es_libre=1`, sin
  proyecto ni fechas de cronograma, con `fecha_matricula`). Checklist ágil: agregar
  (solo título), cambiar estado con chip, editar título, borrar. El dueño las
  gestiona sin ser PM. Endpoint `GET /api/tareas/mis-libres` (crear/editar/borrar
  reusan POST/PUT/DELETE de tareas con `es_libre`).
- **Botón "Generar mi daily"** (`ModalMiDaily`): reporte Scrum del usuario, formato
  Slack (texto con marcado). Dos bloques siempre presentes, `═══ PROYECTOS ═══`
  (tareas con `es_libre=0`) y `═══ TAREAS ═══` (libres, `es_libre=1`), cada uno con
  las mismas 4 secciones por ESTADO (todas presentes aunque vacías):
  - **Iniciades** → En Curso (estado actual).
  - **Finalitzades** → Finalizado cuyo `estado_cambiado_en` sea **desde el último
    día laborable** (lunes agarra el viernes; otros días, desde ayer).
  - **Previsió** → Pendiente (estado actual).
  - **En espera** → Stand By + Pruebas (Pruebas va aquí porque la trabaja otra área,
    QA, no el responsable).
  Botón "Copiar". Endpoint `GET /api/tareas/mi-daily?desde=` (incluye `es_libre`
  en la respuesta para poder separar los dos bloques en el frontend).
- **Banner "⚠ Tienes N tareas en curso para reportar hoy"** (`BannerMiDia.vue`,
  montado global en `AppLayout.vue`): cuenta tareas En Curso sin avance con fecha
  de hoy, **excluyendo las creadas hoy mismo** (`tarea.creado_en`) — una tarea
  recién creada no puede tener nada que reportar todavía. Este filtro por
  antigüedad es solo del banner; la lista completa de "Mi día" y el daily no lo
  aplican.

### Resumen de avances (`ModalGenerarResumen`)
Botón "Generar resumen" en Inicio. Selectores: rango (Hoy/Semana/Mes/Personalizado)
y alcance (proyecto/sistema/todos; en modo Cliente: todos los clientes / un cliente
/ un proyecto). Texto agrupado por proyecto→tarea→avances, con
**sección destacada de Bloqueos y Riesgos arriba**, cada avance con su tipo; las
tareas de Jira llevan su clave delante (ej. "PA-20556 …"). Botón "Copiar".
- `abrir({ clienteId })` → preseleccionado en ese cliente (botón "📋 Resumen" de la
  tarjeta del cliente).
- `abrir({ proyectoId, desde })` → alcance **fijo** en ese proyecto (sin selector),
  rango personalizado desde `desde` hasta hoy: botón **"📋 Avances del proyecto"**
  en `DetalleProyecto` (desde el inicio del proyecto, o inicio de mes si no tiene).
- Un no-PM resume solo sus propias tareas.
Endpoint
`GET /api/avances/resumen?desde=&hasta=&alcance=todos|proyecto|sistema|cliente&proyectoId=&sistemaId=&clienteId=`.

### Dailies (`TableroDailies.vue`, módulo Producto)
Daily de todos los recursos a la vez (misma lógica de 4 secciones que "Generar mi
daily", compartida en `dailyEquipo.js`). Endpoint `GET /api/tareas/daily-equipo?desde=`.

---

## Módulo por Cliente (IMPLEMENTADO)

### Administración › Clientes (`AdminClientes.vue`, solo PM)
Alta/edición/baja de clientes con su **Organización de Jira**. Crear cliente crea su
contenedor "Asistencias – {cliente}". Endpoints `GET/POST/PUT/DELETE /api/clientes`.

### Inicio por Cliente (`ListaClientes.vue`)
Una tarjeta por cliente activo:
- **Barra de avance** apilada por estado de tarea + % finalizado + leyenda.
- **Pendientes** (todo lo NO Finalizado) separados: "📥 Asistencias pendientes" vs
  "🛠 Tareas pendientes" (ver regla asistencia vs tarea).
- "📥 Asistencias" primero (siempre visible) + proyectos del cliente (con chip de
  estado y filtro de estado de proyecto, "No finalizados" default).
- "+ Nuevo proyecto" (solo PM; `FormularioProyecto` con `cliente`, sistemas
  presentados como "Productos") y "📋 Resumen".
Endpoint `GET /api/clientes/tablero` (clientes + proyectos + `porEstado` +
`asistenciasPendientes`/`tareasPendientes`; filtrado "solo lo asignado" para no-PM).

### Cronograma unificado del cliente (`ClienteCronograma.vue`)
Clic en el **nombre del cliente** (tarjeta de Inicio) → ruta
`/clientes/:id/cronograma`. Todas las tareas de todos sus proyectos en un solo
cronograma, en **dos niveles**:
- **Sección** (fila rosa) = "📥 Asistencias" (primero) y cada proyecto del cliente.
- **Grupo** = aplicación dentro de la sección (orden del catálogo; "Otros" = sin
  aplicación, al final). Subtareas siempre con su padre.
- **Filtro "Aplicación"** (Todas / las usadas por el cliente / Otros):
  oculta grupos y secciones vacíos.
- Se ve y se actualiza (estado, responsable, fechas, bitácora); **sin "+ agregar"**:
  las tareas se crean dentro de cada proyecto.
- No-PM: solo proyectos donde participa (403 si ninguno); arranca en "Solo mis tareas".
- `GridSeguimiento`: el 2º nivel es la prop opcional `grupo.seccion` (pinta una
  fila de sección cuando cambia); sin ella el grid se ve como siempre.
Endpoint `GET /api/clientes/:id/tareas` (`proyectosVisiblesPara()` compartida con
`/tablero`).

### Proyecto de cliente (`DetalleProyecto.vue`)
Mismo cronograma. Cabecera "Cliente: X". "Editar" permite elegir **Productos**
(el contenedor no se renombra). "⇄ Sincronizar con Jira" (solo PM) usa
`SincronizarAsistencias` por la Organización del cliente e importa **a ese
proyecto** (no el modal por responsable).

### Asistencias Jira (`AsistenciasJira.vue` + `SincronizarAsistencias.vue`, solo PM)
- Eliges un cliente (con `organizacion_jira`) y se traen **todas** sus asistencias
  abiertas del espacio PA, **sin filtrar por responsable ni producto**.
- Cuatro secciones con check, **una sola confirmación**. Búsqueda automática al
  abrir + "↻ Volver a buscar":
  - **🆕 Nuevas** (premarcadas): se crean en el contenedor del cliente (o en el
    proyecto desde el que se sincroniza), **sin asignar**, `inicio = fin = creado`
    (Jira), con la **aplicación detectada** (chip 🏷) o sin aplicación.
  - **🔄 Cambios de estado** (premarcadas): igual que Sincronizar por responsable.
  - **🏷 Aplicación detectada — para clasificar** (premarcadas): ya importadas **sin
    aplicación** a las que Jira les da una válida → `PUT sistema_id`. **Nunca pisa**
    una aplicación puesta a mano.
  - **🗑 Ya no existen en Jira — para eliminar:** claves seguidas que Jira ya no
    devuelve y que responden **404** (borradas). Al confirmar, DELETE de la tarea
    local — **arrastra avances y subtareas** (`ON DELETE CASCADE`), por eso solo
    van premarcadas las que no tienen avances; las demás muestran "⚠ se borrarán N
    avance(s)". Si el issue existe (cambió de organización/espacio) no se ofrece.
- **Aplicación desde Jira** (`server/mapeoAplicacionJira.js`, campo "Tipo de
  Asistencia"): coincidencia por **nombre normalizado** contra el catálogo
  (RutasWin→RUTASWIN, GesMobile→GESMOBILE, Ahora→AHORA, Gconnector→GCONNECTOR; un
  sistema nuevo con el mismo nombre se detecta solo) + `EQUIVALENCIAS` declaradas
  (Portal Matutano→PORTAL). Lo demás (Kais, "Solicitud enviada por correo…",
  "2.Certificación Release (Tester)"…) = sin aplicación ("Otros"). El backend
  detecta contra todo el catálogo; el frontend (`aplicacionValida()`) la descarta
  si el proyecto tiene productos vinculados y no está entre ellos (no es error).
- **Solo pendientes:** las asistencias ya cerradas no se importan ni se
  reclasifican (decisión del PM); las que se cierran se actualizan por Cambios de
  estado.
- Asistencias de Jira **sin Organización** (típicas de las que entran por correo)
  no aparecen en ningún cliente (decisión consciente).
- Endpoint `GET /api/jira/asistencias-cliente?clienteId=&clavesSeguidas=` (soloPM):
  JQL `project = PA AND Organizations = "{org}" AND (statusCategory != Done OR key
  in (claves seguidas del cliente))`. La búsqueda paginada es la misma función
  `buscarIssues()` que usa `/api/jira/issues` (devuelve `tipo_asistencia`); este
  endpoint añade `sistema_id`/`sistema_nombre` detectados.
- Endpoint `GET /api/jira/claves-eliminadas?claves=` (soloPM): consulta issue por
  issue (`GET /issue/{clave}`); devuelve las que dan 404. No usa JQL `key in`
  porque Jira rechaza la consulta entera si una clave no existe.
- `GET /api/tareas/jira-importadas` devuelve también `sistema_id`, `num_avances` y
  `num_subtareas`.
- Datos de Jira (instancia AICOM): Organización = `customfield_10002`; "Tipo de
  Asistencia" = `customfield_11048` (sobreescribible con
  `JIRA_CAMPO_TIPO_ASISTENCIA` en `.env`).

---

## Fase 1 — Integración con Jira Cloud (IMPLEMENTADO)

NO es espejo de solo lectura: se **importan** issues y se **convierten en tareas**
del tablero, que viven con vida propia (Jira ya no las actualiza automáticamente —
solo cuando el usuario lo confirma explícitamente, ver "Sincronizar" abajo).

**Flujo unificado — botón "⇄ Sincronizar con Jira"** (`ModalSincronizarJira.vue`,
en `DetalleProyecto.vue`): pide correo del assignee (**preseleccionado con el
usuario logueado**, si figura en la lista de responsables del proyecto) y tipo de
espacio (**Asistencias** o **Tareas**, dos proyectos Jira con keys propios), trae
los issues y los clasifica en dos secciones, siempre visibles con checks
premarcados:
- **"🆕 Nuevas — para importar":** issues sin `jira_key` local. Al confirmar se
  crean como tarea (comportamiento de importación de siempre), con fecha inicial
  tomada de Jira (ver "Fechas al importar" abajo).
- **"🔄 Cambios de estado — para actualizar":** issues ya importados cuyo estado
  mapeado en Jira difiere del estado local (`estado local → estado Jira`). Al
  confirmar, actualiza solo `estado_id` de esa tarea vía `PUT /api/tareas/:id`
  (pasa por la lógica centralizada que toca `estado_cambiado_en`).
- Las ya importadas sin cambio de estado no se muestran. Si no hay nada en
  ninguna sección: "Todo está sincronizado con Jira".
- Una sola confirmación ejecuta ambas acciones (crear + actualizar) en un solo paso.
- **Decisión de diseño:** Jira nunca sobrescribe el estado local de forma
  automática — solo si el usuario marca el check de esa tarea y confirma.

**Búsqueda que detecta Finalizado en Jira** (`GET /api/jira/issues`): por defecto
solo trae pendientes (`statusCategory != Done`) — si no, un issue recién marcado
Done desaparecería de la respuesta y nunca se detectaría el cambio a Finalizado.
El frontend le pasa además `clavesSeguidas` (jira_keys ya importados y AÚN NO
Finalizados localmente); el JQL se amplía a
`(statusCategory != Done OR key in (esas claves))`, así el issue vuelve igual si
pasó a Done. No se traen TODAS las Done históricas (ensuciaría "Nuevas" con
tickets nunca importados) — solo las que ya seguimos.

**Mapeo de estados Jira → estado de tarea** (`mapeoEstadoJira.js`, usado tanto al
importar como al detectar cambios de estado). Va por NOMBRE literal del estado,
no por `statusCategory` (en el proyecto PA, el estado "Pendiente" cae en la
categoría "En curso" de Jira por su workflow — el nombre es la fuente de verdad).
Nombres reales de esta instancia (proyectos TA y PA) + equivalentes en inglés por
portabilidad:
- "Finalizada"/"Finalizado"/"Done" → Finalizado
- "En Tester"/"In Testing"/"Testing" → Pruebas
- "Abierta"/"Pendiente"/"Tareas por hacer"/"Reabierta"/"Open"/"To Do" → Pendiente
- Otro "en trabajo" (ej. "En Programación", "Trabajo Progreso", "En Curso") → En Curso
- **Default:** sin nombre de estado (null/vacío) → Pendiente; nombre no reconocido
  pero presente → En Curso (asume que sigue en trabajo). Comparación
  case-insensitive; nunca rompe la importación ni la actualización.
  *(Si aparecen nuevos nombres de estado en Jira, agregarlos aquí.)*

**Fechas al importar** (solo tareas NUEVAS, nunca al actualizar estado de una ya
importada): a `GET /api/jira/issues` se le pide también `created` y `duedate`,
devueltos recortados a `YYYY-MM-DD` como `creado`/`vence`.
- Espacio **Asistencia:** `inicio = fin = creado` (un solo día).
- Espacio **Tarea:** `inicio = creado`, `fin = vence` (si Jira no tiene `duedate`,
  usa `creado` también, para no dejar la tarea sin barra).

**Anti-duplicados:** por `jira_key` (índice único parcial). `GET
/api/tareas/jira-importadas` expone las tareas ya migradas con su estado local
(`id, jira_key, titulo, estado_id, proyecto_id, cliente_id, estado_nombre`), usado para clasificar
nuevas/cambios/al-día. No se pueden resubir como nuevas.

**Técnico:** Basic auth con email+token en `.env` (el correo de auth es distinto
del assignee). Endpoint `{JIRA_URL}/rest/api/3/search/jql` (instancia ya migrada;
paginación `nextPageToken`, `fields` explícitos). Protegido con middleware de identidad.

---

## Estado de construcción

1. **[HECHO]** Catálogos globales (Estados, Responsables).
2. **[HECHO]** Vista de Seguimiento estilo Excel (grid, ventana móvil, marca hoy,
   grid reutilizable, cronograma de sistema, arrastre con umbral 6px, título una
   línea, jerarquía).
3. **[HECHO]** Inicio DevOps + creación/administración de proyectos + menú lateral +
   estado de proyecto (guardado/filtro/chip). Filtros Sistema/Proyecto aplazados.
4. **[HECHO]** Login por correo + permisos por rol (frontend + backend).
5. **[HECHO]** Fase 1 — Jira: importar + mapeo de estados + anti-duplicados.
6. **[HECHO]** Bitácora de avances con **tipos** (Avance/Bloqueo/Riesgo/Nota).
7. **[HECHO]** Fase 2 — Resumen de avances (rango+alcance, bloqueos/riesgos destacados).
8. **[HECHO]** Por vencer (semáforo).
9. **[HECHO]** Trabajando ahora + vista Equipo (tablero por recurso, solo PM).
10. **[HECHO]** Mi día (registro rápido de avances + tareas libres + Generar mi daily).
11. **[HECHO]** `estado_cambiado_en` (fecha de cambio de estado, base del daily).
12. **[HECHO]** Tareas libres (`es_libre`, `fecha_matricula`, sección en Mi día).
13. **[HECHO]** Daily con 2 bloques "PROYECTOS" vs "TAREAS" (libres), cada uno con
    sus mismas 4 secciones por estado.
14. **[HECHO]** Sincronizar con Jira unificado: importar issues nuevos y
    actualizar el estado de los ya importados en una sola acción/confirmación
    (`ModalSincronizarJira.vue`, ver Fase 1).
15. **[HECHO]** Dailies: tablero con el daily de todos los recursos.
16. **[HECHO]** Módulo por Cliente (separado del de Producto):
    1. Catálogo de clientes + contenedor de asistencias (`cliente`,
       `proyecto.cliente_id`, `proyecto.es_asistencias`).
    2. Selector de tipo de proyecto al login + menú según modo; 2b: datos
       separados por modo (`X-Modo`).
    3. Inicio por cliente (barra de avance, proyectos, productos); 3b: resumen de
       avances por cliente.
    4. Asistencias Jira por Organización (pantalla + Sincronizar en proyecto de
       cliente); asistencias vs tareas de proyecto separadas (grupo propio y
       pendientes por tipo).
    5. "Solo lo asignado" para no-PM (backend).
17. **[HECHO]** Sistema por tarea: elegir/cambiar sistema (o "sin sistema") al
    crear/editar; en proyectos sin sistemas vinculados vale cualquiera (migración
    que quitó la FK compuesta).
18. **[HECHO]** Botón "📋 Avances del proyecto" en el detalle de proyecto.
19. **[HECHO]** Campo Prioridad oculto en el modal de tarea.
20. **[HECHO]** Cronograma unificado por cliente (Asistencias/proyecto → aplicación
    + filtro por aplicación).
21. **[HECHO]** Aplicación de asistencias desde "Tipo de Asistencia" de Jira
    (importar + clasificar ya importadas) y Gantt del proyecto con asistencias
    agrupadas por aplicación + "Otros".
22. **[HECHO]** Sincronizar asistencias detecta y elimina las borradas en Jira.

### Pendientes / decisiones
- **[FUTURO] Unir módulos Producto y Cliente** (hoy separados a propósito; los
  no-PM solo usan el modo Cliente).
- **[FUTURO] Costos/campos económicos** de proyectos de cliente cobrables (fuera de
  alcance por ahora).
- **[PENDIENTE — a discutir] Seguimiento por Slack** (que las conversaciones de Slack
  actualicen avances). Feature grande, sin diseñar.
- **[PENDIENTE] Sesión técnica:** documentación de arquitectura/BD + despliegue a
  servidor (pedir docs a Claude Code y guardarlas en `docs/`).
- **[DESCARTADA conscientemente] Participantes por proyecto:** el toggle "ver mis
  tareas" cubrió la necesidad (enfoque, no confidencialidad).
- **[FUTURO] Comentario de avance por DÍA en el grid** (clic en un día de la barra).

---

## Reglas de trabajo

- Trabaja en **pasos pequeños**; al terminar, **detente, explica qué hiciste y cómo
  verificarlo**, y espera mi OK.
- No instales dependencias sin decirme para qué sirven.
- No adelantes pasos futuros.
- Ante una decisión de diseño con más de una opción razonable, **pregúntame**.
- **Un cambio, un propósito:** no mezcles un arreglo y una feature nueva.
- **"Verificado por lógica" ≠ "se ve bien":** lo visual/flujos se confirman en el
  navegador.
- **Migraciones SQLite:** agregar columna con default constante = ALTER TABLE simple.
  Cambiar NOT NULL / agregar CHECK = requiere reconstruir la tabla (probar en copia
  primero). Los CHECK solo se pueden crear en el CREATE TABLE, no por ALTER.