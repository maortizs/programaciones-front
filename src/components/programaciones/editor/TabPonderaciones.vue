<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { extraerMensajeErrorApi, programacionesApi } from '../../../api/programaciones';
import type {
  PonderacionModulo,
  ProgramacionDetalle,
  RaPonderacionUpdatePayload,
} from '../../../types/programaciones';

const props = defineProps<{
  programacion: ProgramacionDetalle;
  soloLectura: boolean;
}>();

const emit = defineEmits<{
  cambioPendiente: [pendiente: boolean];
}>();

interface RaPonderacionForm {
  idRa: number;
  codigo: string;
  descripcion: string;
  orden: number;
  ponderacionBase: number | null;
  ponderacion: number | null;
  dualizado: boolean;
  porcentajeDual: number | null;
}

const cargando = ref(false);
const guardando = ref(false);
const restaurando = ref(false);
const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);

const idModuloSeleccionado = ref<number | null>(null);
const datosModulo = ref<PonderacionModulo | null>(null);
const rasForm = ref<RaPonderacionForm[]>([]);
const snapshotGuardado = ref('');

const puedeEditarPonderaciones = computed(
  () => !props.soloLectura && Boolean(datosModulo.value?.personalizable),
);

const puedeEditarFfe = computed(() => !props.soloLectura);

const horasEmpresaModulo = computed(() => {
  if (!datosModulo.value) return 0;
  return Math.max(0, datosModulo.value.horasTotales - datosModulo.value.horasCentro);
});

const admiteCesionFfe = computed(() => horasEmpresaModulo.value > 0);

function redondearDosDecimales(valor: number): number {
  return Math.round(valor * 100) / 100;
}

function normalizarNumero(valor: number | null | undefined): number | null {
  if (
    valor === null ||
    valor === undefined ||
    (valor as unknown) === '' ||
    Number.isNaN(Number(valor))
  ) {
    return null;
  }
  return redondearDosDecimales(Number(valor));
}

function formatearPorcentaje(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) {
    return '—';
  }
  return `${Number(valor).toFixed(2)} %`;
}

function calcularPorcentajeCentro(ra: RaPonderacionForm): string {
  if (!ra.dualizado) {
    return '100.00 %';
  }
  const pctFfe = normalizarNumero(ra.porcentajeDual);
  if (pctFfe === null || pctFfe < 0 || pctFfe > 100) {
    return '—';
  }
  return `${(100 - pctFfe).toFixed(2)} %`;
}

function serializarEstadoActual(): string {
  const normalizado = rasForm.value.map((ra) => ({
    idRa: ra.idRa,
    ponderacion: normalizarNumero(ra.ponderacion),
    dualizado: Boolean(ra.dualizado),
    porcentajeDual: ra.dualizado ? normalizarNumero(ra.porcentajeDual) : null,
  }));
  return JSON.stringify(normalizado);
}

function desplazarArriba(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const hayCambios = computed(
  () =>
    !props.soloLectura &&
    snapshotGuardado.value !== '' &&
    serializarEstadoActual() !== snapshotGuardado.value,
);

watch(
  hayCambios,
  (pendiente) => {
    emit('cambioPendiente', pendiente);
  },
  { immediate: true },
);

const sumaCentimas = computed(() =>
  rasForm.value.reduce((acc, ra) => {
    const num = Number(ra.ponderacion);
    if (ra.ponderacion === null || ra.ponderacion === ('' as unknown) || Number.isNaN(num)) {
      return acc;
    }
    return acc + Math.round(num * 100);
  }, 0),
);

const sumaTotal = computed(() => sumaCentimas.value / 100);
const esSumaValida = computed(() => sumaCentimas.value === 10000);
const diferenciaCentimas = computed(() => 10000 - sumaCentimas.value);

const totalRasDualizados = computed(() => rasForm.value.filter((ra) => ra.dualizado).length);

function aplicarDatosModulo(detalle: PonderacionModulo): void {
  datosModulo.value = detalle;
  const ordenados = [...detalle.resultadosAprendizaje].sort((a, b) => a.orden - b.orden);
  rasForm.value = ordenados.map((ra) => ({
    idRa: ra.idRa,
    codigo: ra.codigo,
    descripcion: ra.descripcion,
    orden: ra.orden,
    ponderacionBase: ra.ponderacionBase,
    ponderacion: ra.ponderacionEfectiva ?? ra.ponderacionBase ?? null,
    dualizado: Boolean(ra.dualizado),
    porcentajeDual:
      ra.dualizado && ra.porcentajeDual !== null && ra.porcentajeDual !== undefined
        ? Number(ra.porcentajeDual)
        : null,
  }));
  snapshotGuardado.value = serializarEstadoActual();
}

async function cargarPonderacionesModulo(idModulo: number): Promise<void> {
  cargando.value = true;
  error.value = null;
  mensajeExito.value = null;

  try {
    const detalle = await programacionesApi.obtenerPonderacionesModulo(
      props.programacion.id,
      idModulo,
    );
    aplicarDatosModulo(detalle);
  } catch (err) {
    datosModulo.value = null;
    rasForm.value = [];
    snapshotGuardado.value = '';
    error.value = extraerMensajeErrorApi(
      err,
      'No se pudieron cargar las ponderaciones del módulo seleccionado.',
    );
  } finally {
    cargando.value = false;
  }
}

function seleccionarModulo(nuevoIdModulo: number): void {
  if (nuevoIdModulo === idModuloSeleccionado.value) return;

  if (hayCambios.value) {
    const confirmar = window.confirm(
      'Tienes cambios sin guardar en este módulo. Si cambias de módulo sin guardar, se perderán.\n\n¿Deseas continuar y descartar los cambios?',
    );
    if (!confirmar) return;
  }

  idModuloSeleccionado.value = nuevoIdModulo;
  void cargarPonderacionesModulo(nuevoIdModulo);
}

function inicializarModuloActivo(): void {
  const modulos = props.programacion.modulos;
  if (modulos.length === 0) {
    idModuloSeleccionado.value = null;
    datosModulo.value = null;
    rasForm.value = [];
    snapshotGuardado.value = '';
    return;
  }

  const sigueExistiendo = modulos.some((m) => m.idModulo === idModuloSeleccionado.value);
  const idDestino = sigueExistiendo ? idModuloSeleccionado.value! : modulos[0]!.idModulo;
  idModuloSeleccionado.value = idDestino;
  void cargarPonderacionesModulo(idDestino);
}

watch(
  () => props.programacion.id,
  () => {
    inicializarModuloActivo();
  },
);

watch(
  () => props.programacion.modulos.map((m) => m.idModulo).join(','),
  () => {
    inicializarModuloActivo();
  },
);

onMounted(() => {
  inicializarModuloActivo();
});

function alCambiarDualizado(ra: RaPonderacionForm): void {
  if (!ra.dualizado) {
    ra.porcentajeDual = null;
  }
}

function repartirEquitativamente(): void {
  if (!puedeEditarPonderaciones.value || rasForm.value.length === 0) return;
  const totalRas = rasForm.value.length;
  const baseCentimas = Math.floor(10000 / totalRas);
  const restoCentimas = 10000 - baseCentimas * (totalRas - 1);

  rasForm.value.forEach((ra, idx) => {
    const centimas = idx === totalRas - 1 ? restoCentimas : baseCentimas;
    ra.ponderacion = centimas / 100;
  });
}

function copiarPesosBase(): void {
  if (!puedeEditarPonderaciones.value) return;
  for (const ra of rasForm.value) {
    if (ra.ponderacionBase !== null) {
      ra.ponderacion = redondearDosDecimales(Number(ra.ponderacionBase));
    }
  }
}

function descartarCambios(): void {
  if (props.soloLectura || !hayCambios.value || !datosModulo.value) return;
  const confirmar = window.confirm(
    '¿Seguro que deseas descartar los cambios sin guardar en este módulo?',
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;
  aplicarDatosModulo(datosModulo.value);
}

function validarFormulario(): string | null {
  if (rasForm.value.length === 0) {
    return 'El módulo no tiene resultados de aprendizaje configurados.';
  }

  if (puedeEditarPonderaciones.value) {
    for (const ra of rasForm.value) {
      if (ra.ponderacion === null || ra.ponderacion === ('' as unknown)) {
        return `La ponderación de ${ra.codigo} es obligatoria.`;
      }
      const valor = Number(ra.ponderacion);
      if (Number.isNaN(valor) || valor <= 0 || valor > 100) {
        return `La ponderación de ${ra.codigo} debe ser mayor que 0 % y menor o igual que 100 %.`;
      }
      if (Math.abs(Math.round(valor * 100) - valor * 100) > 1e-6) {
        return `La ponderación de ${ra.codigo} admite como máximo 2 decimales.`;
      }
    }

    if (!esSumaValida.value) {
      return `La suma de los resultados de aprendizaje debe ser exactamente 100.00 % (suma actual: ${sumaTotal.value.toFixed(2)} %).`;
    }
  }

  let hayAlgunDualizado = false;
  for (const ra of rasForm.value) {
    if (!ra.dualizado) continue;
    hayAlgunDualizado = true;

    if (ra.porcentajeDual === null || ra.porcentajeDual === ('' as unknown)) {
      return `Indica el porcentaje cedido a FFE para ${ra.codigo}.`;
    }
    const pctFfe = Number(ra.porcentajeDual);
    if (Number.isNaN(pctFfe) || pctFfe <= 0 || pctFfe > 100) {
      return `El porcentaje cedido a FFE de ${ra.codigo} debe ser mayor que 0 % y menor o igual que 100 %.`;
    }
    if (Math.abs(Math.round(pctFfe * 100) - pctFfe * 100) > 1e-6) {
      return `El porcentaje cedido a FFE de ${ra.codigo} admite como máximo 2 decimales.`;
    }
  }

  if (hayAlgunDualizado && !admiteCesionFfe.value) {
    return 'No se pueden ceder Resultados de Aprendizaje a FFE porque las horas lectivas en centro coinciden con las horas totales del módulo.';
  }

  return null;
}

async function guardarPonderaciones(): Promise<void> {
  if (props.soloLectura || !idModuloSeleccionado.value) return;

  error.value = null;
  mensajeExito.value = null;

  const errorValidacion = validarFormulario();
  if (errorValidacion) {
    error.value = errorValidacion;
    desplazarArriba();
    return;
  }

  const payload: RaPonderacionUpdatePayload[] = rasForm.value.map((ra) => ({
    idRa: ra.idRa,
    ponderacion:
      ra.ponderacion !== null && ra.ponderacion !== ('' as unknown)
        ? redondearDosDecimales(Number(ra.ponderacion))
        : null,
    dualizado: Boolean(ra.dualizado),
    porcentajeDual: ra.dualizado ? redondearDosDecimales(Number(ra.porcentajeDual)) : null,
    criterios: [],
  }));

  guardando.value = true;
  try {
    const actualizada = await programacionesApi.guardarPonderacionesModulo(
      props.programacion.id,
      idModuloSeleccionado.value,
      payload,
    );
    aplicarDatosModulo(actualizada);
    emit('cambioPendiente', false);
    mensajeExito.value = 'Ponderaciones y cesión a FFE guardadas correctamente.';
    desplazarArriba();
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron guardar los cambios.');
    desplazarArriba();
  } finally {
    guardando.value = false;
  }
}

async function restaurarPorDefecto(): Promise<void> {
  if (!puedeEditarPonderaciones.value || !idModuloSeleccionado.value) return;

  const confirmar = window.confirm(
    'Se eliminarán las ponderaciones personalizadas de este módulo y se recuperarán los porcentajes establecidos por el departamento (la configuración de FFE se mantendrá).\n\n¿Deseas continuar?',
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;
  restaurando.value = true;

  try {
    const actualizada = await programacionesApi.restaurarPonderacionesModulo(
      props.programacion.id,
      idModuloSeleccionado.value,
    );
    aplicarDatosModulo(actualizada);
    emit('cambioPendiente', false);
    mensajeExito.value = 'Se han restaurado las ponderaciones oficiales del departamento.';
    desplazarArriba();
  } catch (err) {
    error.value = extraerMensajeErrorApi(
      err,
      'No se pudieron restaurar las ponderaciones por defecto.',
    );
    desplazarArriba();
  } finally {
    restaurando.value = false;
  }
}
</script>

<template>
  <div>
    <!-- Sin módulos vinculados -->
    <div v-if="programacion.modulos.length === 0" class="card border-0 shadow-sm">
      <div class="card-body text-center py-5 text-muted small">
        <i class="bi bi-journal-x fs-2 d-block mb-2"></i>
        Esta programación no tiene módulos profesionales asociados. Añádelos primero en la pestaña
        <strong>1. Datos generales</strong>.
      </div>
    </div>

    <template v-else>
      <!-- Selector de módulo cuando la programación tiene varios -->
      <div v-if="programacion.modulos.length > 1" class="card border-0 shadow-sm mb-3">
        <div class="card-body p-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-auto">
              <label for="selector-modulo-ponderaciones" class="form-label small fw-semibold mb-0">
                Módulo profesional:
              </label>
            </div>
            <div class="col-12 col-md-7 col-lg-6">
              <select
                id="selector-modulo-ponderaciones"
                class="form-select form-select-sm"
                :value="idModuloSeleccionado ?? ''"
                @change="seleccionarModulo(Number(($event.target as HTMLSelectElement).value))"
              >
                <option
                  v-for="mod in programacion.modulos"
                  :key="mod.idModulo"
                  :value="mod.idModulo"
                >
                  {{ mod.codigo }} — {{ mod.nombre }}
                </option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <!-- Alertas -->
      <div
        v-if="mensajeExito"
        class="alert alert-success alert-dismissible fade show py-2 small"
        role="alert"
      >
        <i class="bi bi-check-circle me-1"></i>
        {{ mensajeExito }}
        <button type="button" class="btn-close btn-sm" @click="mensajeExito = null"></button>
      </div>

      <div v-if="error" class="alert alert-danger py-2 small" role="alert">
        <i class="bi bi-exclamation-triangle me-1"></i>
        {{ error }}
      </div>

      <div v-if="cargando" class="card border-0 shadow-sm">
        <div class="card-body text-center py-5">
          <div class="spinner-border text-primary" role="status"></div>
          <p class="small text-muted mt-2 mb-0">Cargando ponderaciones del módulo...</p>
        </div>
      </div>

      <div v-else-if="datosModulo" class="card border-0 shadow-sm">
        <div
          class="card-header bg-light py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
        >
          <div>
            <div class="d-flex flex-wrap align-items-center gap-2">
              <h2 class="h6 fw-bold mb-0 text-primary">
                <i class="bi bi-percent me-1"></i>
                {{ datosModulo.moduloCodigo }} — {{ datosModulo.moduloNombre }}
              </h2>

              <span v-if="!datosModulo.personalizable" class="badge bg-secondary">
                Ponderación fija de departamento
              </span>
              <span
                v-else-if="datosModulo.personalizadaEnProgramacion"
                class="badge bg-info text-dark"
              >
                Personalizada en esta programación
              </span>
              <span v-else class="badge bg-light text-dark border">
                Valores base de departamento
              </span>

              <span
                class="badge"
                :class="admiteCesionFfe ? 'bg-primary-subtle text-primary-emphasis border border-primary-subtle' : 'bg-light text-muted border'"
              >
                Centro: {{ datosModulo.horasCentro }} h · Empresa (FFE): {{ horasEmpresaModulo }} h
              </span>
            </div>
          </div>

          <div v-if="!soloLectura" class="d-flex flex-wrap gap-2">
            <button
              v-if="puedeEditarPonderaciones && datosModulo.personalizadaEnProgramacion"
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="guardando || restaurando"
              @click="restaurarPorDefecto"
            >
              <span v-if="restaurando" class="spinner-border spinner-border-sm me-1"></span>
              <i v-else class="bi bi-arrow-counterclockwise me-1"></i>
              Restaurar pesos depto.
            </button>

            <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="guardando || restaurando || !hayCambios"
              @click="descartarCambios"
            >
              <i class="bi bi-arrow-counterclockwise me-1"></i>
              Descartar cambios
            </button>

            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="
                guardando ||
                restaurando ||
                (puedeEditarPonderaciones && !esSumaValida)
              "
              @click="guardarPonderaciones"
            >
              <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
              <i v-else class="bi bi-floppy me-1"></i>
              Guardar cambios
            </button>
          </div>
        </div>

        <div class="card-body p-3">
          <!-- Avisos informativos -->
          <div
            v-if="!datosModulo.personalizable"
            class="alert alert-info py-2 px-3 small mb-2 d-flex align-items-center gap-2"
          >
            <i class="bi bi-info-circle-fill"></i>
            <span>
              La ponderación de los Resultados de Aprendizaje está fijada por el departamento, pero
              puedes configurar la cesión a <strong>FFE</strong> para esta programación.
            </span>
          </div>

          <div
            v-if="!admiteCesionFfe"
            class="alert alert-light border py-2 px-3 small mb-3 d-flex align-items-center gap-2 text-muted"
          >
            <i class="bi bi-building-slash"></i>
            <span>
              Este módulo tiene todas sus horas asignadas al centro ({{ datosModulo.horasCentro }} /
              {{ datosModulo.horasTotales }} h). Para ceder RAs a FFE, reduce antes las horas en
              centro en la pestaña <strong>1. Datos generales</strong>.
            </span>
          </div>

          <!-- Herramientas rápidas de reparto cuando los pesos son editables -->
          <div
            v-if="puedeEditarPonderaciones && rasForm.length > 0"
            class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pb-2 border-bottom"
          >
            <div class="small text-muted">
              Asigna el peso porcentual de cada Resultado de Aprendizaje (la suma debe ser
              <strong>100,00 %</strong>).
            </div>

            <div class="d-flex flex-wrap gap-2">
              <button
                type="button"
                class="btn btn-outline-dark btn-sm py-0 px-2"
                :disabled="guardando || restaurando"
                @click="copiarPesosBase"
              >
                <i class="bi bi-clipboard-check me-1"></i>
                Copiar pesos base
              </button>

              <button
                type="button"
                class="btn btn-outline-dark btn-sm py-0 px-2"
                :disabled="guardando || restaurando"
                @click="repartirEquitativamente"
              >
                <i class="bi bi-distribute-vertical me-1"></i>
                Repartir a partes iguales
              </button>
            </div>
          </div>

          <div v-if="rasForm.length === 0" class="text-center py-4 text-muted small">
            Este módulo no tiene Resultados de Aprendizaje registrados en el catálogo.
          </div>

          <div v-else class="table-responsive border rounded">
            <table class="table table-sm align-middle mb-0 small">
              <thead class="table-light">
                <tr>
                  <th style="width: 85px;">Código</th>
                  <th>Resultado de Aprendizaje</th>
                  <th style="width: 120px;" class="text-end">Peso depto.</th>
                  <th style="width: 150px;" class="text-end">
                    {{ datosModulo.personalizable ? 'Peso prog. (%)' : 'Peso vigente' }}
                  </th>
                  <th style="width: 110px;" class="text-center">Cesión FFE</th>
                  <th style="width: 145px;" class="text-end">% FFE</th>
                  <th style="width: 110px;" class="text-end">% Centro</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ra in rasForm" :key="ra.idRa" :class="{ 'table-info': ra.dualizado }">
                  <td class="fw-semibold">{{ ra.codigo }}</td>
                  <td>{{ ra.descripcion }}</td>
                  <td class="text-end text-muted">
                    {{ formatearPorcentaje(ra.ponderacionBase) }}
                  </td>
                  <td class="text-end">
                    <div
                      v-if="puedeEditarPonderaciones"
                      class="input-group input-group-sm justify-content-end"
                    >
                      <input
                        v-model.number="ra.ponderacion"
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="100"
                        class="form-control form-control-sm text-end"
                        style="max-width: 100px;"
                        :disabled="guardando || restaurando"
                      />
                      <span class="input-group-text">%</span>
                    </div>
                    <span v-else class="fw-semibold">
                      {{ formatearPorcentaje(ra.ponderacion) }}
                    </span>
                  </td>

                  <td class="text-center">
                    <div class="form-check form-switch d-inline-block mb-0">
                      <input
                        :id="`ra-dual-${ra.idRa}`"
                        v-model="ra.dualizado"
                        class="form-check-input"
                        type="checkbox"
                        :disabled="
                          !puedeEditarFfe ||
                          guardando ||
                          restaurando ||
                          (!admiteCesionFfe && !ra.dualizado)
                        "
                        @change="alCambiarDualizado(ra)"
                      />
                    </div>
                  </td>

                  <td class="text-end">
                    <div
                      v-if="ra.dualizado && puedeEditarFfe"
                      class="input-group input-group-sm justify-content-end"
                    >
                      <input
                        v-model.number="ra.porcentajeDual"
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="100"
                        class="form-control form-control-sm text-end"
                        style="max-width: 95px;"
                        :disabled="guardando || restaurando"
                      />
                      <span class="input-group-text">%</span>
                    </div>
                    <span v-else-if="ra.dualizado" class="fw-semibold text-primary">
                      {{ formatearPorcentaje(ra.porcentajeDual) }}
                    </span>
                    <span v-else class="text-muted">—</span>
                  </td>

                  <td class="text-end fw-semibold">
                    {{ calcularPorcentajeCentro(ra) }}
                  </td>
                </tr>
              </tbody>
              <tfoot class="table-light fw-bold">
                <tr>
                  <td colspan="2" class="text-end">Total ponderación del módulo:</td>
                  <td class="text-end text-muted">100.00 %</td>
                  <td class="text-end">
                    <span :class="esSumaValida ? 'text-success' : 'text-danger'">
                      {{ sumaTotal.toFixed(2) }} %
                    </span>
                    <div
                      v-if="puedeEditarPonderaciones && !esSumaValida"
                      class="fw-normal text-danger"
                      style="font-size: 0.75rem;"
                    >
                      <template v-if="diferenciaCentimas > 0">
                        Falta {{ (diferenciaCentimas / 100).toFixed(2) }} %
                      </template>
                      <template v-else>
                        Sobra {{ (Math.abs(diferenciaCentimas) / 100).toFixed(2) }} %
                      </template>
                    </div>
                  </td>
                  <td colspan="3" class="text-end fw-normal text-muted">
                    <span v-if="totalRasDualizados > 0" class="badge bg-info text-dark">
                      {{ totalRasDualizados }} RA(s) con cesión a FFE
                    </span>
                    <span v-else>Sin cesión a FFE</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>