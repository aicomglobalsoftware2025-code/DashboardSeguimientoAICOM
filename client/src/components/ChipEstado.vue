<script setup>
import { ESTADOS, colorEstado } from '../estados.js';

// defineModel: azúcar de Vue 3.4+ para v-model de dos vías. Equivale a tener
// una prop `modelValue` + emit('update:modelValue', ...) pero sin escribirlo.
const modelo = defineModel({ type: String, required: true });
</script>

<template>
  <select class="chip" :style="{ backgroundColor: colorEstado(modelo) }" v-model="modelo">
    <option v-for="e in ESTADOS" :key="e.valor" :value="e.valor">{{ e.etiqueta }}</option>
  </select>
</template>

<style scoped>
.chip {
  color: white;
  border: none;
  border-radius: 999px;
  padding: 0.15rem 0.6rem;
  font-size: 0.8rem;
  font-weight: 600;
  appearance: none;
  text-align: center;
}
</style>
