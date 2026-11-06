<script setup>
// Cronograma unificado de un CLIENTE: todas las tareas de todos sus proyectos
// (📥 Asistencias primero), agrupadas por proyecto. Equivalente al
// cronograma de sistema (SistemaCronograma.vue) pero para el módulo Cliente.
// Aquí se VE y se ACTUALIZA (estado, responsable, fechas, bitácora); las
// tareas nuevas se crean dentro de cada proyecto (sin "+ agregar" aquí).
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import GridSeguimiento from '../components/GridSeguimiento.vue';
import { api } from '../api.js';
import { usePermisos } from '../composables/usePermisos.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();
const { esPM } = usePermisos();

const datos = ref(null); // { cliente, proyectos, tareasPorProyecto }
const estados = ref([]);
const responsables = ref([]);
const sistemas = ref([]); // catálogo de aplicaciones (nombre + orden)
const error = ref(null);

async function cargar() {
  error.value = null;
  try {
    const [c, listaEstados, listaResponsables, listaSistemas] = await Promise.all([
      api.clientes.cronograma(props.id),
      api.estados.listar(),
      api.responsables.listar(),
      api.sistemas.listar(),
    ]);
    datos.value = c;
    estados.value = listaEstados;
    responsables.value = listaResponsables;
    sistemas.value = listaSistemas;
  } catch (e) {
    error.value = e.message;
  }
}

onMounted(cargar);

// Filtro por aplicación: '' = todas, 'sin' = sin aplicación, o el id.
const filtroAplicacion = ref('');
function pasaFiltro(tarea) {
  if (filtroAplicacion.value === '') return true;
  if (filtroAplicacion.value === 'sin') return tarea.sistema_id === null;
  return tarea.sistema_id === Number(filtroAplicacion.value);
}

// Aplicaciones que realmente usan las tareas del cliente (para el filtro),
// en el orden del catálogo.
const aplicacionesUsadas = computed(() => {
  if (!datos.value) return [];
  const ids = new Set(datos.value.tareasPorProyecto.flatMap((g) => g.tareas.map((t) => t.sistema_id)));
  return sistemas.value.filter((s) => ids.has(s.id));
});
const hayTareasSinAplicacion = computed(() =>
  !!datos.value?.tareasPorProyecto.some((g) => g.tareas.some((t) => t.sistema_id === null))
);

// Dos niveles: SECCIÓN = proyecto (📥 Asistencias primero), GRUPO = aplicación
// dentro del proyecto (orden del catálogo, "Otros" = sin aplicación, al final). Las
// subtareas viajan con su padre (heredan su aplicación). Grupos vacíos tras
// el filtro no se muestran. sinAgregar: las tareas se crean en el proyecto.
const grupos = computed(() => {
  if (!datos.value) return [];
  const orden = new Map(sistemas.value.map((s, i) => [s.id, i]));
  const nombre = new Map(sistemas.value.map((s) => [s.id, s.nombre]));
  const resultado = [];
  for (const g of datos.value.tareasPorProyecto) {
    const seccion = g.proyecto.es_asistencias ? '📥 Asistencias' : g.proyecto.nombre;
    const porAplicacion = new Map();
    for (const t of g.tareas.filter(pasaFiltro)) {
      if (!porAplicacion.has(t.sistema_id)) porAplicacion.set(t.sistema_id, []);
      porAplicacion.get(t.sistema_id).push(t);
    }
    const ids = [...porAplicacion.keys()].sort((a, b) =>
      (a === null ? Infinity : orden.get(a) ?? 999) - (b === null ? Infinity : orden.get(b) ?? 999)
    );
    for (const sistemaId of ids) {
      const tareas = porAplicacion.get(sistemaId);
      resultado.push({
        id: `${g.proyecto.id}-${sistemaId ?? 'sin'}`,
        seccion,
        nombre: `${sistemaId === null ? 'Otros' : nombre.get(sistemaId) ?? 'Aplicación'} (${tareas.length})`,
        tareas,
        proyectoId: g.proyecto.id,
        sistemaId,
        sinAgregar: true,
      });
    }
  }
  return resultado;
});

const totalTareas = computed(() =>
  datos.value ? datos.value.tareasPorProyecto.reduce((s, g) => s + g.tareas.length, 0) : 0
);

// "Rango total" = el de todos los proyectos del cliente.
const basesRango = computed(() => (datos.value ? datos.value.proyectos.map((p) => ({ inicio: p.inicio, fin: p.fin })) : []));
</script>

<template>
  <section v-if="datos">
    <button class="volver" @click="router.push({ name: 'lista-sistemas' })">← Clientes</button>
    <h2>Cronograma de {{ datos.cliente.nombre }}</h2>
    <p class="subtitulo">
      Todas las tareas de sus proyectos y asistencias en un solo cronograma. Para crear una tarea, entra al proyecto.
    </p>

    <label v-if="totalTareas" class="filtro">
      Aplicación
      <select v-model="filtroAplicacion">
        <option value="">Todas</option>
        <option v-for="s in aplicacionesUsadas" :key="s.id" :value="s.id">{{ s.nombre }}</option>
        <option v-if="hayTareasSinAplicacion" value="sin">Otros (sin aplicación)</option>
      </select>
    </label>

    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="totalTareas === 0" class="vacio">Este cliente todavía no tiene tareas.</p>
    <p v-else-if="grupos.length === 0" class="vacio">No hay tareas con esa aplicación.</p>

    <GridSeguimiento
      v-else
      :grupos="grupos"
      :estados="estados"
      :responsables="responsables"
      :bases-rango="basesRango"
      :siempre-agrupar="true"
      :solo-mias-al-inicio="!esPM"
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
.filtro {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  margin-bottom: 0.5rem;
}
.error {
  color: var(--rojo);
}
</style>
