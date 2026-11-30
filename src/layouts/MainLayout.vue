<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import logoCentro from '../assets/logo-claradelrey.svg';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const menuAbierto = ref(false);

watch(
  () => route.fullPath,
  () => {
    menuAbierto.value = false;
  },
);

async function salir(): Promise<void> {
  menuAbierto.value = false;
  authStore.cerrarSesion();
  await router.push('/login');
}
</script>

<template>
  <div class="d-flex min-vh-100">
    <aside
      id="sidebarMenu"
      class="sidebar offcanvas-lg offcanvas-start d-flex flex-column flex-shrink-0 text-white"
      :class="{ show: menuAbierto }"
      :aria-modal="menuAbierto ? 'true' : undefined"
      :role="menuAbierto ? 'dialog' : undefined"
      tabindex="-1"
    >
      <div class="sidebar-brand bg-white d-flex align-items-center justify-content-between justify-content-lg-center px-3">
        <img
          :src="logoCentro"
          alt="IES Clara del Rey FP"
          class="sidebar-logo"
        />
        <button
          type="button"
          class="btn-close d-lg-none"
          aria-label="Cerrar menú"
          @click="menuAbierto = false"
        ></button>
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

    <div
      v-if="menuAbierto"
      class="offcanvas-backdrop fade show d-lg-none"
      @click="menuAbierto = false"
    ></div>

    <div class="flex-grow-1 d-flex flex-column min-w-0">
      <header class="topbar bg-white border-bottom px-3 px-md-4 d-flex align-items-center justify-content-between gap-2">
        <div class="d-flex align-items-center gap-2 min-w-0">
          <button
            type="button"
            class="btn btn-outline-primary btn-sm d-lg-none flex-shrink-0"
            aria-controls="sidebarMenu"
            :aria-expanded="menuAbierto"
            aria-label="Abrir menú"
            @click="menuAbierto = true"
          >
            <i class="bi bi-list fs-5 lh-1"></i>
          </button>

          <div class="fw-semibold small text-truncate">
            <template v-if="authStore.usuario?.nombreDepartamento">
              <i class="bi bi-building text-primary me-1"></i>
              {{ authStore.usuario.nombreDepartamento }}
            </template>
            <template v-else>
              <i class="bi bi-shield-lock text-primary me-1"></i>
              Administración Global
            </template>
          </div>
        </div>

        <div class="d-flex align-items-center gap-2 flex-shrink-0">
          <span class="small fw-medium d-none d-sm-inline">{{ authStore.nombreCompleto }}</span>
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
            <i class="bi bi-box-arrow-right me-sm-1"></i>
            <span class="d-none d-sm-inline">Salir</span>
          </button>
        </div>
      </header>

      <main class="flex-grow-1 p-3 p-md-4">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.sidebar {
  --bs-offcanvas-width: 250px;
  --bs-offcanvas-bg: var(--cdr-verde-principal);
  --bs-offcanvas-color: #ffffff;
  width: 250px;
  background-color: var(--cdr-verde-principal) !important;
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