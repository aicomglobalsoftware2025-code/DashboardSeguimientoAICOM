# Guía de mantenimiento — "¿Cómo modifico X?"

Recetas prácticas para las tareas más comunes, basadas en cómo ya está hecho
el resto del código (para mantener el mismo patrón). Cada receta indica **qué
archivos tocar y en qué orden**.

---

## 1. Agregar una columna a una tabla existente

Ejemplo real ya hecho en este proyecto: `tarea.creado_en`.

**Orden:**

1. **`server/db.js`** — dos cambios:
   - Agregar la columna a la definición del `CREATE TABLE` correspondiente
     (para que una base **nueva desde cero** ya nazca con ella).
   - Agregar un bloque de migración para bases **ya existentes** (SQLite no
     puede agregar la mayoría de restricciones con `ALTER TABLE` sobre una
     tabla que ya existe):
     ```js
     const columnas = db.prepare('PRAGMA table_info(tarea)').all().map((c) => c.name);
     if (!columnas.includes('mi_columna_nueva')) {
       db.exec('ALTER TABLE tarea ADD COLUMN mi_columna_nueva TEXT');
       // si hace falta backfill, un UPDATE aparte:
       db.exec("UPDATE tarea SET mi_columna_nueva = '...' WHERE mi_columna_nueva IS NULL");
     }
     ```
   - **Limitaciones reales de `ALTER TABLE ADD COLUMN`** (ya mordidas varias
     veces en este proyecto, ver `docs/01-base-de-datos.md`):
     - No admite un `DEFAULT` no constante (`datetime('now')` falla) — hay que
       agregar sin default y rellenar con un `UPDATE` aparte.
     - No admite agregar un `CHECK` de tabla ni quitar un `NOT NULL` — si se
       necesita, hay que reconstruir la tabla completa (`CREATE TABLE
       tabla_nueva` con columnas explícitas → `INSERT INTO ... SELECT` con
       columnas explícitas → `DROP TABLE` → `RENAME TO`), como se hizo para
       permitir `tarea.proyecto_id` nulo. Es la opción más laboriosa; solo
       recurrir a ella si realmente se necesita el `CHECK`/`NOT NULL` a nivel
       de motor.
   - La migración corre sola en cada arranque del servidor (`node
     server/index.js` importa `db.js`), así que basta con reiniciar el backend.
2. **Rutas que devuelven esa tabla** (`server/routes/*.js`): si algún
   `SELECT` explícito (no `SELECT *`) necesita la columna nueva, agregarla ahí
   a mano — SQLite no la devuelve sola. Ejemplo: al agregar `creado_en`, hubo
   que añadirla al `SELECT` de `GET /tareas/mi-dia` porque ese endpoint no usa
   `SELECT *`.
3. **Frontend** que necesite leer/escribir la columna: agregar el campo al
   payload en `client/src/api.js` si hace falta enviarlo, y usarlo en el
   componente/vista correspondiente.

---

## 2. Agregar un endpoint nuevo

**Caso A — nueva acción sobre un recurso que YA tiene router** (lo más común):

1. **`server/routes/<recurso>.js`**: agregar el handler
   (`router.get/post/put/delete('/ruta', [identidad, [soloPM]], (req, res) => {...})`).
   Decidir el permiso:
   - Sin nada → público.
   - Solo `identidad` → cualquier logueado.
   - `identidad` + `soloPM` → solo PM.
   - Si el permiso depende del contenido del body o de si el usuario es
     dueño del recurso (como el `PUT`/`DELETE` de `tarea`), hacer el chequeo
     **inline dentro del handler**, no hay middleware genérico para eso.
2. **`client/src/api.js`**: agregar la función correspondiente dentro del
   objeto del recurso (sigue el patrón `peticion(ruta, opciones)`).
3. **Componente/vista** que lo necesite: llamarlo desde ahí.

**Caso B — recurso completamente nuevo** (no existe archivo de rutas):

1. Crear `server/routes/<recurso>.js` siguiendo el patrón de cualquiera de
   los existentes (`import { Router } from 'express'`, `export const
   xRouter = Router()`).
2. **`server/index.js`**: importar el router y montarlo con `app.use('/api/x',
   xRouter)`.
3. Seguir los pasos 2 y 3 del Caso A.

---

## 3. Agregar una columna visible al cronograma (grid)

El grid (`GridSeguimiento.vue` + `FilaTarea.vue` + `CeldaBarra.vue`) usa
columnas **fijas con posición `sticky` hardcodeada en píxeles** que deben
coincidir entre archivos — es la parte más delicada de tocar.

Estado actual: 4 columnas fijas (Tarea 360px, Asignado 90px, Inicio 70px, Fin
70px) definidas en el `<colgroup>` de `GridSeguimiento.vue`, y replicadas
como `.sticky-1`/`.sticky-2`/`.sticky-3`/`.sticky-4` con sus `left: Npx` en
**ambos** `GridSeguimiento.vue` y `FilaTarea.vue` (hay un comentario explícito
en `FilaTarea.vue` que lo advierte). Después de esas 4 columnas vienen las
columnas de día (30px cada una, ancho también hardcodeado en `CeldaBarra.vue`
como `ANCHO_COLUMNA_DIA`, usado para traducir píxeles de arrastre a días).

**Para agregar una 5ª columna fija (ej. "Prioridad"):**

1. **`GridSeguimiento.vue`**:
   - Agregar un `<col style="width: Npx" />` en el `<colgroup>` en la
     posición deseada.
   - Agregar el `<th class="sticky sticky-5 esquina" rowspan="2">Prioridad</th>`
     correspondiente en el `<thead>`.
2. **`FilaTarea.vue`**:
   - Agregar el `<td class="col-prioridad sticky sticky-5">...</td>` (tanto
     en la fila de tarea raíz como en la de subtarea).
   - Definir `.sticky-5 { left: 590px; }` (520 + 70, el ancho acumulado hasta
     ahí) en el `<style>`.
   - Si la nueva columna queda **antes** de una existente, hay que
     recalcular TODOS los `left` de las columnas que quedan después (tanto en
     este archivo como en `GridSeguimiento.vue` si el `colgroup` también las
     referencia).
3. **`CeldaBarra.vue`**: no necesita cambios — sigue dibujando la barra sobre
   las columnas de día, que son independientes de cuántas columnas fijas haya
   antes.
4. Si la columna nueva viene de un campo de `tarea` que no existe todavía,
   primero seguir la receta 1 (agregar columna a la tabla).

---

## 4. Cambiar una regla de permiso

Los permisos están **duplicados a propósito** en dos capas — cambiar solo una
solo cambia la UX, no la seguridad real:

- **Backend (la que de verdad importa):**
  - Regla de "toda la ruta es solo-PM" → `soloPM` en
    `server/middleware/identidad.js`, aplicado al montar la ruta.
  - Regla más fina (según qué trae el body, o si el usuario es dueño) →
    dentro del handler específico. Ejemplos reales ya en el código:
    - `server/routes/tareas.js`, `PUT /:id`: constante `CAMPOS_SOLO_PM =
      ['titulo', 'responsable_id', 'inicio', 'fin']` + la excepción
      `esPropiaLibre`.
    - `server/routes/tareas.js`, `marcar-trabajando`/`soltar-trabajando`:
      `tarea.responsable_id !== req.usuario.id`.
    - `server/routes/avances.js`, función `puedeEditar(avance, usuario)`.
- **Frontend (solo oculta/deshabilita UI, no protege nada por sí sola):**
  - `client/src/composables/usePermisos.js` expone `esPM` — es el ÚNICO
    lugar donde se decide "qué rol puede qué" en el frontend; todo lo demás
    lo importa desde ahí (nunca comparar `usuario.rol === 'PM'` suelto en un
    componente).
  - Consumido en: `FilaTarea.vue` (botones editar/borrar, selector de
    responsable), `CeldaBarra.vue` (si se puede arrastrar), `AppLayout.vue`
    (sección Administración del menú), `DetalleProyecto.vue` (botón Editar
    proyecto).

**Al cambiar una regla, tocar backend Y frontend juntos** — si solo se
cambia el frontend, el backend sigue aceptando o rechazando según la regla
vieja (o peor: la UI deja hacer algo que el backend rechazará con un 403 al
guardar).

---

## 5. Agregar un estado nuevo (catálogo `estado`)

**Lo básico no requiere código**: Administración → Estados (solo PM) ya tiene
el formulario de alta, y llama a `POST /api/estados` con `nombre`, `color`,
`orden`. El estado nuevo aparece automáticamente en cualquier selector que
lea el catálogo completo (chip del grid, formulario de nueva tarea, etc.).

**Sí requiere código si el estado nuevo necesita comportamiento especial**,
porque varios lugares del código no leen el catálogo genéricamente sino que
comparan por **nombre literal** de un estado ya conocido:

| Archivo | Qué asume por nombre |
|---|---|
| `server/routes/tareas.js` | `idEstadoPendiente()` (estado default de tarea nueva); `idEstadoPorNombre('Finalizado')` al terminar "trabajando ahora"; `ESTADOS_PAUSA_VALIDOS = ['Pendiente', 'Stand By']` al pausar; los filtros de `mi-dia`/`mi-daily`/`por-vencer` (`'En Curso'`, `'Finalizado'`, etc.) |
| `client/src/mapeoEstadoJira.js` | `EQUIVALENCIAS` (mapeo nombre de Jira → nombre interno) y su valor por defecto (`'En Curso'` si no reconoce el nombre) |
| `client/src/components/ModalMiDaily.vue` | `SECCIONES` agrupa el daily en 4 bloques fijos por nombre de estado |
| `client/src/components/FilaTarea.vue` | `puedeMarcar()` exige que el nombre del estado sea exactamente `'En Curso'` para habilitar "trabajando ahora" |

Si el estado nuevo debe participar en alguno de esos flujos (por ejemplo, que
cuente como "en trabajo" para poder marcar "trabajando ahora", o que el daily
lo agrupe en alguna de sus 4 secciones), hay que agregarlo explícitamente en
el archivo correspondiente de la tabla — no basta con crearlo desde
Administración.

Los colores de ejemplo en `server/seed.js` son solo datos de desarrollo (se
borran y reinsertan cada vez que se corre `node server/seed.js`); no afectan
producción.
