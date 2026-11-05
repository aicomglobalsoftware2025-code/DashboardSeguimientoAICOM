<script setup>
import { ref, computed, nextTick, watch } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import FilaTarea from './FilaTarea.vue';
import DrawerBitacora from './DrawerBitacora.vue';
import { api } from '../api.js';
import { calcularRangoExtendido, generarColumnasTiempo, hoyISO, finDeMesActualISO, inicioDeMesActualISO, ventanaHoy } from '../fechas.js';
import { useSesion } from '../composables/useSesion.js';
import { useTrabajandoAhora } from '../composables/useTrabajandoAhora.js';

// Grid de Seguimiento reutilizable: lo usan tanto DetalleProyecto.vue (grupos
// = sistemas de UN proyecto) como SistemaCronograma.vue (grupos = proyectos
// de UN sistema). Cada grupo trae proyectoId/sistemaId ya resueltos por el
// padre, así este componente no necesita saber qué representa "grupo".
const props = defineProps({
  // seccion? (opcional): agrupación de 2º nivel. Cuando cambia respecto al grupo
  // anterior, se pinta una fila de sección encima (ej. cronograma de cliente:
  // sección = proyecto, grupo = aplicación). Sin seccion: comportamiento de siempre.
  grupos: { type: Array, required: true }, // [{ id, nombre, tareas, proyectoId, sistemaId, sinAgregar?, seccion? }]
  estados: { type: Array, required: true },
  responsables: { type: Array, required: true },
  basesRango: { type: Array, default: () => [] }, // [{inicio, fin}] para el modo "rango total"
  siempreAgrupar: { type: Boolean, default: false },
  etiquetaRangoTotal: { type: String, default: 'Rango del proyecto' },
  // Módulo por Cliente: el responsable (no PM) arranca viendo solo lo suyo,
  // pero puede pasar a "Ver todo". Por defecto false = comportamiento de siempre.
  soloMiasAlInicio: { type: Boolean, default: false },
  // Sistemas vinculados al proyecto, para elegir/cambiar el sistema de una
  // tarea en el modal. null = no se muestra el selector (ej. cronograma de
  // sistema, donde el sistema ya está fijado): comportamiento de siempre.
  sistemas: { type: Array, default: null },
  etiquetaSistema: { type: String, default: 'Sistema' },
});

const emit = defineEmits(['cambio']);

const modoAgrupado = computed(() => props.siempreAgrupar || props.grupos.length > 1);

// Expandir/contraer (botón +/−) por grupo ('g:<id>') y por sección
// ('s:<nombre>'). Solo visual y en memoria: al recargar todo vuelve
// expandido. Set reemplazado (no mutado) para que Vue detecte el cambio.
const colapsados = ref(new Set());
function alternarColapso(clave) {
  const copia = new Set(colapsados.value);
  if (copia.has(clave)) copia.delete(clave);
  else copia.add(clave);
  colapsados.value = copia;
}
function estaColapsado(clave) {
  return colapsados.value.has(clave);
}

// Toggle "Ver todo / Solo mis tareas". Es SOLO de visualización: no toca
// datos, permisos, ni el eje de tiempo (por eso todasLasTareas, usado por el
// rango "total", sigue leyendo de props.grupos SIN filtrar más abajo).
const { usuario } = useSesion();
const soloMisTareas = ref(props.soloMiasAlInicio);

// Una tarea raíz se muestra si es del usuario, O si alguna de sus subtareas
// lo es (para no dejarla huérfana). Las subtareas visibles de una tarea
// mostrada son SIEMPRE solo las del usuario, sea cual sea el motivo por el
// que el padre quedó visible.
function filtrarTareasDelUsuario(tareas) {
  const miId = usuario.value?.id;
  return tareas
    .map((t) => {
      const subtareasMias = t.subtareas.filter((s) => s.responsable_id === miId);
      const tareaEsMia = t.responsable_id === miId;
      if (!tareaEsMia && subtareasMias.length === 0) return null;
      return { ...t, subtareas: subtareasMias };
    })
    .filter(Boolean);
}

const gruposFiltrados = computed(() => {
  if (!soloMisTareas.value) return props.grupos;
  return props.grupos.map((g) => ({ ...g, tareas: filtrarTareasDelUsuario(g.tareas) }));
});

const tareasSimples = computed(() => gruposFiltrados.value[0]?.tareas ?? []);

// SIN filtrar a propósito: el eje de tiempo no debe angostarse ni moverse
// por activar "Solo mis tareas".
const todasLasTareas = computed(() =>
  props.grupos.flatMap((g) => g.tareas.flatMap((t) => [t, ...t.subtareas]))
);

// Rango de eje a mostrar. '2semanas'/'mes' son ventana FIJA (las tareas que
// se salen se recortan en el grid, ver CeldaBarra.vue); solo el modo "total"
// se EXTIENDE para no esconder ninguna tarea. Ver client/src/fechas.js.
const rangoSeleccionado = ref('2semanas');

const rango = computed(() => {
  if (rangoSeleccionado.value === '2semanas') return ventanaHoy(14, 14);
  if (rangoSeleccionado.value === 'mes') return { inicio: inicioDeMesActualISO(), fin: finDeMesActualISO() };
  return calcularRangoExtendido(props.basesRango, todasLasTareas.value);
});

const columnas = computed(() => {
  if (!rango.value) return { dias: [], meses: [] };
  return generarColumnasTiempo(rango.value.inicio, rango.value.fin);
});

const indiceHoy = computed(() => columnas.value.dias.findIndex((d) => d.fecha === hoyISO()));
const estadosOrdenados = computed(() => [...props.estados].sort((a, b) => a.orden - b.orden));

function idEstadoPendiente() {
  return props.estados.find((e) => e.nombre === 'Pendiente')?.id ?? '';
}

// --- Modal de tarea/subtarea ---
const mostrarModalTarea = ref(false);
const tareaEnEdicion = ref(null);
// Campo "Prioridad" oculto por ahora (decisión del PM). El dato se conserva:
// al editar se reenvía el valor que ya tenía la tarea. Poner en true para mostrarlo.
const MOSTRAR_PRIORIDAD = false;
const contexto = ref({ proyectoId: null, sistemaId: null, tareaPadreId: null });
const formTarea = ref({ titulo: '', responsable_id: '', estado_id: '', inicio: '', fin: '', prioridad: '', sistema_id: '' });

// Selector de sistema: solo si el padre pasó la lista de sistemas, y nunca en
// subtareas (heredan el del padre; se muestra solo como lectura).
const conSelectorSistema = computed(() => props.sistemas !== null && !contexto.value.tareaPadreId);
const nombreSistemaHeredado = computed(() =>
  props.sistemas?.find((s) => s.id === contexto.value.sistemaId)?.nombre ?? `Sin ${props.etiquetaSistema.toLowerCase()}`
);
const inputTituloRef = ref(null);

function tituloModal() {
  if (tareaEnEdicion.value) return 'Editar tarea';
  return contexto.value.tareaPadreId ? 'Nueva subtarea' : 'Nueva tarea';
}

function abrirNuevaTarea(grupo) {
  tareaEnEdicion.value = null;
  contexto.value = { proyectoId: grupo.proyectoId, sistemaId: grupo.sistemaId, tareaPadreId: null };
  formTarea.value = { titulo: '', responsable_id: '', estado_id: idEstadoPendiente(), inicio: hoyISO(), fin: finDeMesActualISO(), prioridad: '', sistema_id: grupo.sistemaId ?? '' };
  mostrarModalTarea.value = true;
}

function abrirNuevaSubtarea(tareaPadre) {
  tareaEnEdicion.value = null;
  contexto.value = { proyectoId: tareaPadre.proyecto_id, sistemaId: tareaPadre.sistema_id, tareaPadreId: tareaPadre.id };
  formTarea.value = { titulo: '', responsable_id: '', estado_id: idEstadoPendiente(), inicio: hoyISO(), fin: finDeMesActualISO(), prioridad: '' };
  mostrarModalTarea.value = true;
}

// Responsable/Estado NO se piden aquí: se editan con un clic en su chip,
// directo en la fila del grid (edición ágil).
function abrirEditarTarea(tarea) {
  tareaEnEdicion.value = tarea;
  contexto.value = { proyectoId: tarea.proyecto_id, sistemaId: tarea.sistema_id, tareaPadreId: tarea.tarea_padre_id };
  formTarea.value = {
    titulo: tarea.titulo,
    inicio: tarea.inicio ?? '',
    fin: tarea.fin ?? '',
    prioridad: tarea.prioridad ?? '',
    sistema_id: tarea.sistema_id ?? '',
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
    // Sistema elegido en el modal ('' = sin sistema). Al editar solo se manda
    // si cambió: el backend lo trata como campo de PM.
    const sistemaElegido = formTarea.value.sistema_id === '' ? null : Number(formTarea.value.sistema_id);
    if (tareaEnEdicion.value) {
      if (conSelectorSistema.value && sistemaElegido !== (tareaEnEdicion.value.sistema_id ?? null)) {
        datos.sistema_id = sistemaElegido;
      }
      await api.tareas.actualizar(tareaEnEdicion.value.id, datos);
      mostrarModalTarea.value = false;
    } else {
      await api.tareas.crear({
        ...datos,
        responsable_id: formTarea.value.responsable_id || null,
        estado_id: formTarea.value.estado_id || idEstadoPendiente(),
        proyecto_id: contexto.value.proyectoId,
        sistema_id: conSelectorSistema.value ? sistemaElegido : contexto.value.sistemaId,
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
    emit('cambio');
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
    emit('cambio');
  } catch (e) {
    alert(e.message);
  }
}

async function cambiarEstadoInline(tarea, estadoId) {
  try {
    await api.tareas.actualizar(tarea.id, { estado_id: estadoId });
    emit('cambio');
  } catch (e) {
    alert(e.message);
  }
}

async function cambiarResponsableInline(tarea, responsableId) {
  try {
    await api.tareas.actualizar(tarea.id, { responsable_id: responsableId });
    emit('cambio');
  } catch (e) {
    alert(e.message);
  }
}

// --- Bitácora de avances (drawer lateral) ---
const drawerBitacora = ref(null);
function abrirBitacora(tarea) {
  drawerBitacora.value.abrir(tarea);
}

// Marcar/soltar "trabajando ahora" puede pasar dentro de este grid (botón en
// la fila) o dentro del drawer de bitácora, y el modal que resuelve el
// soltar es GLOBAL (uno solo, montado en AppLayout.vue) — así que este grid
// no sabe de forma directa cuándo terminó. `version` sube en cada marcar o
// soltar exitoso, sin importar desde dónde se disparó; con eso basta para
// pedirle al padre que recargue, igual que cualquier otro cambio de tarea.
const { version: versionTrabajandoAhora } = useTrabajandoAhora();
watch(versionTrabajandoAhora, () => emit('cambio'));
</script>

<template>
  <div class="barra-controles">
    <div class="leyenda">
      <span v-for="e in estadosOrdenados" :key="e.id" class="chip-leyenda" :style="{ backgroundColor: e.color }">{{ e.nombre }}</span>
    </div>
    <div class="controles-derecha">
      <label class="selector-mis-tareas">
        <input type="checkbox" v-model="soloMisTareas" />
        {{ soloMisTareas ? 'Solo mis tareas' : 'Ver todo' }}
      </label>
      <label class="selector-rango">
        Rango
        <select v-model="rangoSeleccionado">
          <option value="2semanas">±2 semanas (hoy)</option>
          <option value="mes">Este mes</option>
          <option value="total">{{ etiquetaRangoTotal }}</option>
        </select>
      </label>
    </div>
  </div>

  <p v-if="!rango" class="vacio">
    Sin fechas para calcular "{{ etiquetaRangoTotal }}". Prueba otro rango, o ponle fechas a una tarea.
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
          <th v-for="dia in columnas.dias" :key="dia.fecha" class="celda-dia" :class="{ 'columna-hoy': dia.fecha === hoyISO() }">{{ dia.diaMes }}</th>
        </tr>
      </thead>
      <tbody>
        <template v-if="modoAgrupado">
          <template v-for="(grupo, i) in gruposFiltrados" :key="grupo.id">
            <tr v-if="grupo.seccion && grupo.seccion !== gruposFiltrados[i - 1]?.seccion" class="fila-seccion">
              <td class="titulo-seccion sticky sticky-1" colspan="4">
                <button
                  class="boton-colapso"
                  :title="estaColapsado('s:' + grupo.seccion) ? 'Expandir' : 'Contraer'"
                  @click="alternarColapso('s:' + grupo.seccion)"
                >{{ estaColapsado('s:' + grupo.seccion) ? '+' : '−' }}</button>
                {{ grupo.seccion }}
              </td>
              <td :colspan="columnas.dias.length" class="relleno-seccion"></td>
            </tr>
            <tr v-if="!estaColapsado('s:' + grupo.seccion)" class="fila-grupo" :class="{ 'con-seccion': grupo.seccion }">
              <td class="titulo-grupo sticky sticky-1" colspan="4">
                <button
                  class="boton-colapso"
                  :title="estaColapsado('g:' + grupo.id) ? 'Expandir' : 'Contraer'"
                  @click="alternarColapso('g:' + grupo.id)"
                >{{ estaColapsado('g:' + grupo.id) ? '+' : '−' }}</button>
                {{ grupo.nombre }}
                <!-- sinAgregar: grupos que solo se llenan desde fuera (ej. asistencias de Jira). -->
                <button v-if="!grupo.sinAgregar" @click="abrirNuevaTarea(grupo)">+ agregar</button>
              </td>
              <td :colspan="columnas.dias.length" class="relleno-grupo"></td>
            </tr>
            <template v-if="!estaColapsado('s:' + grupo.seccion) && !estaColapsado('g:' + grupo.id)">
              <FilaTarea
                v-for="t in grupo.tareas"
                :key="t.id"
                :tarea="t"
                :dias="columnas.dias"
                :estados="estados"
                :responsables="responsables"
                :hoy-indice="indiceHoy"
                @editar="abrirEditarTarea"
                @borrar="borrarTarea"
                @nueva-subtarea="abrirNuevaSubtarea"
                @cambiar-estado="cambiarEstadoInline"
                @cambiar-responsable="cambiarResponsableInline"
                @cambio="emit('cambio')"
                @abrir-bitacora="abrirBitacora"
              />
              <tr v-if="grupo.tareas.length === 0">
                <td :colspan="4 + columnas.dias.length" class="vacio-fila">Sin tareas.</td>
              </tr>
            </template>
          </template>
        </template>

        <template v-else>
          <tr class="fila-grupo">
            <td class="titulo-grupo sticky sticky-1" colspan="4">
              <button v-if="grupos[0]" @click="abrirNuevaTarea(grupos[0])">+ agregar tarea</button>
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
            :hoy-indice="indiceHoy"
            @editar="abrirEditarTarea"
            @borrar="borrarTarea"
            @nueva-subtarea="abrirNuevaSubtarea"
            @cambiar-estado="cambiarEstadoInline"
            @cambiar-responsable="cambiarResponsableInline"
            @cambio="emit('cambio')"
            @abrir-bitacora="abrirBitacora"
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
      <p v-if="conSelectorSistema">
        <label>
          {{ etiquetaSistema }}<br />
          <select v-model="formTarea.sistema_id">
            <option value="">— Sin {{ etiquetaSistema.toLowerCase() }} —</option>
            <option v-for="s in sistemas" :key="s.id" :value="s.id">{{ s.nombre }}</option>
          </select>
        </label>
        <span v-if="tareaEnEdicion?.subtareas?.length" class="ayuda-sistema">Sus subtareas se moverán con ella.</span>
      </p>
      <p v-else-if="sistemas !== null && contexto.tareaPadreId" class="ayuda-sistema">
        {{ etiquetaSistema }}: {{ nombreSistemaHeredado }} (heredado de la tarea padre)
      </p>
      <p class="fila-fechas">
        <label>Inicio<br /><input type="date" v-model="formTarea.inicio" /></label>
        <label>Fin<br /><input type="date" v-model="formTarea.fin" /></label>
      </p>
      <p v-if="MOSTRAR_PRIORIDAD">
        <label>Prioridad<br /><input type="number" v-model="formTarea.prioridad" /></label>
      </p>
      <div class="acciones-formulario">
        <button type="button" @click="mostrarModalTarea = false">Cancelar</button>
        <button type="submit" class="primario">Guardar</button>
      </div>
    </form>
  </ModalDialogo>

  <DrawerBitacora ref="drawerBitacora" :estados="estados" />
</template>

<style scoped>
.barra-controles {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 0.75rem 0 1rem;
}
.leyenda {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.controles-derecha {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}
.selector-mis-tareas {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  white-space: nowrap;
  cursor: pointer;
}
.selector-rango {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  white-space: nowrap;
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
.celda-dia.columna-hoy {
  background: var(--accent);
  color: white;
  font-weight: 700;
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
/* Botón +/− de expandir/contraer grupo o sección. Ancho fijo para que el
   nombre no "salte" al cambiar el símbolo. */
.fila-grupo .titulo-grupo .boton-colapso,
.fila-seccion .titulo-seccion .boton-colapso {
  margin: 0 0.4rem 0 0;
  width: 1.4rem;
  height: 1.4rem;
  padding: 0;
  line-height: 1;
  font-weight: 700;
  border-radius: 4px;
}
/* Fila de sección (2º nivel de agrupación, prop opcional grupo.seccion). */
.fila-seccion .titulo-seccion,
.relleno-seccion {
  background: #FCE4EC;
}
.fila-seccion .titulo-seccion {
  color: var(--accent);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  z-index: 2;
}
.fila-grupo.con-seccion .titulo-grupo {
  padding-left: 1.25rem;
  font-weight: 600;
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
.ayuda-sistema {
  display: block;
  font-size: 0.8rem;
  opacity: 0.7;
}
</style>
