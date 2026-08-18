// Mapea el nombre de estado que trae un issue de Jira al catálogo interno de
// estados de tarea (Fase 1 - importar de Jira). Centralizado aquí para que
// agregar variantes (otros workflows, otros idiomas) sea un cambio en un
// solo lugar, sin tocar la lógica de importación.
const EQUIVALENCIAS = {
  done: 'Finalizado',
  'en tester': 'Pruebas',
  'in testing': 'Pruebas',
  testing: 'Pruebas',
  abierta: 'Pendiente',
  open: 'Pendiente',
  'to do': 'Pendiente',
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
