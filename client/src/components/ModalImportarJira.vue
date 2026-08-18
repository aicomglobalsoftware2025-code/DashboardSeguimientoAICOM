<script setup>
import { ref } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import { api } from '../api.js';
import { mapearEstadoJira } from '../mapeoEstadoJira.js';

// Fase 1 - parte 2: busca issues pendientes de un responsable en Jira y crea
// una tarea por cada uno seleccionado. Reutiliza los endpoints que ya
// existen (GET /api/jira/issues y POST /api/tareas) — no hay endpoint de
// "importar" en el backend, esto solo llama a crear una vez por issue.
const props = defineProps({
  proyectoId: { type: [Number, String], required: true },
  sistemas: { type: Array, required: true }, // sistemas vinculados a este proyecto
  responsables: { type: Array, required: true },
  estados: { type: Array, required: true }, // catálogo de estados de tarea, para mapear el estado de Jira
});
const emit = defineEmits(['importado']);

const mostrar = ref(false);
const responsableId = ref('');
const espacio = ref('tarea');
const sistemaId = ref('');

const buscando = ref(false);
const importando = ref(false);
const error = ref(null);
const issues = ref(null); // null = todavía no se buscó
const jiraKeysUsados = ref(new Set());
const seleccionados = ref(new Set());

function abrir() {
  responsableId.value = '';
  espacio.value = 'tarea';
  // Proyecto "sin sistema" (0 vinculados): no hay nada que elegir, se manda
  // sistema_id null al crear. Con 1 se autoselecciona; con >1 elige el usuario.
  sistemaId.value = props.sistemas.length === 1 ? props.sistemas[0].id : (props.sistemas.length === 0 ? null : '');
  error.value = null;
  issues.value = null;
  seleccionados.value = new Set();
  mostrar.value = true;
}

defineExpose({ abrir });

function yaImportado(jiraKey) {
  return jiraKeysUsados.value.has(jiraKey);
}

function alternarSeleccion(jiraKey) {
  const copia = new Set(seleccionados.value);
  if (copia.has(jiraKey)) copia.delete(jiraKey);
  else copia.add(jiraKey);
  seleccionados.value = copia;
}

async function buscar() {
  const responsable = props.responsables.find((r) => r.id === Number(responsableId.value));
  if (!responsable) return;

  buscando.value = true;
  error.value = null;
  issues.value = null;
  try {
    const [lista, usados] = await Promise.all([
      api.jira.issues(responsable.correo, espacio.value),
      api.tareas.jiraKeysUsados(),
    ]);
    issues.value = lista;
    jiraKeysUsados.value = new Set(usados);
    // Preselecciona los que todavía no están importados, por comodidad.
    seleccionados.value = new Set(lista.filter((i) => !usados.includes(i.jira_key)).map((i) => i.jira_key));
  } catch (e) {
    error.value = e.message;
  } finally {
    buscando.value = false;
  }
}

async function importar() {
  const responsable = props.responsables.find((r) => r.id === Number(responsableId.value));
  const aImportar = issues.value.filter((i) => seleccionados.value.has(i.jira_key) && !yaImportado(i.jira_key));
  if (aImportar.length === 0) return;

  importando.value = true;
  let creadas = 0;
  const fallidas = [];
  for (const issue of aImportar) {
    try {
      // Mapea el estado de Jira al catálogo interno; si el nombre resultante
      // no existe en este catálogo (ej. alguien lo renombró), se omite
      // estado_id y el backend aplica su propio default — nunca truena.
      const nombreEstado = mapearEstadoJira(issue.estado);
      const estado = props.estados.find((e) => e.nombre === nombreEstado);

      await api.tareas.crear({
        proyecto_id: props.proyectoId,
        sistema_id: sistemaId.value,
        titulo: issue.titulo,
        jira_key: issue.jira_key,
        responsable_id: responsable.id,
        estado_id: estado?.id,
      });
      creadas += 1;
    } catch (e) {
      fallidas.push(`${issue.jira_key}: ${e.message}`);
    }
  }
  importando.value = false;

  if (fallidas.length) {
    alert(`Se importaron ${creadas} tarea(s). Fallaron ${fallidas.length}:\n${fallidas.join('\n')}`);
  }
  if (creadas > 0) {
    mostrar.value = false;
    emit('importado');
  }
}
</script>

<template>
  <ModalDialogo v-if="mostrar" titulo="Importar de Jira" @cerrar="mostrar = false">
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

      <ul v-else class="lista-issues">
        <li v-for="i in issues" :key="i.jira_key" :class="{ 'ya-importada': yaImportado(i.jira_key) }">
          <label>
            <input
              type="checkbox"
              :checked="seleccionados.has(i.jira_key)"
              :disabled="yaImportado(i.jira_key)"
              @change="alternarSeleccion(i.jira_key)"
            />
            <span class="jira-key">{{ i.jira_key }}</span>
            <span class="titulo-issue">{{ i.titulo }}</span>
            <span class="dato">{{ i.estado }}</span>
            <span class="dato">{{ i.prioridad }}</span>
            <span v-if="yaImportado(i.jira_key)" class="etiqueta-importada">Ya importada</span>
          </label>
        </li>
      </ul>

      <div v-if="issues.length" class="acciones-formulario">
        <button type="button" @click="mostrar = false">Cerrar</button>
        <button type="button" class="primario" :disabled="importando || seleccionados.size === 0" @click="importar">
          {{ importando ? 'Importando...' : `Importar seleccionadas (${seleccionados.size})` }}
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
.lista-issues {
  list-style: none;
  padding: 0;
  margin: 0.75rem 0;
  max-height: 320px;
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
.lista-issues li.ya-importada {
  opacity: 0.55;
}
.lista-issues li.ya-importada label {
  cursor: default;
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
.etiqueta-importada {
  flex-shrink: 0;
  font-size: 0.72rem;
  background: var(--bg-suave);
  border-radius: 999px;
  padding: 0.1rem 0.5rem;
}
</style>
