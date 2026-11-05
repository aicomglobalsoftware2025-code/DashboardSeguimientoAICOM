<script setup>
// Módulo por Cliente — sincronizar asistencias de Jira de UN cliente (solo PM).
// Trae TODAS las asistencias abiertas del espacio PA de la Organización del
// cliente (sin filtrar por responsable ni producto) y, en una confirmación:
//   - Nuevas: crea tarea en `proyectoDestinoId`, sin asignar y sin producto
//     (fecha = día de creación en Jira).
//   - Cambios de estado: actualiza estado_id de las ya importadas.
// Reutilizado por la pantalla "Asistencias Jira" (destino = contenedor del
// cliente) y por el botón "Sincronizar con Jira" de un proyecto de cliente
// (destino = ese proyecto). Orquesta POST/PUT de tareas ya existentes.
import { ref, computed, watch } from 'vue';
import { api } from '../api.js';
import { mapearEstadoJira } from '../mapeoEstadoJira.js';

const props = defineProps({
  clienteId: { type: Number, required: true },
  proyectoDestinoId: { type: Number, required: true },
});
const emit = defineEmits(['sincronizado']);

const estados = ref([]);
const buscando = ref(false);
const procesando = ref(false);
const error = ref(null);
const mensaje = ref(null);
const issues = ref(null); // null = todavía no se buscó
const importadasPorKey = ref(new Map()); // jira_key -> tarea local
const seleccionNuevas = ref(new Set());
const seleccionCambios = ref(new Set());

const nuevas = computed(() => (issues.value ?? []).filter((i) => !importadasPorKey.value.has(i.jira_key)));
const cambios = computed(() => (issues.value ?? []).filter((i) => {
  const local = importadasPorKey.value.get(i.jira_key);
  return local && mapearEstadoJira(i.estado) !== local.estado_nombre;
}));
const totalSeleccion = computed(() => seleccionNuevas.value.size + seleccionCambios.value.size);

function alternar(conjuntoRef, clave) {
  const copia = new Set(conjuntoRef.value);
  if (copia.has(clave)) copia.delete(clave);
  else copia.add(clave);
  conjuntoRef.value = copia;
}

async function buscar() {
  buscando.value = true;
  error.value = null;
  mensaje.value = null;
  issues.value = null;
  try {
    const [importadas, listaEstados] = await Promise.all([api.tareas.jiraImportadas(), api.estados.listar()]);
    estados.value = listaEstados;
    importadasPorKey.value = new Map(importadas.map((t) => [t.jira_key, t]));
    // Claves de ESTE cliente (cualquiera de sus proyectos) aún no finalizadas
    // localmente: así Jira las devuelve aunque ya estén cerradas allá, y
    // detectamos el cambio a Finalizado.
    const clavesSeguidas = importadas
      .filter((t) => t.cliente_id === props.clienteId && t.estado_nombre !== 'Finalizado')
      .map((t) => t.jira_key);
    issues.value = await api.jira.asistenciasCliente(props.clienteId, clavesSeguidas);
    seleccionNuevas.value = new Set(nuevas.value.map((i) => i.jira_key));
    seleccionCambios.value = new Set(cambios.value.map((i) => i.jira_key));
  } catch (e) {
    error.value = e.message;
  } finally {
    buscando.value = false;
  }
}

// Busca al montar y cada vez que cambia el cliente.
watch(() => props.clienteId, buscar, { immediate: true });

function estadoInterno(issue) {
  return estados.value.find((e) => e.nombre === mapearEstadoJira(issue.estado));
}

async function confirmar() {
  const aImportar = nuevas.value.filter((i) => seleccionNuevas.value.has(i.jira_key));
  const aActualizar = cambios.value.filter((i) => seleccionCambios.value.has(i.jira_key));
  if (!aImportar.length && !aActualizar.length) return;

  procesando.value = true;
  let creadas = 0;
  let actualizadas = 0;
  const fallidas = [];

  for (const issue of aImportar) {
    try {
      await api.tareas.crear({
        proyecto_id: props.proyectoDestinoId,
        sistema_id: null, // sin producto (decisión: no importa en asistencias)
        responsable_id: null, // sin asignar; se asigna luego desde el cronograma
        titulo: issue.titulo,
        jira_key: issue.jira_key,
        estado_id: estadoInterno(issue)?.id,
        // Asistencia: un solo día, el de creación en Jira (regla de Fase 1).
        inicio: issue.creado,
        fin: issue.creado,
      });
      creadas += 1;
    } catch (e) {
      fallidas.push(`${issue.jira_key}: ${e.message}`);
    }
  }

  for (const issue of aActualizar) {
    const local = importadasPorKey.value.get(issue.jira_key);
    const estado = estadoInterno(issue);
    if (!estado) continue;
    try {
      await api.tareas.actualizar(local.id, { estado_id: estado.id });
      actualizadas += 1;
    } catch (e) {
      fallidas.push(`${issue.jira_key}: ${e.message}`);
    }
  }

  procesando.value = false;
  if (fallidas.length) alert(`Fallaron ${fallidas.length}:\n${fallidas.join('\n')}`);
  if (creadas || actualizadas) emit('sincronizado');
  await buscar(); // refresca: lo importado ya no sale como nuevo (y limpia el mensaje)
  mensaje.value = `Importadas ${creadas}, actualizadas ${actualizadas}.`;
}
</script>

<template>
  <div>
    <p v-if="buscando">Buscando en Jira...</p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-if="mensaje" class="exito">{{ mensaje }}</p>

    <template v-if="issues">
      <p v-if="!nuevas.length && !cambios.length" class="al-dia">✔ Todo está sincronizado con Jira para este cliente.</p>

      <template v-else>
        <h3>🆕 Nuevas — para importar ({{ nuevas.length }})</h3>
        <p v-if="!nuevas.length" class="ayuda">No hay asistencias nuevas.</p>
        <ul v-else class="lista">
          <li v-for="i in nuevas" :key="i.jira_key">
            <label>
              <input type="checkbox" :checked="seleccionNuevas.has(i.jira_key)" @change="alternar(seleccionNuevas, i.jira_key)" />
              <a :href="i.url" target="_blank" rel="noopener" class="clave">{{ i.jira_key }}</a>
              <span class="titulo" :title="i.titulo">{{ i.titulo }}</span>
              <span class="meta">{{ i.estado }} · {{ i.creado }}</span>
            </label>
          </li>
        </ul>

        <h3>🔄 Cambios de estado — para actualizar ({{ cambios.length }})</h3>
        <p v-if="!cambios.length" class="ayuda">No hay cambios de estado.</p>
        <ul v-else class="lista">
          <li v-for="i in cambios" :key="i.jira_key">
            <label>
              <input type="checkbox" :checked="seleccionCambios.has(i.jira_key)" @change="alternar(seleccionCambios, i.jira_key)" />
              <a :href="i.url" target="_blank" rel="noopener" class="clave">{{ i.jira_key }}</a>
              <span class="titulo" :title="i.titulo">{{ i.titulo }}</span>
              <span class="meta">{{ importadasPorKey.get(i.jira_key).estado_nombre }} → {{ mapearEstadoJira(i.estado) }}</span>
            </label>
          </li>
        </ul>
      </template>
    </template>

    <div class="acciones">
      <button type="button" :disabled="buscando || procesando" @click="buscar">↻ Volver a buscar</button>
      <button
        v-if="issues && (nuevas.length || cambios.length)"
        type="button"
        class="primario"
        :disabled="!totalSeleccion || procesando"
        @click="confirmar"
      >
        {{ procesando ? 'Procesando...' : `Importar / actualizar (${totalSeleccion})` }}
      </button>
    </div>
  </div>
</template>

<style scoped>
h3 {
  font-size: 0.95rem;
  margin: 0.75rem 0 0.4rem;
}
.lista {
  list-style: none;
  padding: 0;
  margin: 0 0 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  max-height: 45vh;
  overflow-y: auto;
}
.lista label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.5rem;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg);
  font-size: 0.85rem;
}
.clave {
  font-weight: 600;
  white-space: nowrap;
}
.titulo {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  font-size: 0.75rem;
  opacity: 0.7;
  white-space: nowrap;
}
.acciones {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.75rem;
}
.ayuda {
  font-size: 0.85rem;
  opacity: 0.75;
}
.al-dia,
.exito {
  color: #2e7d32;
}
.error {
  color: var(--rojo, #d32f2f);
}
</style>
