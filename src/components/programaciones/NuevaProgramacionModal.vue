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
  PoliticaRedondeoCatalogo,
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
const politicasRedondeo = ref<PoliticaRedondeoCatalogo[]>([]);
const ciclosDisponibles = ref<CicloCatalogo[]>([]);
const modulosDisponibles = ref<ModuloResumenCatalogo[]>([]);

const modalBodyRef = ref<HTMLElement | null>(null);

interface ModuloSeleccionadoForm {
  seleccionado: boolean;
  orden: number | null;
  horasSemanales: number | null;
  horasCentro: number | null;
}

const form = reactive({
  idCentro: null as number | null,
  idDepartamento: null as number | null,
  idModalidad: null as number | null,
  idPoliticaRedondeoRa: null as number | null,
  decimalesRa: 2 as number | null,
  idPoliticaRedondeoModulo: null as number | null,
  decimalesModulo: null as number | null,
  exigeMinimoTodosRa: true,
  notaMinimaSuperacionRa: 5,
  notaMaximaSiFallaRa: 4 as number | null,
  guardaRaOrdinaria: true,
  guardaRaExtraordinaria: true,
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

const politicaRaSeleccionada = computed(
  () => politicasRedondeo.value.find((p) => p.id === form.idPoliticaRedondeoRa) ?? null,
);

const politicaModuloSeleccionada = computed(
  () => politicasRedondeo.value.find((p) => p.id === form.idPoliticaRedondeoModulo) ?? null,
);

watch(
  () => politicaRaSeleccionada.value?.requiereDecimales,
  (requiere) => {
    if (requiere && (form.decimalesRa === null || form.decimalesRa === undefined)) {
      form.decimalesRa = 2;
    } else if (!requiere) {
      form.decimalesRa = null;
    }
  },
);

watch(
  () => politicaModuloSeleccionada.value?.requiereDecimales,
  (requiere) => {
    if (requiere && (form.decimalesModulo === null || form.decimalesModulo === undefined)) {
      form.decimalesModulo = 2;
    } else if (!requiere) {
      form.decimalesModulo = null;
    }
  },
);

watch(
  () => form.exigeMinimoTodosRa,
  (exige) => {
    if (exige && (form.notaMaximaSiFallaRa === null || form.notaMaximaSiFallaRa === undefined)) {
      form.notaMaximaSiFallaRa = 4;
    } else if (!exige) {
      form.notaMaximaSiFallaRa = null;
    }
  },
);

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
      catalogosApi.listarPoliticasRedondeo(),
    ]);

    centros.value = listaCentros;
    modalidades.value = listaModalidades;
    regimenes.value = listaRegimenes;
    politicasRedondeo.value = listaPoliticas;

    if (listaCentros.length > 0) {
      form.idCentro = listaCentros[0]!.id;
    }
    if (listaModalidades.length > 0) {
      form.idModalidad = listaModalidades[0]!.id;
    }
    if (listaPoliticas.length > 0) {
      const sinRedondeo = listaPoliticas.find((p) => p.codigo === 'SIN_REDONDEO') ?? listaPoliticas[0]!;
      const redondeo05 = listaPoliticas.find((p) => p.codigo === 'REDONDEO_05') ?? listaPoliticas[0]!;

      form.idPoliticaRedondeoRa = sinRedondeo.id;
      form.decimalesRa = sinRedondeo.requiereDecimales ? 2 : null;

      form.idPoliticaRedondeoModulo = redondeo05.id;
      form.decimalesModulo = redondeo05.requiereDecimales ? 2 : null;
    }
    if (listaRegimenes.length > 0) {
      form.idsRegimenes = [listaRegimenes[0]!.id];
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
          form.idDepartamento = listaDepts[0]!.id;
        }
      } else if (listaDepts.length === 1) {
        form.idDepartamento = listaDepts[0]!.id;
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
      for (const mod of ordenados) {
        actualizado[mod.id] = previo[mod.id] ?? {
          seleccionado: false,
          orden: null,
          horasSemanales: null,
          horasCentro: mod.horasTotales ?? null,
        };
      }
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

function calcularSiguienteOrden(): number {
  let maxOrden = 0;
  for (const fila of Object.values(modulosForm.value)) {
    if (fila.seleccionado && fila.orden !== null && fila.orden > maxOrden) {
      maxOrden = fila.orden;
    }
  }
  return maxOrden + 1;
}

function alCambiarSeleccionModulo(idModulo: number): void {
  const fila = modulosForm.value[idModulo];
  if (!fila) return;
  if (fila.seleccionado) {
    if (fila.orden === null || fila.orden < 1) {
      fila.orden = calcularSiguienteOrden();
    }
  } else {
    fila.orden = null;
  }
}

function calcularHorasFfe(mod: ModuloResumenCatalogo): number {
  const fila = modulosForm.value[mod.id];
  const totales = mod.horasTotales ?? 0;
  if (
    !fila ||
    fila.horasCentro === null ||
    (fila.horasCentro as unknown) === '' ||
    Number.isNaN(Number(fila.horasCentro))
  ) {
    return 0;
  }
  return Math.max(0, totales - Number(fila.horasCentro));
}

const modulosFiltradosPorCurso = computed(() =>
  modulosDisponibles.value.filter((m) => m.curso === form.curso),
);

const otrosModulosDisponibles = computed(() =>
  modulosDisponibles.value.filter((m) => m.curso !== form.curso),
);

async function mostrarErrorFormulario(mensaje: string): Promise<void> {
  error.value = mensaje;
  await nextTick();
  modalBodyRef.value?.scrollTo({ top: 0, behavior: 'smooth' });
}

async function guardar(): Promise<void> {
  error.value = null;

  if (
    !form.idCentro ||
    !form.idDepartamento ||
    !form.idModalidad ||
    !form.idPoliticaRedondeoRa ||
    !form.idPoliticaRedondeoModulo
  ) {
    await mostrarErrorFormulario('Completa todos los campos obligatorios de contexto académico.');
    return;
  }
  if (!form.titulo.trim() || !form.cursoAcademico.trim()) {
    await mostrarErrorFormulario('El título y el curso académico son obligatorios.');
    return;
  }

  let decimalesRaPayload: number | null = null;
  if (politicaRaSeleccionada.value?.requiereDecimales) {
    const dec = Number(form.decimalesRa);
    if (!Number.isInteger(dec) || dec < 1 || dec > 4) {
      await mostrarErrorFormulario('Indica entre 1 y 4 decimales para el redondeo de los RAs.');
      return;
    }
    decimalesRaPayload = dec;
  }

  let decimalesModuloPayload: number | null = null;
  if (politicaModuloSeleccionada.value?.requiereDecimales) {
    const dec = Number(form.decimalesModulo);
    if (!Number.isInteger(dec) || dec < 1 || dec > 4) {
      await mostrarErrorFormulario('Indica entre 1 y 4 decimales para el redondeo del módulo.');
      return;
    }
    decimalesModuloPayload = dec;
  }

  const notaMin = Number(form.notaMinimaSuperacionRa);
  if (Number.isNaN(notaMin) || notaMin < 1 || notaMin > 10) {
    await mostrarErrorFormulario('La nota mínima de superación de RA debe estar entre 1,00 y 10,00.');
    return;
  }

  let notaMaxFallaPayload: number | null = null;
  if (form.exigeMinimoTodosRa) {
    const notaMax = Number(form.notaMaximaSiFallaRa);
    if (
      form.notaMaximaSiFallaRa === null ||
      (form.notaMaximaSiFallaRa as unknown) === '' ||
      Number.isNaN(notaMax) ||
      notaMax < 0 ||
      notaMax > 10
    ) {
      await mostrarErrorFormulario('Indica una nota máxima válida (entre 0,00 y 10,00) si falla algún RA.');
      return;
    }
    if (notaMax >= notaMin) {
      await mostrarErrorFormulario(
        'La nota máxima del módulo si falla algún RA debe ser inferior a la nota mínima de superación.',
      );
      return;
    }
    notaMaxFallaPayload = Math.round(notaMax * 100) / 100;
  }

  const seleccionadosRaw = modulosDisponibles.value.filter(
    (m) => modulosForm.value[m.id]?.seleccionado,
  );
  const ordenesUsados = new Set<number>();

  for (const mod of seleccionadosRaw) {
    const datos = modulosForm.value[mod.id]!;
    const ordenNum = Number(datos.orden);
    if (
      datos.orden === null ||
      (datos.orden as unknown) === '' ||
      !Number.isInteger(ordenNum) ||
      ordenNum < 1
    ) {
      await mostrarErrorFormulario(
        `El orden del módulo ${mod.codigo} debe ser un entero mayor o igual que 1.`,
      );
      return;
    }
    if (ordenesUsados.has(ordenNum)) {
      await mostrarErrorFormulario(
        `El número de orden ${ordenNum} está repetido entre los módulos seleccionados.`,
      );
      return;
    }
    ordenesUsados.add(ordenNum);

    if (
      datos.horasSemanales !== null &&
      (datos.horasSemanales as unknown) !== '' &&
      (Number.isNaN(Number(datos.horasSemanales)) || Number(datos.horasSemanales) < 0)
    ) {
      await mostrarErrorFormulario(
        `Las horas semanales del módulo ${mod.codigo} no pueden ser negativas.`,
      );
      return;
    }

    if (datos.horasCentro !== null && (datos.horasCentro as unknown) !== '') {
      const hCentro = Number(datos.horasCentro);
      if (Number.isNaN(hCentro) || hCentro < 0) {
        await mostrarErrorFormulario(
          `Las horas en el centro del módulo ${mod.codigo} no pueden ser negativas.`,
        );
        return;
      }
      if (mod.horasTotales !== null && mod.horasTotales !== undefined && hCentro > mod.horasTotales) {
        await mostrarErrorFormulario(
          `Las horas en el centro del módulo ${mod.codigo} (${hCentro} h) no pueden superar las horas totales del módulo (${mod.horasTotales} h).`,
        );
        return;
      }
    }
  }

  const modulosSeleccionados: ProgramacionModuloSave[] = seleccionadosRaw
    .map((m) => {
      const datos = modulosForm.value[m.id]!;
      return {
        idModulo: m.id,
        orden: Number(datos.orden),
        horasSemanales:
          datos.horasSemanales !== null &&
          (datos.horasSemanales as unknown) !== '' &&
          !Number.isNaN(Number(datos.horasSemanales))
            ? Number(datos.horasSemanales)
            : null,
        horasCentro:
          datos.horasCentro !== null &&
          (datos.horasCentro as unknown) !== '' &&
          !Number.isNaN(Number(datos.horasCentro))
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
      idPoliticaRedondeoRa: form.idPoliticaRedondeoRa,
      decimalesRa: decimalesRaPayload,
      idPoliticaRedondeoModulo: form.idPoliticaRedondeoModulo,
      decimalesModulo: decimalesModuloPayload,
      exigeMinimoTodosRa: form.exigeMinimoTodosRa,
      notaMinimaSuperacionRa: Math.round(notaMin * 100) / 100,
      notaMaximaSiFallaRa: notaMaxFallaPayload,
      guardaRaOrdinaria: form.guardaRaOrdinaria,
      guardaRaExtraordinaria: form.guardaRaExtraordinaria,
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
    await mostrarErrorFormulario(extraerMensajeErrorApi(err, 'No se pudo crear la programación.'));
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

              <div class="col-12">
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

              <!-- Bloque: Políticas de redondeo y criterios de calificación -->
              <div class="col-12">
                <div class="border rounded p-3 bg-light">
                  <div class="small fw-bold text-primary mb-2">
                    <i class="bi bi-sliders me-1"></i>
                    Políticas de redondeo y criterios de calificación
                  </div>

                  <div class="row g-2 mb-3">
                    <div :class="politicaRaSeleccionada?.requiereDecimales ? 'col-8 col-md-4' : 'col-12 col-md-6'">
                      <label class="form-label small fw-semibold mb-1">Redondeo en RAs *</label>
                      <select v-model="form.idPoliticaRedondeoRa" class="form-select form-select-sm" required>
                        <option :value="null" disabled>Selecciona...</option>
                        <option v-for="pol in politicasRedondeo" :key="pol.id" :value="pol.id">
                          {{ pol.nombre }}
                        </option>
                      </select>
                    </div>

                    <div v-if="politicaRaSeleccionada?.requiereDecimales" class="col-4 col-md-2">
                      <label class="form-label small fw-semibold mb-1">Dec. RA *</label>
                      <input
                        v-model.number="form.decimalesRa"
                        type="number"
                        min="1"
                        max="4"
                        step="1"
                        class="form-control form-control-sm"
                        required
                      />
                    </div>

                    <div :class="politicaModuloSeleccionada?.requiereDecimales ? 'col-8 col-md-4' : 'col-12 col-md-6'">
                      <label class="form-label small fw-semibold mb-1">Redondeo en Módulo *</label>
                      <select v-model="form.idPoliticaRedondeoModulo" class="form-select form-select-sm" required>
                        <option :value="null" disabled>Selecciona...</option>
                        <option v-for="pol in politicasRedondeo" :key="pol.id" :value="pol.id">
                          {{ pol.nombre }}
                        </option>
                      </select>
                    </div>

                    <div v-if="politicaModuloSeleccionada?.requiereDecimales" class="col-4 col-md-2">
                      <label class="form-label small fw-semibold mb-1">Dec. Mód. *</label>
                      <input
                        v-model.number="form.decimalesModulo"
                        type="number"
                        min="1"
                        max="4"
                        step="1"
                        class="form-control form-control-sm"
                        required
                      />
                    </div>
                  </div>

                  <div class="row g-2 align-items-end mb-2">
                    <div class="col-12 col-md-6">
                      <div class="form-check form-switch mb-1">
                        <input
                          id="modal-exige-todos-ra"
                          v-model="form.exigeMinimoTodosRa"
                          class="form-check-input"
                          type="checkbox"
                        />
                        <label class="form-check-label small fw-semibold" for="modal-exige-todos-ra">
                          Exige superar todos los RAs para aprobar el módulo
                        </label>
                      </div>
                    </div>

                    <div class="col-6 col-md-3">
                      <label class="form-label small fw-semibold mb-1">Nota mínima RA *</label>
                      <input
                        v-model.number="form.notaMinimaSuperacionRa"
                        type="number"
                        min="1"
                        max="10"
                        step="0.01"
                        class="form-control form-control-sm"
                        required
                      />
                    </div>

                    <div class="col-6 col-md-3">
                      <label class="form-label small fw-semibold mb-1">
                        Tope si falla RA {{ form.exigeMinimoTodosRa ? '*' : '' }}
                      </label>
                      <input
                        v-model.number="form.notaMaximaSiFallaRa"
                        type="number"
                        min="0"
                        max="10"
                        step="0.01"
                        class="form-control form-control-sm"
                        :disabled="!form.exigeMinimoTodosRa"
                        :required="form.exigeMinimoTodosRa"
                      />
                    </div>
                  </div>

                  <div class="d-flex flex-wrap gap-4 pt-1">
                    <div class="form-check form-switch mb-0">
                      <input
                        id="modal-guarda-ord"
                        v-model="form.guardaRaOrdinaria"
                        class="form-check-input"
                        type="checkbox"
                      />
                      <label class="form-check-label small" for="modal-guarda-ord">
                        Conservar RAs superados en ordinaria
                      </label>
                    </div>

                    <div class="form-check form-switch mb-0">
                      <input
                        id="modal-guarda-ext"
                        v-model="form.guardaRaExtraordinaria"
                        class="form-check-input"
                        type="checkbox"
                      />
                      <label class="form-check-label small" for="modal-guarda-ext">
                        Conservar RAs superados en extraordinaria
                      </label>
                    </div>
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
                        <th style="width: 75px;">Orden</th>
                        <th style="width: 90px;" class="text-end">H. Módulo</th>
                        <th style="width: 100px;">H. Sem.</th>
                        <th style="width: 100px;">H. Centro</th>
                        <th style="width: 85px;" class="text-end">H. FFE</th>
                      </tr>
                    </thead>
                    <tbody class="small">
                      <template
                        v-for="mod in [...modulosFiltradosPorCurso, ...otrosModulosDisponibles]"
                        :key="mod.id"
                      >
                        <tr
                          v-if="modulosForm[mod.id]"
                          :class="{ 'table-warning': modulosForm[mod.id]!.seleccionado }"
                        >
                          <td class="text-center">
                            <input
                              v-model="modulosForm[mod.id]!.seleccionado"
                              class="form-check-input"
                              type="checkbox"
                              @change="alCambiarSeleccionModulo(mod.id)"
                            />
                          </td>
                          <td>
                            <span class="badge bg-secondary me-1">{{ mod.curso }}º</span>
                            <strong>{{ mod.codigo }}</strong> — {{ mod.nombre }}
                            <span v-if="mod.variante" class="text-muted">({{ mod.variante }})</span>
                          </td>
                          <td>
                            <input
                              v-model.number="modulosForm[mod.id]!.orden"
                              type="number"
                              min="1"
                              class="form-control form-control-sm"
                              :disabled="!modulosForm[mod.id]!.seleccionado"
                            />
                          </td>
                          <td class="text-end text-muted fw-semibold">
                            {{ mod.horasTotales }} h
                          </td>
                          <td>
                            <input
                              v-model.number="modulosForm[mod.id]!.horasSemanales"
                              type="number"
                              step="0.5"
                              min="0"
                              class="form-control form-control-sm"
                              :disabled="!modulosForm[mod.id]!.seleccionado"
                            />
                          </td>
                          <td>
                            <input
                              v-model.number="modulosForm[mod.id]!.horasCentro"
                              type="number"
                              min="0"
                              :max="mod.horasTotales ?? undefined"
                              class="form-control form-control-sm"
                              :disabled="!modulosForm[mod.id]!.seleccionado"
                            />
                          </td>
                          <td class="text-end">
                            <span
                              :class="
                                calcularHorasFfe(mod) > 0
                                  ? 'fw-semibold text-primary'
                                  : 'text-muted'
                              "
                            >
                              {{ calcularHorasFfe(mod) }} h
                            </span>
                          </td>
                        </tr>
                      </template>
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