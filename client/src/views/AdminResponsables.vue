<script setup>
import { ref, onMounted } from 'vue';
import ModalDialogo from '../components/ModalDialogo.vue';
import { api } from '../api.js';

const responsables = ref([]);
const cargando = ref(true);
const error = ref(null);

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    responsables.value = await api.responsables.listar();
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

const mostrarModal = ref(false);
const responsableEnEdicion = ref(null);
const form = ref({ nombre: '', correo: '', rol: 'RESPONSABLE', color: '#1E88E5', activo: true });

function abrirNuevo() {
  responsableEnEdicion.value = null;
  form.value = { nombre: '', correo: '', rol: 'RESPONSABLE', color: '#1E88E5', activo: true };
  mostrarModal.value = true;
}

function abrirEditar(responsable) {
  responsableEnEdicion.value = responsable;
  form.value = {
    nombre: responsable.nombre,
    correo: responsable.correo,
    rol: responsable.rol,
    color: responsable.color,
    activo: !!responsable.activo,
  };
  mostrarModal.value = true;
}

async function guardar() {
  const nombre = form.value.nombre.trim();
  const correo = form.value.correo.trim();
  if (!nombre || !correo) return;

  try {
    if (responsableEnEdicion.value) {
      await api.responsables.actualizar(responsableEnEdicion.value.id, { ...form.value, nombre, correo });
    } else {
      await api.responsables.crear({ ...form.value, nombre, correo });
    }
    mostrarModal.value = false;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function borrar(responsable) {
  if (!confirm(`¿Borrar a "${responsable.nombre}"?`)) return;
  try {
    await api.responsables.borrar(responsable.id);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <section>
    <div class="barra">
      <h2>Responsables</h2>
      <button class="primario" @click="abrirNuevo">+ Nuevo responsable</button>
    </div>

    <p v-if="cargando">Cargando...</p>
    <p v-else-if="error" class="error">{{ error }}</p>
    <table v-else>
      <thead>
        <tr><th>Color</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Activo</th><th></th></tr>
      </thead>
      <tbody>
        <tr v-for="r in responsables" :key="r.id">
          <td><span class="muestra-color" :style="{ backgroundColor: r.color }"></span></td>
          <td>{{ r.nombre }}</td>
          <td>{{ r.correo }}</td>
          <td>{{ r.rol }}</td>
          <td>{{ r.activo ? 'Sí' : 'No' }}</td>
          <td class="col-acciones">
            <button title="Editar" @click="abrirEditar(r)">✎</button>
            <button title="Borrar" @click="borrar(r)">🗑</button>
          </td>
        </tr>
      </tbody>
    </table>

    <ModalDialogo v-if="mostrarModal" :titulo="responsableEnEdicion ? 'Editar responsable' : 'Nuevo responsable'" @cerrar="mostrarModal = false">
      <form @submit.prevent="guardar">
        <p>
          <label>Nombre<br /><input v-model="form.nombre" required autofocus /></label>
        </p>
        <p>
          <label>Correo<br /><input type="email" v-model="form.correo" required /></label>
        </p>
        <p>
          <label>
            Rol<br />
            <select v-model="form.rol">
              <option value="PM">PM</option>
              <option value="RESPONSABLE">RESPONSABLE</option>
            </select>
          </label>
        </p>
        <p>
          <label>Color<br /><input type="color" v-model="form.color" /></label>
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
