<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';
import { extraerMensajeErrorApi, programacionesApi } from '../api/programaciones';
import CambiarEstadoModal from '../components/programaciones/CambiarEstadoModal.vue';
import ExportarMoodleModal from '../components/programaciones/ExportarMoodleModal.vue';
import TabDatosGenerales from '../components/programaciones/editor/TabDatosGenerales.vue';
import TabPonderaciones from '../components/programaciones/editor/TabPonderaciones.vue';
import TabRanuras from '../components/programaciones/editor/TabRanuras.vue';
import TabRecursos from '../components/programaciones/editor/TabRecursos.vue';
import TabUnidades from '../components/programaciones/editor/TabUnidades.vue';
import { useAuthStore } from '../stores/auth';
import type { EstadoProgramacion, ProgramacionDetalle } from '../types/programaciones';
import {
  esProgramacionEditable,
  mostrarDescargaBorrador,
  mostrarDescargaOficial,
  puedeCambiarEstado,
} from '../utils/programacionPermisos';

type PestanaEditor = 'datos' | 'ponderaciones' | 'unidades' | 'ranuras' | 'recursos';

const PESTANAS_VALIDAS: PestanaEditor[] = [
  'datos',
  'ponderaciones',
  'unidades',
  'ranuras',
  'recursos',
];

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const cargando = ref(true);
const error = ref<string | null>(null);
const mensajeGlobal = ref<string | null>(null);
const descargando = ref(false);
const hayCambiosSinGuardar = ref(false);

const programacion = ref<ProgramacionDetalle | null>(null);
const mostrarModalEstado = ref(false);
const modoExportacionMoodle = ref<'OFICIAL' | 'BORRADOR' | null>(null);

const idProgramacion = computed(() => Number(route.params.id));

const pestanaActiva = computed<PestanaEditor>(() => {
  const raw = String(route.query.tab ?? 'datos');
  return PESTANAS_VALIDAS.includes(raw as PestanaEditor) ? (raw as PestanaEditor) : 'datos';
});

const esEditable = computed(() =>
  programacion.value ? esProgramacionEditable(programacion.value.estado) : false,
);

const ranurasCompletadas = computed(() => {
  if (!programacion.value) return 0;
  return programacion.value.ranuras.filter(
    (r) =>
      r.idTextoPredefinidoSeleccionado !== null ||
      Boolean(r.textoPersonalizado && r.textoPersonalizado.trim()),
  ).length;
});

function badgeEstadoClase(estado: EstadoProgramacion): string {
  switch (estado) {
    case 'APROBADA':
      return 'badge-cdr-primary';
    case 'DEFINITIVA':
      return 'bg-dark text-white';
    case 'REVISION':
      return 'bg-info text-dark';
    default:
      return 'badge-cdr-accent';
  }
}

function seleccionarPestana(tab: PestanaEditor): void {
  if (tab === pestanaActiva.value) return;

  if (hayCambiosSinGuardar.value) {
    const confirmar = window.confirm(
      'Tienes cambios sin guardar en esta pestaña. Si cambias de apartado sin guardar, se perderán.\n\n¿Deseas continuar y descartar los cambios?',
    );
    if (!confirmar) return;
    hayCambiosSinGuardar.value = false;
  }

  void router.replace({
    query: { ...route.query, tab },
  });
}

function manejarBeforeUnload(event: BeforeUnloadEvent): void {
  if (!hayCambiosSinGuardar.value) return;
  event.preventDefault();
  event.returnValue = '';
}

onBeforeRouteLeave(() => {
  if (!hayCambiosSinGuardar.value) return true;
  return window.confirm(
    'Tienes cambios sin guardar en la programación. Si sales ahora, se perderán.\n\n¿Seguro que deseas salir sin guardar?',
  );
});

async function cargarProgramacion(): Promise<void> {
  const id = idProgramacion.value;
  if (!Number.isFinite(id) || id <= 0) {
    error.value = 'El identificador de programación no es válido.';
    cargando.value = false;
    return;
  }

  cargando.value = true;
  error.value = null;

  try {
    programacion.value = await programacionesApi.obtenerDetalle(id);
    hayCambiosSinGuardar.value = false;
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo cargar la programación didáctica.');
  } finally {
    cargando.value = false;
  }
}

async function descargarWord(borrador: boolean): Promise<void> {
  if (!programacion.value) return;
  error.value = null;
  descargando.value = true;

  try {
    const prog = programacion.value;
    if (borrador) {
      await programacionesApi.descargarDocxBorrador(prog.id, `borrador-${prog.id}.docx`);
    } else {
      const nombreSalida = prog.nombreArchivo?.trim() || `programacion-${prog.id}.docx`;
      await programacionesApi.descargarDocxOficial(prog.id, nombreSalida);
    }
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo generar el documento Word.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } finally {
    descargando.value = false;
  }
}

function onProgramacionActualizada(actualizada: ProgramacionDetalle): void {
  programacion.value = actualizada;
  hayCambiosSinGuardar.value = false;
}

function onEstadoActualizado(actualizada: ProgramacionDetalle): void {
  mostrarModalEstado.value = false;
  programacion.value = actualizada;
  hayCambiosSinGuardar.value = false;
  mensajeGlobal.value = `Estado actualizado a ${actualizada.estado}.`;
}

watch(
  () => route.params.id,
  () => {
    void cargarProgramacion();
  },
);

onMounted(() => {
  window.addEventListener('beforeunload', manejarBeforeUnload);
  void cargarProgramacion();
});

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', manejarBeforeUnload);
});
</script>

<template>
  <div>
    <!-- Barra superior de navegación -->
    <div class="mb-3">
      <router-link to="/programaciones" class="btn btn-outline-secondary btn-sm">
        <i class="bi bi-arrow-left me-1"></i>
        Volver al listado
      </router-link>
    </div>

    <div v-if="cargando" class="card border-0 shadow-sm">
      <div class="card-body text-center py-5">
        <div class="spinner-border text-primary" role="status"></div>
        <p class="small text-muted mt-2 mb-0">Cargando programación didáctica...</p>
      </div>
    </div>

    <div v-else-if="error && !programacion" class="alert alert-danger small" role="alert">
      <i class="bi bi-exclamation-triangle me-1"></i>
      {{ error }}
    </div>

    <template v-else-if="programacion">
      <!-- Cabecera de la programación -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body p-3">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
            <div>
              <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                <h1 class="h5 fw-bold mb-0">{{ programacion.titulo }}</h1>
                <span :class="['badge', badgeEstadoClase(programacion.estado)]">
                  {{ programacion.estado }}
                </span>
                <span v-if="hayCambiosSinGuardar" class="badge bg-warning text-dark">
                  <i class="bi bi-exclamation-circle me-1"></i>Cambios sin guardar
                </span>
              </div>
              <div class="text-muted small">
                <strong>{{ programacion.cursoAcademico }}</strong> ·
                {{ programacion.curso }}º curso ·
                {{ programacion.nombreDepartamento }} ·
                {{ programacion.nombreModalidad }}
              </div>
              <div
                v-if="programacion.fechaAprobacion || programacion.fechaRevision"
                class="text-muted small mt-1"
              >
                <span v-if="programacion.fechaAprobacion" class="me-3">
                  <i class="bi bi-calendar-check me-1"></i>Aprobación:
                  <strong>{{ programacion.fechaAprobacion }}</strong>
                </span>
                <span v-if="programacion.fechaRevision">
                  <i class="bi bi-calendar-event me-1"></i>Revisión:
                  <strong>{{ programacion.fechaRevision }}</strong>
                </span>
              </div>
            </div>

            <div class="d-flex flex-wrap gap-2">
              <button
                v-if="puedeCambiarEstado(programacion.estado, authStore.esAdmin)"
                type="button"
                class="btn btn-outline-dark btn-sm"
                @click="mostrarModalEstado = true"
              >
                <i class="bi bi-arrow-repeat me-1"></i>
                Cambiar estado
              </button>

              <button
                v-if="mostrarDescargaOficial(programacion.estado)"
                type="button"
                class="btn btn-outline-success btn-sm"
                :disabled="descargando"
                @click="descargarWord(false)"
              >
                <span v-if="descargando" class="spinner-border spinner-border-sm me-1"></span>
                <i v-else class="bi bi-file-earmark-word me-1"></i>
                Word oficial
              </button>

              <button
                v-if="mostrarDescargaBorrador(programacion.estado)"
                type="button"
                class="btn btn-outline-dark btn-sm"
                :disabled="descargando"
                @click="descargarWord(true)"
              >
                <span v-if="descargando" class="spinner-border spinner-border-sm me-1"></span>
                <i v-else class="bi bi-file-earmark-text me-1"></i>
                Word borrador
              </button>

              <button
                v-if="mostrarDescargaOficial(programacion.estado)"
                type="button"
                class="btn btn-outline-primary btn-sm"
                @click="modoExportacionMoodle = 'OFICIAL'"
              >
                <i class="bi bi-mortarboard me-1"></i>
                Moodle oficial
              </button>

              <button
                v-if="mostrarDescargaBorrador(programacion.estado)"
                type="button"
                class="btn btn-outline-secondary btn-sm"
                @click="modoExportacionMoodle = 'BORRADOR'"
              >
                <i class="bi bi-mortarboard me-1"></i>
                Moodle borrador
              </button>
            </div>
          </div>

          <div
            v-if="!esEditable"
            class="alert alert-secondary py-2 px-3 small mt-3 mb-0 d-flex align-items-center gap-2"
          >
            <i class="bi bi-lock-fill"></i>
            <span>
              Esta programación está en estado <strong>{{ programacion.estado }}</strong> (solo lectura).
              <template v-if="puedeCambiarEstado(programacion.estado, authStore.esAdmin)">
                Para introducir cambios, pásala primero a estado <strong>REVISION</strong>.
              </template>
            </span>
          </div>
        </div>
      </div>

      <!-- Alertas globales -->
      <div
        v-if="mensajeGlobal"
        class="alert alert-success alert-dismissible fade show py-2 small"
        role="alert"
      >
        <i class="bi bi-check-circle me-1"></i>
        {{ mensajeGlobal }}
        <button type="button" class="btn-close btn-sm" @click="mensajeGlobal = null"></button>
      </div>

      <div
        v-if="error"
        class="alert alert-danger alert-dismissible fade show py-2 small"
        role="alert"
      >
        <i class="bi bi-exclamation-triangle me-1"></i>
        {{ error }}
        <button type="button" class="btn-close btn-sm" @click="error = null"></button>
      </div>

      <!-- Navegación por pestañas -->
      <ul class="nav nav-tabs mb-3 small fw-semibold">
        <li class="nav-item">
          <button
            type="button"
            :class="['nav-link', { active: pestanaActiva === 'datos' }]"
            @click="seleccionarPestana('datos')"
          >
            <i class="bi bi-sliders me-1"></i>
            1. Datos generales
          </button>
        </li>
        <li class="nav-item">
          <button
            type="button"
            :class="['nav-link', { active: pestanaActiva === 'ponderaciones' }]"
            @click="seleccionarPestana('ponderaciones')"
          >
            <i class="bi bi-percent me-1"></i>
            2. Ponderaciones RA/CE
          </button>
        </li>
        <li class="nav-item">
          <button
            type="button"
            :class="['nav-link', { active: pestanaActiva === 'unidades' }]"
            @click="seleccionarPestana('unidades')"
          >
            <i class="bi bi-journal-bookmark me-1"></i>
            3. Unidades didácticas
          </button>
        </li>
        <li class="nav-item">
          <button
            type="button"
            :class="['nav-link', { active: pestanaActiva === 'ranuras' }]"
            @click="seleccionarPestana('ranuras')"
          >
            <i class="bi bi-file-text me-1"></i>
            4. Apartados textuales
            <span class="badge bg-secondary ms-1">
              {{ ranurasCompletadas }}/{{ programacion.ranuras.length }}
            </span>
          </button>
        </li>
        <li class="nav-item">
          <button
            type="button"
            :class="['nav-link', { active: pestanaActiva === 'recursos' }]"
            @click="seleccionarPestana('recursos')"
          >
            <i class="bi bi-book me-1"></i>
            5. Recursos
            <span class="badge bg-secondary ms-1">{{ programacion.recursos.length }}</span>
          </button>
        </li>
      </ul>

      <!-- Contenido de la pestaña activa -->
      <TabDatosGenerales
        v-if="pestanaActiva === 'datos'"
        :programacion="programacion"
        :solo-lectura="!esEditable"
        @actualizada="onProgramacionActualizada"
        @cambio-pendiente="(pendiente) => (hayCambiosSinGuardar = pendiente)"
      />

      <TabPonderaciones
        v-else-if="pestanaActiva === 'ponderaciones'"
        :programacion="programacion"
        :solo-lectura="!esEditable"
        @cambio-pendiente="(pendiente) => (hayCambiosSinGuardar = pendiente)"
      />

      <TabUnidades
        v-else-if="pestanaActiva === 'unidades'"
        :programacion="programacion"
        :solo-lectura="!esEditable"
        @cambio-pendiente="(pendiente) => (hayCambiosSinGuardar = pendiente)"
      />

      <TabRanuras
        v-else-if="pestanaActiva === 'ranuras'"
        :programacion="programacion"
        :solo-lectura="!esEditable"
        @actualizada="onProgramacionActualizada"
        @cambio-pendiente="(pendiente) => (hayCambiosSinGuardar = pendiente)"
      />

      <TabRecursos
        v-else-if="pestanaActiva === 'recursos'"
        :programacion="programacion"
        :solo-lectura="!esEditable"
        @actualizada="onProgramacionActualizada"
        @cambio-pendiente="(pendiente) => (hayCambiosSinGuardar = pendiente)"
      />

      <!-- Modal cambio de estado -->
      <CambiarEstadoModal
        v-if="mostrarModalEstado"
        :programacion="programacion"
        @cerrar="mostrarModalEstado = false"
        @actualizada="onEstadoActualizado"
      />

      <!-- Modal exportación calificador Moodle -->
      <ExportarMoodleModal
        v-if="modoExportacionMoodle"
        :programacion="programacion"
        :borrador="modoExportacionMoodle === 'BORRADOR'"
        @cerrar="modoExportacionMoodle = null"
      />
    </template>
  </div>
</template>