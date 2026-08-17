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

    iniciarSesion(encontrado);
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
    <form class="caja-login" @submit.prevent="entrar">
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
.error {
  color: var(--rojo);
  font-size: 0.85rem;
  margin: 0 0 1rem;
}
</style>
