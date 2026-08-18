import { ref } from 'vue';
import { api } from '../api.js';

// Estado global tipo singleton (mismo patrón que useSesion.js): cualquier
// componente que importe esto comparte la MISMA referencia reactiva. Así el
// banner, el botón en el cronograma y el botón en la bitácora se mantienen
// sincronizados sin pasar props ni emitir eventos entre ellos.
const tareasMarcadas = ref([]); // hasta 2, del usuario logueado
const cargado = ref(false); // evita que el banner parpadee antes de la primera carga

// Estado del modal único ("qué pasó con esta tarea" / "elige cuál sueltas").
const eligiendoCualSoltar = ref(false);
const tareaParaSoltar = ref(null); // tarea sobre la que se pregunta ahora
const tareaPendienteDeMarcar = ref(null); // si venimos del caso "ya tienes 2"

// Última tarea actualizada por marcar/soltar (para que un drawer abierto
// pueda refrescar su propia copia local sin tener que recargar todo).
const ultimaTareaActualizada = ref(null);

// Se incrementa en cada marcar/soltar exitoso: los grids activos lo observan
// para refrescarse, sin importar desde dónde se disparó la acción.
const version = ref(0);

export function useTrabajandoAhora() {
  async function cargar() {
    tareasMarcadas.value = await api.tareas.trabajandoAhora();
    cargado.value = true;
  }

  function limpiar() {
    tareasMarcadas.value = [];
    cargado.value = false;
    eligiendoCualSoltar.value = false;
    tareaParaSoltar.value = null;
    tareaPendienteDeMarcar.value = null;
  }

  async function pedirMarcar(tarea) {
    try {
      const actualizada = await api.tareas.marcarTrabajando(tarea.id);
      ultimaTareaActualizada.value = actualizada;
      version.value += 1;
      await cargar();
    } catch (e) {
      if (e.cuerpo?.tareasMarcadas) {
        tareaPendienteDeMarcar.value = tarea;
        eligiendoCualSoltar.value = true;
      } else {
        alert(e.message);
      }
    }
  }

  function pedirSoltar(tarea) {
    tareaParaSoltar.value = tarea;
  }

  // El usuario, en el chooser de "ya tienes 2", elige cuál de las 2 suelta.
  function elegirCualSoltar(tarea) {
    eligiendoCualSoltar.value = false;
    tareaParaSoltar.value = tarea;
  }

  async function confirmarSoltar(resultado, estadoPausa) {
    const tarea = tareaParaSoltar.value;
    const actualizada = await api.tareas.soltarTrabajando(tarea.id, resultado, estadoPausa);
    ultimaTareaActualizada.value = actualizada;
    version.value += 1;
    tareaParaSoltar.value = null;
    await cargar();

    // Si esto vino del flujo "ya tienes 2 marcadas", ahora sí se reintenta
    // marcar la tarea nueva que el usuario quería originalmente.
    if (tareaPendienteDeMarcar.value) {
      const pendiente = tareaPendienteDeMarcar.value;
      tareaPendienteDeMarcar.value = null;
      await pedirMarcar(pendiente);
    }
  }

  function cancelarSoltar() {
    eligiendoCualSoltar.value = false;
    tareaParaSoltar.value = null;
    tareaPendienteDeMarcar.value = null;
  }

  return {
    tareasMarcadas,
    cargado,
    eligiendoCualSoltar,
    tareaParaSoltar,
    ultimaTareaActualizada,
    version,
    cargar,
    limpiar,
    pedirMarcar,
    pedirSoltar,
    elegirCualSoltar,
    confirmarSoltar,
    cancelarSoltar,
  };
}
