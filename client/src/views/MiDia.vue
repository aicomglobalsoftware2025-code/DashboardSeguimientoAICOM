<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../api.js';
import { formatoCorto } from '../fechas.js';
import DrawerBitacora from '../components/DrawerBitacora.vue';
import ModalMiDaily from '../components/ModalMiDaily.vue';
import { useMiDia } from '../composables/useMiDia.js';
import { useSesion } from '../composables/useSesion.js';

// Registro rápido de avances: NO reemplaza la bitácora (drawer) ni el
// resumen, es una vista adicional para reportar sin abrir tarea por tarea.
// Reutiliza tal cual api.avances.crear (POST /api/tareas/:id/avances) —
// nada de lógica de guardado nueva. La bitácora completa también se
// reutiliza (mismo DrawerBitacora.vue que usa el cronograma).
//
// `tareas` viene del composable COMPARTIDO con el banner (BannerMiDia.vue):
// al guardar un avance aquí, se muta el mismo array reactivo que usa el
// banner, así que este se actualiza solo, sin recargar la página.
const { tareas, cargar, tieneAvanceHoy } = useMiDia();
const { usuario } = useSesion();

const TIPOS_AVANCE = ['Avance', 'Bloqueo', 'Riesgo', 'Nota'];

const cargando = ref(true);
const error = ref(null);
const drawerRef = ref(null);
const modalDailyRef = ref(null);

function abrirBitacora(t) {
  drawerRef.value.abrir(t);
}

// --- Tareas libres: checklist personal, sin proyecto ni fechas de
// cronograma (ver CLAUDE.md). Reutiliza tal cual crear/actualizar/borrar de
// tarea — nada de endpoints de escritura nuevos, solo es_libre=true.
const estados = ref([]);
const tareasLibres = ref([]);
const nuevoTituloLibre = ref('');
const nuevoEstadoLibre = ref('');
const ESTADOS_INICIALES_LIBRE = ['Pendiente', 'En Curso'];

function colorEstado(estadoId) {
  return estados.value.find((e) => e.id === estadoId)?.color ?? '#9AA0A6';
}

onMounted(async () => {
  try {
    await cargar();
    // Estado local de UI por fila, aparte de los datos del servidor — cada
    // fila guarda de forma independiente, sin afectar a las demás.
    tareas.value = tareas.value.map((t) => ({ ...t, textoNuevo: '', tipoNuevo: 'Avance', guardando: false }));

    const [listaEstados, listaLibres] = await Promise.all([api.estados.listar(), api.tareas.misLibres()]);
    estados.value = listaEstados;
    nuevoEstadoLibre.value = listaEstados.find((e) => e.nombre === 'Pendiente')?.id ?? '';
    tareasLibres.value = listaLibres.map((t) => ({ ...t, editando: false, tituloEdicion: '' }));
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});

async function agregarLibre() {
  const titulo = nuevoTituloLibre.value.trim();
  if (!titulo) return;
  try {
    const creada = await api.tareas.crear({
      titulo,
      es_libre: true,
      estado_id: nuevoEstadoLibre.value,
      responsable_id: usuario.value.id,
    });
    const estado = estados.value.find((e) => e.id === creada.estado_id);
    tareasLibres.value.unshift({
      ...creada,
      estado_nombre: estado?.nombre,
      estado_color: estado?.color,
      editando: false,
      tituloEdicion: '',
    });
    nuevoTituloLibre.value = '';
  } catch (e) {
    alert(e.message);
  }
}

async function cambiarEstadoLibre(tarea, estadoId) {
  try {
    const actualizada = await api.tareas.actualizar(tarea.id, { estado_id: Number(estadoId) });
    const estado = estados.value.find((e) => e.id === actualizada.estado_id);
    tarea.estado_id = actualizada.estado_id;
    tarea.estado_nombre = estado?.nombre;
    tarea.estado_color = estado?.color;
  } catch (e) {
    alert(e.message);
  }
}

function empezarEdicionLibre(tarea) {
  tarea.editando = true;
  tarea.tituloEdicion = tarea.titulo;
}

function cancelarEdicionLibre(tarea) {
  tarea.editando = false;
}

async function guardarEdicionLibre(tarea) {
  const titulo = tarea.tituloEdicion.trim();
  if (!titulo || titulo === tarea.titulo) {
    tarea.editando = false;
    return;
  }
  try {
    const actualizada = await api.tareas.actualizar(tarea.id, { titulo });
    tarea.titulo = actualizada.titulo;
    tarea.editando = false;
  } catch (e) {
    alert(e.message);
  }
}

async function borrarLibre(tarea) {
  if (!confirm(`¿Borrar "${tarea.titulo}"?`)) return;
  try {
    await api.tareas.borrar(tarea.id);
    tareasLibres.value = tareasLibres.value.filter((t) => t.id !== tarea.id);
  } catch (e) {
    alert(e.message);
  }
}

async function guardar(tarea) {
  const texto = tarea.textoNuevo.trim();
  if (!texto) return;
  tarea.guardando = true;
  try {
    const creado = await api.avances.crear(tarea.id, { texto, tipo: tarea.tipoNuevo });
    tarea.ultimoAvance = { fecha: creado.fecha, texto: creado.texto, tipo: creado.tipo };
    tarea.textoNuevo = '';
    tarea.tipoNuevo = 'Avance';
  } catch (e) {
    alert(e.message);
  } finally {
    tarea.guardando = false;
  }
}
</script>

<template>
  <section>
    <div class="cabecera-mi-dia">
      <div>
        <h2>Mi día</h2>
        <p class="subtitulo">Reporta tu avance de hoy en tus tareas En Curso, sin abrir cada una.</p>
      </div>
      <button class="primario" @click="modalDailyRef.abrir()">📋 Generar mi daily</button>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="tareas.length === 0" class="vacio">No tienes tareas en curso para reportar hoy.</p>

    <div v-else class="lista-mi-dia">
      <div v-for="t in tareas" :key="t.id" class="fila-mi-dia" :class="{ 'sin-avance-hoy': !tieneAvanceHoy(t) }">
        <div class="info-tarea">
          <strong class="titulo-tarea" :title="t.titulo">{{ t.titulo }}</strong>
          <router-link :to="{ name: 'detalle-proyecto', params: { id: t.proyecto_id } }" class="proyecto-tarea">
            {{ t.proyecto_nombre }} →
          </router-link>
          <span class="chip-avance-hoy" :class="{ 'con-avance': tieneAvanceHoy(t) }">
            {{ tieneAvanceHoy(t) ? '✓ Avance registrado hoy' : '○ Sin avance hoy' }}
          </span>
          <button type="button" class="boton-bitacora" @click="abrirBitacora(t)">🗂 Ver bitácora</button>
        </div>

        <p v-if="t.ultimoAvance" class="ultimo-avance">
          Último ({{ formatoCorto(t.ultimoAvance.fecha) }}): {{ t.ultimoAvance.texto }}
        </p>
        <p v-else class="ultimo-avance sin-avances">Sin avances registrados todavía.</p>

        <div class="form-avance">
          <textarea
            v-model="t.textoNuevo"
            rows="2"
            placeholder="¿Qué avanzaste hoy? (Enter para guardar)"
            :disabled="t.guardando"
            @keydown.enter.exact.prevent="guardar(t)"
          ></textarea>
          <div class="fila-acciones">
            <select v-model="t.tipoNuevo" :disabled="t.guardando">
              <option v-for="tipo in TIPOS_AVANCE" :key="tipo" :value="tipo">{{ tipo }}</option>
            </select>
            <button class="primario" :disabled="t.guardando || !t.textoNuevo.trim()" @click="guardar(t)">
              {{ t.guardando ? 'Guardando...' : 'Guardar' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <section class="seccion-libres">
      <h3>Mis tareas libres</h3>
      <p class="subtitulo">Tareas sueltas del día, sin proyecto ni fechas de cronograma.</p>

      <form class="form-nueva-libre" @submit.prevent="agregarLibre">
        <input v-model="nuevoTituloLibre" placeholder="Nueva tarea libre..." class="input-nueva-libre" />
        <select v-model="nuevoEstadoLibre">
          <option v-for="nombre in ESTADOS_INICIALES_LIBRE" :key="nombre" :value="estados.find((e) => e.nombre === nombre)?.id">
            {{ nombre }}
          </option>
        </select>
        <button type="submit" class="primario" :disabled="!nuevoTituloLibre.trim()">+ Agregar</button>
      </form>

      <p v-if="tareasLibres.length === 0" class="vacio">Sin tareas libres todavía.</p>
      <ul v-else class="lista-libres">
        <li v-for="t in tareasLibres" :key="t.id" class="item-libre">
          <select
            class="chip chip-estado-libre"
            :value="t.estado_id"
            :style="{ backgroundColor: colorEstado(t.estado_id) }"
            :title="'Estado: ' + t.estado_nombre"
            @change="cambiarEstadoLibre(t, $event.target.value)"
          >
            <option v-for="e in estados" :key="e.id" :value="e.id">{{ e.nombre }}</option>
          </select>

          <input
            v-if="t.editando"
            v-model="t.tituloEdicion"
            class="input-edicion-libre"
            @keydown.enter="guardarEdicionLibre(t)"
            @keydown.esc="cancelarEdicionLibre(t)"
            @blur="guardarEdicionLibre(t)"
          />
          <span v-else class="titulo-libre" :title="t.titulo" @click="empezarEdicionLibre(t)">{{ t.titulo }}</span>

          <button type="button" class="boton-borrar-libre" title="Borrar" @click="borrarLibre(t)">🗑</button>
        </li>
      </ul>
    </section>

    <DrawerBitacora ref="drawerRef" />
    <ModalMiDaily ref="modalDailyRef" />
  </section>
</template>

<style scoped>
.cabecera-mi-dia {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
.subtitulo {
  margin: 0 0 1rem;
  opacity: 0.75;
  font-size: 0.9rem;
}
.error {
  color: var(--rojo);
}
.vacio {
  opacity: 0.75;
}

.lista-mi-dia {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.fila-mi-dia {
  background: var(--bg-suave);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.75rem 1rem;
}
.fila-mi-dia.sin-avance-hoy {
  border-color: #D97706;
  background: #FFFBEB;
}
.info-tarea {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  margin-bottom: 0.3rem;
  flex-wrap: wrap;
}
.titulo-tarea {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.proyecto-tarea {
  font-size: 0.78rem;
  opacity: 0.75;
  flex-shrink: 0;
}
.chip-avance-hoy {
  margin-left: auto;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: #FEF3C7;
  color: #92400E;
  white-space: nowrap;
}
.chip-avance-hoy.con-avance {
  background: #DCFCE7;
  color: #166534;
}
.boton-bitacora {
  font-size: 0.78rem;
  flex-shrink: 0;
}
.ultimo-avance {
  margin: 0 0 0.5rem;
  font-size: 0.82rem;
  opacity: 0.7;
  font-style: italic;
}
.ultimo-avance.sin-avances {
  opacity: 0.5;
}
.form-avance textarea {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  font-family: inherit;
}
.fila-acciones {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.4rem;
}

.seccion-libres {
  margin-top: 2.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}
.form-nueva-libre {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
.input-nueva-libre {
  flex: 1;
  min-width: 0;
}
.lista-libres {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.item-libre {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  background: var(--bg-suave);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.4rem 0.6rem;
}
.chip-estado-libre {
  flex-shrink: 0;
  width: auto;
  max-width: 6.5rem;
  color: white;
  border: none;
  border-radius: 999px;
  padding: 0.1rem 0.4rem;
  font-size: 0.75rem;
  font-weight: 600;
  appearance: none;
  text-align: center;
}
.titulo-libre {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
  font-size: 0.9rem;
}
.titulo-libre:hover {
  text-decoration: underline;
}
.input-edicion-libre {
  flex: 1;
  min-width: 0;
}
.boton-borrar-libre {
  flex-shrink: 0;
  font-size: 0.78rem;
}
</style>
