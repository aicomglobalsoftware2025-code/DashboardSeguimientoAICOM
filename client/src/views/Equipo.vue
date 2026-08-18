<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../api.js';

// Vista de solo lectura para el PM: qué está trabajando cada quien AHORA
// (distinto de "En Curso", que es planificación). No se marca/desmarca
// desde aquí — eso vive en el cronograma y la bitácora.
const equipo = ref([]);
const cargando = ref(true);
const error = ref(null);

onMounted(async () => {
  try {
    equipo.value = await api.responsables.equipo();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
});
</script>

<template>
  <section>
    <h2>Carga del equipo</h2>
    <p class="subtitulo">En qué está trabajando cada quien ahora mismo.</p>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>

    <div v-else class="rejilla-equipo">
      <div v-for="persona in equipo" :key="persona.id" class="tarjeta-persona" :class="{ 'sin-marcar': persona.tareas.length === 0 }">
        <div class="cabecera-persona">
          <span class="chip-nombre" :style="{ backgroundColor: persona.color }">{{ persona.nombre }}</span>
        </div>

        <p v-if="persona.tareas.length === 0" class="aviso-sin-marcar">⚠ Sin tarea marcada</p>
        <ul v-else class="lista-tareas">
          <li v-for="t in persona.tareas" :key="t.id">
            <span class="titulo-tarea" :title="t.titulo">{{ t.titulo }}</span>
            <span class="proyecto-tarea">{{ t.proyecto_nombre }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.subtitulo {
  margin: 0 0 1rem;
  opacity: 0.75;
  font-size: 0.9rem;
}
.error {
  color: var(--rojo);
}

.rejilla-equipo {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 0.75rem;
}
.tarjeta-persona {
  background: var(--bg-suave);
  border-radius: 8px;
  padding: 0.9rem;
  border: 1px solid var(--border);
}
.tarjeta-persona.sin-marcar {
  border-color: #D97706;
  background: #FFFBEB;
}
.cabecera-persona {
  margin-bottom: 0.6rem;
}
.chip-nombre {
  display: inline-block;
  color: white;
  font-weight: 600;
  font-size: 0.9rem;
  padding: 0.2rem 0.7rem;
  border-radius: 999px;
}
.aviso-sin-marcar {
  margin: 0;
  color: #92400E;
  font-weight: 600;
  font-size: 0.85rem;
}
.lista-tareas {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.lista-tareas li {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  border-top: 1px solid var(--border);
  padding-top: 0.4rem;
}
.lista-tareas li:first-child {
  border-top: none;
  padding-top: 0;
}
.titulo-tarea {
  font-size: 0.88rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.proyecto-tarea {
  font-size: 0.78rem;
  opacity: 0.7;
}
</style>
