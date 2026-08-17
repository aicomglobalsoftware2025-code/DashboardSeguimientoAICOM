import { computed } from 'vue';
import { useSesion } from './useSesion.js';

// Único lugar donde se decide qué puede hacer cada rol (Paso 4, parte 2).
// Todo lo demás importa esPM en vez de comparar `usuario.rol === 'PM'` suelto
// por el código — si el día de mañana hay más roles o más permisos, se
// agregan acá y no hay que rastrear comparaciones desperdigadas.
//
// Esto es SOLO frontend (oculta/deshabilita UI). El backend todavía acepta
// las mismas peticiones de cualquiera — eso se cierra en la parte 3.
export function usePermisos() {
  const { usuario } = useSesion();
  const esPM = computed(() => usuario.value?.rol === 'PM');
  return { esPM };
}
