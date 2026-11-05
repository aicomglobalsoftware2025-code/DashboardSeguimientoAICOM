<script setup>
import { ref, watch } from 'vue';
import { api } from '../api.js';
import { hoyISO } from '../fechas.js';
import { useSesion } from '../composables/useSesion.js';
import { usePermisos } from '../composables/usePermisos.js';
import { useTrabajandoAhora } from '../composables/useTrabajandoAhora.js';
import { useJiraUrl } from '../composables/useJiraUrl.js';

// Bitácora de avances de una tarea: panel lateral (no modal centrado) para
// no tapar el cronograma mientras está abierto.
const props = defineProps({
  estados: { type: Array, default: () => [] }, // para saber si la tarea abierta está "En Curso"
});

const { usuario } = useSesion();
const { esPM } = usePermisos();
const { pedirMarcar, pedirSoltar, ultimaTareaActualizada } = useTrabajandoAhora();

// Lista fija (no catálogo editable, a propósito): colores según lo pedido,
// pensados para que Bloqueo/Riesgo resalten frente a Avance/Nota.
const TIPOS_AVANCE = [
  { valor: 'Avance', fondo: '#DBEAFE', texto: '#1E40AF' },
  { valor: 'Bloqueo', fondo: '#DC2626', texto: '#FFFFFF' },
  { valor: 'Riesgo', fondo: '#D97706', texto: '#FFFFFF' },
  { valor: 'Nota', fondo: '#E5E7EB', texto: '#4B5563' },
];
function estiloTipo(tipo) {
  const t = TIPOS_AVANCE.find((x) => x.valor === tipo) ?? TIPOS_AVANCE[0];
  return { backgroundColor: t.fondo, color: t.texto };
}

const visible = ref(false);
const tarea = ref(null);
const { urlDeIssue } = useJiraUrl();
const avances = ref([]);
const cargando = ref(false);
const error = ref(null);

const nuevoTexto = ref('');
const nuevaFecha = ref(hoyISO());
const nuevoTipo = ref('Avance');

const editandoId = ref(null);
const textoEdicion = ref('');
const fechaEdicion = ref('');
const tipoEdicion = ref('Avance');

// Si el modal global (montado en AppLayout.vue) resuelve un marcar/soltar de
// ESTA misma tarea, refleja el cambio en la copia local sin esperar a que el
// grid de fondo recargue por su cuenta.
watch(ultimaTareaActualizada, (t) => {
  if (t && tarea.value && t.id === tarea.value.id) tarea.value = t;
});

function esResponsablePropio() {
  return tarea.value?.responsable_id === usuario.value?.id;
}
function puedeMarcar() {
  return esResponsablePropio() && !tarea.value?.trabajando_ahora
    && props.estados.find((e) => e.id === tarea.value?.estado_id)?.nombre === 'En Curso';
}

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    avances.value = await api.avances.listar(tarea.value.id);
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

function abrir(t) {
  tarea.value = t;
  nuevoTexto.value = '';
  nuevaFecha.value = hoyISO();
  nuevoTipo.value = 'Avance';
  editandoId.value = null;
  error.value = null;
  visible.value = true;
  cargar();
}

function cerrar() {
  visible.value = false;
}

defineExpose({ abrir });

function puedeEditar(avance) {
  return avance.autor_id === usuario.value?.id || esPM.value;
}

async function agregar() {
  const texto = nuevoTexto.value.trim();
  if (!texto) return;
  try {
    await api.avances.crear(tarea.value.id, { texto, fecha: nuevaFecha.value, tipo: nuevoTipo.value });
    nuevoTexto.value = '';
    nuevoTipo.value = 'Avance';
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

function comenzarEdicion(avance) {
  editandoId.value = avance.id;
  textoEdicion.value = avance.texto;
  fechaEdicion.value = avance.fecha;
  tipoEdicion.value = avance.tipo;
}

function cancelarEdicion() {
  editandoId.value = null;
}

async function guardarEdicion(avance) {
  const texto = textoEdicion.value.trim();
  if (!texto) return;
  try {
    await api.avances.actualizar(avance.id, { texto, fecha: fechaEdicion.value, tipo: tipoEdicion.value });
    editandoId.value = null;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function borrar(avance) {
  if (!confirm('¿Borrar este avance?')) return;
  try {
    await api.avances.borrar(avance.id);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <div v-if="visible" class="fondo-drawer" @click.self="cerrar">
    <aside class="drawer" role="dialog" aria-modal="true">
      <header>
        <h2 :title="tarea?.titulo">{{ tarea?.titulo }}</h2>
        <button @click="cerrar" aria-label="Cerrar">✕</button>
      </header>

      <!-- Tarea importada de Jira: enlace para ver el issue completo allá. -->
      <a
        v-if="urlDeIssue(tarea?.jira_key)"
        class="enlace-jira-drawer"
        :href="urlDeIssue(tarea.jira_key)"
        target="_blank"
        rel="noopener"
      >{{ tarea.jira_key }} ↗ Ver en Jira</a>

      <div v-if="tarea?.trabajando_ahora || puedeMarcar()" class="fila-trabajando-ahora">
        <span v-if="tarea.trabajando_ahora" class="marca-trabajando-ahora">🔥 Trabajando ahora</span>
        <button v-if="tarea.trabajando_ahora && esResponsablePropio()" @click="pedirSoltar(tarea)">⏸ Soltar</button>
        <button v-else-if="puedeMarcar()" @click="pedirMarcar(tarea)">▶ Marcar "trabajando ahora"</button>
      </div>

      <div class="cuerpo">
        <form class="form-nuevo" @submit.prevent="agregar">
          <textarea v-model="nuevoTexto" placeholder="Escribe un avance..." rows="2" required></textarea>
          <div class="fila-form">
            <select v-model="nuevoTipo">
              <option v-for="t in TIPOS_AVANCE" :key="t.valor" :value="t.valor">{{ t.valor }}</option>
            </select>
            <input type="date" v-model="nuevaFecha" />
            <button type="submit" class="primario">Agregar</button>
          </div>
        </form>

        <p v-if="error" class="error">{{ error }}</p>
        <p v-else-if="cargando" class="vacio">Cargando...</p>
        <p v-else-if="avances.length === 0" class="vacio">Sin avances todavía.</p>

        <ul v-else class="feed">
          <li v-for="a in avances" :key="a.id" class="item-avance">
            <div class="cabecera-item">
              <span class="chip-autor" :style="{ backgroundColor: a.autor_color }">{{ a.autor_nombre }}</span>
              <span class="chip-tipo" :style="estiloTipo(a.tipo)">{{ a.tipo }}</span>
              <span class="fecha-item">{{ a.fecha }}</span>
              <span v-if="puedeEditar(a) && editandoId !== a.id" class="acciones-item">
                <button title="Editar" @click="comenzarEdicion(a)">✎</button>
                <button title="Borrar" @click="borrar(a)">🗑</button>
              </span>
            </div>

            <template v-if="editandoId === a.id">
              <textarea v-model="textoEdicion" rows="2"></textarea>
              <div class="fila-form">
                <select v-model="tipoEdicion">
                  <option v-for="t in TIPOS_AVANCE" :key="t.valor" :value="t.valor">{{ t.valor }}</option>
                </select>
                <input type="date" v-model="fechaEdicion" />
                <button type="button" @click="cancelarEdicion">Cancelar</button>
                <button type="button" class="primario" @click="guardarEdicion(a)">Guardar</button>
              </div>
            </template>
            <p v-else class="texto-item">{{ a.texto }}</p>
          </li>
        </ul>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.fondo-drawer {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.3);
  z-index: 100;
}
.drawer {
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  width: 380px;
  max-width: 90vw;
  background: var(--bg);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border);
}
header h2 {
  margin: 0;
  font-size: 1rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fila-trabajando-ahora {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 1rem;
  background: #FFF7ED;
  border-bottom: 1px solid var(--border);
  font-size: 0.85rem;
}
.marca-trabajando-ahora {
  font-weight: 600;
}
.cuerpo {
  padding: 1rem;
  overflow-y: auto;
  flex: 1;
}
.form-nuevo textarea {
  width: 100%;
  resize: vertical;
  font-family: inherit;
  box-sizing: border-box;
}
.fila-form {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.4rem;
}
.fila-form .primario {
  margin-left: auto;
}
.error {
  color: var(--rojo);
}
.vacio {
  opacity: 0.7;
  font-size: 0.85rem;
}
.feed {
  list-style: none;
  padding: 0;
  margin: 1rem 0 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.item-avance {
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.5rem 0.6rem;
}
.cabecera-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
}
.chip-autor {
  color: white;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
}
.chip-tipo {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
}
.fecha-item {
  font-size: 0.78rem;
  opacity: 0.75;
}
.acciones-item {
  margin-left: auto;
  display: flex;
  gap: 0.2rem;
}
.acciones-item button {
  padding: 0.05rem 0.3rem;
  font-size: 0.75rem;
}
.texto-item {
  margin: 0;
  font-size: 0.85rem;
  white-space: pre-wrap;
}
.enlace-jira-drawer {
  display: inline-block;
  margin: 0.25rem 1rem 0.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: #2563EB;
  text-decoration: none;
}
.enlace-jira-drawer:hover {
  text-decoration: underline;
}
</style>
