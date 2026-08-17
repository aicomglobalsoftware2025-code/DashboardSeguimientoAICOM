<script setup>
// Chip del ESTADO DE PROYECTO (Activo/Inactivo/Finalizado) — catálogo y nivel
// distinto al estado de TAREA (ese vive en el catálogo `estado` global y usa
// verde/naranja/gris/morado/teal). Colores propios a propósito, para que no
// se confundan a simple vista. Solo lectura: el cambio se hace en "Editar
// proyecto", no aquí.
defineProps({
  estado: { type: String, required: true },
});

const ESTILOS = {
  Activo: { fondo: '#2563EB', texto: '#FFFFFF' },
  Inactivo: { fondo: '#D97706', texto: '#FFFFFF' },
  Finalizado: { fondo: '#E5E7EB', texto: '#6B7280' },
};

function estiloDe(estado) {
  const e = ESTILOS[estado] ?? ESTILOS.Activo;
  return { backgroundColor: e.fondo, color: e.texto };
}
</script>

<template>
  <span class="chip-estado-proyecto" :style="estiloDe(estado)">{{ estado }}</span>
</template>

<style scoped>
.chip-estado-proyecto {
  display: inline-block;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
</style>
