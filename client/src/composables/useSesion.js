import { ref } from 'vue';

// Estado de sesión global simple: un ref a nivel de módulo. Como los módulos
// ES son singletons, cualquier componente que importe useSesion() comparte
// esta MISMA referencia reactiva — es el equivalente casero a un store, sin
// agregar Pinia/Vuex para algo tan chico.
const CLAVE_STORAGE = 'sesionUsuario';

function leerSesionGuardada() {
  const guardado = localStorage.getItem(CLAVE_STORAGE);
  if (!guardado) return null;
  try {
    return JSON.parse(guardado);
  } catch {
    return null;
  }
}

// "Recordar sesión... al reabrir" pide que sobreviva a cerrar el navegador,
// por eso localStorage (no sessionStorage, que se borra al cerrar la pestaña).
const usuario = ref(leerSesionGuardada());

export function useSesion() {
  // modo = tipo de proyecto con el que se trabaja: 'PRODUCTO' | 'CLIENTE'.
  // Viaja dentro de la sesión para recordarse al reabrir, como el usuario.
  // La regla de quién puede usar qué modo vive en usePermisos (esModoCliente).
  function iniciarSesion(responsable, modo) {
    usuario.value = {
      id: responsable.id,
      nombre: responsable.nombre,
      correo: responsable.correo,
      rol: responsable.rol,
      modo,
    };
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify(usuario.value));
  }

  function cambiarModo(modo) {
    if (!usuario.value) return;
    usuario.value = { ...usuario.value, modo };
    localStorage.setItem(CLAVE_STORAGE, JSON.stringify(usuario.value));
  }

  function cerrarSesion() {
    usuario.value = null;
    localStorage.removeItem(CLAVE_STORAGE);
  }

  return { usuario, iniciarSesion, cerrarSesion, cambiarModo };
}
