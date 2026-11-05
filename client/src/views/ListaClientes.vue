<script setup>
// Inicio del módulo "Proyecto por Cliente": una tarjeta por cliente activo con
// su barra de avance (tareas por estado), su contenedor de asistencias y sus
// proyectos. Al entrar a cualquiera se usa el DetalleProyecto/grid de siempre.
import { ref, computed, onMounted, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import FormularioProyecto from '../components/FormularioProyecto.vue';
import ChipEstadoProyecto from '../components/ChipEstadoProyecto.vue';
import ModalGenerarResumen from '../components/ModalGenerarResumen.vue';
import { api } from '../api.js';
import { usePermisos } from '../composables/usePermisos.js';

const router = useRouter();
const { esPM } = usePermisos();

const clientes = ref([]); // cada uno trae proyectos[] con porEstado[] (ver /api/clientes/tablero)
const cargando = ref(true);
const error = ref(null);

async function cargar() {
  try {
    clientes.value = await api.clientes.tablero();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}
onMounted(cargar);

// Mismo filtro de estado de proyecto que el Inicio por Producto. El
// contenedor de asistencias se muestra SIEMPRE: es la "bandeja" del cliente.
const filtroEstado = ref('no_finalizados');
function pasaFiltro(p) {
  if (p.es_asistencias) return true;
  switch (filtroEstado.value) {
    case 'todos': return true;
    case 'finalizados': return p.estado === 'Finalizado';
    case 'activos': return p.estado === 'Activo';
    case 'inactivos': return p.estado === 'Inactivo';
    default: return p.estado !== 'Finalizado';
  }
}

// Por cliente: proyectos visibles + avance agregado (suma de tareas por
// estado de todos sus proyectos visibles), para pintar la barra apilada.
const tarjetas = computed(() =>
  clientes.value.map((c) => {
    const proyectos = c.proyectos.filter(pasaFiltro);
    const acumulado = new Map();
    for (const p of proyectos) {
      for (const e of p.porEstado) {
        const previo = acumulado.get(e.id) ?? { ...e, cantidad: 0 };
        previo.cantidad += e.cantidad;
        acumulado.set(e.id, previo);
      }
    }
    const porEstado = [...acumulado.values()].sort((a, b) => a.orden - b.orden);
    const total = porEstado.reduce((s, e) => s + e.cantidad, 0);
    const finalizadas = porEstado.find((e) => e.nombre === 'Finalizado')?.cantidad ?? 0;
    // Pendientes (no Finalizado) separados: asistencias de Jira vs tareas.
    const asistenciasPendientes = proyectos.reduce((s, p) => s + p.asistenciasPendientes, 0);
    const tareasPendientes = proyectos.reduce((s, p) => s + p.tareasPendientes, 0);
    return {
      ...c,
      asistenciasPendientes,
      tareasPendientes,
      proyectosVisibles: proyectos,
      porEstado,
      total,
      porcentaje: total ? Math.round((finalizadas / total) * 100) : 0,
    };
  })
);

// Resumen de avances (3b): general o de un cliente concreto. Los proyectos
// del selector "Un proyecto" son los de cliente que este usuario ve.
const modalResumenRef = ref(null);
const proyectosParaResumen = computed(() =>
  clientes.value.flatMap((c) => c.proyectos.map((p) => ({ id: p.id, nombre: p.nombre })))
);
function abrirResumen(cliente) {
  modalResumenRef.value.abrir(cliente ? { clienteId: cliente.id } : {});
}

function abrirCronograma(id) {
  router.push({ name: 'cliente-cronograma', params: { id } });
}

function abrirProyecto(id) {
  router.push({ name: 'detalle-proyecto', params: { id } });
}

// "+ Nuevo proyecto" por cliente: un solo FormularioProyecto, se le cambia
// el cliente antes de abrirlo.
const formularioRef = ref(null);
const clienteParaNuevo = ref(null);
async function nuevoProyecto(cliente) {
  clienteParaNuevo.value = cliente;
  // Espera a que el prop :cliente llegue al formulario antes de abrirlo.
  await nextTick();
  formularioRef.value.abrir();
}
</script>

<template>
  <section>
    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>

    <template v-else>
      <div class="barra-superior">
        <h2 class="zona-titulo">Clientes</h2>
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
          <button class="primario" @click="abrirResumen(null)">📋 Generar resumen</button>
        </div>
      </div>

      <p v-if="tarjetas.length === 0" class="vacio">
        Aún no hay clientes activos<span v-if="esPM"> — créalos en Administración › Clientes</span>.
      </p>

      <div class="rejilla">
        <article v-for="c in tarjetas" :key="c.id" class="tarjeta-cliente">
          <header class="cabecera">
            <div>
              <h3>
                <button class="nombre-cliente" title="Ver el cronograma de todas sus tareas" @click="abrirCronograma(c.id)">{{ c.nombre }}</button>
              </h3>
              <span v-if="c.organizacion_jira" class="org">Jira: {{ c.organizacion_jira }}</span>
            </div>
            <span class="porcentaje" :title="`${c.porcentaje}% de las tareas finalizadas`">{{ c.porcentaje }}%</span>
          </header>

          <!-- Avance del cliente: barra apilada por estado de tarea. -->
          <div v-if="c.total" class="barra-avance">
            <span
              v-for="e in c.porEstado"
              :key="e.id"
              class="segmento"
              :style="{ flexGrow: e.cantidad, backgroundColor: e.color }"
              :title="`${e.nombre}: ${e.cantidad}`"
            ></span>
          </div>
          <p v-else class="sin-tareas">Sin tareas todavía.</p>
          <ul v-if="c.total" class="leyenda">
            <li v-for="e in c.porEstado" :key="e.id">
              <span class="punto" :style="{ backgroundColor: e.color }"></span>{{ e.nombre }} {{ e.cantidad }}
            </li>
          </ul>

          <div v-if="c.total" class="pendientes">
            <span title="Asistencias de Jira no finalizadas">📥 Asistencias pendientes: <strong>{{ c.asistenciasPendientes }}</strong></span>
            <span title="Tareas de proyecto no finalizadas">🛠 Tareas pendientes: <strong>{{ c.tareasPendientes }}</strong></span>
          </div>

          <ul class="lista-proyectos">
            <li v-for="p in c.proyectosVisibles" :key="p.id">
              <button class="item-proyecto" :class="{ asistencias: p.es_asistencias }" @click="abrirProyecto(p.id)">
                <span class="nombre-proyecto">{{ p.es_asistencias ? '📥 Asistencias' : p.nombre }}</span>
                <span class="derecha">
                  <span class="conteo">{{ p.totalTareas }}</span>
                  <ChipEstadoProyecto v-if="!p.es_asistencias" :estado="p.estado" />
                </span>
              </button>
            </li>
          </ul>

          <div class="acciones-tarjeta">
            <button v-if="esPM" @click="nuevoProyecto(c)">+ Nuevo proyecto</button>
            <button @click="abrirResumen(c)">📋 Resumen</button>
          </div>
        </article>
      </div>

      <FormularioProyecto ref="formularioRef" :cliente="clienteParaNuevo" @creado="cargar" />
      <ModalGenerarResumen ref="modalResumenRef" :proyectos="proyectosParaResumen" :clientes="clientes" />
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
}
.selector-estado {
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.rejilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
}
.tarjeta-cliente {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1rem;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
  box-shadow: var(--shadow);
}
.cabecera {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
}
.cabecera h3 {
  margin: 0;
}
.nombre-cliente {
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-weight: 700;
  color: var(--accent);
  text-align: left;
  cursor: pointer;
}
.nombre-cliente:hover {
  text-decoration: underline;
}
.org {
  font-size: 0.75rem;
  opacity: 0.7;
}
.porcentaje {
  font-weight: 700;
  font-size: 1.1rem;
}
.barra-avance {
  display: flex;
  height: 10px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--bg-suave);
}
.segmento {
  flex-basis: 0;
}
.leyenda {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.75rem;
  font-size: 0.75rem;
  opacity: 0.85;
}
.punto {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 0.3rem;
}
.pendientes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  font-size: 0.8rem;
}
.sin-tareas {
  margin: 0;
  font-size: 0.8rem;
  opacity: 0.6;
}
.lista-proyectos {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.item-proyecto {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 0.6rem;
  text-align: left;
  background: var(--bg-suave);
  color: inherit;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}
.item-proyecto:hover {
  border-color: var(--accent);
}
.item-proyecto.asistencias {
  font-weight: 600;
}
.nombre-proyecto {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.derecha {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-shrink: 0;
}
.conteo {
  font-size: 0.75rem;
  opacity: 0.7;
}
.controles-superior {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.acciones-tarjeta {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.acciones-tarjeta button {
  font-size: 0.8rem;
}
.vacio {
  opacity: 0.75;
}
.error {
  color: var(--rojo, #d32f2f);
}
</style>
