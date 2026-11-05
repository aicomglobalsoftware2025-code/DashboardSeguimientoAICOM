import { createApp } from 'vue';
import './style.css';
import App from './App.vue';
import { router } from './router.js';

// Se monta SOLO cuando el router resolvió la primera ruta (y el guard de
// sesión ya redirigió a /login si hacía falta). Si se monta antes, el primer
// render ve route.name = undefined, App.vue monta AppLayout aunque no haya
// sesión, y éste pide mi-dia/trabajando-ahora sin identidad (401 en consola).
const app = createApp(App).use(router);
router.isReady().then(() => app.mount('#app'));
