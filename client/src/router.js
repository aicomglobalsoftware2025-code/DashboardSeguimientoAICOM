import { createRouter, createWebHistory } from 'vue-router';
import ListaSistemas from './views/ListaSistemas.vue';
import DetalleSistema from './views/DetalleSistema.vue';
import SistemaCronograma from './views/SistemaCronograma.vue';
import DetalleProyecto from './views/DetalleProyecto.vue';
import PorVencer from './views/PorVencer.vue';
import Equipo from './views/Equipo.vue';
import MiDia from './views/MiDia.vue';
import TableroDailies from './views/TableroDailies.vue';
import AdminEstados from './views/AdminEstados.vue';
import AdminResponsables from './views/AdminResponsables.vue';
import AdminClientes from './views/AdminClientes.vue';
import Login from './views/Login.vue';
import { useSesion } from './composables/useSesion.js';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: Login },
    { path: '/', name: 'lista-sistemas', component: ListaSistemas },
    { path: '/sistemas/:id', name: 'detalle-sistema', component: DetalleSistema, props: true },
    { path: '/sistemas/:id/cronograma', name: 'sistema-cronograma', component: SistemaCronograma, props: true },
    { path: '/proyectos/:id', name: 'detalle-proyecto', component: DetalleProyecto, props: true },
    { path: '/por-vencer', name: 'por-vencer', component: PorVencer },
    { path: '/equipo', name: 'equipo', component: Equipo },
    { path: '/mi-dia', name: 'mi-dia', component: MiDia },
    { path: '/dailies', name: 'dailies', component: TableroDailies },
    { path: '/admin/estados', name: 'admin-estados', component: AdminEstados },
    { path: '/admin/responsables', name: 'admin-responsables', component: AdminResponsables },
    { path: '/admin/clientes', name: 'admin-clientes', component: AdminClientes },
  ],
});

// Guard de sesión (sin permisos por rol todavía, eso es la Parte 2 del Paso 4):
// sin sesión, cualquier ruta que no sea /login manda al login; con sesión,
// visitar /login manda directo a Inicio.
router.beforeEach((to) => {
  const { usuario } = useSesion();
  const logueado = !!usuario.value;

  if (to.name !== 'login' && !logueado) return { name: 'login' };
  if (to.name === 'login' && logueado) return { name: 'lista-sistemas' };
});
