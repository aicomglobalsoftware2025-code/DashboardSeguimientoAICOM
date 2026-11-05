<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../api.js';
import { useSesion } from '../composables/useSesion.js';

const router = useRouter();
const { iniciarSesion } = useSesion();

const correo = ref('');
const cargando = ref(false);
const error = ref(null);
const pmPorElegir = ref(null); // responsable PM validado, esperando que elija modo

function entrarConModo(modo) {
  iniciarSesion(pmPorElegir.value, modo);
  router.push({ name: 'lista-sistemas' });
}

async function entrar() {
  const correoLimpio = correo.value.trim().toLowerCase();
  if (!correoLimpio) return;

  cargando.value = true;
  error.value = null;
  try {
    const responsables = await api.responsables.listar();
    const encontrado = responsables.find((r) => r.correo.toLowerCase() === correoLimpio);

    if (!encontrado) {
      error.value = 'Correo no registrado, contacta al PM.';
      return;
    }
    if (!encontrado.activo) {
      error.value = 'Tu usuario está inactivo, contacta al PM.';
      return;
    }

    // El PM elige el tipo de proyecto antes de entrar; el resto entra
    // directo al módulo por Cliente (ver usePermisos / esModoCliente).
    if (encontrado.rol === 'PM') {
      pmPorElegir.value = encontrado;
      return;
    }
    iniciarSesion(encontrado, 'CLIENTE');
    router.push({ name: 'lista-sistemas' });
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}
</script>

<template>
  <div class="pantalla-login">
    <div v-if="pmPorElegir" class="caja-login">
      <h1 class="titulo">PROYECTOS AICOM</h1>
      <p class="subtitulo">Hola {{ pmPorElegir.nombre }}, elige el tipo de proyecto.</p>
      <div class="opciones-modo">
        <button type="button" class="tarjeta-modo" @click="entrarConModo('PRODUCTO')">
          <strong>Proyecto por Producto</strong>
          <span>Sistemas, proyectos y cronogramas</span>
        </button>
        <button type="button" class="tarjeta-modo" @click="entrarConModo('CLIENTE')">
          <strong>Proyecto por Cliente</strong>
          <span>Clientes, sus proyectos y asistencias</span>
        </button>
      </div>
      <button type="button" class="enlace-volver" @click="pmPorElegir = null">← Usar otro correo</button>
    </div>

    <form v-else class="caja-login" @submit.prevent="entrar">
      <h1 class="titulo">PROYECTOS AICOM</h1>
      <p class="subtitulo">Ingresa tu correo para entrar al tablero de seguimiento.</p>

      <label>
        Correo<br />
        <input v-model="correo" type="email" autofocus required placeholder="nombre@agsoft.es" />
      </label>

      <p v-if="error" class="error">{{ error }}</p>

      <button type="submit" class="primario" :disabled="cargando">
        {{ cargando ? 'Entrando...' : 'Entrar' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.pantalla-login {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-suave);
}
.caja-login {
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 2rem;
  width: 100%;
  max-width: 360px;
  box-shadow: var(--shadow);
}
.titulo {
  color: var(--accent);
  font-size: 1.3rem;
  margin: 0 0 0.25rem;
  text-align: center;
}
.subtitulo {
  font-size: 0.85rem;
  opacity: 0.75;
  text-align: center;
  margin: 0 0 1.25rem;
}
label {
  display: block;
  font-size: 0.9rem;
  margin-bottom: 1rem;
}
input {
  width: 100%;
  margin-top: 0.25rem;
}
button {
  width: 100%;
}
.opciones-modo {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.tarjeta-modo {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding: 0.9rem 1rem;
  text-align: left;
  background: var(--bg);
  color: inherit;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
}
.tarjeta-modo:hover {
  border-color: var(--accent);
  background: #FCE4EC;
}
.tarjeta-modo strong {
  color: var(--accent);
}
.tarjeta-modo span {
  font-size: 0.8rem;
  opacity: 0.75;
}
.enlace-volver {
  background: none;
  border: none;
  color: inherit;
  font-size: 0.8rem;
  opacity: 0.75;
  cursor: pointer;
}
.error {
  color: var(--rojo);
  font-size: 0.85rem;
  margin: 0 0 1rem;
}
</style>
