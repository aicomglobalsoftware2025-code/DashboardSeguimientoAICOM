<script setup>
import { ref, onMounted } from 'vue';
import ModalDialogo from '../components/ModalDialogo.vue';
import { api } from '../api.js';

const estados = ref([]);
const cargando = ref(true);
const error = ref(null);

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    estados.value = await api.estados.listar();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

const mostrarModal = ref(false);
const estadoEnEdicion = ref(null);
const form = ref({ nombre: '', color: '#9AA0A6', orden: 0 });

function abrirNuevo() {
  estadoEnEdicion.value = null;
  form.value = { nombre: '', color: '#9AA0A6', orden: estados.value.length + 1 };
  mostrarModal.value = true;
}

function abrirEditar(estado) {
  estadoEnEdicion.value = estado;
  form.value = { nombre: estado.nombre, color: estado.color, orden: estado.orden };
  mostrarModal.value = true;
}

async function guardar() {
  const nombre = form.value.nombre.trim();
  if (!nombre) return;

  try {
    if (estadoEnEdicion.value) {
      await api.estados.actualizar(estadoEnEdicion.value.id, { ...form.value, nombre });
    } else {
      await api.estados.crear({ ...form.value, nombre });
    }
    mostrarModal.value = false;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function borrar(estado) {
  if (!confirm(`¿Borrar el estado "${estado.nombre}"?`)) return;
  try {
    await api.estados.borrar(estado.id);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <section>
    <div class="barra">
      <h2>Estados</h2>
      <button class="primario" @click="abrirNuevo">+ Nuevo estado</button>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <table v-else>
      <thead>
        <tr><th>Color</th><th>Nombre</th><th>Orden</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="e in estados" :key="e.id">
          <td><span class="muestra-color" :style="{ backgroundColor: e.color }"></span></td>
          <td>{{ e.nombre }}</td>
          <td>{{ e.orden }}</td>
          <td class="col-acciones">
            <button title="Editar" @click="abrirEditar(e)">✎</button>
            <button title="Borrar" @click="borrar(e)">🗑</button>
          </td>
        </tr>
      </tbody>
    </table>

    <ModalDialogo v-if="mostrarModal" :titulo="estadoEnEdicion ? 'Editar estado' : 'Nuevo estado'" @cerrar="mostrarModal = false">
      <form @submit.prevent="guardar">
        <p>
          <label>Nombre<br /><input v-model="form.nombre" required autofocus /></label>
        </p>
        <p>
          <label>Color<br /><input type="color" v-model="form.color" /></label>
        </p>
        <p>
          <label>Orden<br /><input type="number" v-model.number="form.orden" /></label>
        </p>
        <div class="acciones-formulario">
          <button type="button" @click="mostrarModal = false">Cancelar</button>
          <button type="submit" class="primario">Guardar</button>
        </div>
      </form>
    </ModalDialogo>
  </section>
</template>

<style scoped>
.barra {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.muestra-color {
  display: inline-block;
  width: 1.2rem;
  height: 1.2rem;
  border-radius: 4px;
  border: 1px solid var(--border);
}
.col-acciones {
  white-space: nowrap;
}
.acciones-formulario {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
.error {
  color: var(--rojo, #d32f2f);
}
</style>
