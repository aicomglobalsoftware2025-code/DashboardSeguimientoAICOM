<script setup>
// Catálogo de clientes (módulo "Proyecto por Cliente"). Mismo patrón que
// AdminResponsables: tabla + modal de alta/edición. Al crear un cliente, el
// backend crea solo su proyecto contenedor "Asistencias – {cliente}".
import { ref, onMounted } from 'vue';
import ModalDialogo from '../components/ModalDialogo.vue';
import { api } from '../api.js';

const clientes = ref([]);
const cargando = ref(true);
const error = ref(null);

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    clientes.value = await api.clientes.listar();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

const mostrarModal = ref(false);
const clienteEnEdicion = ref(null);
const formVacio = () => ({ nombre: '', organizacion_jira: '', activo: true });
const form = ref(formVacio());

function abrirNuevo() {
  clienteEnEdicion.value = null;
  form.value = formVacio();
  mostrarModal.value = true;
}

function abrirEditar(cliente) {
  clienteEnEdicion.value = cliente;
  form.value = {
    nombre: cliente.nombre,
    organizacion_jira: cliente.organizacion_jira ?? '',
    activo: !!cliente.activo,
  };
  mostrarModal.value = true;
}

async function guardar() {
  const nombre = form.value.nombre.trim();
  if (!nombre) return;
  const datos = { ...form.value, nombre, organizacion_jira: form.value.organizacion_jira.trim() };

  try {
    if (clienteEnEdicion.value) {
      await api.clientes.actualizar(clienteEnEdicion.value.id, datos);
    } else {
      await api.clientes.crear(datos);
    }
    mostrarModal.value = false;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function borrar(cliente) {
  if (!confirm(`¿Borrar el cliente "${cliente.nombre}"?`)) return;
  try {
    await api.clientes.borrar(cliente.id);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <section>
    <div class="barra">
      <h2>Clientes</h2>
      <button class="primario" @click="abrirNuevo">+ Nuevo cliente</button>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <p v-else-if="clientes.length === 0">Aún no hay clientes registrados.</p>
    <table v-else>
      <thead>
        <tr><th>Nombre</th><th>Organización Jira</th><th>Activo</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="c in clientes" :key="c.id">
          <td>{{ c.nombre }}</td>
          <td>{{ c.organizacion_jira || '—' }}</td>
          <td>{{ c.activo ? 'Sí' : 'No' }}</td>
          <td class="col-acciones">
            <button title="Editar" @click="abrirEditar(c)">✎</button>
            <button title="Borrar" @click="borrar(c)">🗑</button>
          </td>
        </tr>
      </tbody>
    </table>

    <ModalDialogo v-if="mostrarModal" :titulo="clienteEnEdicion ? 'Editar cliente' : 'Nuevo cliente'" @cerrar="mostrarModal = false">
      <form @submit.prevent="guardar">
        <p>
          <label>Nombre<br /><input v-model="form.nombre" required autofocus /></label>
        </p>
        <p>
          <label>
            Organización en Jira<br />
            <input v-model="form.organizacion_jira" placeholder="Tal como aparece en Jira (opcional)" />
          </label>
        </p>
        <p>
          <label><input type="checkbox" v-model="form.activo" /> Activo</label>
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
