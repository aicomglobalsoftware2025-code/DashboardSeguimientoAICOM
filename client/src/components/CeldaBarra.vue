<script setup>
import { computed } from 'vue';
import { indiceColumna } from '../fechas.js';

// Dibuja la barra de una tarea como celdas <td> de una fila de tabla: una
// celda vacía de relleno antes, una celda coloreada con colspan = duración
// (la barra en sí), y otra de relleno después. Así el navegador alinea la
// barra exactamente con las columnas de día del encabezado, igual que en Excel.
const props = defineProps({
  tarea: { type: Object, required: true },
  dias: { type: Array, required: true },
  color: { type: String, required: true },
});

const rango = computed(() => {
  if (!props.tarea.inicio || !props.tarea.fin) return null;
  const inicio = indiceColumna(props.dias, props.tarea.inicio, 'inicio');
  const fin = indiceColumna(props.dias, props.tarea.fin, 'fin');
  if (inicio === -1 || fin === -1 || fin < inicio) return null;
  return { inicio, largo: fin - inicio + 1 };
});
</script>

<template>
  <td v-if="!rango" :colspan="dias.length" class="celda-vacia"></td>
  <template v-else>
    <td v-if="rango.inicio > 0" :colspan="rango.inicio" class="celda-vacia"></td>
    <td :colspan="rango.largo" class="barra" :style="{ backgroundColor: color }" :title="`${tarea.titulo}: ${tarea.inicio} → ${tarea.fin}`"></td>
    <td v-if="rango.inicio + rango.largo < dias.length" :colspan="dias.length - rango.inicio - rango.largo" class="celda-vacia"></td>
  </template>
</template>

<style scoped>
.celda-vacia {
  border-left: none;
  border-right: none;
}
.barra {
  border-radius: 4px;
  height: 1.4rem;
}
</style>
