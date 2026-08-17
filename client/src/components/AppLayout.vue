<script setup>
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import FormularioProyecto from './FormularioProyecto.vue';

// Layout raíz: barra lateral + área de contenido. App.vue solo renderiza
// esto; el <router-view> vivía antes directo en App.vue y se movió aquí sin
// tocar router.js — a Vue Router no le importa en qué posición del árbol
// esté, así que ninguna ruta/vista existente se ve afectada.
const route = useRoute();
const router = useRouter();

// "Mientras dure la sesión": sessionStorage (se borra al cerrar la pestaña),
// no localStorage (eso persistiría para siempre entre sesiones).
const colapsado = ref(sessionStorage.getItem('sidebarColapsado') === '1');
function alternarColapso() {
  colapsado.value = !colapsado.value;
  sessionStorage.setItem('sidebarColapsado', colapsado.value ? '1' : '0');
}

// "Seguimiento de Proyectos" cubre todo lo que no sea /admin/*: Inicio,
// sistemas, proyectos y sus cronogramas. `route` de useRoute() es reactivo,
// así que el computed se recalcula solo en cada navegación.
const enSeguimiento = computed(() => !route.path.startsWith('/admin'));

const formularioRef = ref(null);
function abrirCrearProyecto() {
  formularioRef.value.abrir();
}
function onProyectoCreado() {
  router.push('/');
}
</script>

<template>
  <div class="layout" :class="{ colapsado }">
    <aside class="sidebar">
      <div class="cabecera-sidebar">
        <span v-if="!colapsado" class="titulo-sidebar">PROYECTOS AICOM</span>
        <button class="boton-colapsar" :title="colapsado ? 'Expandir menú' : 'Colapsar menú'" @click="alternarColapso">
          {{ colapsado ? '»' : '«' }}
        </button>
      </div>

      <nav v-if="!colapsado" class="nav-sidebar">
        <div class="seccion-menu">
          <h3>Seguimiento de Proyectos</h3>
          <router-link to="/" class="enlace-menu" :class="{ activo: enSeguimiento }">Inicio</router-link>
        </div>

        <!-- TODO Paso 4: ocultar toda esta sección "Administración" cuando
             el responsable logueado tenga rol RESPONSABLE (solo PM administra). -->
        <div class="seccion-menu">
          <h3>Administración</h3>
          <router-link to="/admin/estados" class="enlace-menu">Estados</router-link>
          <router-link to="/admin/responsables" class="enlace-menu">Responsables</router-link>
          <button class="enlace-menu boton-como-enlace" @click="abrirCrearProyecto">Crear proyecto</button>
        </div>
      </nav>
    </aside>

    <main class="contenido">
      <router-view />
    </main>

    <FormularioProyecto ref="formularioRef" @creado="onProyectoCreado" />
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  min-height: 100vh;
  align-items: stretch;
}
.sidebar {
  width: 220px;
  flex-shrink: 0;
  background: var(--bg);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  transition: width 0.15s ease;
}
.layout.colapsado .sidebar {
  width: 48px;
}
.cabecera-sidebar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.9rem 0.75rem;
  background: var(--accent);
  color: white;
}
.layout.colapsado .cabecera-sidebar {
  justify-content: center;
  padding: 0.9rem 0.25rem;
}
.titulo-sidebar {
  font-weight: 700;
  font-size: 0.95rem;
  letter-spacing: 0.02em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.boton-colapsar {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.5);
  color: white;
  padding: 0.1rem 0.5rem;
  flex-shrink: 0;
}
.boton-colapsar:hover {
  border-color: white;
}

.nav-sidebar {
  padding: 1rem 0;
  overflow-y: auto;
}
.seccion-menu {
  margin-bottom: 1.5rem;
  padding: 0 0.75rem;
}
.seccion-menu h3 {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-secundario);
  margin: 0 0 0.5rem;
}
.enlace-menu {
  display: block;
  width: 100%;
  text-align: left;
  padding: 0.45rem 0.6rem;
  border-radius: 6px;
  color: var(--text);
  font-size: 0.9rem;
  border: none;
  background: transparent;
}
.enlace-menu:hover {
  background: var(--accent-suave);
  text-decoration: none;
}
.enlace-menu.activo,
.enlace-menu.router-link-exact-active {
  background: var(--accent-suave);
  color: var(--accent);
  font-weight: 600;
}
.boton-como-enlace {
  cursor: pointer;
}

.contenido {
  flex: 1;
  min-width: 0;
  padding: 1.5rem 1rem 3rem;
}
</style>
