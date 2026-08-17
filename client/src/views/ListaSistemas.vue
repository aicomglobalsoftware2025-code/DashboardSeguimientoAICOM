<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import FormularioProyecto from '../components/FormularioProyecto.vue';
import { api } from '../api.js';

const router = useRouter();

const sistemas = ref([]);
const proyectos = ref([]); // cada uno trae sistemaIds: [] (ver server/routes/proyectos.js)
const cargando = ref(true);
const error = ref(null);
const formularioRef = ref(null);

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

// El tipo de proyecto se DERIVA del número de sistemas vinculados, nunca de
// una columna "tipo": 1 = propio, >1 = general, 0 = sin sistema.
function proyectosPropiosDe(sistemaId) {
  return proyectos.value.filter((p) => p.sistemaIds.length === 1 && p.sistemaIds[0] === sistemaId);
}
const proyectosGenerales = computed(() => proyectos.value.filter((p) => p.sistemaIds.length > 1));
const proyectosSinSistema = computed(() => proyectos.value.filter((p) => p.sistemaIds.length === 0));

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
        <button class="primario" @click="formularioRef.abrir()">+ Crear proyecto</button>
      </div>
      <div class="rejilla">
        <div v-for="s in sistemas" :key="s.id" class="tarjeta-sistema">
          <button class="encabezado-sistema" @click="abrirSistema(s.id)">{{ s.nombre }}</button>
          <ul v-if="proyectosPropiosDe(s.id).length" class="lista-proyectos-tarjeta">
            <li v-for="p in proyectosPropiosDe(s.id)" :key="p.id">
              <button class="item-proyecto" @click="abrirProyecto(p.id)">{{ p.nombre }}</button>
            </li>
          </ul>
          <p v-else class="sin-proyectos">Sin proyectos propios.</p>
        </div>
      </div>

      <h2 class="zona-titulo zona-encabezado">Proyectos generales</h2>
      <p v-if="proyectosGenerales.length === 0" class="sin-proyectos">No hay proyectos que abarquen varios sistemas.</p>
      <div v-else class="rejilla-proyectos">
        <button v-for="p in proyectosGenerales" :key="p.id" class="tarjeta-proyecto" @click="abrirProyecto(p.id)">
          {{ p.nombre }}
        </button>
      </div>

      <h2 class="zona-titulo zona-encabezado">Sin sistema</h2>
      <p v-if="proyectosSinSistema.length === 0" class="sin-proyectos">No hay proyectos sin sistema.</p>
      <div v-else class="rejilla-proyectos">
        <button v-for="p in proyectosSinSistema" :key="p.id" class="tarjeta-proyecto" @click="abrirProyecto(p.id)">
          {{ p.nombre }}
        </button>
      </div>

      <FormularioProyecto ref="formularioRef" @creado="onProyectoCreado" />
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
  padding: 1rem;
  text-align: center;
  font-weight: 600;
  background: var(--bg-suave);
}

.error {
  color: var(--rojo);
}
</style>
