<script setup lang="ts">
import { useNotificacionStore } from './stores/notificacion';

const notificacionStore = useNotificacionStore();
</script>

<template>
  <div
    class="toast-container position-fixed top-0 end-0 p-3"
    style="z-index: 1090"
    aria-live="polite"
    aria-atomic="true"
  >
    <div
      v-for="item in notificacionStore.lista"
      :key="item.id"
      class="toast show border-0 shadow"
      role="alert"
    >
      <div :class="['toast-header text-white', `bg-${item.tipo}`]">
        <strong class="me-auto">{{ item.titulo }}</strong>
        <button
          type="button"
          class="btn-close btn-close-white"
          aria-label="Cerrar"
          @click="notificacionStore.cerrar(item.id)"
        ></button>
      </div>
      <div class="toast-body bg-white text-dark">
        {{ item.mensaje }}
      </div>
    </div>
  </div>

  <RouterView />
</template>
