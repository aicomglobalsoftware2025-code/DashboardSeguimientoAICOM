import { ref } from 'vue';
import { api } from '../api.js';

// Enlace a un issue de Jira desde una tarea con jira_key (PA-…, TA-…).
// La URL base de Jira vive en el .env del SERVIDOR, así que se pide una sola
// vez a /api/jira/url-base y se guarda a nivel de módulo (singleton): todos
// los componentes comparten la misma copia, como una caché estática en .NET.
const urlBase = ref(null);
let pedida = false;

function cargarUnaVez() {
  if (pedida) return;
  pedida = true;
  api.jira.urlBase()
    .then((r) => { urlBase.value = r.url || null; })
    .catch(() => { pedida = false; }); // si falla, se reintenta en el próximo uso
}

export function useJiraUrl() {
  cargarUnaVez();
  // null mientras no haya URL o la tarea no venga de Jira: el enlace no se pinta.
  function urlDeIssue(jiraKey) {
    return urlBase.value && jiraKey ? `${urlBase.value}/browse/${encodeURIComponent(jiraKey)}` : null;
  }
  return { urlDeIssue };
}
