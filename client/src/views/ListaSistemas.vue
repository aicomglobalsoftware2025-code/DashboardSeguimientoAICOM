<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import FormularioProyecto from '../components/FormularioProyecto.vue';
import ChipEstadoProyecto from '../components/ChipEstadoProyecto.vue';
import ModalGenerarResumen from '../components/ModalGenerarResumen.vue';
import { api } from '../api.js';
import { usePermisos } from '../composables/usePermisos.js';

const router = useRouter();
const { esPM } = usePermisos();

const sistemas = ref([]);
const proyectos = ref([]); // cada uno trae sistemaIds: [] (ver server/routes/proyectos.js)
const cargando = ref(true);
const error = ref(null);
const formularioRef = ref(null);
const modalResumenRef = ref(null);

onMounted(async () => {
  try {
    const [listaSistemas, listaProyectos] = await Promise.all([
      api.sistemas.listar(),
      api.proyectos.listar(),
    ]);
    sistemas.value = listaSistemas;
    proyectos.value = listaProyectos;
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});

// El botón global no navega a ningún lado al crear: solo refresca la lista
// de proyectos. Como las 3 zonas son computadas a partir de ella, el
// proyecto nuevo aparece solo en la zona que le corresponda.
async function onProyectoCreado() {
  proyectos.value = await api.proyectos.listar();
}

// Filtro de estado: se aplica UNA vez sobre la lista completa, y las tres
// zonas siguientes leen de ese resultado ya filtrado — así ninguna zona
// puede quedar desincronizada de las demás.
const filtroEstado = ref('no_finalizados');
const proyectosFiltrados = computed(() => {
  switch (filtroEstado.value) {
    case 'todos': return proyectos.value;
    case 'finalizados': return proyectos.value.filter((p) => p.estado === 'Finalizado');
    case 'activos': return proyectos.value.filter((p) => p.estado === 'Activo');
    case 'inactivos': return proyectos.value.filter((p) => p.estado === 'Inactivo');
    default: return proyectos.value.filter((p) => p.estado !== 'Finalizado'); // 'no_finalizados'
  }
});

// El tipo de proyecto se DERIVA del número de sistemas vinculados, nunca de
// una columna "tipo": 1 = propio, >1 = general, 0 = sin sistema.
function proyectosPropiosDe(sistemaId) {
  return proyectosFiltrados.value.filter((p) => p.sistemaIds.length === 1 && p.sistemaIds[0] === sistemaId);
}
const proyectosGenerales = computed(() => proyectosFiltrados.value.filter((p) => p.sistemaIds.length > 1));
const proyectosSinSistema = computed(() => proyectosFiltrados.value.filter((p) => p.sistemaIds.length === 0));

function abrirSistema(id) {
  router.push({ name: 'detalle-sistema', params: { id } });
}
function abrirProyecto(id) {
  router.push({ name: 'detalle-proyecto', params: { id } });
}
</script>

<template>
  <section>
    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>

    <template v-else>
      <div class="barra-superior">
        <h2 class="zona-titulo">Sistemas</h2>
        <div class="controles-superior">
          <label class="selector-estado">
            Estado
            <select v-model="filtroEstado">
              <option value="no_finalizados">No finalizados</option>
              <option value="todos">Todos</option>
              <option value="finalizados">Solo finalizados</option>
              <option value="activos">Solo activos</option>
              <option value="inactivos">Solo inactivos</option>
            </select>
          </label>
          <button class="primario" @click="modalResumenRef.abrir()">📋 Generar resumen</button>
          <button v-if="esPM" class="primario" @click="formularioRef.abrir()">+ Crear proyecto</button>
        </div>
      </div>
      <div class="rejilla">
        <div v-for="s in sistemas" :key="s.id" class="tarjeta-sistema">
          <button class="encabezado-sistema" @click="abrirSistema(s.id)">{{ s.nombre }}</button>
          <ul v-if="proyectosPropiosDe(s.id).length" class="lista-proyectos-tarjeta">
            <li v-for="p in proyectosPropiosDe(s.id)" :key="p.id">
              <button class="item-proyecto" @click="abrirProyecto(p.id)">
                {{ p.nombre }}
                <ChipEstadoProyecto :estado="p.estado" />
              </button>
            </li>
          </ul>
          <p v-else class="sin-proyectos">Sin proyectos propios.</p>
        </div>
      </div>

      <h2 class="zona-titulo zona-encabezado">Proyectos generales</h2>
      <p v-if="proyectosGenerales.length === 0" class="sin-proyectos">No hay proyectos que abarquen varios sistemas.</p>
      <div v-else class="rejilla-proyectos">
        <button v-for="p in proyectosGenerales" :key="p.id" class="tarjeta-proyecto" @click="abrirProyecto(p.id)">
          <span>{{ p.nombre }}</span>
          <ChipEstadoProyecto :estado="p.estado" />
        </button>
      </div>

      <h2 class="zona-titulo zona-encabezado">Sin sistema</h2>
      <p v-if="proyectosSinSistema.length === 0" class="sin-proyectos">No hay proyectos sin sistema.</p>
      <div v-else class="rejilla-proyectos">
        <button v-for="p in proyectosSinSistema" :key="p.id" class="tarjeta-proyecto" @click="abrirProyecto(p.id)">
          <span>{{ p.nombre }}</span>
          <ChipEstadoProyecto :estado="p.estado" />
        </button>
      </div>

      <FormularioProyecto ref="formularioRef" @creado="onProyectoCreado" />
      <ModalGenerarResumen ref="modalResumenRef" :proyectos="proyectos" :sistemas="sistemas" />
    </template>
  </section>
</template>

<style scoped>
.barra-superior {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}
.zona-titulo {
  margin: 0;
}
.controles-superior {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.selector-estado {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  white-space: nowrap;
}
.zona-encabezado {
  background: var(--accent-suave);
  color: var(--accent);
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  margin-top: 2rem;
}

.rejilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.75rem;
}
.tarjeta-sistema {
  background: var(--bg-suave);
  border-radius: 8px;
  overflow: hidden;
}
.encabezado-sistema {
  width: 100%;
  padding: 1rem;
  font-size: 1.1rem;
  font-weight: 600;
  text-align: center;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
  border-radius: 0;
}
.lista-proyectos-tarjeta {
  list-style: none;
  margin: 0;
  padding: 0.4rem;
}
.item-proyecto {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  text-align: left;
  background: transparent;
  border: none;
  padding: 0.4rem 0.6rem;
  font-size: 0.9rem;
}
.item-proyecto:hover {
  background: var(--bg);
}
.sin-proyectos {
  opacity: 0.65;
  font-size: 0.85rem;
  padding: 0 0.4rem 0.6rem;
}

.rejilla-proyectos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.75rem;
}
.tarjeta-proyecto {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 1rem;
  font-weight: 600;
  background: var(--bg-suave);
}

.error {
  color: var(--rojo);
}
</style>
