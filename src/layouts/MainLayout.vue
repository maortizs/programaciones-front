<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import logoCentro from '../assets/logo-claradelrey.svg';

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
      <div class="sidebar-brand bg-white d-flex align-items-center justify-content-center px-3">
        <img
          :src="logoCentro"
          alt="IES Clara del Rey FP"
          class="sidebar-logo"
        />
      </div>

      <div class="px-3 pt-3 pb-1">
        <span class="sidebar-section-title text-uppercase">Gestión Didáctica</span>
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
        <div class="fw-semibold small">
          <template v-if="authStore.usuario?.nombreDepartamento">
            <i class="bi bi-building text-primary me-1"></i>
            {{ authStore.usuario.nombreDepartamento }}
          </template>
          <template v-else>
            <i class="bi bi-shield-lock text-primary me-1"></i>
            Administración Global
          </template>
        </div>

        <div class="d-flex align-items-center gap-2">
          <span class="small fw-medium">{{ authStore.nombreCompleto }}</span>
          <span
            :class="[
              'badge',
              authStore.esAdmin ? 'badge-cdr-accent' : 'badge-cdr-primary',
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
  width: 250px;
  background-color: var(--cdr-verde-principal);
}

.sidebar-brand {
  height: 60px;
  border-bottom: 1px solid #dcdbd0;
  border-right: 1px solid #dcdbd0;
}

.sidebar-logo {
  max-width: 100%;
  height: 36px;
  object-fit: contain;
}

.sidebar-section-title {
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.65);
}

.sidebar-link {
  color: rgba(255, 255, 255, 0.88);
  border-radius: 0.5rem;
  padding: 0.65rem 0.9rem;
  font-size: 0.925rem;
  font-weight: 500;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.sidebar-link:hover {
  background-color: var(--cdr-verde-secundario);
  color: #ffffff;
}

.sidebar-link.active {
  background-color: var(--cdr-amarillo);
  color: var(--cdr-texto);
  font-weight: 600;
}

.topbar {
  height: 60px;
}
</style>