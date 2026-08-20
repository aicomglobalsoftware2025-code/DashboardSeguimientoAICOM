// Agrupamiento del daily en sus 4 secciones fijas por estado — la MISMA
// definición que usan tanto el reporte individual "Generar mi daily"
// (ModalMiDaily.vue) como el Tablero de Dailies (TableroDailies.vue), para
// no tener el criterio de "qué estado cae en qué sección" duplicado.
export const SECCIONES_DAILY = [
  { titulo: 'Iniciades', estados: ['En Curso'] },
  { titulo: 'Finalitzades', estados: ['Finalizado'] },
  { titulo: 'Previsió', estados: ['Pendiente'] },
  { titulo: 'En espera', estados: ['Stand By', 'Pruebas'] },
];

// Reparte una lista de tareas (respuesta de /mi-daily o /daily-equipo) en las
// 4 secciones. Devuelve SIEMPRE las 4, aunque alguna quede vacía.
function agruparPorSeccion(tareas) {
  return SECCIONES_DAILY.map((s) => ({
    titulo: s.titulo,
    tareas: tareas.filter((t) => s.estados.includes(t.estado_nombre)),
  }));
}

// Separa en bloque PROYECTOS (es_libre=0) y TAREAS libres (es_libre=1), cada
// uno ya repartido en sus 4 secciones.
export function armarDaily(tareas) {
  return {
    proyectos: agruparPorSeccion(tareas.filter((t) => !t.es_libre)),
    libres: agruparPorSeccion(tareas.filter((t) => t.es_libre)),
  };
}

// Sin nada en ninguna de las 8 secciones (4 x 2 bloques): no hay nada que
// reportar ese día.
export function sinActividad(daily) {
  return [...daily.proyectos, ...daily.libres].every((s) => s.tareas.length === 0);
}
