<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { extraerMensajeErrorApi, programacionesApi } from '../../api/programaciones';
import { useAuthStore } from '../../stores/auth';
import type {
  EstadoProgramacion,
  ProgramacionDetalle,
  ProgramacionResumen,
} from '../../types/programaciones';
import { obtenerTransicionesPermitidas } from '../../utils/programacionPermisos';

const props = defineProps<{
  programacion: ProgramacionResumen | ProgramacionDetalle;
}>();

const emit = defineEmits<{
  cerrar: [];
  actualizada: [programacion: ProgramacionDetalle];
}>();

const authStore = useAuthStore();

const guardando = ref(false);
const error = ref<string | null>(null);

function hoyIso(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

const transicionesDisponibles = computed(() =>
  obtenerTransicionesPermitidas(props.programacion.estado, authStore.esAdmin),
);

const form = reactive({
  estado: (transicionesDisponibles.value[0]?.valor ?? '') as EstadoProgramacion | '',
  fechaAprobacion: props.programacion.fechaAprobacion ?? '',
  fechaRevision: props.programacion.fechaRevision ?? '',
});

const opcionSeleccionada = computed(() =>
  transicionesDisponibles.value.find((op) => op.valor === form.estado),
);

const mostrarCampoFechaRevision = computed(
  () =>
    form.estado === 'REVISION' ||
    (form.estado === 'APROBADA' &&
      (props.programacion.estado === 'REVISION' || Boolean(props.programacion.fechaRevision))),
);

watch(
  () => form.estado,
  (nuevoEstado) => {
    if (nuevoEstado === 'APROBADA') {
      form.fechaAprobacion = hoyIso();
    } else if (nuevoEstado === 'REVISION') {
      form.fechaRevision = hoyIso();
    }
  },
  { immediate: true },
);

async function guardarEstado(): Promise<void> {
  if (!form.estado) return;

  error.value = null;
  guardando.value = true;

  let fechaAprobacionPayload: string | null = props.programacion.fechaAprobacion ?? null;
  let fechaRevisionPayload: string | null = props.programacion.fechaRevision ?? null;

  if (form.estado === 'APROBADA') {
    fechaAprobacionPayload = form.fechaAprobacion || hoyIso();
    fechaRevisionPayload = form.fechaRevision || null;
  } else if (form.estado === 'REVISION') {
    fechaRevisionPayload = form.fechaRevision || hoyIso();
  } else if (form.estado === 'BORRADOR') {
    fechaAprobacionPayload = null;
    fechaRevisionPayload = null;
  }

  try {
    const actualizada = await programacionesApi.cambiarEstado(props.programacion.id, {
      estado: form.estado,
      fechaAprobacion: fechaAprobacionPayload,
      fechaRevision: fechaRevisionPayload,
    });
    emit('actualizada', actualizada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo cambiar el estado de la programación.');
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true">
    <div class="modal-dialog modal-dialog-scrollable">
      <div class="modal-content border-0 shadow">
        <div class="modal-header bg-primary text-white">
          <h5 class="modal-title fs-6 fw-semibold">
            <i class="bi bi-arrow-repeat me-2"></i>
            Cambiar Estado
          </h5>
          <button
            type="button"
            class="btn-close btn-close-white"
            aria-label="Cerrar"
            :disabled="guardando"
            @click="emit('cerrar')"
          ></button>
        </div>

        <form @submit.prevent="guardarEstado">
          <div class="modal-body">
            <div class="mb-3 small">
              <div><strong>Programación:</strong> {{ programacion.titulo }}</div>
              <div class="text-muted mt-1">
                Estado actual: <span class="badge bg-secondary">{{ programacion.estado }}</span>
              </div>
            </div>

            <div v-if="error" class="alert alert-danger py-2 small" role="alert">
              <i class="bi bi-exclamation-triangle me-1"></i>
              {{ error }}
            </div>

            <div v-if="transicionesDisponibles.length === 0" class="alert alert-warning py-2 small">
              No hay cambios de estado disponibles para esta programación con tu perfil actual.
            </div>

            <div v-else class="row g-3">
              <div class="col-12">
                <label class="form-label small fw-semibold">Nuevo estado *</label>
                <select v-model="form.estado" class="form-select" required>
                  <option
                    v-for="opcion in transicionesDisponibles"
                    :key="opcion.valor"
                    :value="opcion.valor"
                  >
                    {{ opcion.etiqueta }}
                  </option>
                </select>
                <div v-if="opcionSeleccionada" class="form-text small">
                  {{ opcionSeleccionada.descripcion }}
                </div>
              </div>

              <div v-if="form.estado === 'APROBADA'" class="col-12">
                <label class="form-label small fw-semibold">Fecha de aprobación *</label>
                <input
                  v-model="form.fechaAprobacion"
                  type="date"
                  class="form-control"
                  required
                />
                <div class="form-text small">
                  Se propone la fecha actual por defecto; puedes modificarla según el acta de aprobación.
                </div>
              </div>

              <div v-if="mostrarCampoFechaRevision" class="col-12">
                <label class="form-label small fw-semibold">
                  Fecha de revisión {{ form.estado === 'REVISION' ? '*' : '' }}
                </label>
                <input
                  v-model="form.fechaRevision"
                  type="date"
                  class="form-control"
                  :required="form.estado === 'REVISION'"
                />
                <div class="form-text small">
                  Fecha de revisión que figurará en la cabecera del documento.
                </div>
              </div>

              <div v-if="form.estado === 'BORRADOR'" class="col-12">
                <div class="alert alert-warning py-2 small mb-0">
                  <i class="bi bi-info-circle me-1"></i>
                  Al volver a <strong>BORRADOR</strong> se limpiarán las fechas de aprobación y revisión y se habilitará el borrado.
                </div>
              </div>
            </div>
          </div>

          <div class="modal-footer bg-light">
            <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="guardando"
              @click="emit('cerrar')"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              :disabled="guardando || transicionesDisponibles.length === 0"
            >
              <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
              Guardar estado
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
  <div class="modal-backdrop fade show"></div>
</template>