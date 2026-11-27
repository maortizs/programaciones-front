<script setup lang="ts">
import { useAuthStore } from '../stores/auth';

const authStore = useAuthStore();
</script>

<template>
  <div class="card shadow-sm border-0">
    <div class="card-body p-4">
      <h2 class="h5 fw-bold mb-2">Programaciones Didácticas</h2>
      <p class="text-muted mb-0">
        Sesión iniciada como <strong>{{ authStore.nombreCompleto }}</strong>
        <span v-if="authStore.usuario?.nombreDepartamento">
          ({{ authStore.usuario.nombreDepartamento }})
        </span>.
      </p>
    </div>
  </div>
</template>
