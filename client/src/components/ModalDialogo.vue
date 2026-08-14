<script setup>
defineProps({ titulo: String });
const emit = defineEmits(['cerrar']);
</script>

<template>
  <div class="fondo" @click.self="emit('cerrar')">
    <div class="caja" role="dialog" aria-modal="true">
      <header>
        <h2>{{ titulo }}</h2>
        <button @click="emit('cerrar')" aria-label="Cerrar">✕</button>
      </header>
      <div class="cuerpo">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.fondo {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}
.caja {
  background: var(--bg);
  border-radius: 8px;
  min-width: 320px;
  max-width: 90vw;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: var(--shadow);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--border);
}
header h2 {
  margin: 0;
  font-size: 1.1rem;
}
.cuerpo {
  padding: 1rem;
}
</style>
