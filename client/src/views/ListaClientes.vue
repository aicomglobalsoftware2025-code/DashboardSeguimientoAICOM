<script setup>
// Inicio del módulo "Proyecto por Cliente".
// Versión mínima (Paso 2): solo lista los clientes activos. Proyectos,
// tareas y avances por cliente llegan en el Paso 3.
import { ref, computed, onMounted } from 'vue';
import { api } from '../api.js';

const clientes = ref([]);
const cargando = ref(true);
const error = ref(null);

const activos = computed(() => clientes.value.filter((c) => c.activo));

onMounted(async () => {
  try {
    clientes.value = await api.clientes.listar();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});
</script>

<template>
  <section>
    <h2>Clientes</h2>
    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="activos.length === 0">Aún no hay clientes activos.</p>
    <ul v-else class="lista">
      <li v-for="c in activos" :key="c.id" class="tarjeta">
        <strong>{{ c.nombre }}</strong>
        <span v-if="c.organizacion_jira" class="org">Jira: {{ c.organizacion_jira }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.lista {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.75rem;
}
.tarjeta {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.9rem 1rem;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
}
.org {
  font-size: 0.8rem;
  opacity: 0.7;
}
.error {
  color: var(--rojo, #d32f2f);
}
</style>
