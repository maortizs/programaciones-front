<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { catalogosApi } from '../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../api/programaciones';
import CambiarEstadoModal from '../components/programaciones/CambiarEstadoModal.vue';
import ClonarProgramacionModal from '../components/programaciones/ClonarProgramacionModal.vue';
import ExportarMoodleModal from '../components/programaciones/ExportarMoodleModal.vue';
import NuevaProgramacionModal from '../components/programaciones/NuevaProgramacionModal.vue';
import { useAuthStore } from '../stores/auth';
import type {
  CicloCatalogo,
  ModuloResumenCatalogo,
  OpcionCatalogo,
} from '../types/catalogos';
import type {
  EstadoProgramacion,
  ProgramacionFiltros,
  ProgramacionResumen,
} from '../types/programaciones';
import {
  esProgramacionEditable,
  esProgramacionEliminable,
  mostrarDescargaBorrador,
  mostrarDescargaOficial,
  puedeCambiarEstado,
} from '../utils/programacionPermisos';

const router = useRouter();
const authStore = useAuthStore();

const cargando = ref(true);
const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);
const descargandoId = ref<number | null>(null);

const programaciones = ref<ProgramacionResumen[]>([]);
const departamentos = ref<OpcionCatalogo[]>([]);
const ciclos = ref<CicloCatalogo[]>([]);
const modulos = ref<ModuloResumenCatalogo[]>([]);

const filtros = reactive<ProgramacionFiltros>({
  cursoAcademico: '',
  idDepartamento: undefined,
  idCiclo: undefined,
  idModulo: undefined,
  estado: '',
});

const mostrarModalNueva = ref(false);
const programacionParaClonar = ref<ProgramacionResumen | null>(null);
const programacionParaEstado = ref<ProgramacionResumen | null>(null);
const exportacionMoodle = ref<{ programacion: ProgramacionResumen; borrador: boolean } | null>(null);

const hayFiltrosActivos = computed(() =>
  Boolean(
    filtros.cursoAcademico?.trim() ||
      filtros.idDepartamento ||
      filtros.idCiclo ||
      filtros.idModulo ||
      filtros.estado,
  ),
);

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

async function cargarCatalogosFiltro(): Promise<void> {
  try {
    const [listaCiclos, listaModulos, listaDepts] = await Promise.all([
      catalogosApi.listarCiclos(),
      catalogosApi.listarModulos(),
      authStore.esAdmin ? catalogosApi.listarDepartamentos() : Promise.resolve([]),
    ]);
    ciclos.value = listaCiclos;
    modulos.value = listaModulos;
    departamentos.value = listaDepts;
  } catch {
    // Los filtros auxiliares no bloquean la carga principal del listado
  }
}

async function recargarModulosFiltro(): Promise<void> {
  try {
    if (filtros.idCiclo) {
      modulos.value = await catalogosApi.listarModulos(filtros.idCiclo);
      return;
    }

    if (filtros.idDepartamento) {
      if (ciclos.value.length === 0) {
        modulos.value = [];
        return;
      }
      const listas = await Promise.all(
        ciclos.value.map((ciclo) => catalogosApi.listarModulos(ciclo.id)),
      );
      const mapaUnicos = new Map<number, ModuloResumenCatalogo>();
      for (const lista of listas) {
        for (const mod of lista) {
          mapaUnicos.set(mod.id, mod);
        }
      }
      modulos.value = Array.from(mapaUnicos.values()).sort(
        (a, b) => a.codigo.localeCompare(b.codigo) || a.nombre.localeCompare(b.nombre),
      );
      return;
    }

    modulos.value = await catalogosApi.listarModulos();
  } catch {
    // Ignorado si falla la recarga auxiliar
  }
}

watch(
  () => filtros.idDepartamento,
  async (nuevoDept) => {
    filtros.idModulo = undefined;
    try {
      ciclos.value = await catalogosApi.listarCiclos(nuevoDept);
    } catch {
      ciclos.value = [];
    }

    if (filtros.idCiclo !== undefined) {
      filtros.idCiclo = undefined;
    } else {
      await recargarModulosFiltro();
    }
  },
);

watch(
  () => filtros.idCiclo,
  async (nuevoCiclo, anteriorCiclo) => {
    if (nuevoCiclo === anteriorCiclo) return;
    filtros.idModulo = undefined;
    await recargarModulosFiltro();
  },
);

async function cargarProgramaciones(): Promise<void> {
  cargando.value = true;
  error.value = null;

  try {
    programaciones.value = await programacionesApi.listar(filtros);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron cargar las programaciones.');
  } finally {
    cargando.value = false;
  }
}

function limpiarFiltros(): void {
  filtros.cursoAcademico = '';
  filtros.idDepartamento = undefined;
  filtros.idCiclo = undefined;
  filtros.idModulo = undefined;
  filtros.estado = '';
  void cargarProgramaciones();
}

function abrirEditor(id: number): void {
  void router.push(`/programaciones/${id}`);
}

async function descargarWord(prog: ProgramacionResumen, borrador: boolean): Promise<void> {
  error.value = null;
  descargandoId.value = prog.id;

  try {
    if (borrador) {
      await programacionesApi.descargarDocxBorrador(prog.id, `borrador-${prog.id}.docx`);
    } else {
      await programacionesApi.descargarDocxOficial(prog.id, `programacion-${prog.id}.docx`);
    }
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo generar el documento Word.');
  } finally {
    descargandoId.value = null;
  }
}

async function confirmarEliminacion(prog: ProgramacionResumen): Promise<void> {
  const confirmado = window.confirm(
    `¿Seguro que deseas eliminar la programación "${prog.titulo}" (${prog.cursoAcademico})?\nEsta acción borrará también sus unidades didácticas, ponderaciones y textos asociados.`,
  );
  if (!confirmado) return;

  error.value = null;
  mensajeExito.value = null;

  try {
    await programacionesApi.eliminar(prog.id);
    mensajeExito.value = `Programación "${prog.titulo}" eliminada correctamente.`;
    await cargarProgramaciones();
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo eliminar la programación.');
  }
}

async function onProgramacionCreada(titulo: string): Promise<void> {
  mostrarModalNueva.value = false;
  mensajeExito.value = `Programación "${titulo}" creada en estado BORRADOR.`;
  await cargarProgramaciones();
}

async function onProgramacionClonada(titulo: string): Promise<void> {
  programacionParaClonar.value = null;
  mensajeExito.value = `Programación "${titulo}" clonada correctamente en estado BORRADOR.`;
  await cargarProgramaciones();
}

async function onEstadoActualizado(titulo: string, estado: EstadoProgramacion): Promise<void> {
  programacionParaEstado.value = null;
  mensajeExito.value = `El estado de "${titulo}" ha cambiado a ${estado}.`;
  await cargarProgramaciones();
}

onMounted(async () => {
  await Promise.all([cargarCatalogosFiltro(), cargarProgramaciones()]);
});
</script>

<template>
  <div>
    <!-- Cabecera responsive -->
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h1 class="h4 fw-bold mb-1">Programaciones Didácticas</h1>
        <p class="text-muted small mb-0">
          Gestión, revisión y exportación a Word y Moodle de las programaciones del departamento.
        </p>
      </div>

      <button
        type="button"
        class="btn btn-primary btn-sm"
        @click="mostrarModalNueva = true"
      >
        <i class="bi bi-plus-lg me-1"></i>
        Nueva programación
      </button>
    </div>

    <!-- Alertas de feedback -->
    <div
      v-if="mensajeExito"
      class="alert alert-success alert-dismissible fade show py-2 small"
      role="alert"
    >
      <i class="bi bi-check-circle me-1"></i>
      {{ mensajeExito }}
      <button type="button" class="btn-close btn-sm" @click="mensajeExito = null"></button>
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

    <!-- Barra de filtros responsive -->
    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body p-3">
        <form class="row g-2 align-items-end" @submit.prevent="cargarProgramaciones">
          <div class="col-12 col-sm-6 col-lg-2">
            <label class="form-label small fw-semibold mb-1">Curso académico</label>
            <input
              v-model="filtros.cursoAcademico"
              type="text"
              class="form-control form-control-sm"
              placeholder="Ej. 2026/2027"
            />
          </div>

          <div v-if="authStore.esAdmin" class="col-12 col-sm-6 col-lg-3">
            <label class="form-label small fw-semibold mb-1">Departamento</label>
            <select v-model="filtros.idDepartamento" class="form-select form-select-sm">
              <option :value="undefined">Todos los departamentos</option>
              <option v-for="dept in departamentos" :key="dept.id" :value="dept.id">
                {{ dept.nombre }}
              </option>
            </select>
          </div>

          <div class="col-12 col-sm-6 col-lg-2">
            <label class="form-label small fw-semibold mb-1">Ciclo formativo</label>
            <select v-model="filtros.idCiclo" class="form-select form-select-sm">
              <option :value="undefined">Todos los ciclos</option>
              <option v-for="ciclo in ciclos" :key="ciclo.id" :value="ciclo.id">
                {{ ciclo.siglas }} — {{ ciclo.nombre }}
              </option>
            </select>
          </div>

          <div class="col-12 col-sm-6 col-lg-3">
            <label class="form-label small fw-semibold mb-1">Módulo</label>
            <select v-model="filtros.idModulo" class="form-select form-select-sm">
              <option :value="undefined">Todos los módulos</option>
              <option v-for="mod in modulos" :key="mod.id" :value="mod.id">
                {{ mod.codigo }} — {{ mod.nombre }}
              </option>
            </select>
          </div>

          <div class="col-12 col-sm-6 col-lg-2">
            <label class="form-label small fw-semibold mb-1">Estado</label>
            <select v-model="filtros.estado" class="form-select form-select-sm">
              <option value="">Todos</option>
              <option value="BORRADOR">Borrador</option>
              <option value="REVISION">En revisión</option>
              <option value="APROBADA">Aprobada</option>
              <option value="DEFINITIVA">Definitiva</option>
            </select>
          </div>

          <div class="col-12 d-flex flex-wrap justify-content-end gap-2 mt-2">
            <button
              v-if="hayFiltrosActivos"
              type="button"
              class="btn btn-outline-secondary btn-sm"
              @click="limpiarFiltros"
            >
              <i class="bi bi-x-circle me-1"></i>
              Limpiar
            </button>
            <button type="submit" class="btn btn-primary btn-sm">
              <i class="bi bi-search me-1"></i>
              Filtrar
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Listado de programaciones -->
    <div class="card border-0 shadow-sm">
      <div v-if="cargando" class="card-body text-center py-5">
        <div class="spinner-border text-primary" role="status"></div>
        <p class="small text-muted mt-2 mb-0">Cargando programaciones...</p>
      </div>

      <div v-else-if="programaciones.length === 0" class="card-body text-center py-5">
        <i class="bi bi-folder2-open fs-1 text-muted"></i>
        <p class="fw-semibold mt-2 mb-1">No hay programaciones que coincidan</p>
        <p class="text-muted small mb-3">
          Ajusta los criterios de búsqueda o crea una nueva programación didáctica.
        </p>
        <button type="button" class="btn btn-primary btn-sm" @click="mostrarModalNueva = true">
          <i class="bi bi-plus-lg me-1"></i>
          Crear la primera programación
        </button>
      </div>

      <template v-else>
        <!-- Vista en tarjetas para móvil vertical (< md) -->
        <div class="d-md-none p-2 d-flex flex-column gap-2 bg-light">
          <div
            v-for="prog in programaciones"
            :key="`card-${prog.id}`"
            class="card border shadow-none"
          >
            <div class="card-body p-3">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <div class="fw-semibold lh-sm">{{ prog.titulo }}</div>
                  <div class="text-muted small mt-1">
                    {{ prog.cursoAcademico }} · {{ prog.curso }}º curso · {{ prog.nombreModalidad }}
                  </div>
                </div>
                <span :class="['badge text-nowrap', badgeEstadoClase(prog.estado)]">
                  {{ prog.estado }}
                </span>
              </div>

              <div class="d-flex flex-wrap gap-1 mb-2">
                <span
                  v-for="ciclo in prog.ciclos"
                  :key="ciclo.id"
                  class="badge bg-secondary"
                >
                  {{ ciclo.siglas }}
                </span>
                <span
                  v-for="mod in prog.modulos"
                  :key="mod.id"
                  class="badge bg-light text-dark border"
                >
                  {{ mod.codigo }}
                </span>
              </div>

              <div v-if="authStore.esAdmin" class="text-muted small mb-2">
                <i class="bi bi-building me-1"></i>{{ prog.nombreDepartamento }}
              </div>

              <div class="d-flex flex-wrap gap-1 pt-2 border-top">
                <button
                  type="button"
                  :class="[
                    'btn btn-sm flex-grow-1',
                    esProgramacionEditable(prog.estado) ? 'btn-primary' : 'btn-outline-primary',
                  ]"
                  @click="abrirEditor(prog.id)"
                >
                  <i
                    :class="[
                      'bi me-1',
                      esProgramacionEditable(prog.estado) ? 'bi-pencil-square' : 'bi-eye',
                    ]"
                  ></i>
                  {{ esProgramacionEditable(prog.estado) ? 'Editar' : 'Ver' }}
                </button>

                <button
                  v-if="puedeCambiarEstado(prog.estado, authStore.esAdmin)"
                  type="button"
                  class="btn btn-outline-dark btn-sm"
                  title="Cambiar estado"
                  @click="programacionParaEstado = prog"
                >
                  <i class="bi bi-arrow-repeat"></i>
                </button>

                <button
                  type="button"
                  class="btn btn-outline-dark btn-sm"
                  title="Clonar"
                  @click="programacionParaClonar = prog"
                >
                  <i class="bi bi-copy"></i>
                </button>

                <button
                  v-if="mostrarDescargaOficial(prog.estado)"
                  type="button"
                  class="btn btn-outline-success btn-sm"
                  title="Word oficial (.docx)"
                  :disabled="descargandoId === prog.id"
                  @click="descargarWord(prog, false)"
                >
                  <i class="bi bi-file-earmark-word"></i>
                </button>

                <button
                  v-if="mostrarDescargaBorrador(prog.estado)"
                  type="button"
                  class="btn btn-outline-dark btn-sm"
                  title="Word borrador (.docx)"
                  :disabled="descargandoId === prog.id"
                  @click="descargarWord(prog, true)"
                >
                  <i class="bi bi-file-earmark-text"></i>
                </button>

                <button
                  v-if="mostrarDescargaOficial(prog.estado)"
                  type="button"
                  class="btn btn-outline-primary btn-sm"
                  title="Calificador Moodle oficial (.mbz)"
                  @click="exportacionMoodle = { programacion: prog, borrador: false }"
                >
                  <i class="bi bi-mortarboard"></i>
                </button>

                <button
                  v-if="mostrarDescargaBorrador(prog.estado)"
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  title="Calificador Moodle borrador (.mbz)"
                  @click="exportacionMoodle = { programacion: prog, borrador: true }"
                >
                  <i class="bi bi-mortarboard"></i>
                </button>

                <button
                  v-if="esProgramacionEliminable(prog.estado)"
                  type="button"
                  class="btn btn-outline-danger btn-sm"
                  title="Eliminar"
                  @click="confirmarEliminacion(prog)"
                >
                  <i class="bi bi-trash"></i>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Tabla completa para móvil horizontal, tablet y escritorio (>= md) -->
        <div class="d-none d-md-block table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light small text-uppercase">
              <tr>
                <th>Programación</th>
                <th>Curso</th>
                <th>Ciclos / Régimen</th>
                <th>Módulos</th>
                <th v-if="authStore.esAdmin">Departamento</th>
                <th>Estado</th>
                <th class="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody class="small">
              <tr v-for="prog in programaciones" :key="prog.id">
                <td>
                  <div class="fw-semibold">{{ prog.titulo }}</div>
                  <div class="text-muted" style="font-size: 0.78rem;">
                    {{ prog.nombreModalidad }}
                  </div>
                </td>

                <td class="text-nowrap">
                  <div class="fw-medium">{{ prog.cursoAcademico }}</div>
                  <span class="badge bg-light text-dark border">{{ prog.curso }}º curso</span>
                </td>

                <td>
                  <div class="d-flex flex-wrap gap-1 mb-1">
                    <span
                      v-for="ciclo in prog.ciclos"
                      :key="ciclo.id"
                      class="badge bg-secondary"
                      :title="ciclo.nombre"
                    >
                      {{ ciclo.siglas }}
                    </span>
                  </div>
                  <div class="text-muted" style="font-size: 0.78rem;">
                    {{ prog.regimenes.map((r) => r.nombre).join(' · ') || 'Sin régimen' }}
                  </div>
                </td>

                <td>
                  <div v-if="prog.modulos.length === 0" class="text-muted fst-italic">
                    Sin módulos
                  </div>
                  <div v-else class="d-flex flex-column gap-1">
                    <span v-for="mod in prog.modulos" :key="mod.id">
                      <strong>{{ mod.codigo }}</strong> — {{ mod.nombre }}
                    </span>
                  </div>
                </td>

                <td v-if="authStore.esAdmin">
                  {{ prog.nombreDepartamento }}
                </td>

                <td class="text-nowrap">
                  <span :class="['badge', badgeEstadoClase(prog.estado)]">
                    {{ prog.estado }}
                  </span>
                  <div
                    v-if="prog.fechaAprobacion"
                    class="text-muted mt-1"
                    style="font-size: 0.75rem;"
                  >
                    Aprob.: {{ prog.fechaAprobacion }}
                  </div>
                  <div
                    v-if="prog.fechaRevision"
                    class="text-muted"
                    style="font-size: 0.75rem;"
                  >
                    Rev.: {{ prog.fechaRevision }}
                  </div>
                </td>

                <td class="text-end text-nowrap">
                  <div class="btn-group btn-group-sm" role="group" aria-label="Acciones programación">
                    <button
                      type="button"
                      :class="esProgramacionEditable(prog.estado) ? 'btn btn-primary' : 'btn btn-outline-primary'"
                      :title="esProgramacionEditable(prog.estado) ? 'Abrir editor' : 'Consultar programación (solo lectura)'"
                      @click="abrirEditor(prog.id)"
                    >
                      <i
                        :class="[
                          'bi',
                          esProgramacionEditable(prog.estado) ? 'bi-pencil-square' : 'bi-eye',
                        ]"
                      ></i>
                      <span class="d-none d-xl-inline ms-1">
                        {{ esProgramacionEditable(prog.estado) ? 'Editar' : 'Ver' }}
                      </span>
                    </button>

                    <button
                      v-if="puedeCambiarEstado(prog.estado, authStore.esAdmin)"
                      type="button"
                      class="btn btn-outline-dark"
                      title="Cambiar estado"
                      @click="programacionParaEstado = prog"
                    >
                      <i class="bi bi-arrow-repeat"></i>
                    </button>

                    <button
                      type="button"
                      class="btn btn-outline-dark"
                      title="Clonar programación"
                      @click="programacionParaClonar = prog"
                    >
                      <i class="bi bi-copy"></i>
                    </button>

                    <button
                      v-if="mostrarDescargaOficial(prog.estado)"
                      type="button"
                      class="btn btn-outline-success"
                      title="Descargar Word oficial (.docx)"
                      :disabled="descargandoId === prog.id"
                      @click="descargarWord(prog, false)"
                    >
                      <span
                        v-if="descargandoId === prog.id"
                        class="spinner-border spinner-border-sm"
                      ></span>
                      <i v-else class="bi bi-file-earmark-word"></i>
                    </button>

                    <button
                      v-if="mostrarDescargaBorrador(prog.estado)"
                      type="button"
                      class="btn btn-outline-dark"
                      title="Descargar Word borrador (.docx)"
                      :disabled="descargandoId === prog.id"
                      @click="descargarWord(prog, true)"
                    >
                      <i class="bi bi-file-earmark-text"></i>
                    </button>

                    <button
                      v-if="mostrarDescargaOficial(prog.estado)"
                      type="button"
                      class="btn btn-outline-primary"
                      title="Descargar calificador Moodle oficial (.mbz)"
                      @click="exportacionMoodle = { programacion: prog, borrador: false }"
                    >
                      <i class="bi bi-mortarboard"></i>
                    </button>

                    <button
                      v-if="mostrarDescargaBorrador(prog.estado)"
                      type="button"
                      class="btn btn-outline-secondary"
                      title="Descargar calificador Moodle borrador (.mbz)"
                      @click="exportacionMoodle = { programacion: prog, borrador: true }"
                    >
                      <i class="bi bi-mortarboard"></i>
                    </button>

                    <button
                      v-if="esProgramacionEliminable(prog.estado)"
                      type="button"
                      class="btn btn-outline-danger"
                      title="Eliminar borrador"
                      @click="confirmarEliminacion(prog)"
                    >
                      <i class="bi bi-trash"></i>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>

    <!-- Modales -->
    <NuevaProgramacionModal
      v-if="mostrarModalNueva"
      @cerrar="mostrarModalNueva = false"
      @creada="(p) => onProgramacionCreada(p.titulo)"
    />

    <ClonarProgramacionModal
      v-if="programacionParaClonar"
      :origen="programacionParaClonar"
      @cerrar="programacionParaClonar = null"
      @clonada="(p) => onProgramacionClonada(p.titulo)"
    />

    <CambiarEstadoModal
      v-if="programacionParaEstado"
      :programacion="programacionParaEstado"
      @cerrar="programacionParaEstado = null"
      @actualizada="(p) => onEstadoActualizado(p.titulo, p.estado)"
    />

    <ExportarMoodleModal
      v-if="exportacionMoodle"
      :programacion="exportacionMoodle.programacion"
      :borrador="exportacionMoodle.borrador"
      @cerrar="exportacionMoodle = null"
    />
  </div>
</template>