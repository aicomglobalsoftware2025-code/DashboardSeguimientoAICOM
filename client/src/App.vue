<script setup>
// RouterView es el "ContentPlaceHolder" de esta app: renderiza la vista que
// corresponda a la ruta actual.
// Nota: estos son enlaces mínimos solo para poder navegar durante el Paso 1.
// El menú lateral definitivo (Seguimiento / Administración) es el Paso 3.
</script>

<template>
  <header>
    <h1><router-link to="/">Tablero de Seguimiento</router-link></h1>
    <nav>
      <router-link to="/admin/estados">Estados</router-link>
      <router-link to="/admin/responsables">Responsables</router-link>
    </nav>
  </header>
  <main>
    <router-view />
  </main>
</template>

<style scoped>
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  background: var(--bg);
  border-bottom: 1px solid var(--border);
}
header h1 {
  font-size: 1.3rem;
  margin: 0;
}
header a {
  color: var(--text-h);
}
header a:hover {
  text-decoration: none;
}
nav {
  display: flex;
  gap: 1rem;
  font-size: 0.9rem;
}
nav a {
  color: var(--text);
}
nav a.router-link-active {
  color: var(--accent);
  font-weight: 600;
}
main {
  /* Sin max-width: el grid de Seguimiento necesita usar todo el ancho
     disponible (CLAUDE.md pide "buen uso del espacio horizontal"). */
  padding: 1.5rem 1rem 3rem;
}
</style>
