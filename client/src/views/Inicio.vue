<script setup>
// Inicio según el tipo de proyecto (ver usePermisos / esModoCliente):
// módulo Producto = ListaSistemas de siempre; módulo Cliente = ListaClientes.
// Es reactivo: si el PM cambia de modo estando aquí, la vista cambia sola.
import ListaSistemas from './ListaSistemas.vue';
import ListaClientes from './ListaClientes.vue';
import { usePermisos } from '../composables/usePermisos.js';

const { esModoCliente } = usePermisos();
</script>

<template>
  <ListaClientes v-if="esModoCliente" />
  <ListaSistemas v-else />
</template>
