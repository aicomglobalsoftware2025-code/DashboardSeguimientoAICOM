<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import ModalDialogo from '../components/ModalDialogo.vue';
import { api } from '../api.js';
import { hoyISO, finDeMesActualISO } from '../fechas.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();

const sistema = ref(null);
const proyectos = ref([]);
const cargando = ref(true);
const error = ref(null);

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

// --- Modal "Nuevo proyecto" ---
const mostrarModalNuevo = ref(false);
const nombreNuevoProyecto = ref('');
const inicioNuevoProyecto = ref('');
const finNuevoProyecto = ref('');
const responsableNuevoProyecto = ref('');
const sistemasCatalogo = ref([]);
const sistemasMarcados = ref([]); // ids de sistema marcados en el multi-select
const responsablesCatalogo = ref([]);

async function abrirModalNuevo() {
  try {
    nombreNuevoProyecto.value = '';
    // Por defecto: hoy -> fin de este mes. El usuario puede cambiarlas.
    inicioNuevoProyecto.value = hoyISO();
    finNuevoProyecto.value = finDeMesActualISO();
    responsableNuevoProyecto.value = '';
    [sistemasCatalogo.value, responsablesCatalogo.value] = await Promise.all([
      api.sistemas.listar(),
      api.responsables.listar(),
    ]);
    // El sistema actual ya viene pre-marcado: es donde estás parado.
    sistemasMarcados.value = [Number(props.id)];
    mostrarModalNuevo.value = true;
  } catch (e) {
    alert(e.message);
  }
}

async function crearProyecto() {
  const nombre = nombreNuevoProyecto.value.trim();
  if (!nombre || sistemasMarcados.value.length === 0) return;

  try {
    const creado = await api.proyectos.crear({
      nombre,
      inicio: inicioNuevoProyecto.value || null,
      fin: finNuevoProyecto.value || null,
      responsable_id: responsableNuevoProyecto.value || null,
    });
    // El endpoint de creación solo guarda el nombre; los vínculos a sistema se
    // hacen con llamadas separadas al endpoint ya existente de vincular.
    for (const sistemaId of sistemasMarcados.value) {
      await api.proyectos.vincularSistema(creado.id, sistemaId);
    }

    mostrarModalNuevo.value = false;
    abrirProyecto(creado.id);
  } catch (e) {
    alert(e.message);
  }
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
        <button class="primario" @click="abrirModalNuevo">+ Nuevo proyecto</button>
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

    <ModalDialogo v-if="mostrarModalNuevo" titulo="Nuevo proyecto" @cerrar="mostrarModalNuevo = false">
      <form @submit.prevent="crearProyecto">
        <p>
          <label>Nombre<br /><input v-model="nombreNuevoProyecto" autofocus required /></label>
        </p>
        <p class="fila-fechas">
          <label>Inicio<br /><input type="date" v-model="inicioNuevoProyecto" /></label>
          <label>Fin<br /><input type="date" v-model="finNuevoProyecto" /></label>
        </p>
        <p>
          <label>
            Responsable del proyecto<br />
            <select v-model="responsableNuevoProyecto">
              <option value="">Sin asignar</option>
              <option v-for="r in responsablesCatalogo" :key="r.id" :value="r.id">{{ r.nombre }}</option>
            </select>
          </label>
        </p>
        <p>
          Sistemas<br />
          <label v-for="s in sistemasCatalogo" :key="s.id" class="opcion-sistema">
            <input type="checkbox" :value="s.id" v-model="sistemasMarcados" />
            {{ s.nombre }}
          </label>
        </p>
        <div class="acciones-formulario">
          <button type="button" @click="mostrarModalNuevo = false">Cancelar</button>
          <button type="submit" class="primario" :disabled="sistemasMarcados.length === 0">Crear</button>
        </div>
      </form>
    </ModalDialogo>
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
.opcion-sistema {
  display: block;
  padding: 0.15rem 0;
}
.fila-fechas {
  display: flex;
  gap: 1rem;
}
.acciones-formulario {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
.error {
  color: var(--rojo);
}
</style>
