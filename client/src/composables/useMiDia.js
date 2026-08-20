import { ref, computed } from 'vue';
import { api } from '../api.js';
import { hoyISO } from '../fechas.js';

// Singleton (mismo patrón que useTrabajandoAhora.js): AppLayout.vue lo carga
// una vez al entrar a la app (para el banner), y MiDia.vue reutiliza ESTA
// MISMA referencia reactiva — así guardar un avance ahí actualiza el banner
// al instante, sin recargar ni duplicar el fetch.
const tareas = ref([]); // tareas En Curso del usuario + su último avance
const cargado = ref(false);

export function useMiDia() {
  async function cargar() {
    tareas.value = await api.tareas.miDia();
    cargado.value = true;
  }

  function limpiar() {
    tareas.value = [];
    cargado.value = false;
  }

  function tieneAvanceHoy(t) {
    return t.ultimoAvance?.fecha === hoyISO();
  }

  // Creada hoy mismo: recién nacida, todavía no hay nada que reportar.
  function creadaHoy(t) {
    return t.creado_en?.slice(0, 10) === hoyISO();
  }

  // Tareas En Curso que TODAVÍA no tienen un avance con fecha de hoy, y que
  // ya llevan al menos 1 día creadas (si se creó hoy, no aplica exigir
  // reporte de avance el mismo día).
  const pendientes = computed(() => tareas.value.filter((t) => !tieneAvanceHoy(t) && !creadaHoy(t)));

  return { tareas, cargado, pendientes, cargar, limpiar, tieneAvanceHoy };
}
