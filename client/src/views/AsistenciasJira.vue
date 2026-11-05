<script setup>
// Módulo por Cliente — "Asistencias Jira" (solo PM): eliges el cliente y se
// muestran sus asistencias abiertas de PA para importar/actualizar en su
// contenedor "Asistencias". La lógica vive en SincronizarAsistencias.vue
// (compartida con el botón "Sincronizar con Jira" de un proyecto de cliente).
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import SincronizarAsistencias from '../components/SincronizarAsistencias.vue';
import { api } from '../api.js';

const router = useRouter();

const clientes = ref([]);
const clienteId = ref('');
const error = ref(null);

// Solo clientes activos con Organización configurada: sin ella no hay qué buscar.
const clientesConOrganizacion = computed(() => clientes.value.filter((c) => c.activo && c.organizacion_jira));
const cliente = computed(() => clientes.value.find((c) => c.id === Number(clienteId.value)));

onMounted(async () => {
  try {
    clientes.value = await api.clientes.listar();
  } catch (e) {
    error.value = e.message;
  }
});

function verAsistencias() {
  router.push({ name: 'detalle-proyecto', params: { id: cliente.value.proyecto_asistencias_id } });
}
</script>

<template>
  <section>
    <h2>Asistencias Jira</h2>
    <p class="ayuda">Trae todas las asistencias abiertas del espacio PA de la Organización del cliente.</p>

    <div class="barra">
      <label>
        Cliente
        <select v-model="clienteId">
          <option value="" disabled>Elige un cliente...</option>
          <option v-for="c in clientesConOrganizacion" :key="c.id" :value="c.id">{{ c.nombre }}</option>
        </select>
      </label>
      <button v-if="cliente" type="button" @click="verAsistencias">📥 Ver asistencias del cliente</button>
    </div>
    <p v-if="clientes.length && !clientesConOrganizacion.length" class="ayuda">
      Ningún cliente activo tiene Organización de Jira configurada (Administración › Clientes).
    </p>
    <p v-if="error" class="error">{{ error }}</p>

    <SincronizarAsistencias
      v-if="cliente"
      :key="cliente.id"
      :cliente-id="cliente.id"
      :proyecto-destino-id="cliente.proyecto_asistencias_id"
    />
  </section>
</template>

<style scoped>
.barra {
  display: flex;
  align-items: flex-end;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin: 0.75rem 0;
}
.barra label {
  display: flex;
  flex-direction: column;
  font-size: 0.85rem;
  gap: 0.2rem;
}
.ayuda {
  font-size: 0.85rem;
  opacity: 0.75;
}
.error {
  color: var(--rojo, #d32f2f);
}
</style>
