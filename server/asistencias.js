// Módulo por Cliente: qué es una "asistencia" vs una "tarea de proyecto".
// Criterio único (derivado, sin columna en BD): una asistencia es una tarea
// importada del espacio de asistencias de Jira, o sea, su jira_key empieza
// por el project key de ese espacio (JIRA_PROJECT_KEY_ASISTENCIA, ej. "PA").
// Todo lo demás (creada a mano o importada de TA) es tarea de proyecto.
// Se lee del .env en cada llamada (el .env se carga después de los imports).

function prefijoAsistencia() {
  const clave = (process.env.JIRA_PROJECT_KEY_ASISTENCIA || 'PA').toUpperCase();
  // Va incrustado en SQL: solo se aceptan letras/números (formato de project key).
  return /^[A-Z][A-Z0-9]*$/.test(clave) ? clave : 'PA';
}

// Fragmento SQL: true si la tarea (alias `alias`) es asistencia.
export function condicionEsAsistencia(alias = 't') {
  return `(${alias}.jira_key LIKE '${prefijoAsistencia()}-%')`;
}

// Misma regla en JS, para clasificar filas ya leídas.
export function esAsistencia(tarea) {
  return typeof tarea.jira_key === 'string' && tarea.jira_key.toUpperCase().startsWith(`${prefijoAsistencia()}-`);
}
