<script setup>
import { ref, computed } from 'vue';
import { rangoVisibleBarra, indiceColumna } from '../fechas.js';
import { api } from '../api.js';
import { usePermisos } from '../composables/usePermisos.js';

const { esPM } = usePermisos();

// Dibuja la barra de una tarea como celdas <td> de una fila de tabla: una
// celda vacía de relleno antes, una celda coloreada con colspan = duración
// (la barra en sí), y otra de relleno después. Así el navegador alinea la
// barra exactamente con las columnas de día del encabezado, igual que en Excel.
//
// También maneja el arrastre de la barra (mover / estirar inicio / estirar
// fin) con eventos de puntero nativos. A diferencia de FilaTarea/GridSeguimiento
// (presentacionales, todo lo mandan hacia arriba), aquí SÍ se llama a la API
// directamente: el guardado optimista necesita control inmediato y síncrono
// de su propio estado local de "vista previa" mientras se arrastra, y de
// revertirlo si el guardado falla, sin esperar una vuelta completa al padre.
const props = defineProps({
  tarea: { type: Object, required: true },
  dias: { type: Array, required: true },
  color: { type: String, required: true },
  // Índice de la columna de "hoy" dentro de `dias`, o -1 si hoy no está en
  // la ventana visible. Se usa para resaltar esa columna en las zonas vacías.
  hoyIndice: { type: Number, default: -1 },
});

const emit = defineEmits(['cambio', 'clic']);

// Ancho de columna en píxeles: DEBE coincidir con el <col style="width: 30px">
// del <colgroup> en GridSeguimiento.vue — es lo que traduce desplazamiento
// en píxeles a número de días arrastrados.
const ANCHO_COLUMNA_DIA = 30;
const ZONA_BORDE_PX = 8;
// Umbral clic-vs-arrastre: por debajo de esto, el gesto se trata como un
// clic quieto (abre la bitácora, no toca fechas) en vez de un arrastre real.
// 6px en vez de un valor más chico porque el pulso de la mano ya mueve el
// puntero unos px incluso en un clic normal.
const UMBRAL_ARRASTRE_PX = 6;

// Índices REALES (sin recortar) de inicio/fin dentro de la ventana visible.
// Si son null, la tarea está recortada (su fecha real cae fuera de lo que se
// ve) o no tiene fechas: en ambos casos no se puede arrastrar, porque el
// borde verdadero no está a la vista.
const indicesReales = computed(() => {
  if (!props.tarea.inicio || !props.tarea.fin || props.dias.length === 0) return null;
  const inicioIdx = indiceColumna(props.dias, props.tarea.inicio, 'inicio');
  const finIdx = indiceColumna(props.dias, props.tarea.fin, 'fin');
  if (inicioIdx === -1 || finIdx === -1 || finIdx < inicioIdx) return null;
  return { inicioIdx, finIdx };
});

// `arrastre` guarda la última posición conocida para PINTAR la barra — a
// propósito se queda con el valor optimista después de guardar (no se limpia
// solo por terminar el gesto), así no parpadea de vuelta a la posición vieja
// mientras se espera el refresco del padre. `arrastrando` es la bandera de
// "¿el gesto sigue activo ahora mismo?": esa SÍ se resetea siempre al soltar
// o cancelar. Antes eran la misma variable, y como `arrastre` nunca se
// limpiaba, un simple pointermove de hover (sin botón presionado) después de
// un arrastre exitoso se seguía interpretando como arrastre en curso,
// corriendo la barra sola con solo mover el mouse.
const arrastre = ref(null);
const arrastrando = ref(false);
const zonaHover = ref(null); // 'inicio' | 'fin' | 'mover' | null, solo para el cursor

// rangoVisibleBarra ya recorta la tarea a los bordes de la ventana visible
// (nunca la esconde); ver client/src/fechas.js. Mientras se arrastra, se usa
// la vista previa local en su lugar.
const rango = computed(() => {
  if (arrastre.value) {
    return { inicio: arrastre.value.inicioIdx, largo: arrastre.value.finIdx - arrastre.value.inicioIdx + 1 };
  }
  return rangoVisibleBarra(props.dias, props.tarea);
});

function zonaEnPunto(ev) {
  const rect = ev.currentTarget.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  if (x <= ZONA_BORDE_PX) return 'inicio';
  if (x >= rect.width - ZONA_BORDE_PX) return 'fin';
  return 'mover';
}

function onPointerDown(ev) {
  // Paso 4: solo rol PM puede arrastrar fechas.
  if (!esPM.value) return;
  if (!indicesReales.value) return; // recortada o sin fechas: no se arrastra
  const modo = zonaEnPunto(ev);
  ev.currentTarget.setPointerCapture(ev.pointerId);
  arrastrando.value = true;
  arrastre.value = {
    modo,
    inicioIdx: indicesReales.value.inicioIdx,
    finIdx: indicesReales.value.finIdx,
    startX: ev.clientX,
    startInicioIdx: indicesReales.value.inicioIdx,
    startFinIdx: indicesReales.value.finIdx,
  };
}

function onPointerMove(ev) {
  if (!arrastrando.value) {
    zonaHover.value = esPM.value && indicesReales.value ? zonaEnPunto(ev) : null;
    return;
  }

  const deltaDias = Math.round((ev.clientX - arrastre.value.startX) / ANCHO_COLUMNA_DIA);
  const total = props.dias.length;
  const { modo, startInicioIdx, startFinIdx } = arrastre.value;

  if (modo === 'mover') {
    const duracion = startFinIdx - startInicioIdx;
    const nuevoInicio = Math.max(0, Math.min(startInicioIdx + deltaDias, total - 1 - duracion));
    arrastre.value = { ...arrastre.value, inicioIdx: nuevoInicio, finIdx: nuevoInicio + duracion };
  } else if (modo === 'inicio') {
    // Tope: el inicio nunca puede pasar al fin (mínimo, misma fecha).
    const nuevoInicio = Math.max(0, Math.min(startInicioIdx + deltaDias, startFinIdx));
    arrastre.value = { ...arrastre.value, inicioIdx: nuevoInicio };
  } else {
    // 'fin': tope simétrico, nunca antes del inicio.
    const nuevoFin = Math.max(startInicioIdx, Math.min(startFinIdx + deltaDias, total - 1));
    arrastre.value = { ...arrastre.value, finIdx: nuevoFin };
  }
}

async function onPointerUp(ev) {
  if (!arrastre.value) return;
  ev.currentTarget.releasePointerCapture(ev.pointerId);
  arrastrando.value = false; // el gesto termina aquí SIEMPRE, pase lo que pase abajo

  const distanciaPx = Math.abs(ev.clientX - arrastre.value.startX);
  if (distanciaPx < UMBRAL_ARRASTRE_PX) {
    // No fue un arrastre real: es un clic quieto sobre la barra. No se toca
    // ninguna fecha; se abre la bitácora igual que un clic en el título.
    arrastre.value = null;
    emit('clic');
    return;
  }

  const { modo, inicioIdx, finIdx, startInicioIdx, startFinIdx } = arrastre.value;
  if (inicioIdx === startInicioIdx && finIdx === startFinIdx) {
    arrastre.value = null; // arrastre real pero sin llegar a cruzar un día completo
    return;
  }

  const datos = {};
  if (modo === 'mover' || modo === 'inicio') datos.inicio = props.dias[inicioIdx].fecha;
  if (modo === 'mover' || modo === 'fin') datos.fin = props.dias[finIdx].fecha;

  // Optimista: `arrastre` ya refleja la posición nueva, se queda ahí visible
  // mientras se guarda (no se limpia hasta tener resultado).
  try {
    await api.tareas.actualizar(props.tarea.id, datos);
    emit('cambio');
  } catch (e) {
    arrastre.value = null; // revertir: vuelve a calcular desde props.tarea (sin cambios)
    alert('No se pudo guardar el nuevo rango de fechas: ' + e.message);
  }
}

// Si el navegador interrumpe el gesto (pointercancel) en vez de terminarlo
// con pointerup normal, hay que soltar `arrastrando` igual — si no, queda
// pegado en true por la misma razón que el bug original.
function onPointerCancel() {
  arrastrando.value = false;
  arrastre.value = null; // se descarta el preview: no hubo un guardado que confirmar
}

function onPointerLeave() {
  if (!arrastrando.value) zonaHover.value = null;
}

const cursorActual = computed(() => {
  if (!esPM.value) return 'default'; // RESPONSABLE: nunca cursor de mover/estirar
  if (arrastrando.value) return arrastre.value.modo === 'mover' ? 'grabbing' : 'ew-resize';
  if (!indicesReales.value) return 'default';
  if (zonaHover.value === 'mover') return 'grab';
  if (zonaHover.value === 'inicio' || zonaHover.value === 'fin') return 'ew-resize';
  return 'default';
});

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
  <template v-for="(seg, i) in segmentos" :key="seg.tipo === 'barra' ? 'barra' : `vacio-${i}`">
    <td
      v-if="seg.tipo === 'barra'"
      :colspan="seg.colspan"
      class="barra"
      :class="{ arrastrable: esPM && indicesReales }"
      :style="{ backgroundColor: color, cursor: cursorActual }"
      :title="`${tarea.titulo}: ${tarea.inicio} → ${tarea.fin}`"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @pointerleave="onPointerLeave"
    ></td>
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
  touch-action: none;
}
</style>
