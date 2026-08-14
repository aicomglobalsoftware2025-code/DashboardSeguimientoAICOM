<script setup>
import ChipEstado from './ChipEstado.vue';

// puedeAgregarSubtarea = false cuando esta tarjeta YA es una subtarea:
// CLAUDE.md solo permite un nivel de anidamiento en la UI.
const props = defineProps({
  tarea: { type: Object, required: true },
  puedeAgregarSubtarea: { type: Boolean, default: true },
});

const emit = defineEmits(['editar', 'borrar', 'nueva-subtarea', 'cambiar-estado']);

function onCambiarEstado(nuevoEstado) {
  emit('cambiar-estado', props.tarea, nuevoEstado);
}
</script>

<template>
  <div class="tarjeta" :class="{ subtarea: !puedeAgregarSubtarea }">
    <div class="fila">
      <ChipEstado :model-value="tarea.estado" @update:model-value="onCambiarEstado" />
      <span class="titulo">{{ tarea.titulo }}</span>
      <span v-if="tarea.responsable" class="dato">{{ tarea.responsable }}</span>
      <span v-if="tarea.inicio || tarea.fin" class="dato fechas">
        {{ tarea.inicio ?? '—' }} → {{ tarea.fin ?? '—' }}
      </span>
      <span class="acciones">
        <button v-if="puedeAgregarSubtarea" title="Nueva subtarea" @click="emit('nueva-subtarea', tarea)">+ sub</button>
        <button title="Editar" @click="emit('editar', tarea)">✎</button>
        <button title="Borrar" @click="emit('borrar', tarea)">🗑</button>
      </span>
    </div>

    <div v-if="tarea.subtareas?.length" class="subtareas">
      <TarjetaTarea
        v-for="sub in tarea.subtareas"
        :key="sub.id"
        :tarea="sub"
        :puede-agregar-subtarea="false"
        @editar="(t) => emit('editar', t)"
        @borrar="(t) => emit('borrar', t)"
        @cambiar-estado="(t, e) => emit('cambiar-estado', t, e)"
      />
    </div>
  </div>
</template>

<style scoped>
.tarjeta {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.5rem;
  background: var(--bg);
}
.tarjeta.subtarea {
  margin: 0.5rem 0 0;
  background: var(--bg-suave);
}
.fila {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}
.titulo {
  flex: 1 1 auto;
  font-weight: 500;
}
.dato {
  font-size: 0.85rem;
  color: var(--text);
  opacity: 0.8;
}
.acciones {
  display: flex;
  gap: 0.25rem;
}
.acciones button {
  padding: 0.15rem 0.4rem;
  font-size: 0.85rem;
}
.subtareas {
  margin-top: 0.5rem;
  padding-left: 1.25rem;
  border-left: 2px solid var(--border);
}
</style>
