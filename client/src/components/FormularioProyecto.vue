<script setup>
import { ref } from 'vue';
import ModalDialogo from './ModalDialogo.vue';
import { api } from '../api.js';
import { hoyISO, finDeMesActualISO } from '../fechas.js';

// Modal de "Nuevo proyecto" reutilizable: lo usan tanto el atajo dentro de un
// sistema (DetalleSistema.vue, con ese sistema pre-marcado) como el botón
// global de la pantalla de Inicio (ListaSistemas.vue, sin preselección). El
// selector de sistemas acepta 0..N — el tipo de proyecto (propio/general/sin
// sistema) se deriva después solo de cuántos quedaron vinculados.
const props = defineProps({
  sistemaPreseleccionado: { type: [Number, String], default: null },
  // Módulo por Cliente: si viene, el proyecto nace de ese cliente y los
  // sistemas se presentan como "Productos" (mismo dato, otra etiqueta).
  cliente: { type: Object, default: null },
});
const emit = defineEmits(['creado']);

const mostrar = ref(false);
const nombre = ref('');
const inicio = ref('');
const fin = ref('');
const responsableId = ref('');
const sistemasCatalogo = ref([]);
const sistemasMarcados = ref([]);
const responsablesCatalogo = ref([]);

async function abrir() {
  try {
    nombre.value = '';
    // Por defecto: hoy -> fin de este mes. El usuario puede cambiarlas.
    inicio.value = hoyISO();
    fin.value = finDeMesActualISO();
    responsableId.value = '';
    [sistemasCatalogo.value, responsablesCatalogo.value] = await Promise.all([
      api.sistemas.listar(),
      api.responsables.listar(),
    ]);
    sistemasMarcados.value = props.sistemaPreseleccionado ? [Number(props.sistemaPreseleccionado)] : [];
    mostrar.value = true;
  } catch (e) {
    alert(e.message);
  }
}

defineExpose({ abrir });

async function crear() {
  const nombreLimpio = nombre.value.trim();
  if (!nombreLimpio) return;
  // Sin mínimo de sistemas: 0 es válido ("sin sistema"), 1 es "propio", 2+
  // es "general" — se decide solo, no hay campo "tipo" que guardar.

  try {
    const creado = await api.proyectos.crear({
      nombre: nombreLimpio,
      inicio: inicio.value || null,
      fin: fin.value || null,
      responsable_id: responsableId.value || null,
      cliente_id: props.cliente?.id ?? null,
    });
    // El endpoint de creación solo guarda el nombre; los vínculos a sistema
    // se hacen con llamadas separadas al endpoint ya existente de vincular.
    for (const sistemaId of sistemasMarcados.value) {
      await api.proyectos.vincularSistema(creado.id, sistemaId);
    }
    mostrar.value = false;
    emit('creado', creado);
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <ModalDialogo v-if="mostrar" :titulo="cliente ? `Nuevo proyecto de ${cliente.nombre}` : 'Nuevo proyecto'" @cerrar="mostrar = false">
    <form @submit.prevent="crear">
      <p>
        <label>Nombre<br /><input v-model="nombre" autofocus required /></label>
      </p>
      <p class="fila-fechas">
        <label>Inicio<br /><input type="date" v-model="inicio" /></label>
        <label>Fin<br /><input type="date" v-model="fin" /></label>
      </p>
      <p>
        <label>
          Responsable del proyecto<br />
          <select v-model="responsableId">
            <option value="">Sin asignar</option>
            <option v-for="r in responsablesCatalogo" :key="r.id" :value="r.id">{{ r.nombre }}</option>
          </select>
        </label>
      </p>
      <p>
        <template v-if="cliente">Productos <span class="ayuda">(los que toca este proyecto)</span></template>
        <template v-else>Sistemas <span class="ayuda">(opcional — sin ninguno marcado queda como "sin sistema")</span></template><br />
        <label v-for="s in sistemasCatalogo" :key="s.id" class="opcion-sistema">
          <input type="checkbox" :value="s.id" v-model="sistemasMarcados" />
          {{ s.nombre }}
        </label>
      </p>
      <div class="acciones-formulario">
        <button type="button" @click="mostrar = false">Cancelar</button>
        <button type="submit" class="primario">Crear</button>
      </div>
    </form>
  </ModalDialogo>
</template>

<style scoped>
.fila-fechas {
  display: flex;
  gap: 1rem;
}
.opcion-sistema {
  display: block;
  padding: 0.15rem 0;
}
.ayuda {
  font-weight: 400;
  font-size: 0.8rem;
  opacity: 0.7;
}
.acciones-formulario {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
</style>
