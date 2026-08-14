<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api.js';

const router = useRouter();

const sistemas = ref([]);
const cargando = ref(true);
const error = ref(null);

onMounted(async () => {
  try {
    sistemas.value = await api.sistemas.listar();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});

function abrirSistema(id) {
  router.push({ name: 'detalle-sistema', params: { id } });
}
</script>

<template>
  <section>
    <h2>Sistemas</h2>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <div v-else class="rejilla">
      <button v-for="s in sistemas" :key="s.id" class="tarjeta-sistema" @click="abrirSistema(s.id)">
        {{ s.nombre }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.rejilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0.75rem;
}
.tarjeta-sistema {
  padding: 1.5rem 1rem;
  font-size: 1.1rem;
  font-weight: 600;
  text-align: center;
  background: var(--bg-suave);
}
.error {
  color: var(--rojo);
}
</style>
