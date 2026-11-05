<script setup>
import { ref } from 'vue';
import CeldaBarra from './CeldaBarra.vue';
import { formatoCorto } from '../fechas.js';
import { usePermisos } from '../composables/usePermisos.js';
import { useSesion } from '../composables/useSesion.js';
import { useTrabajandoAhora } from '../composables/useTrabajandoAhora.js';
import { useJiraUrl } from '../composables/useJiraUrl.js';

const { esPM } = usePermisos();
const { usuario } = useSesion();
// Enlace ↗ a Jira en tareas importadas (jira_key). El clic en el TÍTULO sigue
// abriendo la bitácora; el ↗ es un enlace aparte a una pestaña nueva.
const { urlDeIssue } = useJiraUrl();
const { pedirMarcar, pedirSoltar } = useTrabajandoAhora();

// Fragmento con más de una <tr> raíz: la propia tarea + una <tr> por cada
// subtarea (un solo nivel, según CLAUDE.md). Así cada una queda como fila
// independiente de la tabla, con sangría visual en vez de anidamiento real.
const props = defineProps({
  tarea: { type: Object, required: true },
  dias: { type: Array, required: true },
  estados: { type: Array, required: true },
  responsables: { type: Array, required: true },
  hoyIndice: { type: Number, default: -1 },
});

// Plegado: colapsado por defecto, cada tarea recuerda su propio estado.
const expandido = ref(false);

const emit = defineEmits(['editar', 'borrar', 'nueva-subtarea', 'cambiar-estado', 'cambiar-responsable', 'cambio', 'abrir-bitacora']);

// "Trabajando ahora" es personal: solo el propio responsable de la tarea
// puede marcarla/soltarla, y solo si está En Curso (distinto del estado
// planificado — esto es el foco del día). Ver CLAUDE.md.
function esResponsablePropio(t) {
  return t.responsable_id === usuario.value?.id;
}
function puedeMarcar(t) {
  return esResponsablePropio(t) && !t.trabajando_ahora && props.estados.find((e) => e.id === t.estado_id)?.nombre === 'En Curso';
}

function colorEstado(estadoId) {
  return props.estados.find((e) => e.id === estadoId)?.color ?? '#9AA0A6';
}
function colorResponsable(responsableId) {
  if (!responsableId) return '#C7CBD1';
  return props.responsables.find((r) => r.id === responsableId)?.color ?? '#9AA0A6';
}
function nombreResponsable(responsableId) {
  if (!responsableId) return 'Sin asignar';
  return props.responsables.find((r) => r.id === responsableId)?.nombre ?? 'Sin asignar';
}
function onCambiarEstado(tarea, ev) {
  emit('cambiar-estado', tarea, Number(ev.target.value));
}
function onCambiarResponsable(tarea, ev) {
  const valor = ev.target.value;
  emit('cambiar-responsable', tarea, valor === '' ? null : Number(valor));
}
</script>

<template>
  <tr class="fila-tarea" :class="{ 'trabajando-ahora': tarea.trabajando_ahora }">
    <td class="col-tarea sticky sticky-1">
      <span class="bloque-titulo">
        <button
          v-if="tarea.subtareas.length"
          class="boton-plegar"
          :title="expandido ? 'Ocultar subtareas' : 'Mostrar subtareas'"
          @click="expandido = !expandido"
        >{{ expandido ? '▾' : '▸' }}</button>
        <span v-else class="boton-plegar-hueco"></span>
        <select class="chip chip-estado" :value="tarea.estado_id" :style="{ backgroundColor: colorEstado(tarea.estado_id) }" :title="'Estado: ' + (estados.find(e => e.id === tarea.estado_id)?.nombre ?? '')" @change="onCambiarEstado(tarea, $event)">
          <option v-for="e in estados" :key="e.id" :value="e.id">{{ e.nombre }}</option>
        </select>
        <span class="titulo" :class="{ 'con-hijos': tarea.subtareas.length }" :title="tarea.titulo" @click="emit('abrir-bitacora', tarea)">{{ tarea.titulo }}</span>
        <a
          v-if="urlDeIssue(tarea.jira_key)"
          class="enlace-jira"
          :href="urlDeIssue(tarea.jira_key)"
          target="_blank"
          rel="noopener"
          :title="`Ver ${tarea.jira_key} en Jira`"
        >↗</a>
        <span v-if="tarea.trabajando_ahora" class="marca-trabajando-ahora" title="Trabajando ahora">🔥</span>
      </span>
      <span class="botones">
        <button v-if="tarea.trabajando_ahora && esResponsablePropio(tarea)" title="Soltar &quot;trabajando ahora&quot;" @click="pedirSoltar(tarea)">⏸</button>
        <button v-else-if="puedeMarcar(tarea)" title="Marcar &quot;trabajando ahora&quot;" @click="pedirMarcar(tarea)">▶</button>
        <button title="Nueva subtarea" @click="emit('nueva-subtarea', tarea)">+ sub</button>
        <button v-if="esPM" title="Editar" @click="emit('editar', tarea)">✎</button>
        <button v-if="esPM" title="Borrar" @click="emit('borrar', tarea)">🗑</button>
      </span>
    </td>
    <td class="col-asignado sticky sticky-2">
      <select v-if="esPM" class="chip" :value="tarea.responsable_id ?? ''" :style="{ backgroundColor: colorResponsable(tarea.responsable_id) }" @change="onCambiarResponsable(tarea, $event)">
        <option value="">Sin asignar</option>
        <option v-for="r in responsables" :key="r.id" :value="r.id">{{ r.nombre }}</option>
      </select>
      <span v-else class="chip chip-solo-lectura" :style="{ backgroundColor: colorResponsable(tarea.responsable_id) }">{{ nombreResponsable(tarea.responsable_id) }}</span>
    </td>
    <td class="col-fecha sticky sticky-3">{{ formatoCorto(tarea.inicio) }}</td>
    <td class="col-fecha sticky sticky-4">{{ formatoCorto(tarea.fin) }}</td>
    <CeldaBarra :tarea="tarea" :dias="dias" :color="colorEstado(tarea.estado_id)" :hoy-indice="hoyIndice" @cambio="emit('cambio')" @clic="emit('abrir-bitacora', tarea)" />
  </tr>

  <template v-if="expandido">
    <tr v-for="sub in tarea.subtareas" :key="sub.id" class="fila-tarea fila-subtarea" :class="{ 'trabajando-ahora': sub.trabajando_ahora }">
      <td class="col-tarea sticky sticky-1">
        <span class="bloque-titulo con-sangria">
          <span class="boton-plegar-hueco"></span>
          <select class="chip chip-estado" :value="sub.estado_id" :style="{ backgroundColor: colorEstado(sub.estado_id) }" :title="'Estado: ' + (estados.find(e => e.id === sub.estado_id)?.nombre ?? '')" @change="onCambiarEstado(sub, $event)">
            <option v-for="e in estados" :key="e.id" :value="e.id">{{ e.nombre }}</option>
          </select>
          <span class="titulo" :title="sub.titulo" @click="emit('abrir-bitacora', sub)">{{ sub.titulo }}</span>
          <a
            v-if="urlDeIssue(sub.jira_key)"
            class="enlace-jira"
            :href="urlDeIssue(sub.jira_key)"
            target="_blank"
            rel="noopener"
            :title="`Ver ${sub.jira_key} en Jira`"
          >↗</a>
          <span v-if="sub.trabajando_ahora" class="marca-trabajando-ahora" title="Trabajando ahora">🔥</span>
        </span>
        <span class="botones">
          <button v-if="sub.trabajando_ahora && esResponsablePropio(sub)" title="Soltar &quot;trabajando ahora&quot;" @click="pedirSoltar(sub)">⏸</button>
          <button v-else-if="puedeMarcar(sub)" title="Marcar &quot;trabajando ahora&quot;" @click="pedirMarcar(sub)">▶</button>
          <button v-if="esPM" title="Editar" @click="emit('editar', sub)">✎</button>
          <button v-if="esPM" title="Borrar" @click="emit('borrar', sub)">🗑</button>
        </span>
      </td>
      <td class="col-asignado sticky sticky-2">
        <select v-if="esPM" class="chip" :value="sub.responsable_id ?? ''" :style="{ backgroundColor: colorResponsable(sub.responsable_id) }" @change="onCambiarResponsable(sub, $event)">
          <option value="">Sin asignar</option>
          <option v-for="r in responsables" :key="r.id" :value="r.id">{{ r.nombre }}</option>
        </select>
        <span v-else class="chip chip-solo-lectura" :style="{ backgroundColor: colorResponsable(sub.responsable_id) }">{{ nombreResponsable(sub.responsable_id) }}</span>
      </td>
      <td class="col-fecha sticky sticky-3">{{ formatoCorto(sub.inicio) }}</td>
      <td class="col-fecha sticky sticky-4">{{ formatoCorto(sub.fin) }}</td>
      <CeldaBarra :tarea="sub" :dias="dias" :color="colorEstado(sub.estado_id)" :hoy-indice="hoyIndice" @cambio="emit('cambio')" @clic="emit('abrir-bitacora', sub)" />
    </tr>
  </template>
</template>

<style scoped>
/* Los left: deben coincidir con los anchos del <colgroup> en
   DetalleProyecto.vue (Tarea 360px, Asignado 90px, Inicio 70px, Fin 70px)
   para que cada columna fija quede pegada justo después de la anterior. */
.sticky {
  position: sticky;
  background: var(--bg);
  z-index: 2;
}
.sticky-1 { left: 0; }
.sticky-2 { left: 360px; }
.sticky-3 { left: 450px; }
.sticky-4 { left: 520px; }

.col-tarea {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  min-width: 0;
  overflow: hidden;
}
.bloque-titulo {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.con-sangria {
  padding-left: 1.5rem;
}
/* Título en UNA sola línea: con white-space:nowrap es imposible partir una
   palabra a la mitad. flex:1 + min-width:0 son los que hacen que el
   ellipsis funcione de verdad dentro del flex row (sin flex:1 la caja se
   angosta a su contenido mínimo en vez de usar el espacio disponible, y
   ahí sí se ve obligada a recortar/partir texto de forma rara). Si no cabe,
   se recorta con "…" — el texto completo queda en el atributo :title. */
.titulo {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.enlace-jira {
  flex-shrink: 0;
  margin-left: 0.25rem;
  font-size: 0.8rem;
  font-weight: 700;
  text-decoration: none;
  color: #2563EB;
}
.enlace-jira:hover {
  text-decoration: underline;
}
.titulo:hover {
  text-decoration: underline;
}
/* Tareas con subtareas (las que muestran el triángulo ▸/▾) van en negrita
   para distinguirse como "padre" de un vistazo. */
.titulo.con-hijos {
  font-weight: 700;
}
.marca-trabajando-ahora {
  flex-shrink: 0;
  font-size: 0.85rem;
}
.fila-tarea.trabajando-ahora {
  background: #FFF7ED;
  box-shadow: inset 3px 0 0 #F97316;
}
/* Las columnas fijas pintan su propio fondo (.sticky), así que sin esto el
   resaltado de la fila marcada solo se vería en las columnas de días. */
.fila-tarea.trabajando-ahora .sticky {
  background: #FFF7ED;
}
.col-fecha {
  text-align: center;
  font-size: 0.78rem;
}
.boton-plegar, .boton-plegar-hueco {
  flex-shrink: 0;
  width: 1.1rem;
  text-align: center;
}
.boton-plegar {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 0.7rem;
  cursor: pointer;
}
.chip-estado {
  flex-shrink: 0;
  width: auto;
  max-width: 5.5rem;
}
.botones {
  display: none;
  flex-shrink: 0;
}
.fila-tarea:hover .botones {
  display: flex;
  gap: 0.15rem;
}
.botones button {
  padding: 0.05rem 0.3rem;
  font-size: 0.75rem;
}
.chip {
  width: 100%;
  color: white;
  border: none;
  border-radius: 999px;
  padding: 0.1rem 0.4rem;
  font-size: 0.78rem;
  font-weight: 600;
  appearance: none;
  text-align: center;
}
.chip-solo-lectura {
  display: block;
  cursor: default;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
