import { ref } from 'vue';
import { defineStore } from 'pinia';

export type TipoNotificacion = 'success' | 'danger' | 'warning' | 'info';

export interface NotificacionItem {
  id: number;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje: string;
}

export const useNotificacionStore = defineStore('notificacion', () => {
  const lista = ref<NotificacionItem[]>([]);
  let secuencia = 1;

  function mostrar(tipo: TipoNotificacion, titulo: string, mensaje: string, duracionMs = 4500): void {
    const id = secuencia++;
    lista.value.push({ id, tipo, titulo, mensaje });

    if (duracionMs > 0) {
      window.setTimeout(() => cerrar(id), duracionMs);
    }
  }

  function exito(mensaje: string, titulo = 'Operación completada'): void {
    mostrar('success', titulo, mensaje);
  }

  function error(mensaje: string, titulo = 'Error'): void {
    mostrar('danger', titulo, mensaje, 6500);
  }

  function aviso(mensaje: string, titulo = 'Aviso'): void {
    mostrar('warning', titulo, mensaje, 5500);
  }

  function cerrar(id: number): void {
    lista.value = lista.value.filter((item) => item.id !== id);
  }

  return {
    lista,
    mostrar,
    exito,
    error,
    aviso,
    cerrar,
  };
});
