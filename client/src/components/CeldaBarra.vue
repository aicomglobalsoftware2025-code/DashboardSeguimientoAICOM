<script setup>
import { computed } from 'vue';
import { rangoVisibleBarra } from '../fechas.js';

// Dibuja la barra de una tarea como celdas <td> de una fila de tabla: una
// celda vacía de relleno antes, una celda coloreada con colspan = duración
// (la barra en sí), y otra de relleno después. Así el navegador alinea la
// barra exactamente con las columnas de día del encabezado, igual que en Excel.
const props = defineProps({
  tarea: { type: Object, required: true },
  dias: { type: Array, required: true },
  color: { type: String, required: true },
  // Índice de la columna de "hoy" dentro de `dias`, o -1 si hoy no está en
  // la ventana visible. Se usa para resaltar esa columna en las zonas vacías.
  hoyIndice: { type: Number, default: -1 },
});

// rangoVisibleBarra ya recorta la tarea a los bordes de la ventana visible
// (nunca la esconde); ver client/src/fechas.js.
const rango = computed(() => rangoVisibleBarra(props.dias, props.tarea));

// Divide un tramo [desde, hasta) en segmentos "vacío"/"hoy", partiendo en la
// columna de hoy si cae dentro del tramo. La barra en sí NO se parte aunque
// hoy caiga dentro: el color del estado ya distingue esa fila, y partirla
// ensuciaría ese color con la marca de "hoy".
function segmentosVacios(desde, hasta) {
  const partes = [];
  let cursor = desde;
  while (cursor < hasta) {
    if (cursor === props.hoyIndice) {
      partes.push({ tipo: 'hoy', colspan: 1 });
      cursor += 1;
    } else {
      let fin = cursor + 1;
      while (fin < hasta && fin !== props.hoyIndice) fin += 1;
      partes.push({ tipo: 'vacia', colspan: fin - cursor });
      cursor = fin;
    }
  }
  return partes;
}

const segmentos = computed(() => {
  const total = props.dias.length;
  if (!rango.value) return segmentosVacios(0, total);
  return [
    ...segmentosVacios(0, rango.value.inicio),
    { tipo: 'barra', colspan: rango.value.largo },
    ...segmentosVacios(rango.value.inicio + rango.value.largo, total),
  ];
});
</script>

<template>
  <template v-for="(seg, i) in segmentos" :key="i">
    <td v-if="seg.tipo === 'barra'" :colspan="seg.colspan" class="barra" :style="{ backgroundColor: color }" :title="`${tarea.titulo}: ${tarea.inicio} → ${tarea.fin}`"></td>
    <td v-else :colspan="seg.colspan" class="celda-vacia" :class="{ 'celda-hoy': seg.tipo === 'hoy' }"></td>
  </template>
</template>

<style scoped>
.celda-vacia {
  border-left: none;
  border-right: none;
}
.celda-hoy {
  background: var(--accent-suave);
}
.barra {
  height: 100%;
  padding: 0;
}
</style>
