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

### Matriz de permisos (aplicada en FRONTEND + BACKEND)
**Solo PM puede:**
- Editar **fechas** de tarea (`inicio`/`fin`), incluido el arrastre de barras.
- **Editar** tarea de proyecto: `titulo` y `responsable_id`.
- **Eliminar** tarea de proyecto.
- Crear / editar / eliminar **proyecto**.
- Administrar catálogos **estado** y **responsable**.
- Ver la sección **Administración** del menú lateral y la vista **Equipo**.

**RESPONSABLE (y PM) pueden:**
- **Crear** tarea.
- Cambiar el **estado** de una tarea (`estado_id`).
- Registrar **avances**/comentarios.
- **Excepción tareas libres:** el dueño (responsable) de una tarea libre puede
  editar su propio título y borrarla sin ser PM.

Nota sobre el PUT de tarea: ruta multiuso. El backend permite a RESPONSABLE
cambiar `estado_id`, pero rechaza (403) si intenta cambiar `titulo`,
`responsable_id`, `inicio` o `fin` (solo PM) — salvo la excepción de tarea libre.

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
- **Base de datos:** SQLite (`server/db.sqlite`) con `better-sqlite3`.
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
    routes/             <- tareas.js, avances.js, proyectos.js, sistemas.js,
                           responsables.js, estados.js, jira.js, auth/identidad...
  client/
    src/
      router.js
      api.js            <- todas las llamadas envían la cabecera de identidad
      fechas.js         <- helpers de rango/ventana de tiempo
      composables/      <- sesión/usuario actual, chequeo de rol
      components/
        AppLayout.vue         <- menú lateral "PROYECTOS AICOM" (colapsable) + usuario/Salir
                                 monta global: BannerTrabajandoAhora, BannerMiDia, ModalTrabajandoAhora
        GridSeguimiento.vue   <- grid de cronograma REUTILIZABLE
        FilaTarea.vue
        CeldaBarra.vue
        BannerMiDia.vue
        BannerTrabajandoAhora.vue
        ModalMiDaily.vue
        ModalTrabajandoAhora.vue
        ModalGenerarResumen.vue
        ModalDialogo.vue
      views/
        ListaSistemas.vue     <- Inicio: 3 zonas + filtro de estado + "Crear proyecto"
        DetalleProyecto.vue   <- cronograma de UN proyecto (usa GridSeguimiento)
        DetalleSistema.vue    <- lista de proyectos del sistema + botón cronograma
        SistemaCronograma.vue <- cronograma unificado del sistema
        PorVencer.vue         <- lista de tareas por vencer (semáforo)
        MiDia.vue             <- vista personal: avances rápidos + tareas libres + daily
        Equipo.vue            <- tablero por recurso (solo PM)
        AdminEstados.vue / AdminResponsables.vue / Login.vue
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

**proyecto_sistema** (puente N:M, 0..N): `proyecto_id`, `sistema_id` — PK compuesta.
- El tipo de proyecto se deriva contando filas: 0=sin sistema, 1=propio, >1=general.

**estado** (catálogo GLOBAL de TAREAS): `id`, `nombre`, `color` (hex), `orden`
- Semilla: Finalizado, En Curso, Pendiente, Pruebas, Stand By.
- **Pendiente** es el default de una tarea nueva. Aplica solo a tareas (pinta barras).

**responsable** (catálogo GLOBAL = usuarios): `id`, `nombre`, `correo`, `rol`
(`PM` | `RESPONSABLE`), `color`, `activo`
- CHECK real: `rol IN ('PM','RESPONSABLE')`.

**tarea**: `id`, `proyecto_id` (FK, NULLABLE), `sistema_id` (FK, NULLABLE),
`tarea_padre_id` (FK, nullable → subtarea), `titulo`, `responsable_id` (FK),
`estado_id` (FK), `inicio` (ISO, nullable), `fin` (ISO, nullable),
`prioridad` (int, nullable), `jira_key` (nullable), `orden`,
`trabajando_ahora` (INTEGER DEFAULT 0),
`estado_cambiado_en` (TEXT DEFAULT datetime('now')),
`es_libre` (INTEGER DEFAULT 0),
`fecha_matricula` (TEXT),
`creado_en` (TEXT DEFAULT datetime('now'))
- **CHECK real:** `es_libre = 1 OR proyecto_id IS NOT NULL` (una tarea con proyecto
  nulo solo es válida si es libre).
- **Índice único parcial** `idx_tarea_jira_key` sobre `jira_key WHERE jira_key IS
  NOT NULL` (anti-duplicados Jira).
- FK compuesta `(proyecto_id, sistema_id)` → `proyecto_sistema`.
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

**Menú lateral** (`AppLayout.vue`, "PROYECTOS AICOM", colapsable):
- **Seguimiento de Proyectos:** Inicio, Por vencer, Mi día, Equipo (solo PM).
- **Administración (solo PM):** Estados, Responsables, botón "Crear proyecto".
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
  si alguna subtarea es suya; default "Ver todo").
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
y alcance (proyecto/sistema/todos). Texto agrupado por proyecto→tarea→avances, con
**sección destacada de Bloqueos y Riesgos arriba**, cada avance con su tipo. Botón
"Copiar". Endpoint
`GET /api/avances/resumen?desde=&hasta=&alcance=todos|proyecto|sistema&proyectoId=&sistemaId=`.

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
(`id, jira_key, titulo, estado_id, estado_nombre`), usado para clasificar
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

### Pendientes / decisiones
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