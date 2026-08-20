<script setup>
import { ref, computed } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import { api } from '../api.js';
import { mapearEstadoJira } from '../mapeoEstadoJira.js';
import { useSesion } from '../composables/useSesion.js';

const { usuario } = useSesion();

// Fase 1 - parte 2 + unificación: busca issues pendientes de un responsable
// en Jira y, en una sola confirmación, (a) crea una tarea por cada issue
// nuevo seleccionado y (b) actualiza el estado_id de tareas ya importadas
// cuyo estado en Jira cambió. Reutiliza los endpoints existentes (GET
// /api/jira/issues, POST /api/tareas, PUT /api/tareas/:id) — no hay endpoint
// de "sincronizar" en el backend, esto solo orquesta llamadas ya existentes.
const props = defineProps({
  proyectoId: { type: [Number, String], required: true },
  sistemas: { type: Array, required: true }, // sistemas vinculados a este proyecto
  responsables: { type: Array, required: true },
  estados: { type: Array, required: true }, // catálogo de estados de tarea, para mapear el estado de Jira
});
const emit = defineEmits(['sincronizado']);

const mostrar = ref(false);
const responsableId = ref('');
const espacio = ref('tarea');
const sistemaId = ref('');

const buscando = ref(false);
const sincronizando = ref(false);
const error = ref(null);
const issues = ref(null); // null = todavía no se buscó
const importadasPorKey = ref(new Map()); // jira_key -> tarea local {id, titulo, estado_id, estado_nombre}
const seleccionadasNuevas = ref(new Set());
const seleccionadasActualizar = ref(new Set());

// Issue de Jira sin tarea local con esa jira_key: se muestra en "Nuevas".
const nuevas = computed(() => (issues.value ?? []).filter((i) => !importadasPorKey.value.has(i.jira_key)));

// Ya importada, pero su estado mapeado en Jira difiere del estado local: se
// muestra en "Cambios de estado". Las que ya están al día no se listan.
const actualizables = computed(() => (issues.value ?? []).filter((i) => {
  const local = importadasPorKey.value.get(i.jira_key);
  return local && mapearEstadoJira(i.estado) !== local.estado_nombre;
}));

const totalSeleccionadas = computed(() => seleccionadasNuevas.value.size + seleccionadasActualizar.value.size);

function abrir() {
  // Por comodidad, precarga al usuario logueado si está en la lista de
  // responsables (lo normal: cada uno sincroniza sus propios issues). Si no
  // aparece ahí, se deja vacío y el usuario elige manualmente.
  const propio = props.responsables.find((r) => r.id === usuario.value?.id);
  responsableId.value = propio ? propio.id : '';
  espacio.value = 'tarea';
  // Proyecto "sin sistema" (0 vinculados): no hay nada que elegir, se manda
  // sistema_id null al crear. Con 1 se autoselecciona; con >1 elige el usuario.
  sistemaId.value = props.sistemas.length === 1 ? props.sistemas[0].id : (props.sistemas.length === 0 ? null : '');
  error.value = null;
  issues.value = null;
  importadasPorKey.value = new Map();
  seleccionadasNuevas.value = new Set();
  seleccionadasActualizar.value = new Set();
  mostrar.value = true;
}

defineExpose({ abrir });

function alternarSeleccionNueva(jiraKey) {
  const copia = new Set(seleccionadasNuevas.value);
  if (copia.has(jiraKey)) copia.delete(jiraKey);
  else copia.add(jiraKey);
  seleccionadasNuevas.value = copia;
}

function alternarSeleccionActualizar(jiraKey) {
  const copia = new Set(seleccionadasActualizar.value);
  if (copia.has(jiraKey)) copia.delete(jiraKey);
  else copia.add(jiraKey);
  seleccionadasActualizar.value = copia;
}

async function buscar() {
  const responsable = props.responsables.find((r) => r.id === Number(responsableId.value));
  if (!responsable) return;

  buscando.value = true;
  error.value = null;
  issues.value = null;
  try {
    const importadas = await api.tareas.jiraImportadas();
    importadasPorKey.value = new Map(importadas.map((t) => [t.jira_key, t]));

    // Se piden primero las importadas para poder pasarle a Jira cuáles ya
    // seguimos y todavía no están Finalizadas localmente — si no, un issue
    // recién marcado Done en Jira no aparecería en la búsqueda (que excluye
    // Done por defecto) y nunca detectaríamos que hay que sincronizarlo.
    const clavesSeguidas = importadas
      .filter((t) => t.estado_nombre !== 'Finalizado')
      .map((t) => t.jira_key);

    issues.value = await api.jira.issues(responsable.correo, espacio.value, clavesSeguidas);

    // Premarca todo lo que hay para sincronizar, por comodidad (igual que
    // antes preseleccionaba las nuevas no importadas).
    seleccionadasNuevas.value = new Set(nuevas.value.map((i) => i.jira_key));
    seleccionadasActualizar.value = new Set(actualizables.value.map((i) => i.jira_key));
  } catch (e) {
    error.value = e.message;
  } finally {
    buscando.value = false;
  }
}

async function sincronizar() {
  const responsable = props.responsables.find((r) => r.id === Number(responsableId.value));
  const aImportar = nuevas.value.filter((i) => seleccionadasNuevas.value.has(i.jira_key));
  const aActualizar = actualizables.value.filter((i) => seleccionadasActualizar.value.has(i.jira_key));
  if (aImportar.length === 0 && aActualizar.length === 0) return;

  sincronizando.value = true;
  let creadas = 0;
  let actualizadas = 0;
  const fallidas = [];

  for (const issue of aImportar) {
    try {
      // Mapea el estado de Jira al catálogo interno; si el nombre resultante
      // no existe en este catálogo (ej. alguien lo renombró), se omite
      // estado_id y el backend aplica su propio default — nunca truena.
      const nombreEstado = mapearEstadoJira(issue.estado);
      const estado = props.estados.find((e) => e.nombre === nombreEstado);

      // Fecha inicial de la tarea, solo al crearla (nunca al actualizar
      // estado de una ya importada). Asistencia: siempre un solo día
      // (fecha de creación). Tarea: creación → vencimiento; sin duedate en
      // Jira, se usa el mismo día para no dejar la tarea sin barra.
      const inicio = issue.creado;
      const fin = espacio.value === 'asistencia' ? issue.creado : (issue.vence ?? issue.creado);

      await api.tareas.crear({
        proyecto_id: props.proyectoId,
        sistema_id: sistemaId.value,
        titulo: issue.titulo,
        jira_key: issue.jira_key,
        responsable_id: responsable.id,
        estado_id: estado?.id,
        inicio,
        fin,
      });
      creadas += 1;
    } catch (e) {
      fallidas.push(`${issue.jira_key}: ${e.message}`);
    }
  }

  for (const issue of aActualizar) {
    const local = importadasPorKey.value.get(issue.jira_key);
    const estado = props.estados.find((e) => e.nombre === mapearEstadoJira(issue.estado));
    if (!estado) continue; // nombre no reconocido: se omite, igual que al importar

    try {
      await api.tareas.actualizar(local.id, { estado_id: estado.id });
      actualizadas += 1;
    } catch (e) {
      fallidas.push(`${issue.jira_key}: ${e.message}`);
    }
  }

  sincronizando.value = false;

  if (fallidas.length) {
    alert(`Se importaron ${creadas} y actualizaron ${actualizadas} tarea(s). Fallaron ${fallidas.length}:\n${fallidas.join('\n')}`);
  }
  if (creadas > 0 || actualizadas > 0) {
    mostrar.value = false;
    emit('sincronizado');
  }
}
</script>

<template>
  <ModalDialogo v-if="mostrar" titulo="Sincronizar con Jira" @cerrar="mostrar = false">
    <form @submit.prevent="buscar">
      <p>
        <label>
          Responsable<br />
          <select v-model="responsableId" required>
            <option value="" disabled>Elige un responsable...</option>
            <option v-for="r in responsables" :key="r.id" :value="r.id">{{ r.nombre }} ({{ r.correo }})</option>
          </select>
        </label>
      </p>
      <p>
        <label>
          Espacio<br />
          <select v-model="espacio">
            <option value="tarea">Tarea</option>
            <option value="asistencia">Asistencia</option>
          </select>
        </label>
      </p>
      <p v-if="sistemas.length > 1">
        <label>
          Sistema<br />
          <select v-model="sistemaId" required>
            <option value="" disabled>Elige un sistema...</option>
            <option v-for="s in sistemas" :key="s.id" :value="s.id">{{ s.nombre }}</option>
          </select>
        </label>
      </p>
      <div class="acciones-formulario">
        <button type="submit" class="primario" :disabled="!responsableId || (sistemas.length > 0 && !sistemaId) || buscando">
          {{ buscando ? 'Buscando...' : 'Buscar' }}
        </button>
      </div>
    </form>

    <p v-if="error" class="error">{{ error }}</p>

    <template v-if="issues">
      <p v-if="issues.length === 0" class="vacio">Ese responsable no tiene issues pendientes en ese espacio.</p>

      <template v-else>
        <p v-if="nuevas.length === 0 && actualizables.length === 0" class="vacio">Todo está sincronizado con Jira.</p>

        <div v-if="nuevas.length" class="bloque-sincronizacion">
          <h4>🆕 Nuevas — para importar</h4>
          <ul class="lista-issues">
            <li v-for="i in nuevas" :key="i.jira_key">
              <label>
                <input
                  type="checkbox"
                  :checked="seleccionadasNuevas.has(i.jira_key)"
                  @change="alternarSeleccionNueva(i.jira_key)"
                />
                <span class="jira-key">{{ i.jira_key }}</span>
                <span class="titulo-issue">{{ i.titulo }}</span>
                <span class="dato">{{ i.estado }}</span>
                <span class="dato">{{ i.prioridad }}</span>
              </label>
            </li>
          </ul>
        </div>

        <div v-if="actualizables.length" class="bloque-sincronizacion">
          <h4>🔄 Cambios de estado — para actualizar</h4>
          <ul class="lista-issues">
            <li v-for="i in actualizables" :key="i.jira_key">
              <label>
                <input
                  type="checkbox"
                  :checked="seleccionadasActualizar.has(i.jira_key)"
                  @change="alternarSeleccionActualizar(i.jira_key)"
                />
                <span class="jira-key">{{ i.jira_key }}</span>
                <span class="titulo-issue">{{ i.titulo }}</span>
                <span class="cambio-estado">{{ importadasPorKey.get(i.jira_key).estado_nombre }} → {{ mapearEstadoJira(i.estado) }}</span>
              </label>
            </li>
          </ul>
        </div>
      </template>

      <div v-if="issues.length" class="acciones-formulario">
        <button type="button" @click="mostrar = false">Cerrar</button>
        <button type="button" class="primario" :disabled="sincronizando || totalSeleccionadas === 0" @click="sincronizar">
          {{ sincronizando ? 'Sincronizando...' : `Sincronizar seleccionadas (${totalSeleccionadas})` }}
        </button>
      </div>
    </template>
  </ModalDialogo>
</template>

<style scoped>
.acciones-formulario {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
.error {
  color: var(--rojo);
}
.vacio {
  opacity: 0.75;
  font-size: 0.9rem;
}
.bloque-sincronizacion {
  margin-top: 1rem;
}
.bloque-sincronizacion h4 {
  margin: 0 0 0.4rem;
  font-size: 0.85rem;
}
.lista-issues {
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 260px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 6px;
}
.lista-issues li {
  border-bottom: 1px solid var(--border);
}
.lista-issues li:last-child {
  border-bottom: none;
}
.lista-issues label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.6rem;
  font-size: 0.85rem;
  cursor: pointer;
}
.jira-key {
  font-weight: 700;
  flex-shrink: 0;
}
.titulo-issue {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dato {
  flex-shrink: 0;
  opacity: 0.75;
  font-size: 0.78rem;
}
.cambio-estado {
  flex-shrink: 0;
  font-size: 0.78rem;
  font-weight: 600;
}
</style>
