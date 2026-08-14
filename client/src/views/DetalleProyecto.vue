<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import ModalDialogo from '../components/ModalDialogo.vue';
import TarjetaTarea from '../components/TarjetaTarea.vue';
import { api } from '../api.js';
import { ESTADOS } from '../estados.js';

const props = defineProps({ id: { type: [String, Number], required: true } });
const router = useRouter();

const proyecto = ref(null);
const sistemasCatalogo = ref([]);
const cargando = ref(true);
const error = ref(null);

async function cargar() {
  cargando.value = true;
  error.value = null;
  try {
    const [p, todos] = await Promise.all([
      api.proyectos.obtener(props.id),
      api.sistemas.listar(),
    ]);
    proyecto.value = p;
    sistemasCatalogo.value = todos;
  } catch (e) {
    error.value = e.message;
  } finally {
    cargando.value = false;
  }
}

onMounted(cargar);

// Con un solo sistema vinculado: lista simple, sin pedir sistema al crear tarea.
// Con varios: agrupado por sistema, y el formulario de tarea pide el sistema.
const modoAgrupado = computed(() => (proyecto.value?.sistemas.length ?? 0) > 1);

// Vista "lista simple": las tareas raíz del único grupo que existe.
const tareasSimples = computed(() => proyecto.value?.tareasPorSistema[0]?.tareas ?? []);

// Sistemas del catálogo que todavía no están vinculados a este proyecto.
const sistemasDisponibles = computed(() => {
  if (!proyecto.value) return [];
  const vinculadosIds = new Set(proyecto.value.sistemas.map((s) => s.id));
  return sistemasCatalogo.value.filter((s) => !vinculadosIds.has(s.id));
});

const sistemaAVincular = ref('');

async function vincularSistema() {
  if (!sistemaAVincular.value) return;
  await api.proyectos.vincularSistema(props.id, sistemaAVincular.value);
  sistemaAVincular.value = '';
  await cargar();
}

async function desvincularSistema(sistemaId) {
  if (!confirm('¿Desvincular este sistema del proyecto?')) return;
  try {
    await api.proyectos.desvincularSistema(props.id, sistemaId);
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

// --- Modal de tarea/subtarea: mismo formulario para crear y editar ---
const mostrarModalTarea = ref(false);
const tareaEnEdicion = ref(null);
const contexto = ref({ tareaPadreId: null });
const formTarea = ref({ titulo: '', responsable: '', estado: 'pendiente', inicio: '', fin: '', prioridad: '', sistema_id: '' });

// El selector de sistema solo aparece al crear una tarea raíz (no subtarea, no
// edición) y solo si el proyecto tiene más de un sistema vinculado.
const pedirSistemaEnFormulario = computed(
  () => modoAgrupado.value && !tareaEnEdicion.value && !contexto.value.tareaPadreId
);

function tituloModal() {
  if (tareaEnEdicion.value) return 'Editar tarea';
  return contexto.value.tareaPadreId ? 'Nueva subtarea' : 'Nueva tarea';
}

function abrirNuevaTarea() {
  tareaEnEdicion.value = null;
  contexto.value = { tareaPadreId: null };
  formTarea.value = {
    titulo: '', responsable: '', estado: 'pendiente', inicio: '', fin: '', prioridad: '',
    // Con un solo sistema no hay nada que elegir: se usa directamente el único vinculado.
    sistema_id: modoAgrupado.value ? '' : proyecto.value.sistemas[0].id,
  };
  mostrarModalTarea.value = true;
}

function abrirNuevaSubtarea(tareaPadre) {
  tareaEnEdicion.value = null;
  contexto.value = { tareaPadreId: tareaPadre.id };
  formTarea.value = {
    titulo: '', responsable: '', estado: 'pendiente', inicio: '', fin: '', prioridad: '',
    sistema_id: tareaPadre.sistema_id, // heredado, no se pide
  };
  mostrarModalTarea.value = true;
}

function abrirEditarTarea(tarea) {
  tareaEnEdicion.value = tarea;
  contexto.value = { tareaPadreId: tarea.tarea_padre_id };
  formTarea.value = {
    titulo: tarea.titulo,
    responsable: tarea.responsable ?? '',
    estado: tarea.estado,
    inicio: tarea.inicio ?? '',
    fin: tarea.fin ?? '',
    prioridad: tarea.prioridad ?? '',
    sistema_id: tarea.sistema_id,
  };
  mostrarModalTarea.value = true;
}

async function guardarTarea() {
  const titulo = formTarea.value.titulo.trim();
  if (!titulo) return;
  if (pedirSistemaEnFormulario.value && !formTarea.value.sistema_id) return;

  const datos = {
    titulo,
    responsable: formTarea.value.responsable.trim() || null,
    estado: formTarea.value.estado,
    inicio: formTarea.value.inicio || null,
    fin: formTarea.value.fin || null,
    prioridad: formTarea.value.prioridad === '' ? null : Number(formTarea.value.prioridad),
  };

  try {
    if (tareaEnEdicion.value) {
      await api.tareas.actualizar(tareaEnEdicion.value.id, datos);
    } else {
      await api.tareas.crear({
        ...datos,
        proyecto_id: props.id,
        sistema_id: formTarea.value.sistema_id,
        tarea_padre_id: contexto.value.tareaPadreId,
      });
    }
    mostrarModalTarea.value = false;
    await cargar();
  } catch (e) {
    alert(e.message);
  }
}

async function borrarTarea(tarea) {
  const aviso = tarea.subtareas?.length
    ? `¿Borrar "${tarea.titulo}" y sus ${tarea.subtareas.length} subtarea(s)?`
    : `¿Borrar "${tarea.titulo}"?`;
  if (!confirm(aviso)) return;
  await api.tareas.borrar(tarea.id);
  await cargar();
}

async function cambiarEstado(tarea, nuevoEstado) {
  await api.tareas.actualizar(tarea.id, { estado: nuevoEstado });
  await cargar();
}
</script>

<template>
  <section v-if="proyecto">
    <button class="volver" @click="router.back()">← Volver</button>
    <div class="barra">
      <h2>{{ proyecto.nombre }}</h2>
      <button class="primario" @click="abrirNuevaTarea">+ Nueva tarea</button>
    </div>

    <div class="sistemas-vinculados">
      <span v-for="s in proyecto.sistemas" :key="s.id" class="chip-sistema">
        {{ s.nombre }}
        <button title="Desvincular" @click="desvincularSistema(s.id)">✕</button>
      </span>

      <span v-if="sistemasDisponibles.length" class="vincular">
        <select v-model="sistemaAVincular">
          <option value="">Vincular sistema...</option>
          <option v-for="s in sistemasDisponibles" :key="s.id" :value="s.id">{{ s.nombre }}</option>
        </select>
        <button :disabled="!sistemaAVincular" @click="vincularSistema">Vincular</button>
      </span>
    </div>

    <!-- Un solo sistema: lista simple, sin cabeceras de grupo. -->
    <template v-if="!modoAgrupado">
      <p v-if="tareasSimples.length === 0" class="vacio">Sin tareas.</p>
      <TarjetaTarea
        v-for="t in tareasSimples"
        :key="t.id"
        :tarea="t"
        @editar="abrirEditarTarea"
        @borrar="borrarTarea"
        @nueva-subtarea="abrirNuevaSubtarea"
        @cambiar-estado="cambiarEstado"
      />
    </template>

    <!-- Varios sistemas: agrupado, una cabecera por sistema. -->
    <template v-else>
      <div v-for="grupo in proyecto.tareasPorSistema" :key="grupo.sistema.id" class="grupo">
        <h3>{{ grupo.sistema.nombre }}</h3>
        <p v-if="grupo.tareas.length === 0" class="vacio">Sin tareas.</p>
        <TarjetaTarea
          v-for="t in grupo.tareas"
          :key="t.id"
          :tarea="t"
          @editar="abrirEditarTarea"
          @borrar="borrarTarea"
          @nueva-subtarea="abrirNuevaSubtarea"
          @cambiar-estado="cambiarEstado"
        />
      </div>
    </template>

    <ModalDialogo v-if="mostrarModalTarea" :titulo="tituloModal()" @cerrar="mostrarModalTarea = false">
      <form @submit.prevent="guardarTarea">
        <p>
          <label>Título<br /><input v-model="formTarea.titulo" required autofocus /></label>
        </p>
        <p v-if="pedirSistemaEnFormulario">
          <label>
            Sistema<br />
            <select v-model="formTarea.sistema_id" required>
              <option value="" disabled>Elige un sistema...</option>
              <option v-for="s in proyecto.sistemas" :key="s.id" :value="s.id">{{ s.nombre }}</option>
            </select>
          </label>
        </p>
        <p>
          <label>Responsable<br /><input v-model="formTarea.responsable" /></label>
        </p>
        <p>
          <label>
            Estado<br />
            <select v-model="formTarea.estado">
              <option v-for="e in ESTADOS" :key="e.valor" :value="e.valor">{{ e.etiqueta }}</option>
            </select>
          </label>
        </p>
        <p class="fila-fechas">
          <label>Inicio<br /><input type="date" v-model="formTarea.inicio" /></label>
          <label>Fin<br /><input type="date" v-model="formTarea.fin" /></label>
        </p>
        <p>
          <label>Prioridad<br /><input type="number" v-model="formTarea.prioridad" /></label>
        </p>
        <div class="acciones-formulario">
          <button type="button" @click="mostrarModalTarea = false">Cancelar</button>
          <button type="submit" class="primario">Guardar</button>
        </div>
      </form>
    </ModalDialogo>
  </section>

  <p v-else-if="error" class="error">{{ error }}</p>
  <p v-else>Cargando...</p>
</template>

<style scoped>
.volver {
  margin-bottom: 0.5rem;
}
.barra {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.sistemas-vinculados {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  margin: 0.5rem 0 1.5rem;
}
.chip-sistema {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  background: var(--bg-suave);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.2rem 0.4rem 0.2rem 0.7rem;
  font-size: 0.85rem;
}
.chip-sistema button {
  border: none;
  background: transparent;
  padding: 0 0.2rem;
}
.vincular {
  display: inline-flex;
  gap: 0.35rem;
}
.grupo {
  margin-bottom: 1.5rem;
}
.grupo h3 {
  border-bottom: 1px solid var(--border);
  padding-bottom: 0.25rem;
  margin-bottom: 0.5rem;
}
.vacio {
  opacity: 0.7;
  font-size: 0.9rem;
  margin-bottom: 0.5rem;
}
.fila-fechas {
  display: flex;
  gap: 1rem;
}
.acciones-formulario {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
.error {
  color: var(--rojo);
}
</style>
