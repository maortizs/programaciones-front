<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { catalogosApi } from '../../../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../../../api/programaciones';
import type { RecursoCatalogo } from '../../../types/catalogos';
import type {
  ProgramacionDetalle,
  ProgramacionRecursoSavePayload,
} from '../../../types/programaciones';

const props = defineProps<{
  programacion: ProgramacionDetalle;
  soloLectura: boolean;
}>();

const emit = defineEmits<{
  actualizada: [programacion: ProgramacionDetalle];
  cambioPendiente: [pendiente: boolean];
}>();

interface RecursoAsignadoForm {
  idRecurso: number;
  tipo: string;
  nombre: string;
  descripcion: string | null;
  idModulo: number | null;
  esImprescindible: boolean;
}

const CATEGORIAS_RECURSO = [
  { valor: 'AULA_TALLER', etiqueta: 'Aula taller', orden: 1 },
  { valor: 'HARDWARE', etiqueta: 'Hardware', orden: 2 },
  { valor: 'SOFTWARE', etiqueta: 'Software', orden: 3 },
  { valor: 'PLATAFORMA_WEB', etiqueta: 'Plataforma web', orden: 4 },
  { valor: 'BIBLIOGRAFIA', etiqueta: 'Bibliografía', orden: 5 },
  { valor: 'WEBGRAFIA', etiqueta: 'Webgrafía', orden: 6 },
] as const;

const VALORES_CATEGORIA_VALIDOS = new Set<string>(
  CATEGORIAS_RECURSO.map((c) => c.valor),
);

function etiquetaCategoria(tipo: string): string {
  return CATEGORIAS_RECURSO.find((c) => c.valor === tipo)?.etiqueta ?? tipo;
}

function ordenCategoria(tipo: string): number {
  return CATEGORIAS_RECURSO.find((c) => c.valor === tipo)?.orden ?? 99;
}

const cargandoCatalogo = ref(true);
const guardando = ref(false);
const creandoRecurso = ref(false);
const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);

const catalogoGenericos = ref<RecursoCatalogo[]>([]);
const asignados = ref<RecursoAsignadoForm[]>([]);
const snapshotGuardado = ref('');

const busquedaCatalogo = ref('');
const filtroTipo = ref('');

const mostrarModalNuevo = ref(false);
const errorModal = ref<string | null>(null);
const formNuevo = reactive({
  tipo: 'SOFTWARE',
  nombre: '',
  descripcion: '',
  idModulo: null as number | null,
  esImprescindible: true,
});

const ordenModuloPorId = computed(() => {
  const mapa = new Map<number, number>();
  props.programacion.modulos.forEach((m, idx) => {
    mapa.set(m.idModulo, m.orden ?? idx + 1);
  });
  return mapa;
});

const asignadosOrdenados = computed(() =>
  [...asignados.value].sort((a, b) => {
    const ambitoA = a.idModulo === null ? 0 : (ordenModuloPorId.value.get(a.idModulo) ?? 999);
    const ambitoB = b.idModulo === null ? 0 : (ordenModuloPorId.value.get(b.idModulo) ?? 999);
    if (ambitoA !== ambitoB) {
      return ambitoA - ambitoB;
    }
    const catDiff = ordenCategoria(a.tipo) - ordenCategoria(b.tipo);
    if (catDiff !== 0) {
      return catDiff;
    }
    return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
  }),
);

function construirPayload(): ProgramacionRecursoSavePayload[] {
  return asignados.value.map((item) => ({
    idRecurso: item.idRecurso,
    idModulo: item.idModulo ?? null,
    esImprescindible: item.esImprescindible,
  }));
}

function serializarEstadoActual(): string {
  const ordenados = [...construirPayload()].sort((a, b) => a.idRecurso - b.idRecurso);
  return JSON.stringify(ordenados);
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
  asignados.value = prog.recursos.map((r) => ({
    idRecurso: r.idRecurso,
    tipo: r.tipo,
    nombre: r.nombre,
    descripcion: r.descripcion,
    idModulo: r.idModulo ?? null,
    esImprescindible: r.esImprescindible,
  }));
  snapshotGuardado.value = serializarEstadoActual();
}

watch(
  () => props.programacion,
  (nuevaProg) => {
    sincronizarDesdeProgramacion(nuevaProg);
  },
);

onMounted(async () => {
  sincronizarDesdeProgramacion(props.programacion);
  cargandoCatalogo.value = true;

  try {
    catalogoGenericos.value = await catalogosApi.listarRecursos(true);
  } catch (err) {
    error.value = extraerMensajeErrorApi(
      err,
      'No se pudo cargar el catálogo general de recursos.',
    );
  } finally {
    cargandoCatalogo.value = false;
  }
});

const idsGenericos = computed(() => new Set(catalogoGenericos.value.map((r) => r.id)));
const idsAsignados = computed(() => new Set(asignados.value.map((a) => a.idRecurso)));

const recursosCatalogoFiltrados = computed(() => {
  const termino = busquedaCatalogo.value.trim().toLowerCase();

  return catalogoGenericos.value
    .filter((r) => !idsAsignados.value.has(r.id))
    .filter((r) => !filtroTipo.value || r.tipo === filtroTipo.value)
    .filter((r) => {
      if (!termino) return true;
      const enNombre = r.nombre.toLowerCase().includes(termino);
      const enDesc = r.descripcion ? r.descripcion.toLowerCase().includes(termino) : false;
      const enTipo = etiquetaCategoria(r.tipo).toLowerCase().includes(termino);
      return enNombre || enDesc || enTipo;
    })
    .sort(
      (a, b) =>
        ordenCategoria(a.tipo) - ordenCategoria(b.tipo) ||
        a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }),
    );
});

const resumenRecursos = computed(() => {
  const total = asignados.value.length;
  const imprescindibles = asignados.value.filter((a) => a.esImprescindible).length;
  const complementarios = total - imprescindibles;
  return { total, imprescindibles, complementarios };
});

function agregarRecursoGenerico(recurso: RecursoCatalogo): void {
  if (props.soloLectura || idsAsignados.value.has(recurso.id)) return;

  asignados.value.push({
    idRecurso: recurso.id,
    tipo: recurso.tipo,
    nombre: recurso.nombre,
    descripcion: recurso.descripcion,
    idModulo: null,
    esImprescindible: true,
  });
}

function quitarRecurso(idRecurso: number): void {
  if (props.soloLectura) return;
  asignados.value = asignados.value.filter((a) => a.idRecurso !== idRecurso);
}

function desplazarArriba(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function descartarCambios(): void {
  if (props.soloLectura || !hayCambios.value) return;
  const confirmar = window.confirm(
    '¿Seguro que deseas descartar los cambios realizados en los recursos y recuperar los valores guardados?',
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;
  sincronizarDesdeProgramacion(props.programacion);
}

function abrirModalNuevoRecurso(): void {
  if (props.soloLectura) return;
  errorModal.value = null;
  formNuevo.tipo = 'SOFTWARE';
  formNuevo.nombre = '';
  formNuevo.descripcion = '';
  formNuevo.idModulo =
    props.programacion.modulos.length === 1
      ? props.programacion.modulos[0]!.idModulo
      : null;
  formNuevo.esImprescindible = true;
  mostrarModalNuevo.value = true;
}

async function crearYAsignarRecurso(): Promise<void> {
  if (props.soloLectura) return;
  errorModal.value = null;

  if (!VALORES_CATEGORIA_VALIDOS.has(formNuevo.tipo)) {
    errorModal.value = 'Debes seleccionar una categoría válida.';
    return;
  }
  if (!formNuevo.nombre.trim()) {
    errorModal.value = 'El nombre del recurso es obligatorio.';
    return;
  }

  creandoRecurso.value = true;
  try {
    if (hayCambios.value) {
      await programacionesApi.guardarRecursos(props.programacion.id, construirPayload());
    }

    const actualizada = await programacionesApi.crearRecursoEspecifico(props.programacion.id, {
      tipo: formNuevo.tipo,
      nombre: formNuevo.nombre.trim(),
      descripcion: formNuevo.descripcion.trim() || null,
      idModulo: formNuevo.idModulo,
      esImprescindible: formNuevo.esImprescindible,
    });

    mostrarModalNuevo.value = false;
    mensajeExito.value = `Recurso específico «${formNuevo.nombre.trim()}» añadido a la programación.`;
    desplazarArriba();
    emit('actualizada', actualizada);
  } catch (err) {
    errorModal.value = extraerMensajeErrorApi(
      err,
      'No se pudo dar de alta el recurso específico.',
    );
  } finally {
    creandoRecurso.value = false;
  }
}

async function guardarRecursos(): Promise<void> {
  if (props.soloLectura) return;

  error.value = null;
  mensajeExito.value = null;
  guardando.value = true;

  try {
    const actualizada = await programacionesApi.guardarRecursos(
      props.programacion.id,
      construirPayload(),
    );

    snapshotGuardado.value = serializarEstadoActual();
    emit('cambioPendiente', false);
    mensajeExito.value = 'Recursos de la programación guardados correctamente.';
    desplazarArriba();
    emit('actualizada', actualizada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron guardar los recursos.');
    desplazarArriba();
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <div>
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

    <!-- Bloque 1: Recursos vinculados a la programación -->
    <div class="card border-0 shadow-sm mb-3">
      <div
        class="card-header bg-light py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
      >
        <div class="d-flex flex-wrap align-items-center gap-2">
          <h2 class="h6 fw-bold mb-0 text-primary">
            <i class="bi bi-check2-square me-2"></i>
            Recursos asignados a la programación
          </h2>
          <span class="badge bg-primary">{{ resumenRecursos.total }}</span>
          <span v-if="resumenRecursos.total > 0" class="text-muted small">
            ({{ resumenRecursos.imprescindibles }} imprescindibles ·
            {{ resumenRecursos.complementarios }} complementarios)
          </span>
        </div>

        <div v-if="!soloLectura" class="d-flex flex-wrap gap-2">
          <button
            type="button"
            class="btn btn-outline-primary btn-sm"
            :disabled="guardando"
            @click="abrirModalNuevoRecurso"
          >
            <i class="bi bi-plus-circle me-1"></i>
            Nuevo recurso específico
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
            @click="guardarRecursos"
          >
            <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
            <i v-else class="bi bi-floppy me-1"></i>
            Guardar cambios
          </button>
        </div>
      </div>

      <div class="card-body p-3">
        <div v-if="asignadosOrdenados.length === 0" class="text-center py-4 text-muted small">
          <i class="bi bi-inbox fs-3 d-block mb-1"></i>
          Todavía no hay recursos asignados a esta programación.
          <span v-if="!soloLectura">
            Puedes añadir recursos generales del catálogo o dar de alta recursos específicos.
          </span>
        </div>

        <div v-else class="table-responsive border rounded">
          <table class="table table-sm align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th style="width: 145px;">Categoría</th>
                <th>Recurso</th>
                <th style="width: 115px;">Origen</th>
                <th style="width: 250px;">Ámbito / Módulo</th>
                <th style="width: 155px;">Carácter</th>
                <th v-if="!soloLectura" style="width: 70px;" class="text-end">Quitar</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in asignadosOrdenados" :key="item.idRecurso">
                <td>
                  <span class="badge bg-secondary">{{ etiquetaCategoria(item.tipo) }}</span>
                </td>

                <td>
                  <div class="fw-semibold">{{ item.nombre }}</div>
                  <div v-if="item.descripcion" class="text-muted" style="font-size: 0.78rem;">
                    {{ item.descripcion }}
                  </div>
                </td>

                <td>
                  <span
                    v-if="idsGenericos.has(item.idRecurso)"
                    class="badge bg-info text-dark"
                    title="Recurso compartido del catálogo general"
                  >
                    Catálogo
                  </span>
                  <span
                    v-else
                    class="badge bg-light text-dark border"
                    title="Recurso creado específicamente para esta programación"
                  >
                    Específico
                  </span>
                </td>

                <td>
                  <select
                    v-model="item.idModulo"
                    class="form-select form-select-sm"
                    :disabled="soloLectura"
                  >
                    <option :value="null">General (toda la programación)</option>
                    <option
                      v-for="mod in programacion.modulos"
                      :key="mod.idModulo"
                      :value="mod.idModulo"
                    >
                      {{ mod.codigo }} — {{ mod.nombre }}
                    </option>
                  </select>
                </td>

                <td>
                  <div class="form-check form-switch mb-0">
                    <input
                      :id="`rec-imp-${item.idRecurso}`"
                      v-model="item.esImprescindible"
                      class="form-check-input"
                      type="checkbox"
                      :disabled="soloLectura"
                    />
                    <label class="form-check-label" :for="`rec-imp-${item.idRecurso}`">
                      {{ item.esImprescindible ? 'Imprescindible' : 'Complementario' }}
                    </label>
                  </div>
                </td>

                <td v-if="!soloLectura" class="text-end">
                  <button
                    type="button"
                    class="btn btn-outline-danger btn-sm py-0 px-2"
                    title="Quitar recurso de la programación"
                    @click="quitarRecurso(item.idRecurso)"
                  >
                    <i class="bi bi-trash"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Bloque 2: Catálogo general de recursos (solo en modo edición) -->
    <div v-if="!soloLectura" class="card border-0 shadow-sm">
      <div class="card-header bg-light py-2 px-3">
        <h2 class="h6 fw-bold mb-0">
          <i class="bi bi-collection me-2"></i>
          Catálogo general de recursos
        </h2>
      </div>

      <div class="card-body p-3">
        <div v-if="cargandoCatalogo" class="text-center py-4">
          <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
          <span class="small text-muted ms-2">Cargando catálogo general...</span>
        </div>

        <template v-else>
          <div class="row g-2 align-items-center mb-3">
            <div class="col-12 col-md-7">
              <input
                v-model="busquedaCatalogo"
                type="search"
                class="form-control form-control-sm"
                placeholder="Buscar recurso general por nombre o descripción..."
              />
            </div>

            <div class="col-12 col-md-5">
              <select v-model="filtroTipo" class="form-select form-select-sm">
                <option value="">Todas las categorías</option>
                <option
                  v-for="cat in CATEGORIAS_RECURSO"
                  :key="cat.valor"
                  :value="cat.valor"
                >
                  {{ cat.etiqueta }}
                </option>
              </select>
            </div>
          </div>

          <div
            v-if="recursosCatalogoFiltrados.length === 0"
            class="text-center py-4 text-muted small border rounded bg-light"
          >
            No quedan recursos generales sin asignar que coincidan con el filtro seleccionado.
          </div>

          <div
            v-else
            class="table-responsive border rounded"
            style="max-height: 360px; overflow-y: auto;"
          >
            <table class="table table-hover table-sm align-middle mb-0 small">
              <thead class="table-light sticky-top">
                <tr>
                  <th style="width: 145px;">Categoría</th>
                  <th>Recurso</th>
                  <th style="width: 105px;" class="text-end">Acción</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="rec in recursosCatalogoFiltrados" :key="rec.id">
                  <td>
                    <span class="badge bg-light text-dark border">
                      {{ etiquetaCategoria(rec.tipo) }}
                    </span>
                  </td>
                  <td>
                    <div class="fw-semibold">{{ rec.nombre }}</div>
                    <div v-if="rec.descripcion" class="text-muted" style="font-size: 0.78rem;">
                      {{ rec.descripcion }}
                    </div>
                  </td>
                  <td class="text-end">
                    <button
                      type="button"
                      class="btn btn-outline-primary btn-sm py-0 px-2"
                      @click="agregarRecursoGenerico(rec)"
                    >
                      <i class="bi bi-plus-lg me-1"></i>Añadir
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>

    <!-- Modal: Alta de recurso específico para esta programación -->
    <template v-if="mostrarModalNuevo">
      <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true">
        <div class="modal-dialog modal-dialog-scrollable">
          <div class="modal-content border-0 shadow">
            <div class="modal-header bg-primary text-white">
              <h5 class="modal-title fs-6 fw-semibold">
                <i class="bi bi-plus-circle me-2"></i>
                Nuevo recurso específico
              </h5>
              <button
                type="button"
                class="btn-close btn-close-white"
                aria-label="Cerrar"
                :disabled="creandoRecurso"
                @click="mostrarModalNuevo = false"
              ></button>
            </div>

            <form @submit.prevent="crearYAsignarRecurso">
              <div class="modal-body">
                <div v-if="errorModal" class="alert alert-danger py-2 small" role="alert">
                  <i class="bi bi-exclamation-triangle me-1"></i>
                  {{ errorModal }}
                </div>

                <div class="row g-3">
                  <div class="col-12">
                    <label class="form-label small fw-semibold">Categoría *</label>
                    <select v-model="formNuevo.tipo" class="form-select" required>
                      <option
                        v-for="cat in CATEGORIAS_RECURSO"
                        :key="cat.valor"
                        :value="cat.valor"
                      >
                        {{ cat.etiqueta }}
                      </option>
                    </select>
                  </div>

                  <div class="col-12">
                    <label class="form-label small fw-semibold">Nombre del recurso *</label>
                    <input
                      v-model="formNuevo.nombre"
                      type="text"
                      class="form-control"
                      maxlength="150"
                      placeholder="Ej. IntelliJ IDEA Community Edition / Manual SQL..."
                      required
                    />
                  </div>

                  <div class="col-12">
                    <label class="form-label small fw-semibold">Descripción (opcional)</label>
                    <textarea
                      v-model="formNuevo.descripcion"
                      class="form-control"
                      rows="3"
                      placeholder="Versión, editorial, enlace, aula o observaciones..."
                    ></textarea>
                  </div>

                  <div class="col-12">
                    <label class="form-label small fw-semibold">Ámbito / Módulo</label>
                    <select v-model="formNuevo.idModulo" class="form-select">
                      <option :value="null">General (toda la programación)</option>
                      <option
                        v-for="mod in programacion.modulos"
                        :key="mod.idModulo"
                        :value="mod.idModulo"
                      >
                        {{ mod.codigo }} — {{ mod.nombre }}
                      </option>
                    </select>
                  </div>

                  <div class="col-12">
                    <div class="form-check form-switch">
                      <input
                        id="nuevo-rec-imprescindible"
                        v-model="formNuevo.esImprescindible"
                        class="form-check-input"
                        type="checkbox"
                      />
                      <label class="form-check-label small fw-semibold" for="nuevo-rec-imprescindible">
                        {{ formNuevo.esImprescindible ? 'Recurso imprescindible' : 'Recurso complementario' }}
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div class="modal-footer bg-light">
                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  :disabled="creandoRecurso"
                  @click="mostrarModalNuevo = false"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  class="btn btn-primary btn-sm"
                  :disabled="creandoRecurso"
                >
                  <span v-if="creandoRecurso" class="spinner-border spinner-border-sm me-1"></span>
                  Crear y añadir
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      <div class="modal-backdrop fade show"></div>
    </template>
  </div>
</template>