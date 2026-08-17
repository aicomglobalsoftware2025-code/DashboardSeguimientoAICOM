<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppLayout from './components/AppLayout.vue';

// El login se ve SOLO (sin barra lateral, aún no tiene sentido navegar).
// Todas las demás rutas se ven dentro de AppLayout, que trae su propio
// <router-view/> para el contenido de cada pantalla.
const route = useRoute();
const esLogin = computed(() => route.name === 'login');
</script>

<template>
  <router-view v-if="esLogin" />
  <AppLayout v-else />
</template>
