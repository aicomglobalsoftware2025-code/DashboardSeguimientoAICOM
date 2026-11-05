<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import FormularioProyecto from './FormularioProyecto.vue';
import BannerTrabajandoAhora from './BannerTrabajandoAhora.vue';
import ModalTrabajandoAhora from './ModalTrabajandoAhora.vue';
import BannerMiDia from './BannerMiDia.vue';
import { useSesion } from '../composables/useSesion.js';
import { usePermisos } from '../composables/usePermisos.js';
import { useTrabajandoAhora } from '../composables/useTrabajandoAhora.js';
import { useMiDia } from '../composables/useMiDia.js';

const { esPM, esModoCliente } = usePermisos();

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

// Esta parte del Paso 4 SOLO muestra quién está logueado y permite salir —
// todavía no restringe nada por rol (eso es la Parte 2, ver TODOs abajo).
const { usuario, cerrarSesion, cambiarModo } = useSesion();

// Solo PM: alternar entre módulo Producto y Cliente sin salir de la sesión.
// Se vuelve a Inicio porque la pantalla actual puede no existir en el otro modo.
function alternarModo() {
  cambiarModo(esModoCliente.value ? 'PRODUCTO' : 'CLIENTE');
  router.push('/');
}
function salir() {
  cerrarSesion();
  limpiarTrabajandoAhora();
  limpiarMiDia();
  router.push({ name: 'login' });
}

// AppLayout solo se monta con sesión iniciada (ver App.vue), así que este es
// el punto correcto para cargar la marca de "trabajando ahora" y las tareas
// de "Mi día" una vez por sesión; sus propias pantallas las refrescan después.
const { cargar: cargarTrabajandoAhora, limpiar: limpiarTrabajandoAhora } = useTrabajandoAhora();
const { cargar: cargarMiDia, limpiar: limpiarMiDia } = useMiDia();
onMounted(() => {
  cargarTrabajandoAhora();
  cargarMiDia();
});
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
          <h3>{{ esModoCliente ? 'Proyectos por Cliente' : 'Seguimiento de Proyectos' }}</h3>
          <router-link to="/" class="enlace-menu" :class="{ activo: enSeguimiento && route.path === '/' }">Inicio</router-link>
          <router-link to="/por-vencer" class="enlace-menu">Por vencer</router-link>
          <router-link to="/mi-dia" class="enlace-menu">Mi día</router-link>
          <router-link v-if="esPM && esModoCliente" to="/asistencias-jira" class="enlace-menu">Asistencias Jira</router-link>
          <router-link v-if="!esModoCliente" to="/dailies" class="enlace-menu">Dailies</router-link>
          <router-link v-if="esPM && !esModoCliente" to="/equipo" class="enlace-menu">Equipo</router-link>
          <button v-if="esPM" class="enlace-menu boton-como-enlace" @click="alternarModo">
            ⇄ Cambiar a {{ esModoCliente ? 'Por Producto' : 'Por Cliente' }}
          </button>
        </div>

        <!-- Paso 4: solo PM administra (ver usePermisos.js / esPM). -->
        <div v-if="esPM" class="seccion-menu">
          <h3>Administración</h3>
          <router-link to="/admin/estados" class="enlace-menu">Estados</router-link>
          <router-link to="/admin/responsables" class="enlace-menu">Responsables</router-link>
          <router-link to="/admin/clientes" class="enlace-menu">Clientes</router-link>
          <button v-if="!esModoCliente" class="enlace-menu boton-como-enlace" @click="abrirCrearProyecto">Crear proyecto</button>
        </div>
      </nav>

      <div class="usuario-sidebar" :class="{ colapsado }">
        <span v-if="!colapsado && usuario" class="nombre-usuario" :title="usuario.correo">{{ usuario.nombre }}</span>
        <button class="boton-salir" title="Salir" @click="salir">{{ colapsado ? '⏻' : 'Salir' }}</button>
      </div>
    </aside>

    <main class="contenido">
      <BannerTrabajandoAhora />
      <BannerMiDia />
      <router-view />
    </main>

    <FormularioProyecto ref="formularioRef" @creado="onProyectoCreado" />
    <ModalTrabajandoAhora />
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

.usuario-sidebar {
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem;
  border-top: 1px solid var(--border);
}
.usuario-sidebar.colapsado {
  justify-content: center;
  padding: 0.75rem 0.25rem;
}
.nombre-usuario {
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.boton-salir {
  flex-shrink: 0;
  font-size: 0.8rem;
  padding: 0.25rem 0.5rem;
}

.contenido {
  flex: 1;
  min-width: 0;
  padding: 1.5rem 1rem 3rem;
}
</style>
