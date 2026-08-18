<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api.js';
import { hoyISO, ventanaHoy, formatoCorto } from '../fechas.js';
import { useSesion } from '../composables/useSesion.js';

const router = useRouter();
const { usuario } = useSesion();

const tareas = ref([]);
const cargando = ref(true);
const error = ref(null);
const soloMisTareas = ref(true); // vista de trabajo personal: "Mis tareas" por defecto

onMounted(async () => {
  try {
    tareas.value = await api.tareas.porVencer();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});

// Semáforo contra la fecha de HOY del navegador (mismo criterio que la marca
// de "hoy" del cronograma) — comparación de strings ISO, válida porque el
// formato YYYY-MM-DD ordena igual que el orden cronológico.
const ORDEN_SEMAFORO = { vencida: 0, 'por-vencer': 1, 'a-tiempo': 2 };
function categoriaDe(fin) {
  const hoy = hoyISO();
  const limite = ventanaHoy(0, 7).fin; // hoy + 7 días
  if (fin < hoy) return 'vencida';
  if (fin <= limite) return 'por-vencer';
  return 'a-tiempo';
}

const tareasOrdenadas = computed(() => {
  const base = soloMisTareas.value
    ? tareas.value.filter((t) => t.responsable_id === usuario.value?.id)
    : tareas.value;

  return base
    .map((t) => ({ ...t, categoria: categoriaDe(t.fin) }))
    .sort((a, b) => {
      const porCategoria = ORDEN_SEMAFORO[a.categoria] - ORDEN_SEMAFORO[b.categoria];
      if (porCategoria !== 0) return porCategoria;
      return a.fin < b.fin ? -1 : a.fin > b.fin ? 1 : 0;
    });
});

function irAlProyecto(tarea) {
  router.push({ name: 'detalle-proyecto', params: { id: tarea.proyecto_id } });
}
</script>

<template>
  <section>
    <div class="barra-superior">
      <h2>Por vencer</h2>
      <label class="selector-mis-tareas">
        <input type="checkbox" v-model="soloMisTareas" />
        {{ soloMisTareas ? 'Mis tareas' : 'Todas' }}
      </label>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="tareasOrdenadas.length === 0" class="vacio">
      Sin tareas por vencer{{ soloMisTareas ? ' asignadas a ti' : '' }}. 🎉
    </p>

    <table v-else class="tabla-por-vencer">
      <thead>
        <tr>
          <th>Tarea</th>
          <th>Proyecto</th>
          <th>Responsable</th>
          <th>Estado</th>
          <th>Fin</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="t in tareasOrdenadas"
          :key="t.id"
          class="fila"
          :class="'fila-' + t.categoria"
          @click="irAlProyecto(t)"
        >
          <td class="col-titulo" :title="t.titulo">{{ t.titulo }}</td>
          <td>{{ t.proyecto_nombre }}</td>
          <td>
            <span v-if="t.responsable_nombre" class="chip" :style="{ backgroundColor: t.responsable_color }">{{ t.responsable_nombre }}</span>
            <span v-else class="sin-asignar">Sin asignar</span>
          </td>
          <td><span class="chip" :style="{ backgroundColor: t.estado_color }">{{ t.estado_nombre }}</span></td>
          <td class="col-fecha">{{ formatoCorto(t.fin) }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
.barra-superior {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.barra-superior h2 {
  margin: 0;
}
.selector-mis-tareas {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  white-space: nowrap;
  cursor: pointer;
}
.error {
  color: var(--rojo);
}
.vacio {
  opacity: 0.75;
}

.tabla-por-vencer {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.9rem;
}
.tabla-por-vencer th {
  text-align: left;
  padding: 0.5rem 0.6rem;
  background: var(--bg-suave);
  border-bottom: 1px solid var(--border);
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--text-secundario);
}
.tabla-por-vencer td {
  padding: 0.5rem 0.6rem;
  border-bottom: 1px solid var(--border);
}
.fila {
  cursor: pointer;
}
.fila:hover {
  filter: brightness(0.97);
}
.col-titulo {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.col-fecha {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.chip {
  display: inline-block;
  color: white;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
}
.sin-asignar {
  opacity: 0.6;
  font-size: 0.85rem;
}

/* Semáforo: mismos tonos ya usados para Bloqueo/Riesgo en los tipos de
   avance, por consistencia visual entre pantallas. */
.fila-vencida {
  background: #FEE2E2;
  border-left: 3px solid #DC2626;
}
.fila-vencida .col-titulo {
  color: #B91C1C;
  font-weight: 600;
}
.fila-por-vencer {
  background: #FEF3C7;
  border-left: 3px solid #D97706;
}
.fila-a-tiempo {
  border-left: 3px solid transparent;
}
</style>
