// Catálogo de estados de una tarea, con su color de la leyenda de CLAUDE.md.
// Analogía: como un enum en C# más un diccionario de colores para la UI.
export const ESTADOS = [
  { valor: 'pendiente', etiqueta: 'Pendiente', color: 'var(--gris)' },
  { valor: 'en_curso', etiqueta: 'En curso', color: 'var(--ambar)' },
  { valor: 'finalizado', etiqueta: 'Finalizado', color: 'var(--verde)' },
  { valor: 'bloqueado', etiqueta: 'Bloqueado', color: 'var(--rojo)' },
];

export function colorEstado(valor) {
  return ESTADOS.find((e) => e.valor === valor)?.color ?? 'var(--gris)';
}

export function etiquetaEstado(valor) {
  return ESTADOS.find((e) => e.valor === valor)?.etiqueta ?? valor;
}
