<script setup>
import { ref, onMounted, computed, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import ModalDialogo from '../components/ModalDialogo.vue';
import FilaTarea from '../components/FilaTarea.vue';
import { api } from '../api.js';
import { calcularRangoExtendido, generarColumnasTiempo, hoyISO, finDeMesActualISO } from '../fechas.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();

const proyecto = ref(null);
const estados = ref([]);
const responsables = ref([]);
const cargando = ref(true);
const error = ref(null);

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    const [p, listaEstados, listaResponsables] = await Promise.all([
      api.proyectos.obtener(props.id),
      api.estados.listar(),
      api.responsables.listar(),
    ]);
    proyecto.value = p;
    estados.value = listaEstados;
    responsables.value = listaResponsables;
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

const modoAgrupado = computed(() => (proyecto.value?.sistemas.length ?? 0) > 1);
const tareasSimples = computed(() => proyecto.value?.tareasPorSistema[0]?.tareas ?? []);

// Todas las tareas (raíz + subtareas) del proyecto, para calcular el rango.
const todasLasTareas = computed(() => {
  if (!proyecto.value) return [];
  return proyecto.value.tareasPorSistema.flatMap((g) => g.tareas.flatMap((t) => [t, ...t.subtareas]));
});

// Eje de tiempo dinámico: arranca en proyecto.inicio/fin y se EXTIENDE si
// alguna tarea cae fuera (nunca se recorta). Ver client/src/fechas.js.
const rango = computed(() => {
  if (!proyecto.value) return null;
  return calcularRangoExtendido([{ inicio: proyecto.value.inicio, fin: proyecto.value.fin }], todasLasTareas.value);
});

const columnas = computed(() => {
  if (!rango.value) return { dias: [], meses: [] };
  return generarColumnasTiempo(rango.value.inicio, rango.value.fin);
});

const estadosOrdenados = computed(() => [...estados.value].sort((a, b) => a.orden - b.orden));

function idEstadoPendiente() {
  return estados.value.find((e) => e.nombre === 'Pendiente')?.id ?? '';
}

// --- Editar proyecto (nombre + fechas base del eje) ---
const mostrarModalProyecto = ref(false);
const formProyecto = ref({ nombre: '', inicio: '', fin: '' });

function abrirEditarProyecto() {
  formProyecto.value = {
    nombre: proyecto.value.nombre,
    inicio: proyecto.value.inicio ?? '',
    fin: proyecto.value.fin ?? '',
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
    });
    mostrarModalProyecto.value = false;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

// --- Modal de tarea/subtarea ---
const mostrarModalTarea = ref(false);
const tareaEnEdicion = ref(null);
const contexto = ref({ sistemaId: null, tareaPadreId: null });
const formTarea = ref({ titulo: '', responsable_id: '', estado_id: '', inicio: '', fin: '', prioridad: '' });
const inputTituloRef = ref(null);

function tituloModal() {
  if (tareaEnEdicion.value) return 'Editar tarea';
  return contexto.value.tareaPadreId ? 'Nueva subtarea' : 'Nueva tarea';
}

function abrirNuevaTarea(sistemaId) {
  tareaEnEdicion.value = null;
  contexto.value = { sistemaId, tareaPadreId: null };
  formTarea.value = { titulo: '', responsable_id: '', estado_id: idEstadoPendiente(), inicio: hoyISO(), fin: finDeMesActualISO(), prioridad: '' };
  mostrarModalTarea.value = true;
}

function abrirNuevaSubtarea(tareaPadre) {
  tareaEnEdicion.value = null;
  contexto.value = { sistemaId: tareaPadre.sistema_id, tareaPadreId: tareaPadre.id };
  formTarea.value = { titulo: '', responsable_id: '', estado_id: idEstadoPendiente(), inicio: hoyISO(), fin: finDeMesActualISO(), prioridad: '' };
  mostrarModalTarea.value = true;
}

// Responsable/Estado NO se piden aquí: se editan con un clic en su chip,
// directo en la fila del grid (edición ágil).
function abrirEditarTarea(tarea) {
  tareaEnEdicion.value = tarea;
  contexto.value = { sistemaId: tarea.sistema_id, tareaPadreId: tarea.tarea_padre_id };
  formTarea.value = {
    titulo: tarea.titulo,
    inicio: tarea.inicio ?? '',
    fin: tarea.fin ?? '',
    prioridad: tarea.prioridad ?? '',
  };
  mostrarModalTarea.value = true;
}

async function guardarTarea() {
  const titulo = formTarea.value.titulo.trim();
  if (!titulo) return;

  const datos = {
    titulo,
    inicio: formTarea.value.inicio || null,
    fin: formTarea.value.fin || null,
    prioridad: formTarea.value.prioridad === '' ? null : Number(formTarea.value.prioridad),
  };

  try {
    if (tareaEnEdicion.value) {
      await api.tareas.actualizar(tareaEnEdicion.value.id, datos);
      mostrarModalTarea.value = false;
    } else {
      await api.tareas.crear({
        ...datos,
        responsable_id: formTarea.value.responsable_id || null,
        estado_id: formTarea.value.estado_id || idEstadoPendiente(),
        proyecto_id: props.id,
        sistema_id: contexto.value.sistemaId,
        tarea_padre_id: contexto.value.tareaPadreId,
      });
      // Creación en cadena: mismo responsable/estado/fechas, solo cambia el
      // título. El modal se queda abierto si el usuario quiere seguir.
      if (confirm('Tarea creada. ¿Crear otra con el mismo responsable y fechas?')) {
        formTarea.value = { ...formTarea.value, titulo: '' };
        await nextTick();
        inputTituloRef.value?.focus();
      } else {
        mostrarModalTarea.value = false;
      }
    }
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function borrarTarea(tarea) {
  const aviso = tarea.subtareas?.length
    ? `¿Borrar "${tarea.titulo}" y sus ${tarea.subtareas.length} subtarea(s)?`
    : `¿Borrar "${tarea.titulo}"?`;
  if (!confirm(aviso)) return;
  try {
    await api.tareas.borrar(tarea.id);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function cambiarEstadoInline(tarea, estadoId) {
  try {
    await api.tareas.actualizar(tarea.id, { estado_id: estadoId });
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function cambiarResponsableInline(tarea, responsableId) {
  try {
    await api.tareas.actualizar(tarea.id, { responsable_id: responsableId });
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
      <h2>{{ proyecto.nombre }}</h2>
      <div class="datos-proyecto">
        <span v-if="proyecto.inicio || proyecto.fin" class="fechas-resumen">
          {{ proyecto.inicio ?? '—' }} → {{ proyecto.fin ?? '—' }}
        </span>
        <span v-else class="fechas-resumen sin-fechas">Sin fechas definidas</span>
        <button @click="abrirEditarProyecto">✎ Editar</button>
      </div>
    </div>

    <div class="leyenda">
      <span v-for="e in estadosOrdenados" :key="e.id" class="chip-leyenda" :style="{ backgroundColor: e.color }">{{ e.nombre }}</span>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>

    <p v-else-if="!rango" class="vacio">
      Este proyecto todavía no tiene fechas. Usa "✎ Editar" arriba, o ponle fechas a una tarea, para ver el cronograma.
    </p>

    <div v-else class="contenedor-grid">
      <table class="grid">
        <colgroup>
          <col style="width: 360px" />
          <col style="width: 90px" />
          <col style="width: 70px" />
          <col style="width: 70px" />
          <col v-for="dia in columnas.dias" :key="dia.fecha" style="width: 30px" />
        </colgroup>
        <thead>
          <tr>
            <th class="sticky sticky-1 esquina" rowspan="2">Tarea</th>
            <th class="sticky sticky-2 esquina" rowspan="2">Asignado</th>
            <th class="sticky sticky-3 esquina" rowspan="2">Inicio</th>
            <th class="sticky sticky-4 esquina" rowspan="2">Fin</th>
            <th v-for="mes in columnas.meses" :key="mes.mesKey" :colspan="mes.colspan" class="celda-mes">{{ mes.label }}</th>
          </tr>
          <tr>
            <th v-for="dia in columnas.dias" :key="dia.fecha" class="celda-dia">{{ dia.diaMes }}</th>
          </tr>
        </thead>
        <tbody>
          <template v-if="modoAgrupado">
            <template v-for="grupo in proyecto.tareasPorSistema" :key="grupo.sistema.id">
              <tr class="fila-grupo">
                <td class="titulo-grupo sticky sticky-1" colspan="4">
                  {{ grupo.sistema.nombre }}
                  <button @click="abrirNuevaTarea(grupo.sistema.id)">+ agregar</button>
                </td>
                <td :colspan="columnas.dias.length" class="relleno-grupo"></td>
              </tr>
              <FilaTarea
                v-for="t in grupo.tareas"
                :key="t.id"
                :tarea="t"
                :dias="columnas.dias"
                :estados="estados"
                :responsables="responsables"
                @editar="abrirEditarTarea"
                @borrar="borrarTarea"
                @nueva-subtarea="abrirNuevaSubtarea"
                @cambiar-estado="cambiarEstadoInline"
                @cambiar-responsable="cambiarResponsableInline"
              />
              <tr v-if="grupo.tareas.length === 0">
                <td :colspan="4 + columnas.dias.length" class="vacio-fila">Sin tareas.</td>
              </tr>
            </template>
          </template>

          <template v-else>
            <tr class="fila-grupo">
              <td class="titulo-grupo sticky sticky-1" colspan="4">
                <button @click="abrirNuevaTarea(proyecto.sistemas[0]?.id ?? null)">+ agregar tarea</button>
              </td>
              <td :colspan="columnas.dias.length" class="relleno-grupo"></td>
            </tr>
            <FilaTarea
              v-for="t in tareasSimples"
              :key="t.id"
              :tarea="t"
              :dias="columnas.dias"
              :estados="estados"
              :responsables="responsables"
              @editar="abrirEditarTarea"
              @borrar="borrarTarea"
              @nueva-subtarea="abrirNuevaSubtarea"
              @cambiar-estado="cambiarEstadoInline"
              @cambiar-responsable="cambiarResponsableInline"
            />
            <tr v-if="tareasSimples.length === 0">
              <td :colspan="4 + columnas.dias.length" class="vacio-fila">Sin tareas.</td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <ModalDialogo v-if="mostrarModalTarea" :titulo="tituloModal()" @cerrar="mostrarModalTarea = false">
      <form @submit.prevent="guardarTarea">
        <p>
          <label>Título<br /><input ref="inputTituloRef" v-model="formTarea.titulo" required autofocus /></label>
        </p>
        <template v-if="!tareaEnEdicion">
          <p>
            <label>
              Responsable<br />
              <select v-model="formTarea.responsable_id">
                <option value="">Sin asignar</option>
                <option v-for="r in responsables" :key="r.id" :value="r.id">{{ r.nombre }}</option>
              </select>
            </label>
          </p>
          <p>
            <label>
              Estado<br />
              <select v-model="formTarea.estado_id">
                <option v-for="e in estados" :key="e.id" :value="e.id">{{ e.nombre }}</option>
              </select>
            </label>
          </p>
        </template>
        <p class="fila-fechas">
          <label>Inicio<br /><input type="date" v-model="formTarea.inicio" /></label>
          <label>Fin<br /><input type="date" v-model="formTarea.fin" /></label>
        </p>
        <p>
          <label>Prioridad<br /><input type="number" v-model="formTarea.prioridad" /></label>
        </p>
        <div class="acciones-formulario">
          <button type="button" @click="mostrarModalTarea = false">Cancelar</button>
          <button type="submit" class="primario">Guardar</button>
        </div>
      </form>
    </ModalDialogo>

    <ModalDialogo v-if="mostrarModalProyecto" titulo="Editar proyecto" @cerrar="mostrarModalProyecto = false">
      <form @submit.prevent="guardarProyecto">
        <p>
          <label>Nombre<br /><input v-model="formProyecto.nombre" required autofocus /></label>
        </p>
        <p class="fila-fechas">
          <label>Inicio<br /><input type="date" v-model="formProyecto.inicio" /></label>
          <label>Fin<br /><input type="date" v-model="formProyecto.fin" /></label>
        </p>
        <div class="acciones-formulario">
          <button type="button" @click="mostrarModalProyecto = false">Cancelar</button>
          <button type="submit" class="primario">Guardar</button>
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
.leyenda {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0.75rem 0 1rem;
}
.chip-leyenda {
  color: white;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
}
.vacio {
  opacity: 0.75;
}

.contenedor-grid {
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
}
table.grid {
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  font-size: 0.85rem;
}
table.grid th, table.grid td {
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  padding: 0.25rem 0.4rem;
}
.sticky {
  position: sticky;
  background: var(--bg);
  z-index: 2;
}
.sticky-1 { left: 0; }
.sticky-2 { left: 360px; }
.sticky-3 { left: 450px; }
.sticky-4 { left: 520px; }
th.sticky.esquina {
  background: var(--bg-suave);
  z-index: 3;
}
.celda-mes, .celda-dia {
  text-align: center;
  background: var(--bg-suave);
  font-weight: 600;
}
.celda-dia {
  font-weight: 400;
  font-size: 0.78rem;
}
.fila-grupo .titulo-grupo {
  background: var(--bg-suave);
  font-weight: 700;
  z-index: 2;
}
.fila-grupo .titulo-grupo button {
  margin-left: 0.75rem;
  font-weight: 400;
}
.relleno-grupo {
  background: var(--bg-suave);
}
.vacio-fila {
  opacity: 0.7;
  font-size: 0.85rem;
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
