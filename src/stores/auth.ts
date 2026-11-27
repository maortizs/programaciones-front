import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { authApi } from '../api/auth';
import { TOKEN_STORAGE_KEY } from '../api/http';
import type { LoginRequest, UsuarioActual } from '../types/auth';

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_STORAGE_KEY));
  const usuario = ref<UsuarioActual | null>(null);
  const inicializado = ref(false);

  const estaAutenticado = computed(() => Boolean(token.value && usuario.value));
  const esAdmin = computed(() => usuario.value?.rol === 'ADMIN');
  const nombreCompleto = computed(
    () => usuario.value?.nombreCompleto || usuario.value?.username || ''
  );

  async function cargarPerfil(): Promise<void> {
    try {
      usuario.value = await authApi.obtenerPerfilActual();
    } catch {
      cerrarSesion();
    }
  }

  async function inicializarSesion(): Promise<void> {
    if (inicializado.value) return;

    if (token.value) {
      await cargarPerfil();
    }
    inicializado.value = true;
  }

  async function iniciarSesion(credenciales: LoginRequest): Promise<void> {
    const respuesta = await authApi.login(credenciales);
    token.value = respuesta.token;
    localStorage.setItem(TOKEN_STORAGE_KEY, respuesta.token);
    usuario.value = respuesta;
    inicializado.value = true;
  }

  function cerrarSesion(): void {
    token.value = null;
    usuario.value = null;
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  return {
    token,
    usuario,
    inicializado,
    estaAutenticado,
    esAdmin,
    nombreCompleto,
    inicializarSesion,
    iniciarSesion,
    cerrarSesion,
  };
});
