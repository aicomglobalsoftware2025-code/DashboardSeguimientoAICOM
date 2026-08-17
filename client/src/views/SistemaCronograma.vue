<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import GridSeguimiento from '../components/GridSeguimiento.vue';
import { api } from '../api.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();

const datos = ref(null); // { sistema, proyectos, tareasPorProyecto }
const estados = ref([]);
const responsables = ref([]);
const error = ref(null);

async function cargar() {
  error.value = null;
  try {
    const [c, listaEstados, listaResponsables] = await Promise.all([
      api.sistemas.cronograma(props.id),
      api.estados.listar(),
      api.responsables.listar(),
    ]);
    datos.value = c;
    estados.value = listaEstados;
    responsables.value = listaResponsables;
  } catch (e) {
    error.value = e.message;
  }
}

onMounted(cargar);

// GridSeguimiento agrupa por "proyecto" aquí: sistemaId es siempre el de
// esta página, proyectoId es el de cada grupo.
const grupos = computed(() => {
  if (!datos.value) return [];
  return datos.value.tareasPorProyecto.map((g) => ({
    id: g.proyecto.id,
    nombre: g.proyecto.nombre,
    tareas: g.tareas,
    proyectoId: g.proyecto.id,
    sistemaId: Number(props.id),
  }));
});

// "Rango total" aquí abarca TODOS los proyectos vinculados al sistema, no
// solo uno — calcularRangoExtendido ya soporta un arreglo de bases.
const basesRango = computed(() => (datos.value ? datos.value.proyectos.map((p) => ({ inicio: p.inicio, fin: p.fin })) : []));
</script>

<template>
  <section v-if="datos">
    <button class="volver" @click="router.push({ name: 'detalle-sistema', params: { id } })">← {{ datos.sistema.nombre }}</button>
    <h2>Cronograma de {{ datos.sistema.nombre }}</h2>
    <p class="subtitulo">Todos los proyectos vinculados a este sistema, en un solo cronograma.</p>

    <!-- Ver nota igual en DetalleProyecto.vue: GridSeguimiento se mantiene
         montado en los refrescos para no perder su estado interno (ej. el
         modal de "crear otra tarea seguida"). -->
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="grupos.length === 0" class="vacio">Este sistema todavía no tiene proyectos vinculados.</p>

    <GridSeguimiento
      v-else
      :grupos="grupos"
      :estados="estados"
      :responsables="responsables"
      :bases-rango="basesRango"
      :siempre-agrupar="true"
      etiqueta-rango-total="Rango de todos los proyectos"
      @cambio="cargar"
    />
  </section>

  <p v-else-if="error" class="error">{{ error }}</p>
  <p v-else>Cargando...</p>
</template>

<style scoped>
.volver {
  margin-bottom: 0.5rem;
}
.subtitulo {
  opacity: 0.75;
  font-size: 0.9rem;
  margin: 0 0 0.5rem;
}
.vacio {
  opacity: 0.75;
}
.error {
  color: var(--rojo);
}
</style>
