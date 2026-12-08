<script setup lang="ts">
import { computed, ref } from 'vue';
import { extraerMensajeErrorApi, programacionesApi } from '../../api/programaciones';
import type {
  ModoBloqueMoodle,
  ProgramacionDetalle,
  ProgramacionResumen,
} from '../../types/programaciones';

const props = defineProps<{
  programacion: ProgramacionResumen | ProgramacionDetalle;
  borrador: boolean;
}>();

const emit = defineEmits<{
  cerrar: [];
}>();

const excluirVacias = ref<boolean>(false);
const modoBloque = ref<ModoBloqueMoodle>('UNIFICADO');
const descargando = ref<boolean>(false);
const error = ref<string | null>(null);

const numModulos = computed(() => props.programacion.modulos?.length ?? 0);

async function descargarCalificador(): Promise<void> {
  error.value = null;
  descargando.value = true;

  const esZip = numModulos.value > 1 && modoBloque.value === 'SEPARADO';
  const nombreRespaldo = esZip
    ? `calificadores-moodle-${props.programacion.id}.zip`
    : `calificador-moodle-${props.programacion.id}.mbz`;

  try {
    await programacionesApi.descargarCalificadorMoodle(props.programacion.id, {
      excluirVacias: excluirVacias.value,
      modoBloque: modoBloque.value,
      borrador: props.borrador,
      nombreRespaldo,
    });
    emit('cerrar');
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo generar el calificador de Moodle.');
  } finally {
    descargando.value = false;
  }
}
</script>

<template>
  <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true">
    <div class="modal-dialog modal-lg modal-dialog-scrollable">
      <div class="modal-content border-0 shadow">
        <div class="modal-header bg-primary text-white">
          <h5 class="modal-title fs-6 fw-semibold">
            <i class="bi bi-mortarboard me-2"></i>
            Exportar Calificador para Moodle
            <span v-if="borrador" class="badge bg-warning text-dark ms-2">Borrador</span>
          </h5>
          <button
            type="button"
            class="btn-close btn-close-white"
            aria-label="Cerrar"
            :disabled="descargando"
            @click="emit('cerrar')"
          ></button>
        </div>

        <form @submit.prevent="descargarCalificador">
          <div class="modal-body">
            <div class="mb-3 small">
              <div><strong>Programación:</strong> {{ programacion.titulo }}</div>
              <div class="text-muted mt-1">
                {{ programacion.cursoAcademico }} · {{ programacion.curso }}º curso ·
                <span class="badge bg-secondary">{{ programacion.estado }}</span>
              </div>
            </div>

            <div
              v-if="error"
              class="alert alert-danger py-2 small"
              style="white-space: pre-line;"
              role="alert"
            >
              <i class="bi bi-exclamation-triangle me-1"></i>
              {{ error }}
            </div>

            <!-- Opción 1: Cálculo provisional de cada RA -->
            <div class="mb-3">
              <label class="form-label small fw-semibold">
                Cálculo provisional de cada Resultado de Aprendizaje (RA)
              </label>

              <div class="d-flex flex-column gap-2">
                <label
                  class="card border p-2 px-3 mb-0"
                  :class="!excluirVacias ? 'border-primary bg-light' : ''"
                  style="cursor: pointer;"
                >
                  <div class="form-check mb-0">
                    <input
                      v-model="excluirVacias"
                      class="form-check-input"
                      type="radio"
                      name="excluirVacias"
                      :value="false"
                    />
                    <span class="form-check-label small">
                      <strong class="d-block">Nota acumulada real sobre el total del RA</strong>
                      <span class="text-muted">
                        Computa los instrumentos sin calificar como 0 para mostrar la puntuación consolidada hasta el momento.
                      </span>
                    </span>
                  </div>
                </label>

                <label
                  class="card border p-2 px-3 mb-0"
                  :class="excluirVacias ? 'border-primary bg-light' : ''"
                  style="cursor: pointer;"
                >
                  <div class="form-check mb-0">
                    <input
                      v-model="excluirVacias"
                      class="form-check-input"
                      type="radio"
                      name="excluirVacias"
                      :value="true"
                    />
                    <span class="form-check-label small">
                      <strong class="d-block">Media solo sobre instrumentos ya calificados</strong>
                      <span class="text-muted">
                        Ignora las celdas vacías y reescala los pesos entre las pruebas ya evaluadas.
                      </span>
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <!-- Opción 2: Distribución de módulos (solo si hay más de un módulo en bloque) -->
            <div v-if="numModulos > 1" class="mb-3">
              <label class="form-label small fw-semibold">
                Distribución de módulos en el aula virtual ({{ numModulos }} módulos)
              </label>

              <div class="d-flex flex-column gap-2">
                <label
                  class="card border p-2 px-3 mb-0"
                  :class="modoBloque === 'UNIFICADO' ? 'border-primary bg-light' : ''"
                  style="cursor: pointer;"
                >
                  <div class="form-check mb-0">
                    <input
                      v-model="modoBloque"
                      class="form-check-input"
                      type="radio"
                      name="modoBloque"
                      value="UNIFICADO"
                    />
                    <span class="form-check-label small">
                      <strong class="d-block">Aula virtual compartida (un único archivo .mbz)</strong>
                      <span class="text-muted">
                        Agrupa cada módulo en su propia categoría principal con cálculo de nota final independiente.
                      </span>
                    </span>
                  </div>
                </label>

                <label
                  class="card border p-2 px-3 mb-0"
                  :class="modoBloque === 'SEPARADO' ? 'border-primary bg-light' : ''"
                  style="cursor: pointer;"
                >
                  <div class="form-check mb-0">
                    <input
                      v-model="modoBloque"
                      class="form-check-input"
                      type="radio"
                      name="modoBloque"
                      value="SEPARADO"
                    />
                    <span class="form-check-label small">
                      <strong class="d-block">Aulas virtuales independientes (archivo .zip)</strong>
                      <span class="text-muted">
                        Descarga un archivo .mbz autónomo por cada módulo del bloque para restaurarlo en aulas distintas.
                      </span>
                    </span>
                  </div>
                </label>
              </div>
            </div>

            <!-- Aviso operativo sobre restauración en Moodle -->
            <div class="alert alert-warning py-2 px-3 small mb-0">
              <i class="bi bi-info-circle-fill me-1"></i>
              <strong>Importación en Moodle:</strong> Para que Moodle cargue las categorías y fórmulas,
              restaura el archivo <code>.mbz</code> sobre un aula vacía mediante
              <em>«Borrar el contenido del curso actual y después restaurar»</em> antes de fusionar
              (<em>Merge</em>) la copia de seguridad con tus temas y tareas.
            </div>
          </div>

          <div class="modal-footer bg-light">
            <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="descargando"
              @click="emit('cerrar')"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              :disabled="descargando"
            >
              <span v-if="descargando" class="spinner-border spinner-border-sm me-1"></span>
              <i v-else class="bi bi-download me-1"></i>
              Descargar calificador
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
  <div class="modal-backdrop fade show"></div>
</template>