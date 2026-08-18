<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../api.js';
import { formatoCorto } from '../fechas.js';
import DrawerBitacora from '../components/DrawerBitacora.vue';
import ModalMiDaily from '../components/ModalMiDaily.vue';
import { useMiDia } from '../composables/useMiDia.js';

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

const TIPOS_AVANCE = ['Avance', 'Bloqueo', 'Riesgo', 'Nota'];

const cargando = ref(true);
const error = ref(null);
const drawerRef = ref(null);
const modalDailyRef = ref(null);

function abrirBitacora(t) {
  drawerRef.value.abrir(t);
}

onMounted(async () => {
  try {
    await cargar();
    // Estado local de UI por fila, aparte de los datos del servidor — cada
    // fila guarda de forma independiente, sin afectar a las demás.
    tareas.value = tareas.value.map((t) => ({ ...t, textoNuevo: '', tipoNuevo: 'Avance', guardando: false }));
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});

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
</style>
