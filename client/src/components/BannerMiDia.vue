<script setup>
import { useMiDia } from '../composables/useMiDia.js';

// "cargado" evita el parpadeo antes de la primera carga (mismo criterio que
// BannerTrabajandoAhora.vue).
const { cargado, pendientes } = useMiDia();
</script>

<template>
  <div v-if="cargado && pendientes.length > 0" class="banner-mi-dia">
    ⚠ Tienes {{ pendientes.length }} tarea{{ pendientes.length > 1 ? 's' : '' }} en curso para reportar hoy.
    <router-link to="/mi-dia">Ir a Mi día →</router-link>
  </div>
</template>

<style scoped>
.banner-mi-dia {
  background: #FFFBEB;
  color: #92400E;
  padding: 0.5rem 1rem;
  font-size: 0.85rem;
  font-weight: 600;
  text-align: center;
  border-bottom: 1px solid #D97706;
}
.banner-mi-dia a {
  color: inherit;
  text-decoration: underline;
  margin-left: 0.4rem;
}
</style>
