# Arquitectura — Tablero de Seguimiento

## Stack

| Capa | Tecnología | Versión (de `package.json`) |
|---|---|---|
| Backend | Node.js + Express | Express `^5.2.1`, Node v24 (usa `process.loadEnvFile()`, nativo desde Node ≥20.6) |
| Base de datos | SQLite vía `better-sqlite3` | `^13.0.3` |
| Frontend | Vue 3 (Composition API + `<script setup>`) | `^3.5.40` |
| Router frontend | vue-router | `^5.2.0` |
| Build frontend | Vite + `@vitejs/plugin-vue` | Vite `^8.2.0` |
| Orquestación dev | `concurrently` | `^10.0.4` |
| Integración externa | Jira Cloud REST API v3 | vía `fetch` nativo, sin SDK |

No hay ORM (SQL crudo con *prepared statements* de `better-sqlite3`), no hay
Vuex/Pinia (estado global casero con `ref()` a nivel de módulo, ver más
abajo), no hay TypeScript (JS plano en todo el proyecto).

---

## Estructura de carpetas

```
Seguimiento/
  CLAUDE.md              <- instrucciones de proyecto + reglas de negocio
  .env / .env.example     <- credenciales de Jira (.env NO está en el repo)
  package.json            <- scripts raíz (dev, dev:server, dev:client)
  docs/                   <- esta documentación

  server/                            RESPONSABILIDAD: API REST + persistencia
    index.js               <- arranque Express: monta middlewares y routers,
                               handler 404 de /api y handler de error final
    db.js                  <- conexión SQLite + CREATE TABLE + TODAS las
                               migraciones (ALTER TABLE / reconstrucciones)
    seed.js                <- datos de ejemplo (borra e inserta; solo dev)
    data/                  <- contiene db.sqlite (NO versionado; ver docs/05)
    middleware/
      identidad.js         <- lee cabecera X-Usuario-Correo, resuelve el
                               responsable, deja `req.usuario`; y `soloPM`
    routes/                <- UN archivo por recurso, todas montan en /api/*
      sistemas.js, proyectos.js, tareas.js, estados.js, responsables.js,
      avances.js, jira.js

  client/                            RESPONSABILIDAD: interfaz (SPA)
    package.json           <- scripts de Vite (dev/build/preview)
    src/
      main.js               (bootstrap de Vue, monta App.vue + router)
      App.vue                (raíz: decide login vs. AppLayout)
      router.js             <- rutas de vue-router + guard de sesión
      api.js                <- ÚNICA capa que llama a fetch(); agrega la
                               cabecera de identidad a cada petición
      fechas.js              <- utilidades de fecha para el eje de tiempo del
                               cronograma (parseo UTC, rango, columnas, etc.)
      mapeoEstadoJira.js     <- traduce nombre de estado de Jira → estado interno
      composables/            <- estado compartido "tipo store casero"
        useSesion.js, usePermisos.js, useMiDia.js, useTrabajandoAhora.js
      components/             <- piezas reutilizables (grid, filas, modales,
                               banners) — no son "pantallas" con ruta propia
      views/                  <- una vista por ruta de vue-router
```

### Backend — dónde vive cada cosa

- **`index.js`**: solo bootstrap. Carga `.env`, crea la app Express, aplica
  `cors()` y `express.json()`, monta un middleware que traduce un JSON
  inválido en el body a un 400 con JSON (en vez de la página de error HTML
  default de Express), monta los 7 routers bajo `/api/<recurso>`, responde 404
  JSON para cualquier `/api/*` no encontrado, y como red de seguridad final
  atrapa cualquier excepción no capturada dentro de una ruta y responde 500 JSON.
- **`db.js`**: la ÚNICA fuente de verdad del esquema. Cualquier cambio de
  estructura (agregar columna, índice, CHECK) se hace aquí — ver
  `docs/04-guia-mantenimiento.md`.
- **`middleware/identidad.js`**: toda la lógica de "quién es" y "es PM" vive
  en 2 funciones (`identidad`, `soloPM`). Las rutas que necesitan más
  granularidad que "toda la ruta es solo-PM" (p. ej. el `PUT` de tarea, donde
  según qué campos manda el body se permite a RESPONSABLE o no) hacen ese
  chequeo fino **inline dentro del propio handler**, no en el middleware.
- **`routes/*.js`**: cada archivo es un `Router()` de Express con sus
  handlers; hablan directo con `db` (sin capa de repositorio/servicio
  intermedia). Las reglas de negocio (qué estados son válidos, quién puede
  editar qué) están como constantes/funciones en el propio archivo de ruta.

### Frontend — dónde vive cada cosa

- **`api.js`**: única puerta de salida hacia el backend. Cualquier
  componente que necesite datos del servidor pasa por una función de aquí
  (nunca hace `fetch()` directo). Centraliza: la URL base (`/api/...`), la
  cabecera `X-Usuario-Correo` (tomada de `useSesion()`), el parseo de
  respuesta (JSON o vacío) y la traducción de errores HTTP a `Error` de JS
  con `.message` legible.
- **`composables/*.js`**: estado **compartido entre componentes sin pasar
  props ni emitir eventos**, usando el patrón "ref a nivel de módulo" (un
  `ref()` declarado fuera de la función exportada; como los módulos ES son
  singletons, todo el que importe ese composable ve la MISMA referencia
  reactiva). Es el sustituto casero de un store: `useSesion` (usuario
  logueado), `usePermisos` (deriva `esPM`), `useMiDia` y `useTrabajandoAhora`
  (datos que un banner global y una vista completa necesitan mantener
  sincronizados en vivo).
- **`components/` vs `views/`**: `views/` son pantallas con ruta propia en
  `router.js` (una por entrada del menú, más `DetalleProyecto`,
  `DetalleSistema`, `SistemaCronograma`, `Login`). `components/` son piezas
  reutilizables sin ruta: desde el grid completo del cronograma
  (`GridSeguimiento.vue`) hasta banners y modales puntuales.
- **`GridSeguimiento.vue` es el componente más importante**: lo reutilizan
  tanto `DetalleProyecto.vue` (grupos = sistemas de un proyecto) como
  `SistemaCronograma.vue` (grupos = proyectos de un sistema). No sabe qué
  significa "grupo" — solo recibe `grupos: [{ id, nombre, tareas,
  proyectoId, sistemaId }]` ya armado por la vista padre.

---

## Cómo fluye una petición de punta a punta

Ejemplo real y completo: **el usuario PM arrastra el borde de una barra en el
cronograma para adelantar la fecha de fin de una tarea.**

1. **Vue — gesto del usuario** (`CeldaBarra.vue`): el `<td>` de la barra
   escucha `pointerdown`/`pointermove`/`pointerup` nativos (no hay librería de
   drag&drop). `onPointerDown` solo arma el gesto si `esPM.value` es cierto
   (chequeo de rol **en el frontend**, primera barrera). Mientras se mueve el
   mouse, `onPointerMove` solo actualiza un `ref` local (`arrastre`) para
   redibujar la barra en su nueva posición — **no llama a la API todavía**
   (guardado optimista diferido hasta soltar).
2. **Vue — se suelta el botón** (`onPointerUp`): si el gesto movió al menos
   `UMBRAL_ARRASTRE_PX` (6px, para no confundir un clic quieto con un
   arrastre), calcula `{ inicio, fin }` según qué borde se movió y llama
   `api.tareas.actualizar(tarea.id, datos)`.
3. **`api.js` (capa HTTP del frontend)**: `peticion('/tareas/123', { method:
   'PUT', body: JSON.stringify(datos) })` agrega la cabecera
   `X-Usuario-Correo` (leída de `useSesion().usuario.value.correo`) y hace
   `fetch('/api/tareas/123', ...)`.
4. **Red — proxy de Vite**: en desarrollo, Vite sirve el frontend en `:5173`
   y el backend Express corre aparte en `:3001`. `client/vite.config.js`
   declara `server.proxy['/api'] → http://localhost:3001`, así que el
   navegador nunca ve dos orígenes distintos: cualquier `fetch('/api/...')`
   sale del mismo `:5173` y Vite lo reenvía por debajo al backend. (`cors()`
   en `index.js` es, por eso, más una red de seguridad que algo que se use en
   este flujo de desarrollo — sí importaría si algo llamara a `:3001`
   directo). En producción este proxy **no existe** — ver
   `docs/05-despliegue.md`.
5. **Express — middlewares globales** (`server/index.js`): `cors()` deja
   pasar la petición cross-origin; `express.json()` parsea el body.
6. **Express — router de tareas** (`server/routes/tareas.js`,
   `tareasRouter.put('/:id', identidad, (req, res) => {...})`):
   - `identidad` (middleware) lee la cabecera, busca el `responsable` por
     correo en SQLite, y si existe y está activo deja `req.usuario = { id,
     nombre, correo, rol }`. Si no hay cabecera o el correo no existe →
     401 antes de llegar al handler.
   - El handler compara qué campos trae el `body` (`inicio`/`fin` están en la
     lista `CAMPOS_SOLO_PM`) contra `req.usuario.rol` — si no es PM (y no
     aplica la excepción de tarea libre propia), responde 403. Esta es la
     **segunda barrera**, la que de verdad importa (la del paso 1 es solo UX).
   - Si pasa: `db.prepare('UPDATE tarea SET ... WHERE id = ?').run(...)` —
     SQL directo, sin ORM.
7. **SQLite**: ejecuta el `UPDATE` sobre `server/data/db.sqlite` (con FKs
   activas por el `PRAGMA foreign_keys = ON` de `db.js`).
8. **Respuesta**: el handler vuelve a leer la fila (`SELECT * FROM tarea
   WHERE id = ?`) y responde `200` con el JSON completo de la tarea
   actualizada.
9. **`api.js` (frontend)**: `peticion()` lee el body de la respuesta; si
   `res.ok` es falso, lanza un `Error` con el mensaje que mandó el backend
   (o uno genérico para 403). `CeldaBarra.vue` tiene esto en un `try/catch`:
   si fallara, revierte el preview optimista (`arrastre.value = null`) y
   muestra un `alert()`.
10. **Re-render**: si todo salió bien, `CeldaBarra.vue` emite `cambio`, que
    burbujea (`FilaTarea` → `GridSeguimiento`) hasta la vista padre
    (`DetalleProyecto.vue` o `SistemaCronograma.vue`), que vuelve a pedir los
    datos del proyecto/sistema completo y los pasa de nuevo como props —
    Vue re-renderiza solo lo que cambió gracias a su reactividad.

Este mismo patrón (Vue → `api.js` → router Express → `identidad`/`soloPM` o
chequeo inline → SQL directo → JSON → `emit('cambio')` → refetch del padre) se
repite para *cualquier* acción de escritura en la app: crear tarea, cambiar
estado con el chip, agregar un avance, etc. Lo único que cambia es qué ruta y
qué regla de permiso aplica.

---

## Seguridad — decisión consciente, no descuido

No hay contraseña ni token real: la cabecera `X-Usuario-Correo` se puede
falsificar con cualquier cliente HTTP. Es **control de acceso para un equipo
interno de confianza** (~19 personas, sin datos sensibles), no seguridad
contra atacantes — documentado así explícitamente en `CLAUDE.md`. Si la app
se expusiera fuera de la red interna, esto es lo primero que habría que
reforzar (ver `docs/05-despliegue.md`).
