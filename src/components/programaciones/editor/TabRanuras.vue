<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { extraerMensajeErrorApi, programacionesApi } from '../../../api/programaciones';
import type {
  ProgramacionDetalle,
  RanuraProgramacion,
  TextoPredefinidoOpcion,
  TextoRanuraSavePayload,
} from '../../../types/programaciones';
import { esHtmlVacio, limpiarHtmlSeguro } from '../../../utils/htmlSanitizer';
import RichTextEditor from '../../common/RichTextEditor.vue';

const props = defineProps<{
  programacion: ProgramacionDetalle;
  soloLectura: boolean;
}>();

const emit = defineEmits<{
  actualizada: [programacion: ProgramacionDetalle];
  cambioPendiente: [pendiente: boolean];
}>();

interface EstadoRanuraForm {
  idTextoPredefinido: number | null;
  textoPersonalizado: string;
}

type FiltroRanuras = 'todas' | 'pendientes' | 'obligatorias';

const guardando = ref(false);
const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);

const filtroEstado = ref<FiltroRanuras>('todas');
const busqueda = ref('');

const ranurasForm = ref<Record<string, EstadoRanuraForm>>({});
const snapshotGuardado = ref('');

const ranurasOrdenadas = computed(() =>
  [...props.programacion.ranuras].sort(
    (a, b) => a.ordenSeccion - b.ordenSeccion || a.ordenEnSeccion - b.ordenEnSeccion,
  ),
);

function esRanuraCompleta(ranura: RanuraProgramacion): boolean {
  const estado = ranurasForm.value[ranura.codigo];
  if (!estado) return false;
  if (estado.idTextoPredefinido !== null) return true;
  return ranura.permiteTextoLibre && !esHtmlVacio(estado.textoPersonalizado);
}

function construirPayloadDesdeFormulario(): TextoRanuraSavePayload[] {
  return ranurasOrdenadas.value.map((ranura) => {
    const estado = ranurasForm.value[ranura.codigo];
    const idTextoPredefinido = estado?.idTextoPredefinido ?? null;
    const textoPersonalizado =
      ranura.permiteTextoLibre && !esHtmlVacio(estado?.textoPersonalizado)
        ? limpiarHtmlSeguro(estado?.textoPersonalizado)
        : null;

    return {
      ranura: ranura.codigo,
      idTextoPredefinido,
      textoPersonalizado,
    };
  });
}

function serializarEstadoActual(): string {
  return JSON.stringify(construirPayloadDesdeFormulario());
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

function sincronizarDesdeProgramacion(prog: ProgramacionDetalle): void {
  const mapa: Record<string, EstadoRanuraForm> = {};
  for (const ranura of prog.ranuras) {
    mapa[ranura.codigo] = {
      idTextoPredefinido: ranura.idTextoPredefinidoSeleccionado ?? null,
      textoPersonalizado: ranura.textoPersonalizado ? limpiarHtmlSeguro(ranura.textoPersonalizado) : '',
    };
  }
  ranurasForm.value = mapa;
  snapshotGuardado.value = serializarEstadoActual();
}

function descartarCambios(): void {
  if (props.soloLectura || !hayCambios.value) return;
  const confirmar = window.confirm(
    '¿Seguro que deseas descartar los cambios realizados en los apartados textuales y recuperar los valores guardados?',
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;
  sincronizarDesdeProgramacion(props.programacion);
}

watch(
  () => props.programacion,
  (nuevaProg) => {
    sincronizarDesdeProgramacion(nuevaProg);
  },
);

onMounted(() => {
  sincronizarDesdeProgramacion(props.programacion);
});

const resumenEstado = computed(() => {
  const total = ranurasOrdenadas.value.length;
  const completadas = ranurasOrdenadas.value.filter((r) => esRanuraCompleta(r)).length;
  const obligatoriasPendientes = ranurasOrdenadas.value.filter(
    (r) => r.esObligatorio && !esRanuraCompleta(r),
  ).length;
  const vaciasConDefecto = ranurasOrdenadas.value.filter(
    (r) => !esRanuraCompleta(r) && r.opcionesPredefinidas.some((op) => op.esDefecto),
  ).length;

  return {
    total,
    completadas,
    obligatoriasPendientes,
    vaciasConDefecto,
  };
});

const ranurasFiltradas = computed(() => {
  const termino = busqueda.value.trim().toLowerCase();

  return ranurasOrdenadas.value.filter((ranura) => {
    if (filtroEstado.value === 'pendientes' && esRanuraCompleta(ranura)) {
      return false;
    }
    if (filtroEstado.value === 'obligatorias' && !ranura.esObligatorio) {
      return false;
    }
    if (termino) {
      const coincideTitulo = ranura.tituloSelector.toLowerCase().includes(termino);
      const coincideSeccion = ranura.seccion.toLowerCase().includes(termino);
      const coincideCodigo = ranura.codigo.toLowerCase().includes(termino);
      return coincideTitulo || coincideSeccion || coincideCodigo;
    }
    return true;
  });
});

const seccionesAgrupadas = computed(() => {
  const grupos: { seccion: string; ranuras: RanuraProgramacion[] }[] = [];
  const indicePorSeccion = new Map<string, number>();

  for (const ranura of ranurasFiltradas.value) {
    const idx = indicePorSeccion.get(ranura.seccion);
    if (idx === undefined) {
      indicePorSeccion.set(ranura.seccion, grupos.length);
      grupos.push({
        seccion: ranura.seccion,
        ranuras: [ranura],
      });
    } else {
      grupos[idx]!.ranuras.push(ranura);
    }
  }

  return grupos;
});

function obtenerOpcionSeleccionada(ranura: RanuraProgramacion): TextoPredefinidoOpcion | null {
  const idSeleccionado = ranurasForm.value[ranura.codigo]?.idTextoPredefinido;
  if (idSeleccionado === null || idSeleccionado === undefined) return null;
  return ranura.opcionesPredefinidas.find((op) => op.id === idSeleccionado) ?? null;
}

function personalizarDesdePlantilla(ranura: RanuraProgramacion): void {
  const estado = ranurasForm.value[ranura.codigo];
  const opcion = obtenerOpcionSeleccionada(ranura);
  if (!estado || !opcion || !ranura.permiteTextoLibre) return;

  estado.textoPersonalizado = limpiarHtmlSeguro(opcion.contenido);
}

function limpiarTextoPersonalizado(ranura: RanuraProgramacion): void {
  const estado = ranurasForm.value[ranura.codigo];
  if (!estado) return;
  estado.textoPersonalizado = '';
}

function rellenarVaciasPorDefecto(): void {
  if (props.soloLectura) return;
  let aplicadas = 0;

  for (const ranura of ranurasOrdenadas.value) {
    if (esRanuraCompleta(ranura)) continue;
    const opcionDefecto = ranura.opcionesPredefinidas.find((op) => op.esDefecto);
    const estado = ranurasForm.value[ranura.codigo];
    if (opcionDefecto && estado) {
      estado.idTextoPredefinido = opcionDefecto.id;
      aplicadas++;
    }
  }

  if (aplicadas > 0) {
    mensajeExito.value = `Se han precargado ${aplicadas} apartado(s) vacío(s) con su plantilla por defecto. Pulsa «Guardar apartados textuales» para confirmar.`;
  }
}

async function guardarRanuras(): Promise<void> {
  if (props.soloLectura) return;

  error.value = null;
  mensajeExito.value = null;
  guardando.value = true;

  try {
    const payload = construirPayloadDesdeFormulario();
    const actualizada = await programacionesApi.guardarRanuras(props.programacion.id, payload);

    snapshotGuardado.value = serializarEstadoActual();
    emit('cambioPendiente', false);
    mensajeExito.value = 'Apartados textuales guardados correctamente.';
    desplazarArriba();
    emit('actualizada', actualizada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron guardar los apartados textuales.');
    desplazarArriba();
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <div>
    <!-- Barra superior de estado, filtros y acciones -->
    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body p-3">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div class="d-flex flex-wrap align-items-center gap-2 small">
            <span class="badge bg-primary">
              {{ resumenEstado.completadas }} / {{ resumenEstado.total }} completados
            </span>
            <span
              v-if="resumenEstado.obligatoriasPendientes > 0"
              class="badge bg-warning text-dark"
            >
              <i class="bi bi-exclamation-triangle me-1"></i>
              {{ resumenEstado.obligatoriasPendientes }} obligatorio(s) pendiente(s)
            </span>
            <span v-else class="badge bg-success">
              <i class="bi bi-check-circle me-1"></i>
              Todos los obligatorios completos
            </span>
          </div>

          <div v-if="!soloLectura" class="d-flex flex-wrap gap-2">
            <button
              v-if="resumenEstado.vaciasConDefecto > 0"
              type="button"
              class="btn btn-outline-dark btn-sm"
              :disabled="guardando"
              @click="rellenarVaciasPorDefecto"
            >
              <i class="bi bi-magic me-1"></i>
              Rellenar vacíos por defecto ({{ resumenEstado.vaciasConDefecto }})
            </button>

            <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="guardando || !hayCambios"
              @click="descartarCambios"
            >
              <i class="bi bi-arrow-counterclockwise me-1"></i>
              Descartar cambios
            </button>

            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="guardando"
              @click="guardarRanuras"
            >
              <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
              <i v-else class="bi bi-floppy me-1"></i>
              Guardar apartados textuales
            </button>
          </div>
        </div>

        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-6">
            <div class="btn-group btn-group-sm" role="group" aria-label="Filtrar apartados">
              <button
                type="button"
                :class="[
                  'btn',
                  filtroEstado === 'todas' ? 'btn-secondary' : 'btn-outline-secondary',
                ]"
                @click="filtroEstado = 'todas'"
              >
                Todos ({{ resumenEstado.total }})
              </button>
              <button
                type="button"
                :class="[
                  'btn',
                  filtroEstado === 'pendientes' ? 'btn-secondary' : 'btn-outline-secondary',
                ]"
                @click="filtroEstado = 'pendientes'"
              >
                Pendientes ({{ resumenEstado.total - resumenEstado.completadas }})
              </button>
              <button
                type="button"
                :class="[
                  'btn',
                  filtroEstado === 'obligatorias' ? 'btn-secondary' : 'btn-outline-secondary',
                ]"
                @click="filtroEstado = 'obligatorias'"
              >
                Obligatorios
              </button>
            </div>
          </div>

          <div class="col-12 col-md-6">
            <input
              v-model="busqueda"
              type="search"
              class="form-control form-control-sm"
              placeholder="Buscar por título, sección o código..."
            />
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

    <div v-if="ranurasOrdenadas.length === 0" class="card border-0 shadow-sm">
      <div class="card-body text-center py-5 text-muted small">
        No hay apartados textuales activos definidos en el sistema.
      </div>
    </div>

    <div v-else-if="seccionesAgrupadas.length === 0" class="card border-0 shadow-sm">
      <div class="card-body text-center py-4 text-muted small">
        No hay apartados que coincidan con el filtro aplicado.
      </div>
    </div>

    <!-- Listado agrupado por secciones -->
    <form v-else @submit.prevent="guardarRanuras">
      <div
        v-for="grupo in seccionesAgrupadas"
        :key="grupo.seccion"
        class="card border-0 shadow-sm mb-3"
      >
        <div class="card-header bg-light py-2 px-3">
          <h2 class="h6 fw-bold mb-0 text-primary">
            <i class="bi bi-bookmark-fill me-2"></i>
            {{ grupo.seccion }}
          </h2>
        </div>

        <div class="card-body p-3 d-flex flex-column gap-4">
          <div
            v-for="ranura in grupo.ranuras"
            :key="ranura.codigo"
            class="border rounded p-3"
            :class="esRanuraCompleta(ranura) ? 'bg-white' : 'bg-light'"
          >
            <!-- Cabecera del apartado -->
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
              <div>
                <div class="fw-semibold">
                  {{ ranura.tituloSelector }}
                  <span class="text-muted fw-normal small ms-1">({{ ranura.codigo }})</span>
                </div>
                <div v-if="ranura.descripcionAyuda" class="text-muted small mt-1">
                  {{ ranura.descripcionAyuda }}
                </div>
              </div>

              <div class="d-flex flex-wrap gap-1">
                <span v-if="ranura.esObligatorio" class="badge bg-dark">Obligatorio</span>
                <span v-else class="badge bg-light text-dark border">Opcional</span>

                <span v-if="esRanuraCompleta(ranura)" class="badge bg-success">
                  <i class="bi bi-check2 me-1"></i>Completado
                </span>
                <span v-else class="badge bg-warning text-dark">Pendiente</span>
              </div>
            </div>

            <div v-if="ranurasForm[ranura.codigo]" class="row g-3 mt-1">
              <!-- Selector de texto predefinido -->
              <div v-if="ranura.opcionesPredefinidas.length > 0" class="col-12">
                <label class="form-label small fw-semibold mb-1">
                  Plantilla predefinida
                </label>
                <select
                  v-model="ranurasForm[ranura.codigo]!.idTextoPredefinido"
                  class="form-select form-select-sm"
                  :disabled="soloLectura"
                >
                  <option :value="null">-- Ninguna plantilla seleccionada --</option>
                  <option
                    v-for="opcion in ranura.opcionesPredefinidas"
                    :key="opcion.id"
                    :value="opcion.id"
                  >
                    {{ opcion.tituloOpcion }}{{ opcion.esDefecto ? ' (Por defecto)' : '' }}
                  </option>
                </select>
              </div>

              <!-- Vista previa HTML de plantilla seleccionada -->
              <div v-if="obtenerOpcionSeleccionada(ranura)" class="col-12">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                  <span class="small fw-semibold text-muted">
                    Contenido de la plantilla seleccionada:
                  </span>
                  <button
                    v-if="
                      !soloLectura &&
                      ranura.permiteTextoLibre &&
                      esHtmlVacio(ranurasForm[ranura.codigo]!.textoPersonalizado)
                    "
                    type="button"
                    class="btn btn-outline-primary btn-sm py-0 px-2"
                    @click="personalizarDesdePlantilla(ranura)"
                  >
                    <i class="bi bi-pencil me-1"></i>
                    Copiar al editor para personalizar
                  </button>
                </div>
                <div
                  class="vista-previa-html border rounded p-2 bg-light small text-body"
                  v-html="limpiarHtmlSeguro(obtenerOpcionSeleccionada(ranura)!.contenido)"
                ></div>
              </div>

              <!-- Editor enriquecido de texto personalizado -->
              <div v-if="ranura.permiteTextoLibre" class="col-12">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">
                    Texto personalizado
                    <span class="text-muted fw-normal">
                      (si se rellena, prevalece sobre la plantilla en el documento Word)
                    </span>
                  </label>
                  <button
                    v-if="!soloLectura && !esHtmlVacio(ranurasForm[ranura.codigo]!.textoPersonalizado)"
                    type="button"
                    class="btn btn-outline-secondary btn-sm py-0 px-2"
                    @click="limpiarTextoPersonalizado(ranura)"
                  >
                    <i class="bi bi-eraser me-1"></i>
                    Limpiar texto libre
                  </button>
                </div>

                <RichTextEditor
                  v-model="ranurasForm[ranura.codigo]!.textoPersonalizado"
                  :disabled="soloLectura"
                  placeholder="Escribe aquí el contenido específico para esta programación o déjalo vacío para usar la plantilla seleccionada..."
                />
              </div>

              <div
                v-else-if="!obtenerOpcionSeleccionada(ranura)"
                class="col-12 small text-muted fst-italic"
              >
                Este apartado admite únicamente selección de plantilla predefinida.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="!soloLectura" class="card border-0 shadow-sm mb-3">
        <div class="card-body p-3 d-flex justify-content-end flex-wrap gap-2">
          <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="guardando || !hayCambios"
              @click="descartarCambios"
            >
              <i class="bi bi-arrow-counterclockwise me-1"></i>
              Descartar cambios
          </button>
          
          <button type="submit" class="btn btn-primary btn-sm" :disabled="guardando">
            <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
            <i v-else class="bi bi-floppy me-1"></i>
            Guardar apartados textuales
          </button>
        </div>
      </div>
    </form>
  </div>
</template>

<style scoped>
.vista-previa-html {
  max-height: 220px;
  overflow-y: auto;
  line-height: 1.5;
}

.vista-previa-html :deep(p) {
  margin-bottom: 0.5rem;
}

.vista-previa-html :deep(p:last-child),
.vista-previa-html :deep(ul:last-child),
.vista-previa-html :deep(ol:last-child) {
  margin-bottom: 0;
}

.vista-previa-html :deep(ul),
.vista-previa-html :deep(ol) {
  padding-left: 1.4rem;
  margin-bottom: 0.5rem;
}
</style>