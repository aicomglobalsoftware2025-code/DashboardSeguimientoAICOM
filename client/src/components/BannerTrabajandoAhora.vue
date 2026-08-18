<script setup>
import { useTrabajandoAhora } from '../composables/useTrabajandoAhora.js';

// "cargado" evita el parpadeo: sin él, el banner se vería un instante antes
// de que termine la primera carga (tareasMarcadas empieza en []).
const { tareasMarcadas, cargado } = useTrabajandoAhora();
</script>

<template>
  <div v-if="cargado && tareasMarcadas.length === 0" class="banner-trabajando-ahora">
    ⚠ No tienes ninguna tarea marcada como "trabajando ahora". Márcala desde el cronograma o su bitácora.
  </div>
</template>

<style scoped>
.banner-trabajando-ahora {
  background: #FEF3C7;
  color: #92400E;
  padding: 0.5rem 1rem;
  font-size: 0.85rem;
  font-weight: 600;
  text-align: center;
  border-bottom: 1px solid #D97706;
}
</style>
