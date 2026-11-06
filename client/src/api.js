// Cliente fetch hacia /api. Analogía: es tu HttpClient tipado de .NET,
// pero como funciones planas en vez de una clase con inyección de dependencias.
import { useSesion } from './composables/useSesion.js';
import { usePermisos } from './composables/usePermisos.js';

async function peticion(ruta, opciones = {}) {
  // Identidad del usuario logueado (Paso 4 - parte 3): el backend la usa
  // para saber quién pide qué y aplicar los permisos de rol. Se manda en
  // TODAS las llamadas (aunque varios GET no la exijan) para no repartir
  // esta lógica método por método.
  const { usuario } = useSesion();
  const headers = { 'Content-Type': 'application/json' };
  if (usuario.value?.correo) headers['X-Usuario-Correo'] = usuario.value.correo;
  // Módulo por Cliente: el backend separa los datos de cada modo con esto
  // (ver server/modo.js). Para no-PM el backend fuerza CLIENTE igualmente.
  const { esModoCliente } = usePermisos();
  headers['X-Modo'] = esModoCliente.value ? 'CLIENTE' : 'PRODUCTO';

  const res = await fetch(`/api${ruta}`, {
    headers,
    ...opciones,
  });

  // Se lee como texto primero: una respuesta sin cuerpo (sea 204, 201 sin
  // body, etc.) no debe intentar parsearse como JSON y tronar con
  // "Unexpected end of JSON input". Si además no es JSON válido (ej. una
  // página de error HTML), tampoco debe tronar: se trata como "sin cuerpo".
  const texto = await res.text();
  let cuerpo = null;
  if (texto) {
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      cuerpo = null;
    }
  }

  if (!res.ok) {
    // 403 siempre debe verse claro para el usuario, nunca fallar en
    // silencio — se usa el mensaje del backend si vino, si no uno genérico.
    const mensaje = res.status === 403
      ? (cuerpo?.error || 'No tienes permiso para esta acción.')
      : (cuerpo?.error || `Error ${res.status}`);
    const error = new Error(mensaje);
    // Algunos endpoints (ej. marcar-trabajando con 409) mandan datos extra
    // en el cuerpo del error, útiles para que el frontend decida qué hacer
    // en vez de solo mostrar el mensaje.
    error.cuerpo = cuerpo;
    throw error;
  }
  return cuerpo;
}

export const api = {
  sistemas: {
    listar: () => peticion('/sistemas'),
    cronograma: (id) => peticion(`/sistemas/${id}/tareas`),
  },

  proyectos: {
    listar: (sistemaId) => peticion(`/proyectos${sistemaId ? `?sistema_id=${sistemaId}` : ''}`),
    obtener: (id) => peticion(`/proyectos/${id}`),
    crear: (datos) => peticion('/proyectos', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/proyectos/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/proyectos/${id}`, { method: 'DELETE' }),
    vincularSistema: (id, sistemaId) =>
      peticion(`/proyectos/${id}/sistemas`, { method: 'POST', body: JSON.stringify({ sistema_id: sistemaId }) }),
    desvincularSistema: (id, sistemaId) =>
      peticion(`/proyectos/${id}/sistemas/${sistemaId}`, { method: 'DELETE' }),
  },

  tareas: {
    crear: (datos) => peticion('/tareas', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/tareas/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/tareas/${id}`, { method: 'DELETE' }),
    jiraImportadas: () => peticion('/tareas/jira-importadas'),
    miDia: () => peticion('/tareas/mi-dia'),
    miDaily: (desde) => peticion(`/tareas/mi-daily?desde=${encodeURIComponent(desde)}`),
    dailyEquipo: (desde) => peticion(`/tareas/daily-equipo?desde=${encodeURIComponent(desde)}`),
    misLibres: () => peticion('/tareas/mis-libres'),
    porVencer: () => peticion('/tareas/por-vencer'),
    trabajandoAhora: () => peticion('/tareas/trabajando-ahora'),
    marcarTrabajando: (id) => peticion(`/tareas/${id}/marcar-trabajando`, { method: 'POST' }),
    soltarTrabajando: (id, resultado, estadoPausa) =>
      peticion(`/tareas/${id}/soltar-trabajando`, { method: 'POST', body: JSON.stringify({ resultado, estadoPausa }) }),
  },

  jira: {
    urlBase: () => peticion('/jira/url-base'),
    clavesEliminadas: (claves) => peticion(`/jira/claves-eliminadas?claves=${encodeURIComponent(claves.join(','))}`),
    asistenciasCliente: (clienteId, clavesSeguidas) => {
      const params = new URLSearchParams({ clienteId });
      if (clavesSeguidas?.length) params.set('clavesSeguidas', clavesSeguidas.join(','));
      return peticion(`/jira/asistencias-cliente?${params.toString()}`);
    },
    issues: (correo, espacio, clavesSeguidas) => {
      const params = new URLSearchParams({ correo, espacio });
      if (clavesSeguidas?.length) params.set('clavesSeguidas', clavesSeguidas.join(','));
      return peticion(`/jira/issues?${params.toString()}`);
    },
  },

  avances: {
    listar: (tareaId) => peticion(`/tareas/${tareaId}/avances`),
    crear: (tareaId, datos) => peticion(`/tareas/${tareaId}/avances`, { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/avances/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/avances/${id}`, { method: 'DELETE' }),
    resumen: ({ desde, hasta, alcance, proyectoId, sistemaId, clienteId }) => {
      const params = new URLSearchParams({ desde, hasta, alcance });
      if (proyectoId) params.set('proyectoId', proyectoId);
      if (sistemaId) params.set('sistemaId', sistemaId);
      if (clienteId) params.set('clienteId', clienteId);
      return peticion(`/avances/resumen?${params.toString()}`);
    },
  },

  estados: {
    listar: () => peticion('/estados'),
    crear: (datos) => peticion('/estados', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/estados/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/estados/${id}`, { method: 'DELETE' }),
  },

  clientes: {
    listar: () => peticion('/clientes'),
    tablero: () => peticion('/clientes/tablero'),
    cronograma: (id) => peticion(`/clientes/${id}/tareas`),
    crear: (datos) => peticion('/clientes', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/clientes/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/clientes/${id}`, { method: 'DELETE' }),
  },

  responsables: {
    listar: () => peticion('/responsables'),
    crear: (datos) => peticion('/responsables', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/responsables/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/responsables/${id}`, { method: 'DELETE' }),
    equipo: () => peticion('/responsables/equipo'),
  },
};
