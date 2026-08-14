<script setup>
// RouterView es el "ContentPlaceHolder" de esta app: renderiza la vista que
// corresponda a la ruta actual (lista de proyectos o detalle de un proyecto).
</script>

<template>
  <header>
    <h1><router-link to="/">Tablero de Seguimiento</router-link></h1>
  </header>
  <router-view />
</template>

<style scoped>
header h1 {
  font-size: 1.5rem;
}
header a {
  color: var(--text-h);
}
header a:hover {
  text-decoration: none;
}
</style>
