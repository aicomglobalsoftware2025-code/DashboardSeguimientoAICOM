<script setup>
import { ref } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import { useTrabajandoAhora } from '../composables/useTrabajandoAhora.js';

// Modal ÚNICO y global (montado una sola vez en AppLayout.vue): cualquier
// botón de "marcar/soltar trabajando ahora" en el cronograma o la bitácora
// dispara este mismo modal a través del composable, en vez de que cada fila
// tenga su propia instancia.
const {
  tareasMarcadas, eligiendoCualSoltar, tareaParaSoltar,
  elegirCualSoltar, confirmarSoltar, cancelarSoltar,
} = useTrabajandoAhora();

const mostrandoSubopcionesPausa = ref(false);

function cerrar() {
  mostrandoSubopcionesPausa.value = false;
  cancelarSoltar();
}

async function elegir(resultado, estadoPausa) {
  try {
    await confirmarSoltar(resultado, estadoPausa);
    mostrandoSubopcionesPausa.value = false;
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <ModalDialogo v-if="eligiendoCualSoltar" titulo="Ya tienes 2 tareas marcadas" @cerrar="cancelarSoltar">
    <p>Elige cuál sueltas para poder marcar la nueva:</p>
    <ul class="lista-elegir">
      <li v-for="t in tareasMarcadas" :key="t.id">
        <span :title="t.titulo">{{ t.titulo }} <small>({{ t.proyecto_nombre }})</small></span>
        <button @click="elegirCualSoltar(t)">Soltar esta</button>
      </li>
    </ul>
  </ModalDialogo>

  <ModalDialogo v-else-if="tareaParaSoltar" :titulo="`¿Qué pasó con “${tareaParaSoltar.titulo}”?`" @cerrar="cerrar">
    <div v-if="!mostrandoSubopcionesPausa" class="opciones-soltar">
      <button class="primario" @click="elegir('terminada')">✅ Terminada</button>
      <button @click="mostrandoSubopcionesPausa = true">⏸ Pausar</button>
      <button @click="elegir('sigue')">↩ Sigue En Curso, ya no la trabajo ahora</button>
    </div>
    <div v-else class="opciones-soltar">
      <p>¿En qué estado la dejas?</p>
      <button @click="elegir('pausar', 'Pendiente')">Pendiente</button>
      <button @click="elegir('pausar', 'Stand By')">Stand By</button>
      <button type="button" @click="mostrandoSubopcionesPausa = false">← Volver</button>
    </div>
  </ModalDialogo>
</template>

<style scoped>
.lista-elegir {
  list-style: none;
  padding: 0;
  margin: 0.5rem 0 0;
}
.lista-elegir li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--border);
}
.lista-elegir li:last-child {
  border-bottom: none;
}
.lista-elegir span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.opciones-soltar {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
</style>
