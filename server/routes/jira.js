import { Router } from 'express';
import { identidad } from '../middleware/identidad.js';

export const jiraRouter = Router();

// "Espacio" = proyecto de Jira distinto según el tipo de trabajo. La project
// key de cada uno vive en .env, nunca en el código.
const VARIABLE_PROJECT_KEY = {
  asistencia: 'JIRA_PROJECT_KEY_ASISTENCIA',
  tarea: 'JIRA_PROJECT_KEY_TAREA',
};

function autenticacionBasica(email, token) {
  return 'Basic ' + Buffer.from(`${email}:${token}`).toString('base64');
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
    const clavesValidas = (clavesSeguidas || '')
      .split(',')
      .map((k) => k.trim())
      .filter((k) => /^[A-Za-z][A-Za-z0-9]*-\d+$/.test(k));
    const condicionEstado = clavesValidas.length
      ? `(statusCategory != Done OR key in (${clavesValidas.map((k) => `"${k}"`).join(', ')}))`
      : 'statusCategory != Done';
    const jql = `project = "${projectKey}" AND assignee = "${accountId}" AND ${condicionEstado} ORDER BY priority ASC, created ASC`;

    // Endpoint NUEVO (/search/jql): pagina con nextPageToken, no con
    // startAt/total como el clásico /search (deprecado en esta instancia).
    const issues = [];
    let nextPageToken;
    do {
      const cuerpo = { jql, fields: ['summary', 'status', 'priority', 'created', 'duedate'], maxResults: 100 };
      if (nextPageToken) cuerpo.nextPageToken = nextPageToken;

      const respBusqueda = await fetch(`${JIRA_URL}/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(cuerpo),
      });

      if (respBusqueda.status === 401) return res.status(401).json({ error: 'Credenciales de Jira inválidas.' });
      if (!respBusqueda.ok) {
        const detalle = await respBusqueda.json().catch(() => ({}));
        return res.status(400).json({ error: detalle.errorMessages?.[0] || 'Jira rechazó la búsqueda (revisa el project key en .env).' });
      }

      const datos = await respBusqueda.json();
      issues.push(...datos.issues);
      nextPageToken = datos.isLast ? null : datos.nextPageToken;
    } while (nextPageToken);

    res.json(issues.map((issue) => ({
      jira_key: issue.key,
      titulo: issue.fields.summary,
      estado: issue.fields.status?.name ?? null,
      prioridad: issue.fields.priority?.name ?? null,
      url: `${JIRA_URL}/browse/${issue.key}`,
      // Recortadas a YYYY-MM-DD: 'created' trae hora+zona, 'duedate' ya viene
      // como fecha sola. Se usan al importar para dar fecha inicial a la
      // tarea (ver ModalSincronizarJira.vue) — nunca al actualizar estado.
      creado: issue.fields.created ? issue.fields.created.slice(0, 10) : null,
      vence: issue.fields.duedate ?? null,
    })));
  } catch (e) {
    res.status(502).json({ error: 'No se pudo conectar con Jira: ' + e.message });
  }
});
