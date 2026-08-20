<script setup>
import { ref } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import { api } from '../api.js';
import { hoyISO, ultimoDiaLaborableISO } from '../fechas.js';

// Daily formato Scrum (Slack) por ESTADO de la tarea, no por avances — se
// arma a partir de GET /api/tareas/mi-daily. Dos bloques (PROYECTOS / TAREAS
// libres, según es_libre), cada uno con las mismas 4 secciones fijas, todas
// siempre visibles aunque estén vacías.
const SECCIONES = [
  { titulo: 'Iniciades', estados: ['En Curso'] },
  { titulo: 'Finalitzades', estados: ['Finalizado'] },
  { titulo: 'Previsió', estados: ['Pendiente'] },
  { titulo: 'En espera', estados: ['Stand By', 'Pruebas'] },
];

const mostrar = ref(false);
const cargando = ref(false);
const error = ref(null);
const texto = ref(null);
const copiado = ref(false);

function lineaTarea(t) {
  return t.jira_key ? `${t.jira_key} - ${t.titulo}` : t.titulo;
}

function construirBloque(titulo, tareas, lineas) {
  lineas.push('', `═══ ${titulo} ═══`);
  for (const seccion of SECCIONES) {
    lineas.push('');
    lineas.push(`*${seccion.titulo}*`);
    const deLaSeccion = tareas.filter((t) => seccion.estados.includes(t.estado_nombre));
    if (deLaSeccion.length === 0) {
      lineas.push('-');
    } else {
      for (const t of deLaSeccion) lineas.push(`- ${lineaTarea(t)}`);
    }
  }
}

function construirTexto(tareas) {
  const lineas = ['================', `Daily ${hoyISO()}`, '================'];
  construirBloque('PROYECTOS', tareas.filter((t) => !t.es_libre), lineas);
  construirBloque('TAREAS', tareas.filter((t) => t.es_libre), lineas);
  return lineas.join('\n');
}

async function abrir() {
  mostrar.value = true;
  cargando.value = true;
  error.value = null;
  texto.value = null;
  copiado.value = false;
  try {
    const tareas = await api.tareas.miDaily(ultimoDiaLaborableISO());
    texto.value = construirTexto(tareas);
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

defineExpose({ abrir });

async function copiar() {
  try {
    await navigator.clipboard.writeText(texto.value);
    copiado.value = true;
    setTimeout(() => { copiado.value = false; }, 2500);
  } catch (e) {
    alert('No se pudo copiar automáticamente: selecciona el texto y cópialo manualmente.');
  }
}
</script>

<template>
  <ModalDialogo v-if="mostrar" titulo="Mi daily" @cerrar="mostrar = false">
    <p v-if="cargando">Generando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>

    <template v-else-if="texto">
      <textarea class="salida-texto" :value="texto" readonly rows="16"></textarea>
      <div class="acciones-formulario">
        <span v-if="copiado" class="confirmacion-copiado">Copiado ✓</span>
        <button type="button" class="primario" @click="copiar">Copiar</button>
      </div>
    </template>
  </ModalDialogo>
</template>

<style scoped>
.error {
  color: var(--rojo);
}
.salida-texto {
  width: 100%;
  box-sizing: border-box;
  font-family: ui-monospace, monospace;
  font-size: 0.82rem;
  white-space: pre;
  resize: vertical;
}
.acciones-formulario {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.75rem;
}
.confirmacion-copiado {
  color: #16A34A;
  font-weight: 600;
  font-size: 0.85rem;
}
</style>
