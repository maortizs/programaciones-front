<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { catalogosApi } from '../../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../../api/programaciones';
import { useAuthStore } from '../../stores/auth';
import type {
  CentroCatalogo,
  CicloCatalogo,
  ModuloResumenCatalogo,
  OpcionCatalogo,
  PoliticaEvaluacionCatalogo,
} from '../../types/catalogos';
import type { ProgramacionDetalle, ProgramacionModuloSave } from '../../types/programaciones';

const emit = defineEmits<{
  cerrar: [];
  creada: [programacion: ProgramacionDetalle];
}>();

const authStore = useAuthStore();

const cargandoCatalogos = ref(true);
const cargandoCiclos = ref(false);
const cargandoModulos = ref(false);
const guardando = ref(false);
const error = ref<string | null>(null);

const centros = ref<CentroCatalogo[]>([]);
const departamentos = ref<OpcionCatalogo[]>([]);
const modalidades = ref<OpcionCatalogo[]>([]);
const regimenes = ref<OpcionCatalogo[]>([]);
const politicas = ref<PoliticaEvaluacionCatalogo[]>([]);
const ciclosDisponibles = ref<CicloCatalogo[]>([]);
const modulosDisponibles = ref<ModuloResumenCatalogo[]>([]);

const modalBodyRef = ref<HTMLElement | null>(null);

interface ModuloSeleccionadoForm {
  seleccionado: boolean;
  orden: number;
  horasSemanales: number | null;
  horasCentro: number | null;
}

const form = reactive({
  idCentro: null as number | null,
  idDepartamento: null as number | null,
  idModalidad: null as number | null,
  idPoliticaEvaluacion: null as number | null,
  titulo: '',
  cursoAcademico: calcularCursoAcademicoActual(),
  curso: 1,
  nombreArchivo: '',
  idsCiclos: [] as number[],
  idsRegimenes: [] as number[],
});

const modulosForm = ref<Record<number, ModuloSeleccionadoForm>>({});

const idDepartamentoUsuario = computed<number | null>(() => {
  const usuario = authStore.usuario as { idDepartamento?: number; deptId?: number } | null;
  return usuario?.idDepartamento ?? usuario?.deptId ?? null;
});

function calcularCursoAcademicoActual(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth() + 1;
  const inicio = mes >= 9 ? anio : anio - 1;
  return `${inicio}/${inicio + 1}`;
}

async function cargarDatosIniciales(): Promise<void> {
  cargandoCatalogos.value = true;
  error.value = null;

  try {
    const [listaCentros, listaModalidades, listaRegimenes, listaPoliticas] = await Promise.all([
      catalogosApi.listarCentros(),
      catalogosApi.listarModalidades(),
      catalogosApi.listarRegimenes(),
      catalogosApi.listarPoliticasEvaluacion(),
    ]);

    centros.value = listaCentros;
    modalidades.value = listaModalidades;
    regimenes.value = listaRegimenes;
    politicas.value = listaPoliticas;

    if (listaCentros.length > 0) {
      form.idCentro = listaCentros[0].id;
    }
    if (listaModalidades.length > 0) {
      form.idModalidad = listaModalidades[0].id;
    }
    if (listaPoliticas.length > 0) {
      form.idPoliticaEvaluacion = listaPoliticas[0].id;
    }
    if (listaRegimenes.length > 0) {
      form.idsRegimenes = [listaRegimenes[0].id];
    }
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron cargar los catálogos maestros.');
  } finally {
    cargandoCatalogos.value = false;
  }
}

watch(
  () => form.idCentro,
  async (nuevoCentro) => {
    departamentos.value = [];
    form.idDepartamento = null;
    if (!nuevoCentro) return;

    try {
      const listaDepts = await catalogosApi.listarDepartamentos(nuevoCentro);
      departamentos.value = listaDepts;

      if (!authStore.esAdmin) {
        if (idDepartamentoUsuario.value && listaDepts.some((d) => d.id === idDepartamentoUsuario.value)) {
          form.idDepartamento = idDepartamentoUsuario.value;
        } else if (authStore.usuario?.nombreDepartamento) {
          const coincidente = listaDepts.find(
            (d) => d.nombre.toLowerCase() === authStore.usuario?.nombreDepartamento?.toLowerCase(),
          );
          if (coincidente) form.idDepartamento = coincidente.id;
        } else if (listaDepts.length === 1) {
          form.idDepartamento = listaDepts[0].id;
        }
      } else if (listaDepts.length === 1) {
        form.idDepartamento = listaDepts[0].id;
      }
    } catch (err) {
      error.value = extraerMensajeErrorApi(err, 'Error al cargar los departamentos del centro.');
    }
  },
);

watch(
  () => form.idDepartamento,
  async (nuevoDept) => {
    ciclosDisponibles.value = [];
    form.idsCiclos = [];
    modulosDisponibles.value = [];
    modulosForm.value = {};

    if (!nuevoDept) return;

    cargandoCiclos.value = true;
    try {
      ciclosDisponibles.value = await catalogosApi.listarCiclos(nuevoDept);
    } catch (err) {
      error.value = extraerMensajeErrorApi(err, 'Error al cargar los ciclos del departamento.');
    } finally {
      cargandoCiclos.value = false;
    }
  },
);

watch(
  () => [...form.idsCiclos],
  async (nuevosCiclos) => {
    if (nuevosCiclos.length === 0) {
      modulosDisponibles.value = [];
      modulosForm.value = {};
      return;
    }

    cargandoModulos.value = true;
    try {
      const listas = await Promise.all(
        nuevosCiclos.map((idCiclo) => catalogosApi.listarModulos(idCiclo)),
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
      modulosDisponibles.value = ordenados;

      const previo = modulosForm.value;
      const actualizado: Record<number, ModuloSeleccionadoForm> = {};
      ordenados.forEach((mod, idx) => {
        actualizado[mod.id] = previo[mod.id] ?? {
          seleccionado: false,
          orden: idx + 1,
          horasSemanales: null,
          horasCentro: mod.horasTotales ?? null,
        };
      });
      modulosForm.value = actualizado;
    } catch (err) {
      error.value = extraerMensajeErrorApi(
        err,
        'Error al cargar los módulos de los ciclos seleccionados.',
      );
    } finally {
      cargandoModulos.value = false;
    }
  },
);

const modulosFiltradosPorCurso = computed(() =>
  modulosDisponibles.value.filter((m) => m.curso === form.curso),
);

const otrosModulosDisponibles = computed(() =>
  modulosDisponibles.value.filter((m) => m.curso !== form.curso),
);

async function guardar(): Promise<void> {
  error.value = null;

  if (!form.idCentro || !form.idDepartamento || !form.idModalidad || !form.idPoliticaEvaluacion) {
    error.value = 'Completa todos los campos obligatorios de contexto académico.';
    await nextTick();
    modalBodyRef.value?.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (!form.titulo.trim() || !form.cursoAcademico.trim()) {
    error.value = 'El título y el curso académico son obligatorios.';
    await nextTick();
    modalBodyRef.value?.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  const modulosSeleccionados: ProgramacionModuloSave[] = modulosDisponibles.value
    .filter((m) => modulosForm.value[m.id]?.seleccionado)
    .map((m, index) => {
      const datos = modulosForm.value[m.id];
      return {
        idModulo: m.id,
        orden: datos.orden && datos.orden >= 1 ? datos.orden : index + 1,
        horasSemanales:
          datos.horasSemanales !== null && datos.horasSemanales !== undefined && !Number.isNaN(datos.horasSemanales)
            ? Number(datos.horasSemanales)
            : null,
        horasCentro:
          datos.horasCentro !== null && datos.horasCentro !== undefined && !Number.isNaN(datos.horasCentro)
            ? Number(datos.horasCentro)
            : null,
      };
    })
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));

  guardando.value = true;
  try {
    const creada = await programacionesApi.crear({
      idCentro: form.idCentro,
      idDepartamento: form.idDepartamento,
      idModalidad: form.idModalidad,
      idPoliticaEvaluacion: form.idPoliticaEvaluacion,
      titulo: form.titulo.trim(),
      cursoAcademico: form.cursoAcademico.trim(),
      curso: form.curso,
      nombreArchivo: form.nombreArchivo.trim() || null,
      idsCiclos: [...form.idsCiclos],
      idsRegimenes: [...form.idsRegimenes],
      modulos: modulosSeleccionados,
    });
    emit('creada', creada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo crear la programación.');
    await nextTick();
    modalBodyRef.value?.scrollTo({ top: 0, behavior: 'smooth' });
  } finally {
    guardando.value = false;
  }
}

onMounted(cargarDatosIniciales);
</script>

<template>
  <div class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true">
    <div class="modal-dialog modal-lg modal-dialog-scrollable">
      <div class="modal-content border-0 shadow">
        <div class="modal-header bg-primary text-white">
          <h5 class="modal-title fs-6 fw-semibold">
            <i class="bi bi-plus-circle me-2"></i>
            Nueva Programación Didáctica
          </h5>
          <button
            type="button"
            class="btn-close btn-close-white"
            aria-label="Cerrar"
            :disabled="guardando"
            @click="emit('cerrar')"
          ></button>
        </div>

        <form @submit.prevent="guardar" class="d-flex flex-column overflow-hidden">
          <div ref="modalBodyRef" class="modal-body">
            <div v-if="error" class="alert alert-danger py-2 small" role="alert">
              <i class="bi bi-exclamation-triangle me-1"></i>
              {{ error }}
            </div>

            <div v-if="cargandoCatalogos" class="text-center py-4">
              <div class="spinner-border text-primary" role="status"></div>
              <p class="small text-muted mt-2 mb-0">Cargando catálogos académicos...</p>
            </div>

            <div v-else class="row g-3">
              <div class="col-12 col-md-8">
                <label class="form-label small fw-semibold">Título de la programación *</label>
                <input
                  v-model="form.titulo"
                  type="text"
                  class="form-control"
                  placeholder="Ej. Programación de Programación (1º DAM)"
                  required
                />
              </div>

              <div class="col-12 col-sm-6 col-md-4">
                <label class="form-label small fw-semibold">Curso académico *</label>
                <input
                  v-model="form.cursoAcademico"
                  type="text"
                  class="form-control"
                  placeholder="2026/2027"
                  required
                />
              </div>

              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold">Centro educativo *</label>
                <select v-model="form.idCentro" class="form-select" required>
                  <option :value="null" disabled>Selecciona un centro...</option>
                  <option v-for="centro in centros" :key="centro.id" :value="centro.id">
                    {{ centro.nombre }} ({{ centro.codigo }})
                  </option>
                </select>
              </div>

              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold">Departamento *</label>
                <select
                  v-model="form.idDepartamento"
                  class="form-select"
                  :disabled="!authStore.esAdmin && departamentos.length <= 1"
                  required
                >
                  <option :value="null" disabled>Selecciona un departamento...</option>
                  <option v-for="dept in departamentos" :key="dept.id" :value="dept.id">
                    {{ dept.nombre }}
                  </option>
                </select>
              </div>

              <div class="col-12 col-sm-4">
                <label class="form-label small fw-semibold">Curso *</label>
                <select v-model.number="form.curso" class="form-select" required>
                  <option :value="1">1º Curso</option>
                  <option :value="2">2º Curso</option>
                  <option :value="3">3º Curso</option>
                </select>
              </div>

              <div class="col-12 col-sm-4">
                <label class="form-label small fw-semibold">Modalidad *</label>
                <select v-model="form.idModalidad" class="form-select" required>
                  <option :value="null" disabled>Selecciona...</option>
                  <option v-for="mod in modalidades" :key="mod.id" :value="mod.id">
                    {{ mod.nombre }}
                  </option>
                </select>
              </div>

              <div class="col-12 col-sm-4">
                <label class="form-label small fw-semibold">Nombre archivo salida</label>
                <input
                  v-model="form.nombreArchivo"
                  type="text"
                  class="form-control"
                  placeholder="Opcional (sin .docx)"
                />
              </div>

              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold">Política de evaluación *</label>
                <select v-model="form.idPoliticaEvaluacion" class="form-select" required>
                  <option :value="null" disabled>Selecciona política...</option>
                  <option v-for="pol in politicas" :key="pol.id" :value="pol.id">
                    {{ pol.nombre }}
                  </option>
                </select>
              </div>

              <div class="col-12 col-md-6">
                <label class="form-label small fw-semibold">Régimen / Turno</label>
                <div class="border rounded p-2 bg-light d-flex flex-wrap gap-3">
                  <div v-for="reg in regimenes" :key="reg.id" class="form-check mb-0">
                    <input
                      :id="`reg-${reg.id}`"
                      v-model="form.idsRegimenes"
                      class="form-check-input"
                      type="checkbox"
                      :value="reg.id"
                    />
                    <label class="form-check-label small" :for="`reg-${reg.id}`">
                      {{ reg.nombre }}
                    </label>
                  </div>
                </div>
              </div>

              <div class="col-12">
                <label class="form-label small fw-semibold">Ciclos formativos asociados</label>
                <div v-if="cargandoCiclos" class="small text-muted">Cargando ciclos...</div>
                <div
                  v-else-if="ciclosDisponibles.length === 0"
                  class="small text-muted border rounded p-2 bg-light"
                >
                  Selecciona un departamento con ciclos formativos configurados.
                </div>
                <div v-else class="border rounded p-2 bg-light row g-2 mx-0">
                  <div
                    v-for="ciclo in ciclosDisponibles"
                    :key="ciclo.id"
                    class="col-12 col-md-6"
                  >
                    <div class="form-check mb-0">
                      <input
                        :id="`ciclo-${ciclo.id}`"
                        v-model="form.idsCiclos"
                        class="form-check-input"
                        type="checkbox"
                        :value="ciclo.id"
                      />
                      <label class="form-check-label small" :for="`ciclo-${ciclo.id}`">
                        <strong>{{ ciclo.siglas }}</strong> — {{ ciclo.nombre }}
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              <div class="col-12">
                <label class="form-label small fw-semibold">Módulos profesionales incluidos</label>
                <div v-if="form.idsCiclos.length > 1" class="form-text small mt-0 mb-2">
                  Al seleccionar varios ciclos se muestran únicamente los módulos comunes a todos ellos.
                </div>
                <div v-if="cargandoModulos" class="small text-muted">Cargando módulos...</div>
                <div
                  v-else-if="form.idsCiclos.length === 0"
                  class="small text-muted border rounded p-2 bg-light"
                >
                  Marca al menos un ciclo formativo para seleccionar sus módulos profesionales.
                </div>
                <div
                  v-else-if="modulosDisponibles.length === 0"
                  class="small text-warning-emphasis border border-warning rounded p-2 bg-warning-subtle"
                >
                  Los ciclos formativos seleccionados no tienen módulos profesionales en común.
                </div>
                <div v-else class="table-responsive border rounded">
                  <table class="table table-sm align-middle mb-0">
                    <thead class="table-light small">
                      <tr>
                        <th style="width: 36px;"></th>
                        <th>Módulo</th>
                        <th style="width: 85px;">Orden</th>
                        <th style="width: 115px;">H. Semanales</th>
                        <th style="width: 110px;">H. Centro</th>
                      </tr>
                    </thead>
                    <tbody class="small">
                      <tr
                        v-for="mod in [...modulosFiltradosPorCurso, ...otrosModulosDisponibles]"
                        :key="mod.id"
                        :class="{ 'table-warning': modulosForm[mod.id]?.seleccionado }"
                      >
                        <td class="text-center">
                          <input
                            v-model="modulosForm[mod.id].seleccionado"
                            class="form-check-input"
                            type="checkbox"
                          />
                        </td>
                        <td>
                          <span class="badge bg-secondary me-1">{{ mod.curso }}º</span>
                          <strong>{{ mod.codigo }}</strong> — {{ mod.nombre }}
                          <span v-if="mod.variante" class="text-muted">({{ mod.variante }})</span>
                        </td>
                        <td>
                          <input
                            v-model.number="modulosForm[mod.id].orden"
                            type="number"
                            min="1"
                            class="form-control form-control-sm"
                            :disabled="!modulosForm[mod.id]?.seleccionado"
                          />
                        </td>
                        <td>
                          <input
                            v-model.number="modulosForm[mod.id].horasSemanales"
                            type="number"
                            step="0.5"
                            min="0"
                            class="form-control form-control-sm"
                            :disabled="!modulosForm[mod.id]?.seleccionado"
                          />
                        </td>
                        <td>
                          <input
                            v-model.number="modulosForm[mod.id].horasCentro"
                            type="number"
                            min="0"
                            class="form-control form-control-sm"
                            :disabled="!modulosForm[mod.id]?.seleccionado"
                          />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div class="modal-footer bg-light justify-content-between">
            <span v-if="error" class="text-danger small fw-medium">
              <i class="bi bi-exclamation-circle me-1"></i>
              Revisa el error indicado arriba.
            </span>
            <span v-else></span>

            <div class="d-flex gap-2">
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
                :disabled="guardando || cargandoCatalogos"
              >
                <span v-if="guardando" class="spinner-border spinner-border-sm me-1"></span>
                Crear programación
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
  <div class="modal-backdrop fade show"></div>
</template>