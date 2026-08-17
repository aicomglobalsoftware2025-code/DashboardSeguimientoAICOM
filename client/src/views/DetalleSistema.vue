<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import FormularioProyecto from '../components/FormularioProyecto.vue';
import { api } from '../api.js';
import { usePermisos } from '../composables/usePermisos.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();
const { esPM } = usePermisos();

const sistema = ref(null);
const proyectos = ref([]);
const cargando = ref(true);
const error = ref(null);
const formularioRef = ref(null);

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    const [todos, proyectosDelSistema] = await Promise.all([
      api.sistemas.listar(),
      api.proyectos.listar(props.id),
    ]);
    sistema.value = todos.find((s) => String(s.id) === String(props.id)) ?? null;
    proyectos.value = proyectosDelSistema;
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

function abrirProyecto(id) {
  router.push({ name: 'detalle-proyecto', params: { id } });
}

// Igual que antes: crear desde el atajo del sistema navega directo al
// cronograma del proyecto nuevo.
function onProyectoCreado(proyecto) {
  abrirProyecto(proyecto.id);
}

async function borrarProyecto(proyecto) {
  if (!confirm(`¿Borrar el proyecto "${proyecto.nombre}"? También se borran sus tareas.`)) return;
  try {
    await api.proyectos.borrar(proyecto.id);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <section v-if="sistema">
    <button class="volver" @click="router.push({ name: 'lista-sistemas' })">← Sistemas</button>
    <div class="barra">
      <h2>{{ sistema.nombre }}</h2>
      <div class="acciones-barra">
        <button class="primario" @click="router.push({ name: 'sistema-cronograma', params: { id: sistema.id } })">
          Ver cronograma del sistema
        </button>
        <button v-if="esPM" class="primario" @click="formularioRef.abrir()">+ Nuevo proyecto</button>
      </div>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <template v-else>
      <ul v-if="proyectos.length" class="lista-proyectos">
        <li v-for="p in proyectos" :key="p.id">
          <a href="#" @click.prevent="abrirProyecto(p.id)">{{ p.nombre }}</a>
          <button title="Borrar proyecto" @click="borrarProyecto(p)">🗑</button>
        </li>
      </ul>
      <p v-else>Este sistema todavía no tiene proyectos.</p>
    </template>

    <FormularioProyecto ref="formularioRef" :sistema-preseleccionado="id" @creado="onProyectoCreado" />
  </section>

  <p v-else-if="error" class="error">{{ error }}</p>
  <p v-else>Cargando...</p>
</template>

<style scoped>
.volver {
  margin-bottom: 0.5rem;
}
.barra {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.acciones-barra {
  display: flex;
  gap: 0.5rem;
}
.lista-proyectos {
  list-style: none;
  padding: 0;
}
.lista-proyectos li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--border);
}
.error {
  color: var(--rojo);
}
</style>
