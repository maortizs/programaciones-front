<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { catalogosApi } from '../../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../../api/programaciones';
import { useAuthStore } from '../../stores/auth';
import type { CentroCatalogo, OpcionCatalogo } from '../../types/catalogos';
import type { ProgramacionDetalle, ProgramacionResumen } from '../../types/programaciones';

const props = defineProps<{
  origen: ProgramacionResumen;
}>();

const emit = defineEmits<{
  cerrar: [];
  clonada: [programacion: ProgramacionDetalle];
}>();

const authStore = useAuthStore();

const cargando = ref(true);
const clonando = ref(false);
const error = ref<string | null>(null);

const centros = ref<CentroCatalogo[]>([]);
const departamentos = ref<OpcionCatalogo[]>([]);
const modalidades = ref<OpcionCatalogo[]>([]);

function sugerirSiguienteCurso(cursoActual: string): string {
  const match = cursoActual.match(/^(\d{4})-(\d{4})$/);
  if (match) {
    const inicio = Number(match[1]) + 1;
    const fin = Number(match[2]) + 1;
    return `${inicio}/${fin}`;
  }
  return cursoActual;
}

const form = reactive({
  nuevoCursoAcademico: sugerirSiguienteCurso(props.origen.cursoAcademico),
  nuevoTitulo: props.origen.titulo,
  idCentroDestino: props.origen.idCentro,
  idDepartamentoDestino: props.origen.idDepartamento,
  idModalidadDestino: props.origen.idModalidad,
});

async function cargarCatalogos(): Promise<void> {
  cargando.value = true;
  error.value = null;

  try {
    const [listaCentros, listaDepts, listaModalidades] = await Promise.all([
      catalogosApi.listarCentros(),
      catalogosApi.listarDepartamentos(props.origen.idCentro),
      catalogosApi.listarModalidades(),
    ]);
    centros.value = listaCentros;
    departamentos.value = listaDepts;
    modalidades.value = listaModalidades;
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron cargar los catálogos de destino.');
  } finally {
    cargando.value = false;
  }
}

watch(
  () => form.idCentroDestino,
  async (nuevoCentro) => {
    if (!nuevoCentro) return;
    try {
      departamentos.value = await catalogosApi.listarDepartamentos(nuevoCentro);
      if (!departamentos.value.some((d) => d.id === form.idDepartamentoDestino)) {
        form.idDepartamentoDestino = departamentos.value[0]?.id ?? props.origen.idDepartamento;
      }
    } catch (err) {
      error.value = extraerMensajeErrorApi(err, 'Error al cargar departamentos.');
    }
  },
);

async function ejecutarClonado(): Promise<void> {
  error.value = null;

  if (!form.nuevoCursoAcademico.trim()) {
    error.value = 'Debes indicar el curso académico de destino.';
    return;
  }

  clonando.value = true;
  try {
    const clonada = await programacionesApi.clonar(props.origen.id, {
      nuevoCursoAcademico: form.nuevoCursoAcademico.trim(),
      nuevoTitulo: form.nuevoTitulo.trim() || null,
      idCentroDestino: form.idCentroDestino,
      idDepartamentoDestino: form.idDepartamentoDestino,
      idModalidadDestino: form.idModalidadDestino,
    });
    emit('clonada', clonada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo clonar la programación.');
  } finally {
    clonando.value = false;
  }
}

onMounted(cargarCatalogos);
</script>

<template>
  <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true">
    <div class="modal-dialog modal-dialog-scrollable">
      <div class="modal-content border-0 shadow">
        <div class="modal-header bg-primary text-white">
          <h5 class="modal-title fs-6 fw-semibold">
            <i class="bi bi-copy me-2"></i>
            Clonar Programación
          </h5>
          <button
            type="button"
            class="btn-close btn-close-white"
            aria-label="Cerrar"
            :disabled="clonando"
            @click="emit('cerrar')"
          ></button>
        </div>

        <form @submit.prevent="ejecutarClonado" class="d-flex flex-column overflow-hidden">
          <div class="modal-body">
            <div class="alert alert-light border small py-2 mb-3">
              <strong>Origen:</strong> {{ origen.titulo }} ({{ origen.cursoAcademico }}).
              Se copiarán módulos, unidades didácticas, ponderaciones, apartados y recursos en estado
              <strong>BORRADOR</strong>.
            </div>

            <div v-if="error" class="alert alert-danger py-2 small" role="alert">
              <i class="bi bi-exclamation-triangle me-1"></i>
              {{ error }}
            </div>

            <div v-if="cargando" class="text-center py-3">
              <div class="spinner-border spinner-border-sm text-primary"></div>
            </div>

            <div v-else class="row g-3">
              <div class="col-12 col-sm-5">
                <label class="form-label small fw-semibold">Nuevo curso académico *</label>
                <input
                  v-model="form.nuevoCursoAcademico"
                  type="text"
                  class="form-control"
                  placeholder="2027/2028"
                  required
                />
              </div>

              <div class="col-12 col-sm-7">
                <label class="form-label small fw-semibold">Modalidad destino</label>
                <select v-model="form.idModalidadDestino" class="form-select">
                  <option v-for="mod in modalidades" :key="mod.id" :value="mod.id">
                    {{ mod.nombre }}
                  </option>
                </select>
              </div>

              <div class="col-12">
                <label class="form-label small fw-semibold">Título de la nueva programación</label>
                <input
                  v-model="form.nuevoTitulo"
                  type="text"
                  class="form-control"
                  required
                />
              </div>

              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold">Centro destino</label>
                <select
                  v-model="form.idCentroDestino"
                  class="form-select"
                  :disabled="!authStore.esAdmin"
                >
                  <option v-for="c in centros" :key="c.id" :value="c.id">
                    {{ c.nombre }}
                  </option>
                </select>
              </div>

              <div class="col-12 col-sm-6">
                <label class="form-label small fw-semibold">Departamento destino</label>
                <select
                  v-model="form.idDepartamentoDestino"
                  class="form-select"
                  :disabled="!authStore.esAdmin"
                >
                  <option v-for="d in departamentos" :key="d.id" :value="d.id">
                    {{ d.nombre }}
                  </option>
                </select>
              </div>
            </div>
          </div>

          <div class="modal-footer bg-light">
            <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="clonando"
              @click="emit('cerrar')"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              :disabled="clonando || cargando"
            >
              <span v-if="clonando" class="spinner-border spinner-border-sm me-1"></span>
              Clonar programación
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
  <div class="modal-backdrop fade show"></div>
</template>