<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '../api.js';
import { hoyISO, ultimoDiaLaborableAntesDe, diasLaborablesEnRango, formatoCorto } from '../fechas.js';
import { armarDaily, sinActividad } from '../dailyEquipo.js';

// Tablero de Dailies: una tarjeta por responsable ACTIVO, por cada día
// consultado. Reutiliza tal cual la lógica del daily individual — mismo
// endpoint (parametrizado por fecha, ver server/routes/tareas.js) y mismo
// agrupamiento en 4 secciones (dailyEquipo.js) que usa "Generar mi daily".
// Vista de solo lectura: nada se edita desde aquí.
const MAX_DIAS_RANGO = 20;

const responsables = ref([]);
const cargando = ref(true);
const error = ref(null);
const rangoTruncado = ref(false);

const hoy = hoyISO();
const fechaDesde = ref(hoy);
const fechaHasta = ref(hoy);

// { 'YYYY-MM-DD': [ {responsable_id, jira_key, titulo, es_libre, estado_nombre}, ... ] }
const tareasPorFecha = ref({});

const responsablesActivos = computed(() => responsables.value.filter((r) => r.activo));

const fechasSolicitadas = computed(() => diasLaborablesEnRango(fechaDesde.value, fechaHasta.value));
const fechasAMostrar = computed(() => fechasSolicitadas.value.slice(0, MAX_DIAS_RANGO));
const hayFechaPasada = computed(() => fechasAMostrar.value.some((f) => f !== hoy));

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    if (responsables.value.length === 0) {
      responsables.value = await api.responsables.listar();
    }

    const fechas = fechasAMostrar.value;
    rangoTruncado.value = fechasSolicitadas.value.length > fechas.length;

    const resultados = await Promise.all(
      fechas.map((f) => api.tareas.dailyEquipo(ultimoDiaLaborableAntesDe(f)))
    );
    const mapa = {};
    fechas.forEach((f, i) => { mapa[f] = resultados[i]; });
    tareasPorFecha.value = mapa;
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

function dailyDe(fecha, responsableId) {
  const tareas = (tareasPorFecha.value[fecha] ?? []).filter((t) => t.responsable_id === responsableId);
  return armarDaily(tareas);
}

function lineaTarea(t) {
  return t.jira_key ? `${t.jira_key} - ${t.titulo}` : t.titulo;
}
</script>

<template>
  <section>
    <div class="cabecera-dailies">
      <div>
        <h2>Dailies</h2>
        <p class="subtitulo">Daily de todos los recursos, tarjeta por tarjeta. Solo lectura.</p>
      </div>
      <form class="selector-fechas" @submit.prevent="cargar">
        <label>Desde<br /><input type="date" v-model="fechaDesde" /></label>
        <label>Hasta<br /><input type="date" v-model="fechaHasta" /></label>
        <button type="submit" class="primario">Consultar</button>
      </form>
    </div>

    <p v-if="rangoTruncado" class="aviso aviso-truncado">
      El rango tiene más de {{ MAX_DIAS_RANGO }} días laborables; se muestran solo los primeros {{ MAX_DIAS_RANGO }}.
    </p>
    <p v-if="hayFechaPasada" class="aviso aviso-historico">
      ⚠ Estás viendo fecha(s) pasada(s): el daily se calcula sobre el estado ACTUAL de cada tarea, no sobre el que
      tenía ese día. Solo <strong>Finalitzades</strong> es confiable en el pasado (se basa en cuándo cambió el
      estado); <strong>Iniciades</strong>, <strong>Previsió</strong> y <strong>En espera</strong> son aproximadas.
    </p>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="fechasAMostrar.length === 0" class="vacio">El rango elegido no tiene días laborables.</p>

    <template v-else>
      <div v-for="fecha in fechasAMostrar" :key="fecha" class="bloque-fecha">
        <h3 class="titulo-fecha">{{ formatoCorto(fecha) }}{{ fecha === hoy ? ' (hoy)' : '' }}</h3>

        <div class="rejilla-tarjetas">
          <div
            v-for="r in responsablesActivos"
            :key="r.id"
            class="tarjeta-daily"
            :class="{ 'sin-actividad': sinActividad(dailyDe(fecha, r.id)) }"
          >
            <div class="cabecera-tarjeta">
              <span class="chip-responsable" :style="{ backgroundColor: r.color }">{{ r.nombre }}</span>
              <span v-if="sinActividad(dailyDe(fecha, r.id))" class="aviso-sin-daily">
                ⚠ Sin daily {{ fecha === hoy ? 'hoy' : 'ese día' }}
              </span>
            </div>

            <template v-if="!sinActividad(dailyDe(fecha, r.id))">
              <div
                v-for="bloque in [
                  { titulo: 'PROYECTOS', secciones: dailyDe(fecha, r.id).proyectos },
                  { titulo: 'TAREAS', secciones: dailyDe(fecha, r.id).libres },
                ]"
                :key="bloque.titulo"
                class="bloque-daily"
              >
                <h4>{{ bloque.titulo }}</h4>
                <div v-for="seccion in bloque.secciones" :key="seccion.titulo" class="seccion-daily">
                  <span class="titulo-seccion">{{ seccion.titulo }}</span>
                  <span v-if="seccion.tareas.length === 0" class="sin-tareas">—</span>
                  <ul v-else class="lista-tareas-daily">
                    <li v-for="(t, i) in seccion.tareas" :key="i" :title="lineaTarea(t)">{{ lineaTarea(t) }}</li>
                  </ul>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.cabecera-dailies {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.subtitulo {
  margin: 0;
  opacity: 0.75;
  font-size: 0.9rem;
}
.selector-fechas {
  display: flex;
  align-items: flex-end;
  gap: 0.75rem;
}
.selector-fechas label {
  font-size: 0.85rem;
}
.error {
  color: var(--rojo);
}
.vacio {
  opacity: 0.75;
}
.aviso {
  font-size: 0.85rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  margin: 0 0 0.75rem;
}
.aviso-historico {
  background: #FEF3C7;
  color: #92400E;
  border: 1px solid #D97706;
}
.aviso-truncado {
  background: var(--bg-suave);
  color: var(--text-secundario);
}

.bloque-fecha {
  margin-bottom: 2rem;
}
.titulo-fecha {
  margin: 0 0 0.75rem;
}

.rejilla-tarjetas {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 0.75rem;
}
.tarjeta-daily {
  background: var(--bg-suave);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 0.75rem;
}
.tarjeta-daily.sin-actividad {
  border-color: #D97706;
  background: #FFFBEB;
}
.cabecera-tarjeta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  flex-wrap: wrap;
}
.chip-responsable {
  color: white;
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
}
.aviso-sin-daily {
  color: #92400E;
  font-size: 0.78rem;
  font-weight: 600;
}

.bloque-daily {
  margin-top: 0.5rem;
}
.bloque-daily h4 {
  margin: 0 0 0.25rem;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-secundario);
}
.seccion-daily {
  margin-bottom: 0.3rem;
  font-size: 0.82rem;
}
.titulo-seccion {
  font-weight: 600;
  margin-right: 0.3rem;
}
.sin-tareas {
  opacity: 0.5;
}
.lista-tareas-daily {
  margin: 0.15rem 0 0;
  padding-left: 1.1rem;
}
.lista-tareas-daily li {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
