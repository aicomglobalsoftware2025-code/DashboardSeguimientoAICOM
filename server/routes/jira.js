import { Router } from 'express';
import { identidad, soloPM } from '../middleware/identidad.js';
import { db } from '../db.js';
import { sistemaDeTipoAsistencia } from '../mapeoAplicacionJira.js';

export const jiraRouter = Router();

// "Espacio" = proyecto de Jira distinto según el tipo de trabajo. La project
// key de cada uno vive en .env, nunca en el código.
const VARIABLE_PROJECT_KEY = {
  asistencia: 'JIRA_PROJECT_KEY_ASISTENCIA',
  tarea: 'JIRA_PROJECT_KEY_TAREA',
};

// Campo personalizado "Tipo de Asistencia" (aplicación). Los IDs de campos
// personalizados cambian entre instancias de Jira: se puede sobreescribir en
// .env; el default es el de la instancia AICOM.
function campoTipoAsistencia() {
  return process.env.JIRA_CAMPO_TIPO_ASISTENCIA || 'customfield_11048';
}

function autenticacionBasica(email, token) {
  return 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
}

// Error con código HTTP, para que la búsqueda compartida pueda decirle a la
// ruta qué status devolver sin conocer `res`.
class ErrorJira extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

// jira_key "seguidas" (ya importadas y no finalizadas localmente) que llegan
// por query: se validan con regex porque se incrustan en el JQL.
function filtrarClavesValidas(clavesSeguidas) {
  return (clavesSeguidas || '')
    .split(',')
    .map((k) => k.trim())
    .filter((k) => /^[A-Za-z][A-Za-z0-9]*-\d+$/.test(k));
}

// Búsqueda paginada compartida (endpoint /search/jql con nextPageToken) +
// conversión al formato que consume el frontend. La usan /issues (por
// responsable) y /asistencias-cliente (por organización).
async function buscarIssues(jql) {
  const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
  const auth = autenticacionBasica(JIRA_EMAIL, JIRA_API_TOKEN);

  const campoTipo = campoTipoAsistencia();
  const issues = [];
  let nextPageToken;
  do {
    const cuerpo = { jql, fields: ['summary', 'status', 'priority', 'created', 'duedate', campoTipo], maxResults: 100 };
    if (nextPageToken) cuerpo.nextPageToken = nextPageToken;

    const respBusqueda = await fetch(`${JIRA_URL}/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(cuerpo),
    });

    if (respBusqueda.status === 401) throw new ErrorJira(401, 'Credenciales de Jira inválidas.');
    if (!respBusqueda.ok) {
      const detalle = await respBusqueda.json().catch(() => ({}));
      throw new ErrorJira(400, detalle.errorMessages?.[0] || 'Jira rechazó la búsqueda (revisa el project key en .env).');
    }

    const datos = await respBusqueda.json();
    issues.push(...datos.issues);
    nextPageToken = datos.isLast ? null : datos.nextPageToken;
  } while (nextPageToken);

  return issues.map((issue) => ({
    jira_key: issue.key,
    titulo: issue.fields.summary,
    estado: issue.fields.status?.name ?? null,
    prioridad: issue.fields.priority?.name ?? null,
    url: `${JIRA_URL}/browse/${issue.key}`,
    // Recortadas a YYYY-MM-DD: 'created' trae hora+zona, 'duedate' ya viene
    // como fecha sola. Se usan al importar para dar fecha inicial a la
    // tarea — nunca al actualizar estado.
    creado: issue.fields.created ? issue.fields.created.slice(0, 10) : null,
    vence: issue.fields.duedate ?? null,
    // Texto de la opción elegida en "Tipo de Asistencia" (ej. "RutasWin"),
    // o null si el issue no lo tiene / el espacio no usa ese campo.
    tipo_asistencia: issue.fields[campoTipo]?.value ?? null,
  }));
}

function responderErrorJira(res, e) {
  if (e instanceof ErrorJira) return res.status(e.status).json({ error: e.message });
  return res.status(502).json({ error: 'No se pudo conectar con Jira: ' + e.message });
}

// GET /api/jira/issues?correo=...&espacio=asistencia|tarea
// Fase 1 - parte 1: SOLO trae y devuelve. No crea tareas, no toca la base,
// no usa la tabla incidencia (a propósito).
jiraRouter.get('/issues', identidad, async (req, res) => {
  const { correo, espacio, clavesSeguidas } = req.query;

  if (!correo) return res.status(400).json({ error: 'correo es obligatorio' });
  if (!VARIABLE_PROJECT_KEY[espacio]) {
    return res.status(400).json({ error: `espacio debe ser uno de: ${Object.keys(VARIABLE_PROJECT_KEY).join(', ')}` });
  }

  const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
  const projectKey = process.env[VARIABLE_PROJECT_KEY[espacio]];
  if (!JIRA_URL || !JIRA_EMAIL || !JIRA_API_TOKEN || !projectKey) {
    return res.status(500).json({ error: 'Jira no está configurado en el servidor (revisa el archivo .env).' });
  }

  const auth = autenticacionBasica(JIRA_EMAIL, JIRA_API_TOKEN);

  try {
    // 1) Jira filtra "assignee" por accountId, no por correo directo — hay
    // que resolverlo primero.
    const respUsuario = await fetch(`${JIRA_URL}/rest/api/3/user/search?query=${encodeURIComponent(correo)}`, {
      headers: { Authorization: auth, Accept: 'application/json' },
    });
    if (respUsuario.status === 401) return res.status(401).json({ error: 'Credenciales de Jira inválidas.' });
    if (!respUsuario.ok) return res.status(502).json({ error: 'No se pudo consultar el usuario en Jira.' });

    const usuarios = await respUsuario.json();
    if (!usuarios.length) {
      return res.status(404).json({ error: `No se encontró un usuario de Jira con el correo "${correo}".` });
    }
    const accountId = usuarios[0].accountId;

    // 2) Issues pendientes (no cerrados) de ese assignee en ese proyecto.
    // statusCategory != Done, no un nombre de estado fijo: cada proyecto de
    // Jira puede nombrar sus estados distinto, pero las 3 categorías
    // (To Do / In Progress / Done) son siempre las mismas.
    // priority ASC: Jira ordena por su secuencia interna (Más alta=1 ...
    // Más baja=5), así que ASC deja primero lo más urgente.
    //
    // clavesSeguidas (opcional): jira_key de tareas YA importadas que
    // localmente todavía no están Finalizadas. Sin esto, un issue que Jira
    // ya marcó Done desaparecería de la búsqueda (que por defecto excluye
    // Done) y "Sincronizar con Jira" nunca detectaría que hay que pasar esa
    // tarea a Finalizado localmente. No se agregan TODAS las Done de Jira
    // (ensuciaría "Nuevas" con historial nunca importado) — solo las que ya
    // seguimos.
    const clavesValidas = filtrarClavesValidas(clavesSeguidas);
    const condicionEstado = clavesValidas.length
      ? `(statusCategory != Done OR key in (${clavesValidas.map((k) => `"${k}"`).join(', ')}))`
      : 'statusCategory != Done';
    const jql = `project = "${projectKey}" AND assignee = "${accountId}" AND ${condicionEstado} ORDER BY priority ASC, created ASC`;

    res.json(await buscarIssues(jql));
  } catch (e) {
    responderErrorJira(res, e);
  }
});

// GET /api/jira/url-base: solo la dirección de Jira (JIRA_URL del .env), para
// que el frontend arme el enlace "ver en Jira" de una tarea importada. Nunca
// expone credenciales. url null si Jira no está configurado.
jiraRouter.get('/url-base', identidad, (req, res) => {
  const url = (process.env.JIRA_URL || '').replace(/\/+$/, '');
  res.json({ url: url || null });
});

// GET /api/jira/claves-eliminadas?claves=PA-1,PA-2 (solo PM)
// De las claves que seguimos y que la búsqueda NO devolvió, ¿cuáles ya no
// existen en Jira? Se pregunta issue por issue: solo un 404 = eliminada. Si
// existe (p. ej. cambió de organización o de espacio) NO se informa, para no
// ofrecer borrar algo que sigue vivo. No se usa JQL "key in (...)" porque
// Jira rechaza la consulta entera si alguna clave no existe.
jiraRouter.get('/claves-eliminadas', identidad, soloPM, async (req, res) => {
  const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_EMAIL || !JIRA_API_TOKEN) {
    return res.status(500).json({ error: 'Jira no está configurado en el servidor (revisa el archivo .env).' });
  }
  const auth = autenticacionBasica(JIRA_EMAIL, JIRA_API_TOKEN);
  const claves = filtrarClavesValidas(req.query.claves);
  try {
    const resultados = await Promise.all(claves.map(async (clave) => {
      const resp = await fetch(`${JIRA_URL}/rest/api/3/issue/${encodeURIComponent(clave)}?fields=summary`, {
        headers: { Authorization: auth, Accept: 'application/json' },
      });
      if (resp.status === 401) throw new ErrorJira(401, 'Credenciales de Jira inválidas.');
      if (resp.status === 404) return clave;
      if (!resp.ok) throw new ErrorJira(502, `Jira respondió ${resp.status} al consultar ${clave}.`);
      return null;
    }));
    res.json(resultados.filter(Boolean));
  } catch (e) {
    responderErrorJira(res, e);
  }
});

// GET /api/jira/asistencias-cliente?clienteId=...&clavesSeguidas=...
// Módulo por Cliente: TODAS las asistencias abiertas del espacio de
// asistencias (PA) de la Organización de Jira del cliente, sin filtrar por
// responsable ni producto. Solo PM (decide qué entra al tablero).
// clavesSeguidas: mismo truco que /issues para detectar las que Jira ya cerró.
jiraRouter.get('/asistencias-cliente', identidad, soloPM, async (req, res) => {
  const { clienteId, clavesSeguidas } = req.query;
  const cliente = db.prepare('SELECT * FROM cliente WHERE id = ?').get(clienteId);
  if (!cliente) return res.status(404).json({ error: 'Cliente no encontrado.' });
  if (!cliente.organizacion_jira) {
    return res.status(400).json({ error: `El cliente "${cliente.nombre}" no tiene Organización de Jira configurada (Administración › Clientes).` });
  }

  const { JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;
  const projectKey = process.env[VARIABLE_PROJECT_KEY.asistencia];
  if (!JIRA_URL || !JIRA_EMAIL || !JIRA_API_TOKEN || !projectKey) {
    return res.status(500).json({ error: 'Jira no está configurado en el servidor (revisa el archivo .env).' });
  }

  // Comillas escapadas: el nombre de la organización va dentro del JQL.
  const organizacion = cliente.organizacion_jira.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const clavesValidas = filtrarClavesValidas(clavesSeguidas);
  const condicionEstado = clavesValidas.length
    ? `(statusCategory != Done OR key in (${clavesValidas.map((k) => `"${k}"`).join(', ')}))`
    : 'statusCategory != Done';
  const jql = `project = "${projectKey}" AND Organizations = "${organizacion}" AND ${condicionEstado} ORDER BY created DESC`;

  try {
    const issues = await buscarIssues(jql);
    // Aplicación detectada contra TODO el catálogo (regla única en
    // mapeoAplicacionJira.js). Si el proyecto destino tiene productos
    // vinculados y la detectada no está entre ellos, lo resuelve el frontend
    // (es quien sabe a qué proyecto se importa).
    const sistemas = db.prepare('SELECT id, nombre FROM sistema').all();
    res.json(issues.map((issue) => {
      const sistema = sistemaDeTipoAsistencia(issue.tipo_asistencia, sistemas);
      return { ...issue, sistema_id: sistema?.id ?? null, sistema_nombre: sistema?.nombre ?? null };
    }));
  } catch (e) {
    responderErrorJira(res, e);
  }
});

