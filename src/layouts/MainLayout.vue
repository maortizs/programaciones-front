<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';

const router = useRouter();
const authStore = useAuthStore();

async function salir(): Promise<void> {
  authStore.cerrarSesion();
  await router.push('/login');
}
</script>

<template>
  <div class="d-flex min-vh-100">
    <aside class="sidebar d-flex flex-column flex-shrink-0 text-white">
      <div class="sidebar-brand d-flex align-items-center gap-2 px-3 fw-bold">
        <i class="bi bi-book-half text-info fs-5"></i>
        <span>Programaciones FP</span>
      </div>

      <nav class="nav flex-column p-2 gap-1">
        <RouterLink to="/programaciones" class="nav-link sidebar-link" active-class="active">
          <i class="bi bi-file-earmark-text me-2"></i>
          Programaciones
        </RouterLink>

        <RouterLink
          v-if="authStore.esAdmin"
          to="/usuarios"
          class="nav-link sidebar-link"
          active-class="active"
        >
          <i class="bi bi-people me-2"></i>
          Usuarios
        </RouterLink>
      </nav>
    </aside>

    <div class="flex-grow-1 d-flex flex-column min-w-0">
      <header class="topbar bg-white border-bottom px-4 d-flex align-items-center justify-content-between gap-3">
        <div class="text-secondary fw-semibold small">
          <template v-if="authStore.usuario?.nombreDepartamento">
            <i class="bi bi-building me-1"></i>
            {{ authStore.usuario.nombreDepartamento }}
          </template>
          <template v-else>
            <i class="bi bi-shield-lock me-1"></i>
            Administración Global
          </template>
        </div>

        <div class="d-flex align-items-center gap-2">
          <span class="small fw-medium text-dark">{{ authStore.nombreCompleto }}</span>
          <span
            :class="[
              'badge',
              authStore.esAdmin ? 'text-bg-warning' : 'text-bg-primary',
            ]"
          >
            {{ authStore.usuario?.rol }}
          </span>
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm ms-1"
            @click="salir"
          >
            <i class="bi bi-box-arrow-right me-1"></i>
            Salir
          </button>
        </div>
      </header>

      <main class="flex-grow-1 p-4">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.sidebar {
  width: 240px;
  background-color: #0f172a;
}

.sidebar-brand {
  height: 60px;
  border-bottom: 1px solid #1e293b;
  font-size: 1.05rem;
}

.sidebar-link {
  color: #cbd5e1;
  border-radius: 0.5rem;
  padding: 0.65rem 0.9rem;
  font-size: 0.925rem;
  font-weight: 500;
}

.sidebar-link:hover {
  background-color: #1e293b;
  color: #ffffff;
}

.sidebar-link.active {
  background-color: #0d6efd;
  color: #ffffff;
}

.topbar {
  height: 60px;
}
</style>
