<script setup>
import { ref, watch, computed } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import { api } from '../api.js';
import { hoyISO, semanaActualISO, inicioDeMesActualISO, finDeMesActualISO, formatoCorto } from '../fechas.js';

// Fase 2: SOLO genera texto para copiar y pegar en un correo — no envía
// nada. Los datos crudos vienen de GET /api/avances/resumen; el texto final
// (encabezado, sección de bloqueos/riesgos, detalle agrupado) se arma aquí.
const props = defineProps({
  proyectos: { type: Array, required: true },
  sistemas: { type: Array, default: () => [] },
  // Módulo por Cliente: si viene la lista de clientes, el alcance es
  // Todos los clientes / Un cliente / Un proyecto (sin "Un sistema").
  clientes: { type: Array, default: null },
});
const modoCliente = computed(() => props.clientes !== null);

const mostrar = ref(false);

const rangoTipo = ref('hoy'); // 'hoy' | 'semana' | 'mes' | 'personalizado'
const desde = ref(hoyISO());
const hasta = ref(hoyISO());

// Los atajos calculan las fechas al elegirse; "personalizado" deja los
// inputs libres para que el usuario los edite a mano.
watch(rangoTipo, (tipo) => {
  if (tipo === 'hoy') {
    desde.value = hoyISO();
    hasta.value = hoyISO();
  } else if (tipo === 'semana') {
    const r = semanaActualISO();
    desde.value = r.inicio;
    hasta.value = r.fin;
  } else if (tipo === 'mes') {
    desde.value = inicioDeMesActualISO();
    hasta.value = finDeMesActualISO();
  }
});

const alcanceTipo = ref('todos'); // 'todos' | 'proyecto' | 'sistema' | 'cliente'
const proyectoId = ref('');
const sistemaId = ref('');
const clienteId = ref('');
// true cuando se abre desde DENTRO de un proyecto: el alcance queda fijo en
// ese proyecto (no se muestra el selector de alcance).
const alcanceFijo = ref(false);

const generando = ref(false);
const error = ref(null);
const texto = ref(null);
const copiado = ref(false);

// opciones (todas opcionales):
//  - clienteId: abre con ese cliente elegido (botón "Resumen" de la tarjeta).
//  - proyectoId: abre fijo en ese proyecto (botón "Avances del proyecto").
//  - desde: rango personalizado desde esa fecha hasta hoy.
function abrir(opciones = {}) {
  if (opciones.desde) {
    rangoTipo.value = 'personalizado';
    desde.value = opciones.desde;
  } else {
    rangoTipo.value = 'hoy';
    desde.value = hoyISO();
  }
  hasta.value = hoyISO();
  alcanceFijo.value = !!opciones.proyectoId;
  alcanceTipo.value = opciones.proyectoId ? 'proyecto' : (opciones.clienteId ? 'cliente' : 'todos');
  proyectoId.value = opciones.proyectoId ?? '';
  sistemaId.value = '';
  clienteId.value = opciones.clienteId ?? '';
  error.value = null;
  texto.value = null;
  copiado.value = false;
  mostrar.value = true;
}

defineExpose({ abrir });

function etiquetaAlcance() {
  if (alcanceTipo.value === 'proyecto') {
    return props.proyectos.find((p) => p.id === Number(proyectoId.value))?.nombre ?? 'Proyecto';
  }
  if (alcanceTipo.value === 'sistema') {
    return props.sistemas.find((s) => s.id === Number(sistemaId.value))?.nombre ?? 'Sistema';
  }
  if (alcanceTipo.value === 'cliente') {
    return `Cliente ${props.clientes?.find((c) => c.id === Number(clienteId.value))?.nombre ?? ''}`.trim();
  }
  return modoCliente.value ? 'Todos los clientes' : 'Todos los proyectos';
}

// Agrupa una lista plana de avances en Map(proyecto -> Map(tarea -> [avances])).
// Los Map preservan el orden de inserción, que ya viene alfabético por
// proyecto/tarea desde el ORDER BY del backend — no hace falta reordenar aquí.
function agruparPorProyectoYTarea(avances) {
  const porProyecto = new Map();
  for (const a of avances) {
    if (!porProyecto.has(a.proyecto_nombre)) porProyecto.set(a.proyecto_nombre, new Map());
    const porTarea = porProyecto.get(a.proyecto_nombre);
    // Con clave de Jira delante (ej. "PA-20556 Error ..."): útil para el cliente.
    const tarea = a.jira_key ? `${a.jira_key} ${a.tarea_titulo}` : a.tarea_titulo;
    if (!porTarea.has(tarea)) porTarea.set(tarea, []);
    porTarea.get(tarea).push(a);
  }
  return porProyecto;
}

function construirTexto(avances) {
  const lineas = [];
  lineas.push(`Resumen — ${etiquetaAlcance()} — ${formatoCorto(desde.value)} a ${formatoCorto(hasta.value)}`);
  lineas.push('');

  lineas.push('⚠️ BLOQUEOS Y RIESGOS');
  const criticos = avances.filter((a) => a.tipo === 'Bloqueo' || a.tipo === 'Riesgo');
  if (criticos.length === 0) {
    lineas.push('Sin bloqueos ni riesgos en el periodo.');
  } else {
    for (const a of criticos) {
      lineas.push(`- [${a.tipo}] ${a.proyecto_nombre} — ${a.tarea_titulo} (${formatoCorto(a.fecha)}): ${a.texto} — ${a.autor_nombre}`);
    }
  }
  lineas.push('');

  if (avances.length === 0) {
    lineas.push('Sin avances registrados en el periodo seleccionado.');
  } else {
    lineas.push('DETALLE COMPLETO');
    const porProyecto = agruparPorProyectoYTarea(avances);
    for (const [proyectoNombre, porTarea] of porProyecto) {
      lineas.push('');
      lineas.push(proyectoNombre);
      for (const [tareaTitulo, lista] of porTarea) {
        lineas.push(`  ${tareaTitulo}`);
        for (const a of lista) {
          lineas.push(`    [${a.tipo}] ${formatoCorto(a.fecha)} — ${a.texto} (${a.autor_nombre})`);
        }
      }
    }
  }

  return lineas.join('\n');
}

async function generar() {
  error.value = null;
  copiado.value = false;
  texto.value = null;
  generando.value = true;
  try {
    const avances = await api.avances.resumen({
      desde: desde.value,
      hasta: hasta.value,
      alcance: alcanceTipo.value,
      proyectoId: alcanceTipo.value === 'proyecto' ? proyectoId.value : undefined,
      sistemaId: alcanceTipo.value === 'sistema' ? sistemaId.value : undefined,
      clienteId: alcanceTipo.value === 'cliente' ? clienteId.value : undefined,
    });
    texto.value = construirTexto(avances);
  } catch (e) {
    error.value = e.message;
  } finally {
    generando.value = false;
  }
}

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
  <ModalDialogo v-if="mostrar" titulo="Generar resumen" @cerrar="mostrar = false">
    <form @submit.prevent="generar">
      <p>
        <label>Rango de fechas</label><br />
        <select v-model="rangoTipo">
          <option value="hoy">Hoy</option>
          <option value="semana">Esta semana</option>
          <option value="mes">Este mes</option>
          <option value="personalizado">Personalizado</option>
        </select>
      </p>
      <p class="fila-fechas">
        <label>Desde<br /><input type="date" v-model="desde" :disabled="rangoTipo !== 'personalizado'" /></label>
        <label>Hasta<br /><input type="date" v-model="hasta" :disabled="rangoTipo !== 'personalizado'" /></label>
      </p>

      <p v-if="alcanceFijo">
        <label>Proyecto</label><br />
        <strong>{{ etiquetaAlcance() }}</strong>
      </p>
      <template v-else>
      <p>
        <label>Alcance</label><br />
        <select v-if="modoCliente" v-model="alcanceTipo">
          <option value="todos">Todos los clientes</option>
          <option value="cliente">Un cliente</option>
          <option value="proyecto">Un proyecto</option>
        </select>
        <select v-else v-model="alcanceTipo">
          <option value="todos">Todos los proyectos</option>
          <option value="proyecto">Este proyecto</option>
          <option value="sistema">Un sistema</option>
        </select>
      </p>
      <p v-if="alcanceTipo === 'cliente'">
        <label>
          Cliente<br />
          <select v-model="clienteId" required>
            <option value="" disabled>Elige un cliente...</option>
            <option v-for="c in clientes" :key="c.id" :value="c.id">{{ c.nombre }}</option>
          </select>
        </label>
      </p>
      <p v-if="alcanceTipo === 'proyecto'">
        <label>
          Proyecto<br />
          <select v-model="proyectoId" required>
            <option value="" disabled>Elige un proyecto...</option>
            <option v-for="p in proyectos" :key="p.id" :value="p.id">{{ p.nombre }}</option>
          </select>
        </label>
      </p>
      <p v-if="alcanceTipo === 'sistema'">
        <label>
          Sistema<br />
          <select v-model="sistemaId" required>
            <option value="" disabled>Elige un sistema...</option>
            <option v-for="s in sistemas" :key="s.id" :value="s.id">{{ s.nombre }}</option>
          </select>
        </label>
      </p>
      </template>

      <div class="acciones-formulario">
        <button
          type="submit"
          class="primario"
          :disabled="generando || (alcanceTipo === 'proyecto' && !proyectoId) || (alcanceTipo === 'sistema' && !sistemaId) || (alcanceTipo === 'cliente' && !clienteId)"
        >
          {{ generando ? 'Generando...' : 'Generar resumen' }}
        </button>
      </div>
    </form>

    <p v-if="error" class="error">{{ error }}</p>

    <template v-if="texto">
      <textarea class="salida-texto" :value="texto" readonly rows="14"></textarea>
      <div class="acciones-formulario">
        <span v-if="copiado" class="confirmacion-copiado">Copiado ✓</span>
        <button type="button" class="primario" @click="copiar">Copiar</button>
      </div>
    </template>
  </ModalDialogo>
</template>

<style scoped>
.fila-fechas {
  display: flex;
  gap: 1rem;
}
.acciones-formulario {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.5rem;
}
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
  margin-top: 1rem;
}
.confirmacion-copiado {
  color: #16A34A;
  font-weight: 600;
  font-size: 0.85rem;
}
</style>
