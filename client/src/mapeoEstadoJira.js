// Mapea el nombre de estado que trae un issue de Jira al catálogo interno de
// estados de tarea (Fase 1 - importar de Jira). Centralizado aquí para que
// agregar variantes (otros workflows, otros idiomas) sea un cambio en un
// solo lugar, sin tocar la lógica de importación.
// Nombres reales observados en los proyectos TA y PA de esta instancia
// (mayoría en español) + sus equivalentes en inglés, por si algún workflow
// futuro los usa. "Pendiente" en PA cae en categoría "En curso" de Jira (raro,
// decisión de su workflow), por eso este mapeo va por NOMBRE, no por
// statusCategory — el nombre literal es la fuente de verdad aquí.
const EQUIVALENCIAS = {
  done: 'Finalizado',
  finalizada: 'Finalizado',
  finalizado: 'Finalizado',
  'en tester': 'Pruebas',
  'in testing': 'Pruebas',
  testing: 'Pruebas',
  abierta: 'Pendiente',
  open: 'Pendiente',
  'to do': 'Pendiente',
  pendiente: 'Pendiente',
  'tareas por hacer': 'Pendiente',
  reabierta: 'Pendiente',
};

// Regla de oro: nunca debe tronar ni dejar la tarea sin estado. Un nombre
// vacío/nulo/no reconocido cae siempre en un default seguro.
export function mapearEstadoJira(nombreJira) {
  if (!nombreJira || typeof nombreJira !== 'string') return 'Pendiente';

  const normalizado = nombreJira.trim().toLowerCase();
  if (EQUIVALENCIAS[normalizado]) return EQUIVALENCIAS[normalizado];

  // Cualquier otro estado "en trabajo" (In Progress, En Curso, etc.) que no
  // sea Done/Abierta/Open/Pruebas.
  return 'En Curso';
}
