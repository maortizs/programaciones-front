<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { catalogosApi } from '../../../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../../../api/programaciones';
import type {
  CicloCatalogo,
  ModuloResumenCatalogo,
  OpcionCatalogo,
  PoliticaRedondeoCatalogo,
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
  orden: number | null;
  horasSemanales: number | null;
  horasCentro: number | null;
}

const cargandoCatalogos = ref(true);
const cargandoModulos = ref(false);
const guardando = ref(false);
const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);

const modalidades = ref<OpcionCatalogo[]>([]);
const politicasRedondeo = ref<PoliticaRedondeoCatalogo[]>([]);
const regimenes = ref<OpcionCatalogo[]>([]);
const ciclosDepartamento = ref<CicloCatalogo[]>([]);
const modulosComunes = ref<ModuloResumenCatalogo[]>([]);

const form = reactive({
  titulo: '',
  cursoAcademico: '',
  curso: 1,
  idModalidad: 0,
  idPoliticaRedondeoRa: 0,
  decimalesRa: null as number | null,
  idPoliticaRedondeoModulo: 0,
  decimalesModulo: null as number | null,
  exigeMinimoTodosRa: true,
  notaMinimaSuperacionRa: 5,
  notaMaximaSiFallaRa: 4 as number | null,
  guardaRaOrdinaria: true,
  guardaRaExtraordinaria: true,
  fechaAprobacion: '',
  fechaRevision: '',
  nombreArchivo: '',
  idsCiclos: [] as number[],
  idsRegimenes: [] as number[],
});

const modulosForm = ref<Record<number, ModuloEditorForm>>({});
const inicializandoFormulario = ref(false);
const snapshotGuardado = ref('');

const politicaRaSeleccionada = computed(
  () => politicasRedondeo.value.find((p) => p.id === form.idPoliticaRedondeoRa) ?? null,
);

const politicaModuloSeleccionada = computed(
  () => politicasRedondeo.value.find((p) => p.id === form.idPoliticaRedondeoModulo) ?? null,
);

watch(politicaRaSeleccionada, (pol) => {
  if (!pol || inicializandoFormulario.value) return;
  if (pol.requiereDecimales && (form.decimalesRa === null || form.decimalesRa === undefined)) {
    form.decimalesRa = 2;
  } else if (!pol.requiereDecimales) {
    form.decimalesRa = null;
  }
});

watch(politicaModuloSeleccionada, (pol) => {
  if (!pol || inicializandoFormulario.value) return;
  if (pol.requiereDecimales && (form.decimalesModulo === null || form.decimalesModulo === undefined)) {
    form.decimalesModulo = 2;
  } else if (!pol.requiereDecimales) {
    form.decimalesModulo = null;
  }
});

watch(
  () => form.exigeMinimoTodosRa,
  (exige) => {
    if (inicializandoFormulario.value) return;
    if (exige && (form.notaMaximaSiFallaRa === null || form.notaMaximaSiFallaRa === undefined)) {
      form.notaMaximaSiFallaRa = 4;
    } else if (!exige) {
      form.notaMaximaSiFallaRa = null;
    }
  },
);

function normalizarNumeroSerializacion(valor: number | null | undefined): number | null {
  if (valor === null || valor === undefined || (valor as unknown) === '' || Number.isNaN(Number(valor))) {
    return null;
  }
  return Math.round(Number(valor) * 100) / 100;
}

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
    idPoliticaRedondeoRa: form.idPoliticaRedondeoRa,
    decimalesRa: normalizarNumeroSerializacion(form.decimalesRa),
    idPoliticaRedondeoModulo: form.idPoliticaRedondeoModulo,
    decimalesModulo: normalizarNumeroSerializacion(form.decimalesModulo),
    exigeMinimoTodosRa: Boolean(form.exigeMinimoTodosRa),
    notaMinimaSuperacionRa: normalizarNumeroSerializacion(form.notaMinimaSuperacionRa),
    notaMaximaSiFallaRa: form.exigeMinimoTodosRa
      ? normalizarNumeroSerializacion(form.notaMaximaSiFallaRa)
      : null,
    guardaRaOrdinaria: Boolean(form.guardaRaOrdinaria),
    guardaRaExtraordinaria: Boolean(form.guardaRaExtraordinaria),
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
  form.idPoliticaRedondeoRa = prog.idPoliticaRedondeoRa;
  form.decimalesRa = prog.decimalesRa ?? null;
  form.idPoliticaRedondeoModulo = prog.idPoliticaRedondeoModulo;
  form.decimalesModulo = prog.decimalesModulo ?? null;
  form.exigeMinimoTodosRa = Boolean(prog.exigeMinimoTodosRa);
  form.notaMinimaSuperacionRa = Number(prog.notaMinimaSuperacionRa);
  form.notaMaximaSiFallaRa =
    prog.notaMaximaSiFallaRa !== null && prog.notaMaximaSiFallaRa !== undefined
      ? Number(prog.notaMaximaSiFallaRa)
      : null;
  form.guardaRaOrdinaria = Boolean(prog.guardaRaOrdinaria);
  form.guardaRaExtraordinaria = Boolean(prog.guardaRaExtraordinaria);
  form.fechaAprobacion = prog.fechaAprobacion ?? '';
  form.fechaRevision = prog.fechaRevision ?? '';
  form.nombreArchivo = prog.nombreArchivo ?? '';
  form.idsCiclos = prog.ciclos.map((c) => c.id);
  form.idsRegimenes = prog.regimenes.map((r) => r.id);

  const estadoModulos: Record<number, ModuloEditorForm> = {};
  for (const mod of modulosComunes.value) {
    estadoModulos[mod.id] = {
      seleccionado: false,
      orden: null,
      horasSemanales: null,
      horasCentro: mod.horasTotales ?? null,
    };
  }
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

    // --- SUSTITUYE EL ANTIGUO ordenados.forEach(...) POR ESTE BUCLE ---
    for (const mod of ordenados) {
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
              orden: null,
              horasSemanales: null,
              horasCentro: mod.horasTotales ?? null,
            };
      }
    }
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

function desplazarArriba(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' });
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
      catalogosApi.listarPoliticasRedondeo(),
      catalogosApi.listarRegimenes(),
      catalogosApi.listarCiclos(props.programacion.idDepartamento),
    ]);

    modalidades.value = listaModalidades;
    politicasRedondeo.value = listaPoliticas;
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
  if (!form.idPoliticaRedondeoRa || !form.idPoliticaRedondeoModulo) {
    return 'Debe seleccionar las políticas de redondeo para los RAs y el módulo.';
  }

  if (politicaRaSeleccionada.value?.requiereDecimales) {
    const decRa = Number(form.decimalesRa);
    if (!Number.isInteger(decRa) || decRa < 1 || decRa > 4) {
      return 'Indica entre 1 y 4 decimales para el redondeo de los RAs.';
    }
  }

  if (politicaModuloSeleccionada.value?.requiereDecimales) {
    const decMod = Number(form.decimalesModulo);
    if (!Number.isInteger(decMod) || decMod < 1 || decMod > 4) {
      return 'Indica entre 1 y 4 decimales para el redondeo del módulo.';
    }
  }

  const notaMin = Number(form.notaMinimaSuperacionRa);
  if (Number.isNaN(notaMin) || notaMin < 1 || notaMin > 10) {
    return 'La nota mínima de superación de RA debe estar entre 1,00 y 10,00.';
  }

  if (form.exigeMinimoTodosRa) {
    const notaMax = Number(form.notaMaximaSiFallaRa);
    if (
      form.notaMaximaSiFallaRa === null ||
      (form.notaMaximaSiFallaRa as unknown) === '' ||
      Number.isNaN(notaMax) ||
      notaMax < 0 ||
      notaMax > 10
    ) {
      return 'Indica una nota máxima válida (entre 0,00 y 10,00) si falla algún RA.';
    }
    if (notaMax >= notaMin) {
      return 'La nota máxima del módulo si falla algún RA debe ser inferior a la nota mínima de superación.';
    }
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
    if (fila.horasCentro !== null && (fila.horasCentro as unknown) !== '') {
      const hCentro = Number(fila.horasCentro);
      if (Number.isNaN(hCentro) || hCentro < 0) {
        return `Las horas en el centro del módulo ${mod.codigo} no pueden ser negativas.`;
      }
      if (mod.horasTotales !== null && mod.horasTotales !== undefined && hCentro > mod.horasTotales) {
        return `Las horas en el centro del módulo ${mod.codigo} (${hCentro} h) no pueden superar las horas totales del módulo (${mod.horasTotales} h).`;
      }
    }
    if (fila.horasSemanales !== null && fila.horasSemanales < 0) {
      return `Las horas semanales del módulo ${mod.codigo} no pueden ser negativas.`;
    }
  }

  return null;
}

function descartarCambios(): void {
  if (props.soloLectura || !hayCambios.value) return;
  const confirmar = window.confirm(
    '¿Seguro que deseas descartar los cambios realizados en los datos generales y recuperar los valores guardados?',
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;
  sincronizarDesdeProgramacion(props.programacion);
  void cargarModulosParaCiclos(form.idsCiclos);
}

async function guardarCambios(): Promise<void> {
  if (props.soloLectura) return;

  error.value = null;
  mensajeExito.value = null;

  const errorValidacion = validarFormulario();
  if (errorValidacion) {
    error.value = errorValidacion;
    desplazarArriba();
    return;
  }

  const decimalesRaPayload = politicaRaSeleccionada.value?.requiereDecimales
    ? Number(form.decimalesRa)
    : null;

  const decimalesModuloPayload = politicaModuloSeleccionada.value?.requiereDecimales
    ? Number(form.decimalesModulo)
    : null;

  const notaMinPayload = Math.round(Number(form.notaMinimaSuperacionRa) * 100) / 100;
  const notaMaxFallaPayload = form.exigeMinimoTodosRa
    ? Math.round(Number(form.notaMaximaSiFallaRa) * 100) / 100
    : null;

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
      idPoliticaRedondeoRa: form.idPoliticaRedondeoRa,
      decimalesRa: decimalesRaPayload,
      idPoliticaRedondeoModulo: form.idPoliticaRedondeoModulo,
      decimalesModulo: decimalesModuloPayload,
      exigeMinimoTodosRa: form.exigeMinimoTodosRa,
      notaMinimaSuperacionRa: notaMinPayload,
      notaMaximaSiFallaRa: notaMaxFallaPayload,
      guardaRaOrdinaria: form.guardaRaOrdinaria,
      guardaRaExtraordinaria: form.guardaRaExtraordinaria,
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

    sincronizarDesdeProgramacion(actualizada);
    emit('cambioPendiente', false);
    mensajeExito.value = 'Datos generales guardados correctamente.';
    desplazarArriba();
    emit('actualizada', actualizada);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudieron guardar los datos generales.');
    desplazarArriba();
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

          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold">Modalidad *</label>
            <select v-model="form.idModalidad" class="form-select" :disabled="soloLectura" required>
              <option v-for="mod in modalidades" :key="mod.id" :value="mod.id">
                {{ mod.nombre }}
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

          <div class="col-12">
            <label class="form-label small fw-semibold">Nombre de archivo Word (opcional)</label>
            <input
              v-model="form.nombreArchivo"
              type="text"
              class="form-control"
              placeholder="Ej. PD_DAM1_PROG_2627.docx"
              :disabled="soloLectura"
            />
          </div>

          <!-- Políticas de redondeo y criterios de calificación -->
          <div class="col-12">
            <div class="border rounded p-3 bg-light">
              <div class="small fw-bold text-primary mb-2">
                <i class="bi bi-sliders me-1"></i>
                Políticas de redondeo y criterios de calificación
              </div>

              <div class="row g-2 mb-3">
                <div :class="politicaRaSeleccionada?.requiereDecimales ? 'col-8 col-md-4' : 'col-12 col-md-6'">
                  <label class="form-label small fw-semibold mb-1">Redondeo en RAs *</label>
                  <select
                    v-model="form.idPoliticaRedondeoRa"
                    class="form-select form-select-sm"
                    :disabled="soloLectura"
                    required
                  >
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
                    :disabled="soloLectura"
                    required
                  />
                </div>

                <div :class="politicaModuloSeleccionada?.requiereDecimales ? 'col-8 col-md-4' : 'col-12 col-md-6'">
                  <label class="form-label small fw-semibold mb-1">Redondeo en Módulo *</label>
                  <select
                    v-model="form.idPoliticaRedondeoModulo"
                    class="form-select form-select-sm"
                    :disabled="soloLectura"
                    required
                  >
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
                    :disabled="soloLectura"
                    required
                  />
                </div>
              </div>

              <div class="row g-2 align-items-end mb-2">
                <div class="col-12 col-md-6">
                  <div class="form-check form-switch mb-1">
                    <input
                      id="edit-exige-todos-ra"
                      v-model="form.exigeMinimoTodosRa"
                      class="form-check-input"
                      type="checkbox"
                      :disabled="soloLectura"
                    />
                    <label class="form-check-label small fw-semibold" for="edit-exige-todos-ra">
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
                    :disabled="soloLectura"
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
                    :disabled="soloLectura || !form.exigeMinimoTodosRa"
                    :required="form.exigeMinimoTodosRa"
                  />
                </div>
              </div>

              <div class="d-flex flex-wrap gap-4 pt-1">
                <div class="form-check form-switch mb-0">
                  <input
                    id="edit-guarda-ord"
                    v-model="form.guardaRaOrdinaria"
                    class="form-check-input"
                    type="checkbox"
                    :disabled="soloLectura"
                  />
                  <label class="form-check-label small" for="edit-guarda-ord">
                    Conservar RAs superados en ordinaria
                  </label>
                </div>

                <div class="form-check form-switch mb-0">
                  <input
                    id="edit-guarda-ext"
                    v-model="form.guardaRaExtraordinaria"
                    class="form-check-input"
                    type="checkbox"
                    :disabled="soloLectura"
                  />
                  <label class="form-check-label small" for="edit-guarda-ext">
                    Conservar RAs superados en extraordinaria
                  </label>
                </div>
              </div>
            </div>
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
                    <th style="width: 75px;">Orden</th>
                    <th style="width: 90px;" class="text-end">H. Módulo</th>
                    <th style="width: 105px;">H. Sem.</th>
                    <th style="width: 105px;">H. Centro</th>
                    <th style="width: 85px;" class="text-end">H. FFE</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="mod in modulosComunes" :key="mod.id">
                    <tr
                      v-if="modulosForm[mod.id]"
                      :class="{ 'table-active': modulosForm[mod.id]!.seleccionado }"
                    >
                      <td class="text-center">
                        <input
                          v-model="modulosForm[mod.id]!.seleccionado"
                          class="form-check-input"
                          type="checkbox"
                          :disabled="soloLectura"
                          @change="alCambiarSeleccionModulo(mod.id)"
                        />
                      </td>
                      <td>
                        <div class="fw-semibold">{{ mod.codigo }} — {{ mod.nombre }}</div>
                        <div class="text-muted" style="font-size: 0.75rem;">
                          {{ mod.curso }}º curso
                          <span v-if="mod.variante"> · {{ mod.variante }}</span>
                        </div>
                      </td>
                      <td>
                        <input
                          v-model.number="modulosForm[mod.id]!.orden"
                          type="number"
                          min="1"
                          class="form-control form-control-sm"
                          :disabled="soloLectura || !modulosForm[mod.id]!.seleccionado"
                        />
                      </td>
                      <td class="text-end text-muted fw-semibold">
                        {{ mod.horasTotales }} h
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
                          v-model.number="modulosForm[mod.id]!.horasCentro"
                          type="number"
                          min="0"
                          :max="mod.horasTotales ?? undefined"
                          class="form-control form-control-sm"
                          :disabled="soloLectura || !modulosForm[mod.id]!.seleccionado"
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

        <div
          v-if="!soloLectura"
          class="d-flex justify-content-end gap-2 pt-3 mt-4 border-top"
        >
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
            Guardar datos generales
          </button>
        </div>
      </form>
    </div>
  </div>
</template>