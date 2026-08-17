import { createRouter, createWebHistory } from 'vue-router';
import ListaSistemas from './views/ListaSistemas.vue';
import DetalleSistema from './views/DetalleSistema.vue';
import SistemaCronograma from './views/SistemaCronograma.vue';
import DetalleProyecto from './views/DetalleProyecto.vue';
import AdminEstados from './views/AdminEstados.vue';
import AdminResponsables from './views/AdminResponsables.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'lista-sistemas', component: ListaSistemas },
    { path: '/sistemas/:id', name: 'detalle-sistema', component: DetalleSistema, props: true },
    { path: '/sistemas/:id/cronograma', name: 'sistema-cronograma', component: SistemaCronograma, props: true },
    { path: '/proyectos/:id', name: 'detalle-proyecto', component: DetalleProyecto, props: true },
    { path: '/admin/estados', name: 'admin-estados', component: AdminEstados },
    { path: '/admin/responsables', name: 'admin-responsables', component: AdminResponsables },
  ],
});
