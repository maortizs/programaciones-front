<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { catalogosApi } from '../../../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../../../api/programaciones';
import type {
  CicloCatalogo,
  ModuloResumenCatalogo,
  OpcionCatalogo,
} from '../../../types/catalogos';
import type {
  ProgramacionDetalle,
  ProgramacionModuloSavePayload,
} from '../../../types/programaciones';

const props = defineProps<{
  programacion: ProgramacionDetalle;
  soloLectura: boolean;
}>();

const emit = defineEmits<{
  actualizada: [programacion: ProgramacionDetalle];
  cambioPendiente: [pendiente: boolean];
}>();

interface ModuloEditorForm {
  seleccionado: boolean;
  orden: number;
  horasSemanales: number | null;
  horasCentro: number | null;
}

const cargandoCatalogos = ref(true);
const cargandoModulos = ref(false);
const guardando = ref(false);
const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);

const modalidades = ref<OpcionCatalogo[]>([]);
const politicasEvaluacion = ref<OpcionCatalogo[]>([]);
const regimenes = ref<OpcionCatalogo[]>([]);
const ciclosDepartamento = ref<CicloCatalogo[]>([]);
const modulosComunes = ref<ModuloResumenCatalogo[]>([]);

const form = reactive({
  titulo: '',
  cursoAcademico: '',
  curso: 1,
  idModalidad: 0,
  idPoliticaEvaluacion: 0,
  fechaAprobacion: '',
  fechaRevision: '',
  nombreArchivo: '',
  idsCiclos: [] as number[],
  idsRegimenes: [] as number[],
});

const modulosForm = ref<Record<number, ModuloEditorForm>>({});
const inicializandoFormulario = ref(false);
const snapshotGuardado = ref('');

function serializarEstadoActual(): string {
  const modulosActivos = Object.entries(modulosForm.value)
    .filter(([, datos]) => datos.seleccionado)
    .map(([idStr, datos]) => ({
      idModulo: Number(idStr),
      orden: datos.orden ?? null,
      horasSemanales:
        datos.horasSemanales !== null && datos.horasSemanales !== ('' as unknown)
          ? Number(datos.horasSemanales)
          : null,
      horasCentro:
        datos.horasCentro !== null && datos.horasCentro !== ('' as unknown)
          ? Number(datos.horasCentro)
          : null,
    }))
    .sort((a, b) => a.idModulo - b.idModulo);

  return JSON.stringify({
    titulo: form.titulo.trim(),
    cursoAcademico: form.cursoAcademico.trim(),
    curso: Number(form.curso),
    idModalidad: form.idModalidad,
    idPoliticaEvaluacion: form.idPoliticaEvaluacion,
    fechaAprobacion: form.fechaAprobacion || null,
    fechaRevision: form.fechaRevision || null,
    nombreArchivo: form.nombreArchivo.trim() || null,
    idsCiclos: [...form.idsCiclos].sort((a, b) => a - b),
    idsRegimenes: [...form.idsRegimenes].sort((a, b) => a - b),
    modulos: modulosActivos,
  });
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
  inicializandoFormulario.value = true;

  form.titulo = prog.titulo;
  form.cursoAcademico = prog.cursoAcademico;
  form.curso = prog.curso;
  form.idModalidad = prog.idModalidad;
  form.idPoliticaEvaluacion = prog.idPoliticaEvaluacion;
  form.fechaAprobacion = prog.fechaAprobacion ?? '';
  form.fechaRevision = prog.fechaRevision ?? '';
  form.nombreArchivo = prog.nombreArchivo ?? '';
  form.idsCiclos = prog.ciclos.map((c) => c.id);
  form.idsRegimenes = prog.regimenes.map((r) => r.id);

  const estadoModulos: Record<number, ModuloEditorForm> = {};
  for (const mod of prog.modulos) {
    estadoModulos[mod.idModulo] = {
      seleccionado: true,
      orden: mod.orden,
      horasSemanales: mod.horasSemanales,
      horasCentro: mod.horasCentro,
    };
  }
  modulosForm.value = estadoModulos;
  snapshotGuardado.value = serializarEstadoActual();

  inicializandoFormulario.value = false;
}

async function cargarModulosParaCiclos(idsCiclos: number[]): Promise<void> {
  if (idsCiclos.length === 0) {
    modulosComunes.value = [];
    return;
  }

  cargandoModulos.value = true;
  try {
    const listas = await Promise.all(
      idsCiclos.map((idCiclo) => catalogosApi.listarModulos(idCiclo)),
    );
    const conjuntosRestantes = listas
      .slice(1)
      .map((lista) => new Set(lista.map((mod) => mod.id)));

    const mapaComunes = new Map<number, ModuloResumenCatalogo>();
    for (const mod of listas[0] ?? []) {
      if (conjuntosRestantes.every((idsCiclo) => idsCiclo.has(mod.id))) {
        mapaComunes.set(mod.id, mod);
      }
    }

    const ordenados = Array.from(mapaComunes.values()).sort(
      (a, b) => a.curso - b.curso || a.codigo.localeCompare(b.codigo),
    );
    modulosComunes.value = ordenados;

    const actualizado: Record<number, ModuloEditorForm> = { ...modulosForm.value };
    const guardadosEnBd = new Map(
      props.programacion.modulos.map((m) => [m.idModulo, m]),
    );

    ordenados.forEach((mod, idx) => {
      if (!actualizado[mod.id]) {
        const enBd = guardadosEnBd.get(mod.id);
        actualizado[mod.id] = enBd
          ? {
              seleccionado: true,
              orden: enBd.orden,
              horasSemanales: enBd.horasSemanales,
              horasCentro: enBd.horasCentro,
            }
          : {
              seleccionado: false,
              orden: idx + 1,
              horasSemanales: null,
              horasCentro: mod.horasTotales ?? null,
            };
      }
    });
    modulosForm.value = actualizado;
  } catch (err) {
    error.value = extraerMensajeErrorApi(
      err,
      'No se pudieron cargar los módulos comunes de los ciclos seleccionados.',
    );
  } finally {
    cargandoModulos.value = false;
  }
}

const modulosIncompatibles = computed(() => {
  if (cargandoModulos.value) return [];
  const idsPermitidos = new Set(modulosComunes.value.map((m) => m.id));
  return props.programacion.modulos.filter((m) => !idsPermitidos.has(m.idModulo));
});

const cantidadModulosSeleccionados = computed(() =>
  modulosComunes.value.filter((m) => modulosForm.value[m.id]?.seleccionado).length,
);

watch(
  () => [...form.idsCiclos],
  async (nuevosCiclos) => {
    if (inicializandoFormulario.value) return;
    await cargarModulosParaCiclos(nuevosCiclos);
  },
);

watch(
  () => props.programacion,
  async (nuevaProg) => {
    sincronizarDesdeProgramacion(nuevaProg);
    await cargarModulosParaCiclos(form.idsCiclos);
  },
);

onMounted(async () => {
  sincronizarDesdeProgramacion(props.programacion);
  cargandoCatalogos.value = true;
  error.value = null;

  try {
    const [listaModalidades, listaPoliticas, listaRegimenes, listaCiclos] = await Promise.all([
      catalogosApi.listarModalidades(),
      catalogosApi.listarPoliticasEvaluacion(),
      catalogosApi.listarRegimenes(),
      catalogosApi.listarCiclos(props.programacion.idDepartamento),
    ]);

    modalidades.value = listaModalidades;
    politicasEvaluacion.value = listaPoliticas;
    regimenes.value = listaRegimenes;
    ciclosDepartamento.value = listaCiclos;

    await cargarModulosParaCiclos(form.idsCiclos);
  } catch (err) {
    error.value = extraerMensajeErrorApi(
      err,
      'Error al cargar los catálogos de configuración general.',
    );
  } finally {
    cargandoCatalogos.value = false;
  }
});

function validarFormulario(): string | null {
  if (!form.titulo.trim()) {
    return 'El título de la programación es obligatorio.';
  }
  if (!/^\d{4}\/\d{4}$/.test(form.cursoAcademico.trim())) {
    return 'El curso académico debe tener el formato YYYY/YYYY (por ejemplo, 2026/2027).';
  }
  if (!form.idModalidad) {
    return 'Debe seleccionar una modalidad.';
  }
  if (!form.idPoliticaEvaluacion) {
    return 'Debe seleccionar una política de evaluación.';
  }
  if (form.idsCiclos.length === 0) {
    return 'Debe marcar al menos un ciclo formativo.';
  }
  if (form.idsRegimenes.length === 0) {
    return 'Debe marcar al menos un régimen de enseñanza.';
  }

  const seleccionados = modulosComunes.value.filter((m) => modulosForm.value[m.id]?.seleccionado);
  if (seleccionados.length === 0) {
    return 'Debe seleccionar al menos un módulo profesional.';
  }

  const ordenesUsados = new Set<number>();
  for (const mod of seleccionados) {
    const fila = modulosForm.value[mod.id];
    if (!fila) continue;
    if (!fila.orden || fila.orden < 1) {
      return `El orden del módulo ${mod.codigo} debe ser mayor o igual que 1.`;
    }
    if (ordenesUsados.has(fila.orden)) {
      return `El número de orden ${fila.orden} está repetido entre los módulos seleccionados.`;
    }
    ordenesUsados.add(fila.orden);

    if (fila.horasCentro !== null && fila.horasCentro < 0) {
      return `Las horas en el centro del módulo ${mod.codigo} no pueden ser negativas.`;
    }
    if (fila.horasSemanales !== null && fila.horasSemanales < 0) {
      return `Las horas semanales del módulo ${mod.codigo} no pueden ser negativas.`;
    }
  }

  return null;
}

async function guardarCambios(): Promise<void> {
  if (props.soloLectura) return;

  error.value = null;
  mensajeExito.value = null;

  const errorValidacion = validarFormulario();
  if (errorValidacion) {
    error.value = errorValidacion;
    return;
  }

  const modulosPayload: ProgramacionModuloSavePayload[] = modulosComunes.value
    .filter((mod) => modulosForm.value[mod.id]?.seleccionado)
    .map((mod) => {
      const fila = modulosForm.value[mod.id]!;
      return {
        idModulo: mod.id,
        orden: Number(fila.orden),
        horasSemanales:
          fila.horasSemanales !== null && fila.horasSemanales !== ('' as unknown)
            ? Number(fila.horasSemanales)
            : null,
        horasCentro:
          fila.horasCentro !== null && fila.horasCentro !== ('' as unknown)
            ? Number(fila.horasCentro)
            : null,
      };
    });

  guardando.value = true;
  try {
    const actualizada = await programacionesApi.actualizar(props.programacion.id, {
      idModalidad: form.idModalidad,
      idPoliticaEvaluacion: form.idPoliticaEvaluacion,
      titulo: form.titulo.trim(),
      cursoAcademico: form.cursoAcademico.trim(),
      curso: Number(form.curso),
      fechaAprobacion: form.fechaAprobacion || null,
      fechaRevision: form.fechaRevision || null,
      nombreArchivo: form.nombreArchivo.trim() || null,
      idsCiclos: [...form.idsCiclos],
      idsRegimenes: [...form.idsRegimenes],
      modulos: modulosPayload,
    });

    snapshotGuardado.value = serializarEstadoActual();
    emit('cambioPendiente', false);
    mensajeExito.value = 'Datos generales guardados correctamente.';
    emit('actualizada', actualizada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron guardar los datos generales.');
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <div class="card border-0 shadow-sm">
    <div class="card-body p-3 p-md-4">
      <div v-if="cargandoCatalogos" class="text-center py-4">
        <div class="spinner-border text-primary" role="status"></div>
        <p class="small text-muted mt-2 mb-0">Cargando configuración...</p>
      </div>

      <form v-else @submit.prevent="guardarCambios">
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

        <!-- Contexto institucional fijo -->
        <div class="row g-3 mb-3">
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-muted mb-1">Centro educativo</label>
            <input
              type="text"
              class="form-control form-control-sm bg-light"
              :value="`${programacion.nombreCentro} (${programacion.codigoCentro})`"
              readonly
              disabled
            />
          </div>
          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold text-muted mb-1">Departamento</label>
            <input
              type="text"
              class="form-control form-control-sm bg-light"
              :value="programacion.nombreDepartamento"
              readonly
              disabled
            />
          </div>
        </div>

        <hr class="my-3" />

        <!-- Identificación y normativa -->
        <div class="row g-3">
          <div class="col-12 col-lg-8">
            <label class="form-label small fw-semibold">Título de la programación *</label>
            <input
              v-model="form.titulo"
              type="text"
              class="form-control"
              :disabled="soloLectura"
              required
            />
          </div>

          <div class="col-6 col-lg-2">
            <label class="form-label small fw-semibold">Curso académico *</label>
            <input
              v-model="form.cursoAcademico"
              type="text"
              class="form-control"
              placeholder="2026/2027"
              :disabled="soloLectura"
              required
            />
          </div>

          <div class="col-6 col-lg-2">
            <label class="form-label small fw-semibold">Curso *</label>
            <select v-model.number="form.curso" class="form-select" :disabled="soloLectura" required>
              <option :value="1">1º curso</option>
              <option :value="2">2º curso</option>
              <option :value="3">3º curso</option>
            </select>
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold">Modalidad *</label>
            <select v-model="form.idModalidad" class="form-select" :disabled="soloLectura" required>
              <option v-for="mod in modalidades" :key="mod.id" :value="mod.id">
                {{ mod.nombre }}
              </option>
            </select>
          </div>

          <div class="col-12 col-md-6">
            <label class="form-label small fw-semibold">Política de evaluación *</label>
            <select
              v-model="form.idPoliticaEvaluacion"
              class="form-select"
              :disabled="soloLectura"
              required
            >
              <option v-for="pol in politicasEvaluacion" :key="pol.id" :value="pol.id">
                {{ pol.nombre }}
              </option>
            </select>
          </div>

          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold">Fecha de aprobación</label>
            <input
              v-model="form.fechaAprobacion"
              type="date"
              class="form-control"
              :disabled="soloLectura"
            />
          </div>

          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold">Fecha de revisión</label>
            <input
              v-model="form.fechaRevision"
              type="date"
              class="form-control"
              :disabled="soloLectura"
            />
          </div>

          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold">Nombre de archivo Word (opcional)</label>
            <input
              v-model="form.nombreArchivo"
              type="text"
              class="form-control"
              placeholder="Ej. PD_DAM1_PROG_2627.docx"
              :disabled="soloLectura"
            />
          </div>

          <!-- Regímenes y Ciclos -->
          <div class="col-12 col-md-5">
            <label class="form-label small fw-semibold">Régimen de enseñanza *</label>
            <div class="border rounded p-2 bg-light d-flex flex-wrap gap-3">
              <div v-for="reg in regimenes" :key="reg.id" class="form-check mb-0">
                <input
                  :id="`edit-reg-${reg.id}`"
                  v-model="form.idsRegimenes"
                  class="form-check-input"
                  type="checkbox"
                  :value="reg.id"
                  :disabled="soloLectura"
                />
                <label class="form-check-label small" :for="`edit-reg-${reg.id}`">
                  {{ reg.nombre }}
                </label>
              </div>
            </div>
          </div>

          <div class="col-12 col-md-7">
            <label class="form-label small fw-semibold">Ciclos formativos *</label>
            <div class="border rounded p-2 bg-light d-flex flex-wrap gap-3">
              <div v-for="ciclo in ciclosDepartamento" :key="ciclo.id" class="form-check mb-0">
                <input
                  :id="`edit-ciclo-${ciclo.id}`"
                  v-model="form.idsCiclos"
                  class="form-check-input"
                  type="checkbox"
                  :value="ciclo.id"
                  :disabled="soloLectura"
                />
                <label class="form-check-label small" :for="`edit-ciclo-${ciclo.id}`">
                  <strong>{{ ciclo.siglas }}</strong> — {{ ciclo.nombre }}
                </label>
              </div>
            </div>
          </div>

          <!-- Tabla de módulos -->
          <div class="col-12">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-1 mb-1">
              <label class="form-label small fw-semibold mb-0">
                Módulos profesionales incluidos *
              </label>
              <span class="badge bg-light text-dark border">
                {{ cantidadModulosSeleccionados }} seleccionado(s)
              </span>
            </div>

            <div v-if="form.idsCiclos.length > 1" class="form-text small mt-0 mb-2">
              Al seleccionar varios ciclos se muestran únicamente los módulos comunes a todos ellos.
            </div>

            <div
              v-if="modulosIncompatibles.length > 0"
              class="alert alert-warning py-2 small mb-2"
            >
              <i class="bi bi-exclamation-triangle me-1"></i>
              Los siguientes módulos estaban vinculados anteriormente pero no son comunes a la selección actual de ciclos y se desvincularán al guardar (si no tienen unidades didácticas):
              <strong>{{ modulosIncompatibles.map((m) => `${m.codigo} - ${m.nombre}`).join(', ') }}</strong>.
            </div>

            <div v-if="cargandoModulos" class="small text-muted py-2">
              Cargando módulos disponibles...
            </div>
            <div
              v-else-if="form.idsCiclos.length === 0"
              class="small text-muted border rounded p-2 bg-light"
            >
              Selecciona al menos un ciclo formativo para configurar los módulos.
            </div>
            <div
              v-else-if="modulosComunes.length === 0"
              class="small text-warning-emphasis border border-warning rounded p-2 bg-warning-subtle"
            >
              Los ciclos formativos marcados no comparten ningún módulo profesional.
            </div>
            <div v-else class="table-responsive border rounded">
              <table class="table table-sm align-middle mb-0 small">
                <thead class="table-light">
                  <tr>
                    <th style="width: 36px;"></th>
                    <th>Módulo</th>
                    <th style="width: 90px;">Orden</th>
                    <th style="width: 120px;">Horas sem.</th>
                    <th style="width: 125px;">Horas centro</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="mod in modulosComunes"
                    :key="mod.id"
                    :class="{ 'table-active': modulosForm[mod.id]?.seleccionado }"
                  >
                    <td class="text-center">
                      <input
                        v-if="modulosForm[mod.id]"
                        v-model="modulosForm[mod.id]!.seleccionado"
                        class="form-check-input"
                        type="checkbox"
                        :disabled="soloLectura"
                      />
                    </td>
                    <td>
                      <div class="fw-semibold">{{ mod.codigo }} — {{ mod.nombre }}</div>
                      <div class="text-muted" style="font-size: 0.75rem;">
                        {{ mod.curso }}º curso
                        <span v-if="mod.horasTotales"> · {{ mod.horasTotales }} h totales</span>
                        <span v-if="mod.variante"> · {{ mod.variante }}</span>
                      </div>
                    </td>
                    <td>
                      <input
                        v-if="modulosForm[mod.id]"
                        v-model.number="modulosForm[mod.id]!.orden"
                        type="number"
                        min="1"
                        class="form-control form-control-sm"
                        :disabled="soloLectura || !modulosForm[mod.id]!.seleccionado"
                      />
                    </td>
                    <td>
                      <input
                        v-if="modulosForm[mod.id]"
                        v-model.number="modulosForm[mod.id]!.horasSemanales"
                        type="number"
                        step="0.5"
                        min="0"
                        class="form-control form-control-sm"
                        :disabled="soloLectura || !modulosForm[mod.id]!.seleccionado"
                      />
                    </td>
                    <td>
                      <input
                        v-if="modulosForm[mod.id]"
                        v-model.number="modulosForm[mod.id]!.horasCentro"
                        type="number"
                        min="0"
                        class="form-control form-control-sm"
                        :disabled="soloLectura || !modulosForm[mod.id]!.seleccionado"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div
          v-if="!soloLectura"
          class="d-flex justify-content-end gap-2 pt-3 mt-4 border-top"
        >
          <button type="submit" class="btn btn-primary btn-sm" :disabled="guardando">
            <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
            <i v-else class="bi bi-floppy me-1"></i>
            Guardar datos generales
          </button>
        </div>
      </form>
    </div>
  </div>
</template>