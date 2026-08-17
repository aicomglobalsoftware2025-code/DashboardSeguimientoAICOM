// Cliente fetch hacia /api. Analogía: es tu HttpClient tipado de .NET,
// pero como funciones planas en vez de una clase con inyección de dependencias.
async function peticion(ruta, opciones = {}) {
  const res = await fetch(`/api${ruta}`, {
    headers: { 'Content-Type': 'application/json' },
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
    throw new Error(cuerpo?.error || `Error ${res.status}`);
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
  },

  estados: {
    listar: () => peticion('/estados'),
    crear: (datos) => peticion('/estados', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/estados/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/estados/${id}`, { method: 'DELETE' }),
  },

  responsables: {
    listar: () => peticion('/responsables'),
    crear: (datos) => peticion('/responsables', { method: 'POST', body: JSON.stringify(datos) }),
    actualizar: (id, datos) => peticion(`/responsables/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
    borrar: (id) => peticion(`/responsables/${id}`, { method: 'DELETE' }),
  },
};
