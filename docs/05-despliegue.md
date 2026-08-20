# Despliegue — levantar el proyecto desde cero

## Requisitos

- **Node.js v24** (según `CLAUDE.md` — el código usa `process.loadEnvFile()`
  en `server/index.js`, disponible nativo desde Node ≥20.6, y no depende de
  ninguna API exclusiva de v24 más allá de eso; pero v24 es lo que se usa y
  prueba en este proyecto).
- **npm** (viene con Node).
- **git**.
- Sin requisitos de sistema operativo particulares, salvo lo que
  `better-sqlite3` necesite para descargar/compilar su binario nativo durante
  `npm install` (normalmente resuelve un binario prebuilt; en máquinas poco
  usuales puede pedir herramientas de compilación de C++, pero no es
  específico de este proyecto).
- Sin Docker, sin base de datos externa que instalar (SQLite es un archivo).
- No hay `Dockerfile`, `Procfile` ni configuración de CI/CD en el repo — todo
  lo de esta sección para "producción" son pasos manuales, no automatizados
  todavía.

---

## Levantar en desarrollo, paso a paso

1. **Clonar el repo:**
   ```
   git clone <url-del-repo>
   cd Seguimiento
   ```

2. **Instalar dependencias del backend (raíz):**
   ```
   npm install
   ```
   Instala `better-sqlite3`, `express`, `cors`, `concurrently` (ver
   `package.json` raíz).

3. **Instalar dependencias del frontend:**
   ```
   cd client
   npm install
   cd ..
   ```
   Instala `vue`, `vue-router`, `vite`, `@vitejs/plugin-vue` (ver
   `client/package.json`).

4. **Crear el archivo `.env`** en la raíz, a partir de la plantilla:
   ```
   cp .env.example .env
   ```
   y completar las 5 variables (credenciales de Jira Cloud):
   ```
   JIRA_URL=
   JIRA_EMAIL=
   JIRA_API_TOKEN=
   JIRA_PROJECT_KEY_ASISTENCIA=
   JIRA_PROJECT_KEY_TAREA=
   ```
   Si se deja sin crear o incompleto, el servidor arranca igual (solo imprime
   un aviso: *"no se encontró .env — la integración con Jira no funcionará
   hasta configurarlo"*) — todo lo que no sea el botón "Sincronizar con
   Jira" funciona sin esto. `.env` está en `.gitignore`, nunca se sube al repo.

5. **Base de datos — paso manual que hoy hace falta:**
   `server/db.js` calcula la ruta del archivo SQLite como
   `server/data/db.sqlite`, pero **la carpeta `server/data/` no está en el
   repo** (no hay ningún archivo trackeado ahí, ni `.gitkeep`) y el código
   **no la crea sola** — `better-sqlite3` falla con *"Cannot open database
   because the directory does not exist"* si el directorio padre no existe
   (comprobado directamente). En un clon nuevo, antes de arrancar el backend
   por primera vez:
   ```
   mkdir server/data
   ```
   Hecho esto, el primer arranque del servidor (`node server/index.js`)
   crea `db.sqlite` automáticamente vacío y corre todo el `CREATE TABLE` /
   migraciones de `server/db.js` — no hace falta ningún script de
   inicialización aparte.
   - **Datos de ejemplo (opcional, solo para desarrollo):** `node
     server/seed.js` borra todo lo que haya en las tablas de catálogo/datos y
     carga un set de ejemplo (sistemas GESMOBILE/AHORA/PORTAL/RUTASWIN/
     GCONNECTOR, un puñado de responsables y dos proyectos de muestra). Los
     catálogos `estado`/`responsable` quedan vacíos hasta correr esto o
     crearlos a mano desde Administración — y **sin al menos un
     `responsable`, nadie puede iniciar sesión** (el login valida el correo
     contra esa tabla), así que en un entorno nuevo hace falta sembrar datos
     o insertar manualmente el primer PM.

6. **Correr en desarrollo** (backend + frontend juntos, con recarga en vivo):
   ```
   npm run dev
   ```
   Esto corre `concurrently` sobre `npm:dev:server` (`node server/index.js`,
   puerto `3001`) y `npm:dev:client` (`vite`, puerto `5173`, con
   `client/vite.config.js` haciendo proxy de `/api/*` hacia `:3001`). Abrir
   `http://localhost:5173`.
   - También se puede correr cada mitad por separado: `npm run dev:server` /
     `npm run dev:client`.

---

## Qué falta para producción (no implementado hoy)

Lo de arriba es un flujo **de desarrollo** (Vite dev server + proxy + reinicio
manual del backend). Para un servidor real haría falta, como mínimo:

1. **Servir el frontend ya compilado.** Hoy no existe ningún paso de build ni
   nada que lo sirva:
   - `cd client && npm run build` generaría `client/dist/` (build de Vite) —
     comando disponible pero nunca usado en este proyecto todavía.
   - `server/index.js` **no tiene** `express.static(...)` ni ninguna ruta que
     sirva ese `dist/` — solo expone `/api/*`. Hay que agregarlo (o servir
     `dist/` con Nginx/otro servidor web aparte y proxyear `/api` al proceso
     Node), decisión pendiente.
2. **Variables de entorno de producción.** `process.loadEnvFile()` carga
   `.env` desde el directorio de trabajo del proceso — en un servidor real
   conviene fijar `PORT` (hoy default `3001`, leído de `process.env.PORT` en
   `index.js`) y las 5 variables de Jira igual que en desarrollo.
3. **Proceso persistente.** No hay `Dockerfile` ni configuración de
   `pm2`/`systemd`/similar en el repo — `node server/index.js` es un proceso
   normal que hay que mantener vivo (reinicio ante crash, arranque al boot)
   con la herramienta que se elija en el servidor destino.
4. **`server/data/` con permisos de escritura** para el usuario que corra el
   proceso Node (SQLite escribe directo al archivo).
5. **Reforzar identidad** (ver `docs/02-arquitectura.md`): la cabecera
   `X-Usuario-Correo` sin contraseña es una decisión válida para una
   herramienta interna en red confiable; si el servidor de producción queda
   expuesto a internet sin VPN, esto debería cambiar antes de salir a
   producción.

---

## Dónde vive `db.sqlite` y estrategia de backup

- Ruta: `server/data/db.sqlite` (relativa al proceso backend, calculada con
  `__dirname` así que no depende del directorio desde donde se lance `node`).
- Es un **único archivo** — no hay motor de base de datos externo que
  respaldar por separado.
- **No hay ningún script de backup en el repo.** La estrategia manual más
  simple con SQLite es copiar el archivo mientras no haya escrituras activas
  (por ejemplo, en una ventana de mantenimiento, o con `sqlite3
  server/data/db.sqlite ".backup respaldo.sqlite"` desde la CLI de sqlite3,
  que sí es segura con el archivo en uso). Copiar el `.sqlite` con un simple
  `cp`/`copy` mientras el proceso Node sigue escribiendo puede producir una
  copia corrupta o a medio escribir.
- `.gitignore` excluye `server/data/*.sqlite` — el archivo de datos real
  **nunca** se versiona con git (correcto: son datos de producción, no
  código). Cualquier estrategia de backup tiene que vivir fuera del repo
  (cron + copia a otro disco/bucket, por ejemplo) — hoy no existe, es
  responsabilidad de quien despliegue definirla.
