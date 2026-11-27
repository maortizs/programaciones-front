<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

const username = ref('');
const password = ref('');
const mostrarPassword = ref(false);
const cargando = ref(false);
const errorMensaje = ref<string | null>(null);

async function manejarLogin(): Promise<void> {
  errorMensaje.value = null;

  if (!username.value.trim() || !password.value) {
    errorMensaje.value = 'Introduce tu usuario y contraseña.';
    return;
  }

  cargando.value = true;
  try {
    await authStore.iniciarSesion({
      username: username.value.trim(),
      password: password.value,
    });

    const destino = typeof route.query.redirect === 'string' ? route.query.redirect : '/programaciones';
    await router.push(destino);
  } catch (err) {
    errorMensaje.value = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
  } finally {
    cargando.value = false;
  }
}
</script>

<template>
  <div class="login-page d-flex align-items-center justify-content-center min-vh-100 p-3">
    <div class="card shadow-sm border-0 login-card">
      <div class="card-body p-4 p-sm-5">
        <div class="text-center mb-4">
          <i class="bi bi-book-half text-primary fs-1 d-block mb-2"></i>
          <h1 class="h4 fw-bold text-dark mb-1">Programaciones FP</h1>
          <p class="text-muted small mb-0">IES Clara del Rey · Gestión Didáctica</p>
        </div>

        <form @submit.prevent="manejarLogin">
          <div v-if="errorMensaje" class="alert alert-danger py-2 small" role="alert">
            <i class="bi bi-exclamation-triangle-fill me-2"></i>
            {{ errorMensaje }}
          </div>

          <div class="mb-3">
            <label for="username" class="form-label fw-semibold small">Usuario</label>
            <input
              id="username"
              v-model="username"
              type="text"
              class="form-control"
              autocomplete="username"
              placeholder="Nombre de usuario"
              :disabled="cargando"
            />
          </div>

          <div class="mb-4">
            <label for="password" class="form-label fw-semibold small">Contraseña</label>
            <div class="input-group">
              <input
                id="password"
                v-model="password"
                :type="mostrarPassword ? 'text' : 'password'"
                class="form-control"
                autocomplete="current-password"
                placeholder="Contraseña"
                :disabled="cargando"
              />
              <button
                type="button"
                class="btn btn-outline-secondary"
                :disabled="cargando"
                :title="mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                @click="mostrarPassword = !mostrarPassword"
              >
                <i :class="mostrarPassword ? 'bi bi-eye-slash' : 'bi bi-eye'"></i>
              </button>
            </div>
          </div>

          <button type="submit" class="btn btn-primary w-100" :disabled="cargando">
            <span
              v-if="cargando"
              class="spinner-border spinner-border-sm me-2"
              role="status"
              aria-hidden="true"
            ></span>
            <i v-else class="bi bi-box-arrow-in-right me-2"></i>
            Iniciar sesión
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  background: linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%);
}

.login-card {
  width: 100%;
  max-width: 410px;
  border-radius: 0.75rem;
}
</style>
