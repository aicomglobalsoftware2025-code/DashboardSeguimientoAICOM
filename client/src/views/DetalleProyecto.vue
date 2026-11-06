<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import ModalDialogo from '../components/ModalDialogo.vue';
import GridSeguimiento from '../components/GridSeguimiento.vue';
import ChipEstadoProyecto from '../components/ChipEstadoProyecto.vue';
import ModalSincronizarJira from '../components/ModalSincronizarJira.vue';
import SincronizarAsistencias from '../components/SincronizarAsistencias.vue';
import ModalGenerarResumen from '../components/ModalGenerarResumen.vue';
import { inicioDeMesActualISO } from '../fechas.js';
import { api } from '../api.js';
import { usePermisos } from '../composables/usePermisos.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();
const { esPM } = usePermisos();

const proyecto = ref(null);
const estados = ref([]);
const responsables = ref([]);
const error = ref(null);

async function cargar() {
  error.value = null;
  try {
    const [p, listaEstados, listaResponsables, listaSistemas] = await Promise.all([
      api.proyectos.obtener(props.id),
      api.estados.listar(),
      api.responsables.listar(),
      api.sistemas.listar(),
    ]);
    proyecto.value = p;
    estados.value = listaEstados;
    responsables.value = listaResponsables;
    catalogoSistemas.value = listaSistemas;
  } catch (e) {
    error.value = e.message;
  }
}

onMounted(cargar);

// GridSeguimiento agrupa por "sistema" aquí: cada grupo trae proyectoId
// (siempre el de esta página) y sistemaId (el del grupo) ya resueltos.
// g.sistema es null en un proyecto "sin sistema" (ver proyectos.js): ese
// caso arma un único grupo con sistemaId null, para poder crear tareas ahí.
const grupos = computed(() => {
  if (!proyecto.value) return [];
  // Módulo por Cliente: las asistencias de Jira van en su propia SECCIÓN
  // (2º nivel del grid), con un grupo por aplicación y "Otros" para las que
  // no tienen; sin "+ agregar" (solo entran desde Jira). Si hay asistencias,
  // el resto de grupos va en la sección "Tareas del proyecto"; si no, el grid
  // se ve como siempre (sin secciones). "Sin producto" en vez de "Sin sistema".
  const deCliente = !!proyecto.value.cliente_id;
  const hayAsistencias = proyecto.value.tareasPorSistema.some((g) => g.tipo === 'asistencias');
  return proyecto.value.tareasPorSistema.map((g) => {
    if (g.tipo === 'asistencias') {
      return {
        id: `asistencias-${g.sistema?.id ?? 'otros'}`,
        seccion: '📥 Asistencias Jira',
        nombre: `${g.sistema?.nombre ?? 'Otros'} (${g.tareas.length})`,
        tareas: g.tareas,
        proyectoId: proyecto.value.id,
        sistemaId: g.sistema?.id ?? null,
        sinAgregar: true,
      };
    }
    return {
      id: g.sistema?.id ?? 'sin-sistema',
      seccion: hayAsistencias ? '🛠 Tareas del proyecto' : undefined,
      nombre: g.sistema?.nombre ?? (deCliente ? 'Sin producto' : 'Sin sistema'),
      tareas: g.tareas,
      proyectoId: proyecto.value.id,
      sistemaId: g.sistema?.id ?? null,
    };
  });
});

const basesRango = computed(() => (proyecto.value ? [{ inicio: proyecto.value.inicio, fin: proyecto.value.fin }] : []));

const responsableDelProyecto = computed(() =>
  responsables.value.find((r) => r.id === proyecto.value?.responsable_id)
);

// Sistemas VINCULADOS al proyecto (tabla proyecto_sistema), tal cual los
// devuelve el backend. Ojo: ya no salen de los grupos del grid, porque un
// proyecto sin vinculados agrupa por el sistema de cada tarea.
const catalogoSistemas = ref([]);
const sistemasDelProyecto = computed(() => proyecto.value?.sistemas ?? []);

// Opciones del selector de sistema de una tarea: los vinculados; si el
// proyecto no tiene ninguno, TODO el catálogo (misma regla que el backend).
const sistemasParaTarea = computed(() =>
  sistemasDelProyecto.value.length ? sistemasDelProyecto.value : catalogoSistemas.value
);

const modalSincronizarJira = ref(null);

// "Avances del proyecto": el resumen de siempre, fijo en este proyecto y
// desde su fecha de inicio (o inicio de mes si no tiene) hasta hoy.
const modalResumenRef = ref(null);
function abrirAvancesProyecto() {
  modalResumenRef.value.abrir({
    proyectoId: proyecto.value.id,
    desde: proyecto.value.inicio || inicioDeMesActualISO(),
  });
}

// Módulo por Cliente: en un proyecto de cliente, "Sincronizar con Jira" trae
// las asistencias por la Organización del cliente (mismo componente que la
// pantalla "Asistencias Jira"), no por responsable. Solo PM (el backend
// también lo exige). En proyectos por Producto sigue el modal de siempre.
const mostrarSincronizarCliente = ref(false);
function abrirSincronizar() {
  if (proyecto.value?.cliente_id) mostrarSincronizarCliente.value = true;
  else modalSincronizarJira.value.abrir();
}

// --- Editar proyecto (nombre + fechas base del eje + responsable) ---
// Módulo por Cliente: un proyecto de cliente además elige sus Productos
// (sistemas vinculados) aquí, porque el contenedor de asistencias nace sin
// ninguno. En proyectos por Producto esto no se muestra (sin cambios).
const esDeCliente = computed(() => !!proyecto.value?.cliente_id);
const catalogoProductos = ref([]);
const productosMarcados = ref([]);
const mostrarModalProyecto = ref(false);
const formProyecto = ref({ nombre: '', inicio: '', fin: '', responsable_id: '', estado: 'Activo' });
const ESTADOS_PROYECTO = ['Activo', 'Inactivo', 'Finalizado'];

async function abrirEditarProyecto() {
  if (esDeCliente.value) {
    try {
      catalogoProductos.value = await api.sistemas.listar();
    } catch (e) {
      alert(e.message);
      return;
    }
    productosMarcados.value = sistemasDelProyecto.value.map((s) => s.id);
  }
  formProyecto.value = {
    nombre: proyecto.value.nombre,
    inicio: proyecto.value.inicio ?? '',
    fin: proyecto.value.fin ?? '',
    responsable_id: proyecto.value.responsable_id ?? '',
    estado: proyecto.value.estado ?? 'Activo',
  };
  mostrarModalProyecto.value = true;
}

async function guardarProyecto() {
  const nombre = formProyecto.value.nombre.trim();
  if (!nombre) return;
  try {
    await api.proyectos.actualizar(props.id, {
      nombre,
      inicio: formProyecto.value.inicio || null,
      fin: formProyecto.value.fin || null,
      responsable_id: formProyecto.value.responsable_id || null,
      estado: formProyecto.value.estado,
    });
    if (esDeCliente.value) {
      // Diferencia entre lo vinculado y lo marcado. Desvincular falla si el
      // producto ya tiene tareas en este proyecto (FK) — se avisa y se sigue.
      const actuales = sistemasDelProyecto.value.map((s) => s.id);
      for (const id of productosMarcados.value.filter((x) => !actuales.includes(x))) {
        await api.proyectos.vincularSistema(props.id, id);
      }
      for (const id of actuales.filter((x) => !productosMarcados.value.includes(x))) {
        try {
          await api.proyectos.desvincularSistema(props.id, id);
        } catch (e) {
          const nombre = catalogoProductos.value.find((s) => s.id === id)?.nombre ?? id;
          alert(`No se quitó el producto ${nombre}: ${e.message}`);
        }
      }
    }
    mostrarModalProyecto.value = false;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <section v-if="proyecto">
    <button class="volver" @click="router.back()">← Volver</button>

    <div class="encabezado">
      <div>
        <p v-if="proyecto.cliente_nombre" class="cliente-cabecera">Cliente: {{ proyecto.cliente_nombre }}</p>
        <h2>{{ proyecto.nombre }}</h2>
      </div>
      <div class="datos-proyecto">
        <ChipEstadoProyecto :estado="proyecto.estado" />
        <span v-if="responsableDelProyecto" class="chip-responsable" :style="{ backgroundColor: responsableDelProyecto.color }">
          {{ responsableDelProyecto.nombre }}
        </span>
        <span v-if="proyecto.inicio || proyecto.fin" class="fechas-resumen">
          {{ proyecto.inicio ?? '—' }} → {{ proyecto.fin ?? '—' }}
        </span>
        <span v-else class="fechas-resumen sin-fechas">Sin fechas definidas</span>
        <button v-if="!esDeCliente || esPM" @click="abrirSincronizar">⇄ Sincronizar con Jira</button>
        <button @click="abrirAvancesProyecto">📋 Avances del proyecto</button>
        <button v-if="esPM" @click="abrirEditarProyecto">✎ Editar</button>
      </div>
    </div>

    <!-- GridSeguimiento se mantiene SIEMPRE montado una vez que "proyecto" ya
         cargó una vez (el v-if de la sección padre garantiza eso). Si aquí
         se ocultara con "cargando" en cada refresco, Vue destruiría y
         recrearía el componente en cada @cambio (crear tarea, cambiar
         estado, arrastrar...), perdiendo su estado interno — por eso el
         modal de "crear otra tarea seguida" nunca volvía a aparecer. -->
    <p v-if="error" class="error">{{ error }}</p>

    <GridSeguimiento
      v-else
      :grupos="grupos"
      :estados="estados"
      :responsables="responsables"
      :bases-rango="basesRango"
      :solo-mias-al-inicio="!esPM && !!proyecto.cliente_id"
      :sistemas="sistemasParaTarea"
      :etiqueta-sistema="proyecto.cliente_id ? 'Producto' : 'Sistema'"
      etiqueta-rango-total="Rango del proyecto"
      @cambio="cargar"
    />

    <ModalDialogo v-if="mostrarModalProyecto" titulo="Editar proyecto" @cerrar="mostrarModalProyecto = false">
      <form @submit.prevent="guardarProyecto">
        <p>
          <label>Nombre<br /><input v-model="formProyecto.nombre" required autofocus :disabled="!!proyecto.es_asistencias" /></label>
        </p>
        <p class="fila-fechas">
          <label>Inicio<br /><input type="date" v-model="formProyecto.inicio" /></label>
          <label>Fin<br /><input type="date" v-model="formProyecto.fin" /></label>
        </p>
        <p>
          <label>
            Responsable del proyecto<br />
            <select v-model="formProyecto.responsable_id">
              <option value="">Sin asignar</option>
              <option v-for="r in responsables" :key="r.id" :value="r.id">{{ r.nombre }}</option>
            </select>
          </label>
        </p>
        <p>
          <label>
            Estado<br />
            <select v-model="formProyecto.estado">
              <option v-for="e in ESTADOS_PROYECTO" :key="e" :value="e">{{ e }}</option>
            </select>
          </label>
        </p>
        <p v-if="esDeCliente">
          Productos<br />
          <label v-for="s in catalogoProductos" :key="s.id" class="opcion-producto">
            <input type="checkbox" :value="s.id" v-model="productosMarcados" />
            {{ s.nombre }}
          </label>
        </p>
        <div class="acciones-formulario">
          <button type="button" @click="mostrarModalProyecto = false">Cancelar</button>
          <button type="submit" class="primario">Guardar</button>
        </div>
      </form>
    </ModalDialogo>

    <ModalDialogo
      v-if="mostrarSincronizarCliente"
      :titulo="`Sincronizar con Jira — ${proyecto.cliente_nombre}`"
      @cerrar="mostrarSincronizarCliente = false"
    >
      <SincronizarAsistencias
        :cliente-id="proyecto.cliente_id"
        :proyecto-destino-id="proyecto.id"
        @sincronizado="cargar"
      />
    </ModalDialogo>

    <ModalGenerarResumen ref="modalResumenRef" :proyectos="[{ id: proyecto.id, nombre: proyecto.nombre }]" />

    <ModalSincronizarJira
      ref="modalSincronizarJira"
      :proyecto-id="proyecto.id"
      :sistemas="sistemasDelProyecto"
      :responsables="responsables"
      :estados="estados"
      @sincronizado="cargar"
    />
  </section>

  <p v-else-if="error" class="error">{{ error }}</p>
  <p v-else>Cargando...</p>
</template>

<style scoped>
.volver {
  margin-bottom: 0.5rem;
}
.encabezado {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1rem;
}
.datos-proyecto {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 0.85rem;
}
.fechas-resumen.sin-fechas {
  opacity: 0.7;
  font-style: italic;
}
.chip-responsable {
  color: white;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
}
.fila-fechas {
  display: flex;
  gap: 1rem;
}
.cliente-cabecera {
  margin: 0;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--accent);
}
.opcion-producto {
  display: block;
  padding: 0.15rem 0;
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
