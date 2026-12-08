<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { catalogosApi } from '../../../api/catalogos';
import { extraerMensajeErrorApi, programacionesApi } from '../../../api/programaciones';
import type {
  CriterioEvaluacionCatalogo,
  InstrumentoCatalogo,
  ModuloDetalleCatalogo,
  ResultadoAprendizajeCatalogo,
} from '../../../types/catalogos';
import type {
  ContenidoNodo,
  ContenidoNodoSavePayload,
  ProgramacionDetalle,
  UnidadDidacticaDetalle,
  UnidadDidacticaResumen,
  UnidadInstrumentoSavePayload,
  UnidadRaCoberturaSavePayload,
} from '../../../types/programaciones';
import { esHtmlVacio, limpiarHtmlSeguro } from '../../../utils/htmlSanitizer';
import RichTextEditor from '../../common/RichTextEditor.vue';

const props = defineProps<{
  programacion: ProgramacionDetalle;
  soloLectura: boolean;
}>();

const emit = defineEmits<{
  cambioPendiente: [pendiente: boolean];
}>();

type SubTabUnidad = 'cabecera' | 'contenidos' | 'actividades' | 'instrumentos';

interface InstrumentoFilaForm {
  uid: number;
  idInstrumentoEvaluacion: number | null;
  idInstrumentoCalificacion: number | null;
  nombreActividad: string;
  ponderacion: number | null;
}

let contadorUid = 1;
function siguienteUid(): number {
  return contadorUid++;
}

const cargandoModulo = ref(false);
const cargandoDetalle = ref(false);
const guardandoTodo = ref(false);
const eliminando = ref(false);

const error = ref<string | null>(null);
const mensajeExito = ref<string | null>(null);
const mostrarDetalleCobertura = ref(false);
const ocultarCesCubiertos = ref(false);

const idModuloSeleccionado = ref<number | null>(null);
const detalleModuloCatalogo = ref<ModuloDetalleCatalogo | null>(null);
const instrumentosEvaluacion = ref<InstrumentoCatalogo[]>([]);
const instrumentosCalificacion = ref<InstrumentoCatalogo[]>([]);

const unidadesResumen = ref<UnidadDidacticaResumen[]>([]);
const unidadActiva = ref<UnidadDidacticaDetalle | null>(null);
const modoCreacion = ref(false);
const subTabActiva = ref<SubTabUnidad>('cabecera');

// Mapas globales por unidad del módulo para seguimiento de cobertura de CEs y RAs
const criteriosPorUnidadMap = ref<Record<number, Set<number>>>({});
const coberturasPorUnidadMap = ref<Record<number, Record<number, number>>>({});
const dualPorRaMap = ref<Record<number, { dualizado: boolean; porcentajeDual: number | null }>>({});

// Formularios de la unidad activa
const formCabecera = reactive({
  numero: 1,
  titulo: '',
  horas: 10,
  trimestre: 1,
  idsCriteriosEvaluacion: [] as number[],
  coberturasRa: {} as Record<number, number | null>,
});

const contenidosHtml = ref('');
const actividadesHtml = ref('');
const instrumentosForm = ref<InstrumentoFilaForm[]>([]);

// Instantáneas para detección de cambios pendientes por bloque
const snapCabecera = ref('');
const snapContenidos = ref('');
const snapActividades = ref('');
const snapInstrumentos = ref('');

function redondearDosDecimales(valor: number): number {
  return Math.round(valor * 100) / 100;
}

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function contenidosNodosAHtml(nodos: ContenidoNodo[]): string {
  if (!nodos || nodos.length === 0) return '';
  const ordenados = [...nodos].sort((a, b) => a.orden - b.orden);
  const items = ordenados
    .map((nodo) => {
      const textoPadre = escaparHtml(nodo.descripcion);
      const hijos = [...(nodo.subcontenidos ?? [])].sort((a, b) => a.orden - b.orden);
      if (hijos.length === 0) {
        return `<li>${textoPadre}</li>`;
      }
      const subItems = hijos.map((h) => `<li>${escaparHtml(h.descripcion)}</li>`).join('');
      return `<li>${textoPadre}<ul>${subItems}</ul></li>`;
    })
    .join('');
  return `<ul>${items}</ul>`;
}

function extraerTextoDirectoElementoLi(li: Element): string {
  let texto = '';
  for (const nodo of Array.from(li.childNodes)) {
    if (nodo.nodeType === Node.ELEMENT_NODE) {
      const tag = (nodo as Element).tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') continue;
    }
    texto += nodo.textContent ?? '';
  }
  return texto.replace(/\s+/g, ' ').trim();
}

function desplazarArriba(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function extraerSubitemsPlanos(listaEl: Element): string[] {
  const resultado: string[] = [];
  for (const li of Array.from(listaEl.children)) {
    if (li.tagName.toLowerCase() !== 'li') {
      const suelto = (li.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (suelto) resultado.push(suelto);
      continue;
    }
    const texto = extraerTextoDirectoElementoLi(li);
    if (texto) resultado.push(texto);
    for (const sub of Array.from(li.children)) {
      const tag = sub.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        resultado.push(...extraerSubitemsPlanos(sub));
      }
    }
  }
  return resultado;
}

function htmlAContenidosPayload(html: string): ContenidoNodoSavePayload[] {
  if (esHtmlVacio(html)) return [];

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const bloques: ContenidoNodoSavePayload[] = [];

  function procesarLista(listaEl: Element): void {
    const hijos = Array.from(listaEl.children);
    for (let i = 0; i < hijos.length; i++) {
      const el = hijos[i]!;
      const tag = el.tagName.toLowerCase();

      if (tag === 'li') {
        const desc = extraerTextoDirectoElementoLi(el);
        const subcontenidos: string[] = [];

        for (const sub of Array.from(el.children)) {
          const subTag = sub.tagName.toLowerCase();
          if (subTag === 'ul' || subTag === 'ol') {
            subcontenidos.push(...extraerSubitemsPlanos(sub));
          }
        }

        const siguiente = hijos[i + 1];
        if (siguiente && ['ul', 'ol'].includes(siguiente.tagName.toLowerCase())) {
          subcontenidos.push(...extraerSubitemsPlanos(siguiente));
          i++;
        }

        if (desc) {
          bloques.push({ descripcion: desc, subcontenidos });
        } else if (subcontenidos.length > 0) {
          const previo = bloques[bloques.length - 1];
          if (previo) {
            previo.subcontenidos.push(...subcontenidos);
          } else {
            for (const s of subcontenidos) {
              bloques.push({ descripcion: s, subcontenidos: [] });
            }
          }
        }
      } else if (tag === 'ul' || tag === 'ol') {
        const sueltos = extraerSubitemsPlanos(el);
        const previo = bloques[bloques.length - 1];
        if (previo) {
          previo.subcontenidos.push(...sueltos);
        } else {
          for (const s of sueltos) {
            bloques.push({ descripcion: s, subcontenidos: [] });
          }
        }
      }
    }
  }

  for (const nodo of Array.from(doc.body.childNodes)) {
    if (nodo.nodeType === Node.TEXT_NODE) {
      const lineas = (nodo.textContent ?? '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const linea of lineas) {
        bloques.push({ descripcion: linea, subcontenidos: [] });
      }
    } else if (nodo.nodeType === Node.ELEMENT_NODE) {
      const elem = nodo as Element;
      const tag = elem.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        procesarLista(elem);
      } else {
        const texto = (elem.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (texto) {
          bloques.push({ descripcion: texto, subcontenidos: [] });
        }
      }
    }
  }

  return bloques;
}

function obtenerCriteriosRa(ra: ResultadoAprendizajeCatalogo): CriterioEvaluacionCatalogo[] {
  return ra.criteriosEvaluacion ?? ra.criterios ?? [];
}

function contarCesSeleccionadosRa(ra: ResultadoAprendizajeCatalogo): number {
  const seleccionados = new Set(formCabecera.idsCriteriosEvaluacion);
  return obtenerCriteriosRa(ra).filter((ce) => seleccionados.has(ce.id)).length;
}

const idUnidadActualComparacion = computed(() =>
  modoCreacion.value ? -1 : (unidadActiva.value?.id ?? -1),
);

const otrasUnidadesPorCeMap = computed<Record<number, number[]>>(() => {
  const mapa: Record<number, number[]> = {};
  const numeroPorIdUd = new Map<number, number>();
  for (const ud of unidadesResumen.value) {
    numeroPorIdUd.set(ud.id, ud.numero);
  }

  for (const [idUdStr, conjuntoCes] of Object.entries(criteriosPorUnidadMap.value)) {
    const idUd = Number(idUdStr);
    if (idUd === idUnidadActualComparacion.value) continue;
    const numUd = numeroPorIdUd.get(idUd);
    if (numUd === undefined) continue;

    for (const idCe of conjuntoCes) {
      if (!mapa[idCe]) {
        mapa[idCe] = [];
      }
      mapa[idCe]!.push(numUd);
    }
  }

  for (const lista of Object.values(mapa)) {
    lista.sort((a, b) => a - b);
  }

  return mapa;
});

function obtenerCriteriosVisiblesRa(ra: ResultadoAprendizajeCatalogo): CriterioEvaluacionCatalogo[] {
  const todos = obtenerCriteriosRa(ra);
  if (!ocultarCesCubiertos.value) {
    return todos;
  }
  const seleccionadosActual = new Set(formCabecera.idsCriteriosEvaluacion);
  return todos.filter(
    (ce) =>
      seleccionadosActual.has(ce.id) ||
      (otrasUnidadesPorCeMap.value[ce.id]?.length ?? 0) === 0,
  );
}

const hayRasDualizadosModulo = computed(() =>
  Object.values(dualPorRaMap.value).some((d) => d.dualizado),
);

function esRaCedidoCienPorCienFfe(idRa: number): boolean {
  const dual = dualPorRaMap.value[idRa];
  return Boolean(dual?.dualizado && dual.porcentajeDual !== null && Math.round(dual.porcentajeDual * 100) === 10000);
}

const rasVisibles = computed(() => {
  const todos = detalleModuloCatalogo.value?.resultadosAprendizaje ?? [];
  if (!ocultarCesCubiertos.value) {
    return todos;
  }
  return todos.filter((ra) => {
    if (esRaCedidoCienPorCienFfe(ra.id) && contarCesSeleccionadosRa(ra) === 0) {
      return false;
    }
    return obtenerCriteriosVisiblesRa(ra).length > 0;
  });
});

const criteriosPendientesModulo = computed(() =>
  todosCriteriosModulo.value.filter(
    (ce) =>
      !idsCriteriosCubiertosModulo.value.has(ce.id) &&
      !dualPorRaMap.value[ce.raId]?.dualizado,
  ),
);

interface InfoOtraUnidadRa {
  idUnidad: number;
  numero: number;
  porcentaje: number | null;
}

function obtenerInfoOtrasUdsRa(idRa: number): {
  otrasUds: InfoOtraUnidadRa[];
  sumaCentimas: number;
  hayAlgunaDefinida: boolean;
  faltanPorcentajesEnOtras: boolean;
} {
  const raObj = detalleModuloCatalogo.value?.resultadosAprendizaje.find((r) => r.id === idRa);
  const idsCesRa = new Set(raObj ? obtenerCriteriosRa(raObj).map((ce) => ce.id) : []);

  const otrasUds: InfoOtraUnidadRa[] = [];
  let sumaCentimas = 0;
  let hayAlgunaDefinida = false;
  let faltanPorcentajesEnOtras = false;

  for (const ud of unidadesResumen.value) {
    if (ud.id === idUnidadActualComparacion.value) continue;

    const cesUd = criteriosPorUnidadMap.value[ud.id] ?? new Set<number>();
    const trabajaRa = Array.from(cesUd).some((idCe) => idsCesRa.has(idCe));
    const pctRaw = coberturasPorUnidadMap.value[ud.id]?.[idRa];
    const tienePct = pctRaw !== undefined && pctRaw !== null && !Number.isNaN(Number(pctRaw));

    if (trabajaRa || tienePct) {
      const pct = tienePct ? Number(pctRaw) : null;
      otrasUds.push({
        idUnidad: ud.id,
        numero: ud.numero,
        porcentaje: pct,
      });

      if (pct !== null) {
        hayAlgunaDefinida = true;
        sumaCentimas += Math.round(pct * 100);
      } else {
        faltanPorcentajesEnOtras = true;
      }
    }
  }

  return {
    otrasUds,
    sumaCentimas,
    hayAlgunaDefinida,
    faltanPorcentajesEnOtras,
  };
}

function mostrarCajaCoberturaRa(ra: ResultadoAprendizajeCatalogo): boolean {
  const totalCes = obtenerCriteriosRa(ra).length;
  const marcados = contarCesSeleccionadosRa(ra);
  if (marcados === 0) return false;

  // Si están todos los CEs marcados en esta UD y ninguna otra UD usa porcentajes para este RA,
  // la cobertura es del 100 % sin necesidad de pedir porcentaje.
  if (marcados >= totalCes && !obtenerInfoOtrasUdsRa(ra.id).hayAlgunaDefinida) {
    return false;
  }

  return true;
}

// Limpia coberturas de RAs que ya no tengan CEs o que pasen a cubrir el 100 % de sus CEs
watch(
  () => [...formCabecera.idsCriteriosEvaluacion],
  () => {
    if (!detalleModuloCatalogo.value) return;
    for (const ra of detalleModuloCatalogo.value.resultadosAprendizaje ?? []) {
      if (!mostrarCajaCoberturaRa(ra) && formCabecera.coberturasRa[ra.id] != null) {
        formCabecera.coberturasRa[ra.id] = null;
      }
    }
  },
);

function construirPayloadCoberturasRa(): UnidadRaCoberturaSavePayload[] {
  if (!detalleModuloCatalogo.value) return [];
  const resultado: UnidadRaCoberturaSavePayload[] = [];

  for (const ra of detalleModuloCatalogo.value.resultadosAprendizaje ?? []) {
    if (!mostrarCajaCoberturaRa(ra)) continue;
    const raw = formCabecera.coberturasRa[ra.id];
    if (raw !== null && raw !== undefined && (raw as unknown) !== '' && !Number.isNaN(Number(raw))) {
      resultado.push({
        idRa: ra.id,
        porcentaje: redondearDosDecimales(Number(raw)),
      });
    }
  }

  return resultado.sort((a, b) => a.idRa - b.idRa);
}

function resumenCoberturaRaActual(idRa: number): {
  otrasUds: InfoOtraUnidadRa[];
  usaPorcentaje: boolean;
  tieneActual: boolean;
  faltanPorcentajesEnOtras: boolean;
  totalCentimas: number;
  totalPorcentaje: number;
  restantePorcentaje: number | null;
  esValido: boolean;
} {
  const infoOtras = obtenerInfoOtrasUdsRa(idRa);
  const rawActual = formCabecera.coberturasRa[idRa];
  const tieneActual =
    rawActual !== null &&
    rawActual !== undefined &&
    (rawActual as unknown) !== '' &&
    !Number.isNaN(Number(rawActual));

  const actualCentimas = tieneActual ? Math.round(Number(rawActual) * 100) : 0;
  const usaPorcentaje = infoOtras.hayAlgunaDefinida || tieneActual;
  const totalCentimas = infoOtras.sumaCentimas + actualCentimas;
  const restanteCentimas = 10000 - infoOtras.sumaCentimas;

  return {
    otrasUds: infoOtras.otrasUds,
    usaPorcentaje,
    tieneActual,
    faltanPorcentajesEnOtras: infoOtras.faltanPorcentajesEnOtras,
    totalCentimas,
    totalPorcentaje: totalCentimas / 100,
    restantePorcentaje:
      infoOtras.hayAlgunaDefinida && restanteCentimas > 0 && restanteCentimas <= 10000
        ? restanteCentimas / 100
        : null,
    esValido:
      !usaPorcentaje ||
      (tieneActual && !infoOtras.faltanPorcentajesEnOtras && totalCentimas === 10000),
  };
}

function aplicarRestanteCoberturaRa(idRa: number, porcentaje: number): void {
  if (props.soloLectura) return;
  formCabecera.coberturasRa[idRa] = redondearDosDecimales(porcentaje);
}

// Cálculos de instrumentos de la unidad activa
const sumaInstrumentosCentimas = computed(() =>
  instrumentosForm.value.reduce((acc, fila) => {
    const num = Number(fila.ponderacion);
    if (fila.ponderacion === null || fila.ponderacion === ('' as unknown) || Number.isNaN(num)) {
      return acc;
    }
    return acc + Math.round(num * 100);
  }, 0),
);

function serializarCabecera(): string {
  return JSON.stringify({
    numero: Number(formCabecera.numero),
    titulo: formCabecera.titulo.trim(),
    horas: Number(formCabecera.horas),
    trimestre: Number(formCabecera.trimestre),
    idsCriteriosEvaluacion: [...formCabecera.idsCriteriosEvaluacion].sort((a, b) => a - b),
    coberturasRa: construirPayloadCoberturasRa(),
  });
}

function serializarContenidos(): string {
  return JSON.stringify(htmlAContenidosPayload(contenidosHtml.value));
}

function serializarActividades(): string {
  return esHtmlVacio(actividadesHtml.value) ? '' : limpiarHtmlSeguro(actividadesHtml.value);
}

function serializarInstrumentos(): string {
  return JSON.stringify(
    instrumentosForm.value.map((f) => ({
      idInstrumentoEvaluacion: f.idInstrumentoEvaluacion,
      idInstrumentoCalificacion: f.idInstrumentoCalificacion,
      nombreActividad: f.nombreActividad.trim() || null,
      ponderacion:
        f.ponderacion !== null &&
        f.ponderacion !== ('' as unknown) &&
        !Number.isNaN(Number(f.ponderacion))
          ? redondearDosDecimales(Number(f.ponderacion))
          : null,
    })),
  );
}

const cambiosCabecera = computed(
  () =>
    !props.soloLectura &&
    (modoCreacion.value || unidadActiva.value !== null) &&
    snapCabecera.value !== '' &&
    serializarCabecera() !== snapCabecera.value,
);

const cambiosContenidos = computed(
  () =>
    !props.soloLectura &&
    (modoCreacion.value || unidadActiva.value !== null) &&
    snapContenidos.value !== '' &&
    serializarContenidos() !== snapContenidos.value,
);

const cambiosActividades = computed(
  () =>
    !props.soloLectura &&
    (modoCreacion.value || unidadActiva.value !== null) &&
    serializarActividades() !== snapActividades.value,
);

const cambiosInstrumentos = computed(
  () =>
    !props.soloLectura &&
    (modoCreacion.value || unidadActiva.value !== null) &&
    snapInstrumentos.value !== '' &&
    serializarInstrumentos() !== snapInstrumentos.value,
);

const hayCambios = computed(
  () =>
    cambiosCabecera.value ||
    cambiosContenidos.value ||
    cambiosActividades.value ||
    cambiosInstrumentos.value,
);

watch(
  hayCambios,
  (pendiente) => {
    emit('cambioPendiente', pendiente);
  },
  { immediate: true },
);

const totalBloquesContenidos = computed(
  () => htmlAContenidosPayload(contenidosHtml.value).length,
);

const moduloProgramacionActual = computed(
  () => props.programacion.modulos.find((m) => m.idModulo === idModuloSeleccionado.value) ?? null,
);

const horasObjetivoModulo = computed(() => {
  const pm = moduloProgramacionActual.value;
  if (pm?.horasCentro !== null && pm?.horasCentro !== undefined) {
    return pm.horasCentro;
  }
  return detalleModuloCatalogo.value?.horasTotales ?? 0;
});

const horasAsignadasUnidades = computed(() =>
  unidadesResumen.value.reduce((acc, ud) => acc + (ud.horas || 0), 0),
);

const todosCriteriosModulo = computed(() => {
  if (!detalleModuloCatalogo.value) return [];
  return (detalleModuloCatalogo.value.resultadosAprendizaje ?? []).flatMap((ra) =>
    obtenerCriteriosRa(ra).map((ce) => ({
      ...ce,
      raId: ra.id,
      raCodigo: ra.codigo,
      raDescripcion: ra.descripcion,
    })),
  );
});

const idsCriteriosCubiertosModulo = computed(() => {
  const cubiertos = new Set<number>();
  for (const conjunto of Object.values(criteriosPorUnidadMap.value)) {
    for (const idCe of conjunto) {
      cubiertos.add(idCe);
    }
  }
  return cubiertos;
});

const sumaInstrumentosTotal = computed(() => sumaInstrumentosCentimas.value / 100);
const esSumaInstrumentosValida = computed(
  () => instrumentosForm.value.length > 0 && sumaInstrumentosCentimas.value === 10000,
);

function limpiarSnapshots(): void {
  snapCabecera.value = '';
  snapContenidos.value = '';
  snapActividades.value = '';
  snapInstrumentos.value = '';
}

function aplicarDetalleUnidad(detalle: UnidadDidacticaDetalle): void {
  modoCreacion.value = false;
  unidadActiva.value = detalle;

  formCabecera.numero = detalle.numero;
  formCabecera.titulo = detalle.titulo;
  formCabecera.horas = detalle.horas;
  formCabecera.trimestre = detalle.trimestre;
  formCabecera.idsCriteriosEvaluacion = detalle.criterios.map((c) => c.idCe);

  const mapaCoberturas: Record<number, number | null> = {};
  for (const cob of detalle.coberturasRa ?? []) {
    mapaCoberturas[cob.idRa] = Number(cob.porcentaje);
  }
  formCabecera.coberturasRa = mapaCoberturas;

  contenidosHtml.value = contenidosNodosAHtml(detalle.contenidos);

  actividadesHtml.value = detalle.actividadesEnsenanzaHtml
    ? limpiarHtmlSeguro(detalle.actividadesEnsenanzaHtml)
    : '';

  instrumentosForm.value = detalle.instrumentos.map((inst) => ({
    uid: siguienteUid(),
    idInstrumentoEvaluacion: inst.idInstrumentoEvaluacion,
    idInstrumentoCalificacion: inst.idInstrumentoCalificacion,
    nombreActividad: inst.nombreActividad ?? '',
    ponderacion: Number(inst.ponderacion),
  }));

  criteriosPorUnidadMap.value[detalle.id] = new Set(detalle.criterios.map((c) => c.idCe));
  const cobUnidad: Record<number, number> = {};
  for (const cob of detalle.coberturasRa ?? []) {
    cobUnidad[cob.idRa] = Number(cob.porcentaje);
  }
  coberturasPorUnidadMap.value[detalle.id] = cobUnidad;

  snapCabecera.value = serializarCabecera();
  snapContenidos.value = serializarContenidos();
  snapActividades.value = serializarActividades();
  snapInstrumentos.value = serializarInstrumentos();
}

async function refrescarListaYMapasModulo(idModulo: number): Promise<void> {
  const lista = await programacionesApi.listarUnidadesModulo(props.programacion.id, idModulo);
  unidadesResumen.value = [...lista].sort((a, b) => a.numero - b.numero);

  const detalles = await Promise.all(
    unidadesResumen.value.map((u) => programacionesApi.obtenerDetalleUnidad(u.id)),
  );
  const nuevoMapaCes: Record<number, Set<number>> = {};
  const nuevoMapaCobs: Record<number, Record<number, number>> = {};

  for (const det of detalles) {
    nuevoMapaCes[det.id] = new Set(det.criterios.map((c) => c.idCe));
    const cobs: Record<number, number> = {};
    for (const c of det.coberturasRa ?? []) {
      cobs[c.idRa] = Number(c.porcentaje);
    }
    nuevoMapaCobs[det.id] = cobs;
  }

  criteriosPorUnidadMap.value = nuevoMapaCes;
  coberturasPorUnidadMap.value = nuevoMapaCobs;
}

async function cargarDatosModulo(idModulo: number, idUnidadPreferida?: number): Promise<void> {
  cargandoModulo.value = true;
  error.value = null;
  mensajeExito.value = null;
  unidadActiva.value = null;
  modoCreacion.value = false;
  limpiarSnapshots();

  try {
    const [catModulo, listaUnidades, ponderacionesMod] = await Promise.all([
      catalogosApi.obtenerModuloDetalle(idModulo),
      programacionesApi.listarUnidadesModulo(props.programacion.id, idModulo),
      programacionesApi.obtenerPonderacionesModulo(props.programacion.id, idModulo),
    ]);

    detalleModuloCatalogo.value = catModulo;
    unidadesResumen.value = [...listaUnidades].sort((a, b) => a.numero - b.numero);

    const mapaDual: Record<number, { dualizado: boolean; porcentajeDual: number | null }> = {};
    for (const raPond of ponderacionesMod.resultadosAprendizaje ?? []) {
      if (raPond.dualizado) {
        mapaDual[raPond.idRa] = {
          dualizado: true,
          porcentajeDual:
            raPond.porcentajeDual !== null && raPond.porcentajeDual !== undefined
              ? Number(raPond.porcentajeDual)
              : null,
        };
      }
    }
    dualPorRaMap.value = mapaDual;

    const detalles = await Promise.all(
      unidadesResumen.value.map((u) => programacionesApi.obtenerDetalleUnidad(u.id)),
    );
    const mapaCes: Record<number, Set<number>> = {};
    const mapaCobs: Record<number, Record<number, number>> = {};

    for (const det of detalles) {
      mapaCes[det.id] = new Set(det.criterios.map((c) => c.idCe));
      const cobs: Record<number, number> = {};
      for (const c of det.coberturasRa ?? []) {
        cobs[c.idRa] = Number(c.porcentaje);
      }
      mapaCobs[det.id] = cobs;
    }

    criteriosPorUnidadMap.value = mapaCes;
    coberturasPorUnidadMap.value = mapaCobs;

    if (detalles.length > 0) {
      const encontrada = idUnidadPreferida
        ? detalles.find((d) => d.id === idUnidadPreferida)
        : undefined;
      aplicarDetalleUnidad(encontrada ?? detalles[0]!);
    } else if (!props.soloLectura) {
      iniciarNuevaUnidadSinConfirmacion();
    }
  } catch (err) {
    error.value = extraerMensajeErrorApi(
      err,
      'No se pudieron cargar las unidades didácticas del módulo.',
    );
  } finally {
    cargandoModulo.value = false;
  }
}

async function seleccionarUnidad(idUnidad: number): Promise<void> {
  if (!modoCreacion.value && unidadActiva.value?.id === idUnidad) return;

  if (hayCambios.value) {
    const confirmar = window.confirm(
      'Tienes cambios sin guardar en la unidad didáctica actual. Si cambias de unidad, se perderán.\n\n¿Deseas continuar y descartar los cambios?',
    );
    if (!confirmar) return;
  }

  error.value = null;
  mensajeExito.value = null;
  cargandoDetalle.value = true;

  try {
    const detalle = await programacionesApi.obtenerDetalleUnidad(idUnidad);
    aplicarDetalleUnidad(detalle);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo cargar el detalle de la unidad.');
  } finally {
    cargandoDetalle.value = false;
  }
}

function iniciarNuevaUnidadSinConfirmacion(): void {
  const maxNumero = unidadesResumen.value.reduce((max, u) => Math.max(max, u.numero), 0);
  modoCreacion.value = true;
  unidadActiva.value = null;
  subTabActiva.value = 'cabecera';

  formCabecera.numero = maxNumero + 1;
  formCabecera.titulo = '';
  formCabecera.horas = Math.max(1, horasObjetivoModulo.value - horasAsignadasUnidades.value) || 10;
  formCabecera.trimestre = 1;
  formCabecera.idsCriteriosEvaluacion = [];
  formCabecera.coberturasRa = {};

  contenidosHtml.value = '';
  actividadesHtml.value = '';
  instrumentosForm.value = [];

  snapCabecera.value = serializarCabecera();
  snapContenidos.value = serializarContenidos();
  snapActividades.value = serializarActividades();
  snapInstrumentos.value = serializarInstrumentos();
}

function iniciarNuevaUnidad(): void {
  if (props.soloLectura) return;
  if (hayCambios.value) {
    const confirmar = window.confirm(
      'Tienes cambios sin guardar en la unidad actual. ¿Descartarlos para crear una nueva unidad?',
    );
    if (!confirmar) return;
  }
  error.value = null;
  mensajeExito.value = null;
  iniciarNuevaUnidadSinConfirmacion();
}

function descartarCambiosUnidad(): void {
  if (props.soloLectura || !hayCambios.value) return;

  const confirmar = window.confirm(
    modoCreacion.value
      ? '¿Seguro que deseas cancelar el alta de la nueva unidad didáctica?'
      : '¿Seguro que deseas descartar todos los cambios sin guardar de esta unidad didáctica?',
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;

  if (modoCreacion.value) {
    if (unidadesResumen.value.length > 0) {
      void seleccionarUnidad(unidadesResumen.value[0]!.id);
    } else {
      iniciarNuevaUnidadSinConfirmacion();
    }
    return;
  }

  if (unidadActiva.value) {
    aplicarDetalleUnidad(unidadActiva.value);
  }
}

function seleccionarModulo(nuevoIdModulo: number): void {
  if (nuevoIdModulo === idModuloSeleccionado.value) return;

  if (hayCambios.value) {
    const confirmar = window.confirm(
      'Tienes cambios sin guardar en la unidad actual. Si cambias de módulo, se perderán.\n\n¿Deseas continuar?',
    );
    if (!confirmar) return;
  }

  idModuloSeleccionado.value = nuevoIdModulo;
  subTabActiva.value = 'cabecera';
  void cargarDatosModulo(nuevoIdModulo);
}

function inicializar(): void {
  const modulos = props.programacion.modulos;
  if (modulos.length === 0) {
    idModuloSeleccionado.value = null;
    unidadesResumen.value = [];
    unidadActiva.value = null;
    limpiarSnapshots();
    return;
  }

  const sigueExistiendo = modulos.some((m) => m.idModulo === idModuloSeleccionado.value);
  const idDestino = sigueExistiendo ? idModuloSeleccionado.value! : modulos[0]!.idModulo;
  idModuloSeleccionado.value = idDestino;
  void cargarDatosModulo(idDestino);
}

onMounted(async () => {
  try {
    const [evals, califs] = await Promise.all([
      catalogosApi.listarInstrumentosEvaluacion(),
      catalogosApi.listarInstrumentosCalificacion(),
    ]);
    instrumentosEvaluacion.value = evals;
    instrumentosCalificacion.value = califs;
  } catch (err) {
    error.value = extraerMensajeErrorApi(
      err,
      'No se pudieron cargar los catálogos de instrumentos de evaluación.',
    );
  }
  inicializar();
});

watch(
  () => props.programacion.id,
  () => {
    inicializar();
  },
);

watch(
  () => props.programacion.modulos.map((m) => m.idModulo).join(','),
  () => {
    inicializar();
  },
);

// --- Acciones de Cabecera y CEs ---
function toggleTodosCriteriosRa(idsCesRa: number[]): void {
  if (props.soloLectura) return;
  const actuales = new Set(formCabecera.idsCriteriosEvaluacion);
  const todosMarcados = idsCesRa.every((id) => actuales.has(id));
  if (todosMarcados) {
    formCabecera.idsCriteriosEvaluacion = formCabecera.idsCriteriosEvaluacion.filter(
      (id) => !idsCesRa.includes(id),
    );
  } else {
    for (const id of idsCesRa) {
      actuales.add(id);
    }
    formCabecera.idsCriteriosEvaluacion = Array.from(actuales);
  }
}

// --- Acciones de Instrumentos ---
function agregarInstrumento(): void {
  if (props.soloLectura) return;
  const pendiente = Math.max(0, 100 - sumaInstrumentosTotal.value);
  instrumentosForm.value.push({
    uid: siguienteUid(),
    idInstrumentoEvaluacion: instrumentosEvaluacion.value[0]?.id ?? null,
    idInstrumentoCalificacion: instrumentosCalificacion.value[0]?.id ?? null,
    nombreActividad: '',
    ponderacion: pendiente > 0 ? redondearDosDecimales(pendiente) : null,
  });
}

function eliminarInstrumento(index: number): void {
  if (props.soloLectura) return;
  instrumentosForm.value.splice(index, 1);
}

function repartirInstrumentosEquitativamente(): void {
  if (props.soloLectura || instrumentosForm.value.length === 0) return;
  const total = instrumentosForm.value.length;
  const baseCentimas = Math.floor(10000 / total);
  const restoCentimas = 10000 - baseCentimas * (total - 1);

  instrumentosForm.value.forEach((fila, idx) => {
    const centimas = idx === total - 1 ? restoCentimas : baseCentimas;
    fila.ponderacion = centimas / 100;
  });
}

// --- Validación y Guardado Unificado de toda la Unidad Didáctica ---
function validarUnidadCompleta(): {
  errorMsg: string | null;
  subTabDestino?: SubTabUnidad;
  payloadContenidos: ContenidoNodoSavePayload[];
  payloadInstrumentos: UnidadInstrumentoSavePayload[];
} {
  // 1. Validar cabecera y coberturas de RA
  if (!formCabecera.numero || formCabecera.numero < 1) {
    return {
      errorMsg: 'El número de la unidad didáctica debe ser mayor que cero.',
      subTabDestino: 'cabecera',
      payloadContenidos: [],
      payloadInstrumentos: [],
    };
  }
  if (!formCabecera.titulo.trim()) {
    return {
      errorMsg: 'El título de la unidad didáctica es obligatorio.',
      subTabDestino: 'cabecera',
      payloadContenidos: [],
      payloadInstrumentos: [],
    };
  }
  if (!formCabecera.horas || formCabecera.horas < 1) {
    return {
      errorMsg: 'Las horas de la unidad didáctica deben ser mayores que cero.',
      subTabDestino: 'cabecera',
      payloadContenidos: [],
      payloadInstrumentos: [],
    };
  }
  if (![1, 2, 3].includes(Number(formCabecera.trimestre))) {
    return {
      errorMsg: 'El trimestre debe ser 1º, 2º o 3º.',
      subTabDestino: 'cabecera',
      payloadContenidos: [],
      payloadInstrumentos: [],
    };
  }

  for (const ra of detalleModuloCatalogo.value?.resultadosAprendizaje ?? []) {
    if (!mostrarCajaCoberturaRa(ra)) continue;
    const raw = formCabecera.coberturasRa[ra.id];
    if (raw !== null && raw !== undefined && (raw as unknown) !== '') {
      const pct = Number(raw);
      if (Number.isNaN(pct) || pct <= 0 || pct > 100) {
        return {
          errorMsg: `El porcentaje de cobertura del ${ra.codigo} debe estar entre 0,01 % y 100,00 % (o dejarse vacío).`,
          subTabDestino: 'cabecera',
          payloadContenidos: [],
          payloadInstrumentos: [],
        };
      }
    }
  }

  // 2. Validar contenidos
  const payloadContenidos = htmlAContenidosPayload(contenidosHtml.value);

  // 3. Validar actividades (si se han modificado en una UD existente y se han vaciado)
  if (!modoCreacion.value && cambiosActividades.value && esHtmlVacio(actividadesHtml.value)) {
    return {
      errorMsg: 'Las actividades de enseñanza-aprendizaje no pueden quedar vacías.',
      subTabDestino: 'actividades',
      payloadContenidos,
      payloadInstrumentos: [],
    };
  }

  // 4. Validar instrumentos (si hay filas o si se modificaron en una UD existente)
  const debeGuardarInstrumentos =
    (modoCreacion.value && instrumentosForm.value.length > 0) ||
    (!modoCreacion.value && cambiosInstrumentos.value);

  const payloadInstrumentos: UnidadInstrumentoSavePayload[] = [];
  if (debeGuardarInstrumentos) {
    if (instrumentosForm.value.length === 0) {
      return {
        errorMsg: 'Debe definir al menos un instrumento de evaluación para la unidad.',
        subTabDestino: 'instrumentos',
        payloadContenidos,
        payloadInstrumentos: [],
      };
    }

    for (let i = 0; i < instrumentosForm.value.length; i++) {
      const fila = instrumentosForm.value[i]!;
      if (!fila.idInstrumentoEvaluacion || !fila.idInstrumentoCalificacion) {
        return {
          errorMsg: `Selecciona instrumento de evaluación y calificación en la fila #${i + 1}.`,
          subTabDestino: 'instrumentos',
          payloadContenidos,
          payloadInstrumentos: [],
        };
      }
      const peso = Number(fila.ponderacion);
      if (fila.ponderacion === null || Number.isNaN(peso) || peso <= 0 || peso > 100) {
        return {
          errorMsg: `La ponderación de la fila #${i + 1} debe ser mayor que 0 % y menor o igual que 100 %.`,
          subTabDestino: 'instrumentos',
          payloadContenidos,
          payloadInstrumentos: [],
        };
      }
      payloadInstrumentos.push({
        idInstrumentoEvaluacion: fila.idInstrumentoEvaluacion,
        idInstrumentoCalificacion: fila.idInstrumentoCalificacion,
        nombreActividad: fila.nombreActividad.trim() || null,
        ponderacion: redondearDosDecimales(peso),
      });
    }

    if (!esSumaInstrumentosValida.value) {
      return {
        errorMsg: `La suma de ponderaciones de los instrumentos debe ser exactamente 100,00 % (actual: ${sumaInstrumentosTotal.value.toFixed(2)} %).`,
        subTabDestino: 'instrumentos',
        payloadContenidos,
        payloadInstrumentos: [],
      };
    }
  }

  return {
    errorMsg: null,
    payloadContenidos,
    payloadInstrumentos,
  };
}

async function guardarUnidadCompleta(): Promise<void> {
  if (props.soloLectura || !idModuloSeleccionado.value) return;
  if (!modoCreacion.value && !hayCambios.value) return;

  error.value = null;
  mensajeExito.value = null;

  const validacion = validarUnidadCompleta();
  if (validacion.errorMsg) {
    error.value = validacion.errorMsg;
    if (validacion.subTabDestino) {
      subTabActiva.value = validacion.subTabDestino;
    }
    desplazarArriba();
    return;
  }

  guardandoTodo.value = true;
  const eraCreacion = modoCreacion.value;

  try {
    let idUnidadDestino: number;

    const actividadesLimpio = esHtmlVacio(actividadesHtml.value)
      ? null
      : limpiarHtmlSeguro(actividadesHtml.value);

    const payloadCabecera = {
      numero: Number(formCabecera.numero),
      titulo: formCabecera.titulo.trim(),
      horas: Number(formCabecera.horas),
      trimestre: Number(formCabecera.trimestre),
      actividadesEnsenanzaHtml: actividadesLimpio,
      idsCriteriosEvaluacion: [...formCabecera.idsCriteriosEvaluacion],
      coberturasRa: construirPayloadCoberturasRa(),
    };

    if (eraCreacion) {
      const creada = await programacionesApi.crearUnidad(
        props.programacion.id,
        idModuloSeleccionado.value,
        payloadCabecera,
      );
      idUnidadDestino = creada.id;
    } else {
      idUnidadDestino = unidadActiva.value!.id;
      if (cambiosCabecera.value) {
        await programacionesApi.actualizarUnidad(idUnidadDestino, payloadCabecera);
      }
    }

    if (
      (eraCreacion && validacion.payloadContenidos.length > 0) ||
      (!eraCreacion && cambiosContenidos.value)
    ) {
      await programacionesApi.guardarContenidosUnidad(
        idUnidadDestino,
        validacion.payloadContenidos,
      );
    }

    if (!eraCreacion && cambiosActividades.value && !cambiosCabecera.value && actividadesLimpio) {
      await programacionesApi.guardarActividadEnsenanza(idUnidadDestino, actividadesLimpio);
    }

    if (validacion.payloadInstrumentos.length > 0) {
      await programacionesApi.guardarInstrumentosUnidad(
        idUnidadDestino,
        validacion.payloadInstrumentos,
      );
    }

    await refrescarListaYMapasModulo(idModuloSeleccionado.value);
    const detalleActualizado = await programacionesApi.obtenerDetalleUnidad(idUnidadDestino);
    aplicarDetalleUnidad(detalleActualizado);

    mensajeExito.value = eraCreacion
      ? 'Unidad didáctica creada correctamente.'
      : 'Todos los cambios de la unidad didáctica se han guardado correctamente.';
    desplazarArriba();
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo guardar la unidad didáctica.');
    desplazarArriba();
  } finally {
    guardandoTodo.value = false;
  }
}

async function eliminarUnidadActual(): Promise<void> {
  if (props.soloLectura || !unidadActiva.value || !idModuloSeleccionado.value) return;

  const confirmar = window.confirm(
    `¿Seguro que deseas eliminar la UD ${unidadActiva.value.numero} («${unidadActiva.value.titulo}»)?\nSe eliminarán también sus contenidos, actividades e instrumentos asociados.`,
  );
  if (!confirmar) return;

  error.value = null;
  mensajeExito.value = null;
  eliminando.value = true;

  try {
    await programacionesApi.eliminarUnidad(unidadActiva.value.id);
    mensajeExito.value = 'Unidad didáctica eliminada correctamente.';
    desplazarArriba();
    await cargarDatosModulo(idModuloSeleccionado.value);
  } catch (err) {
    error.value = extraerMensajeErrorApi(err, 'No se pudo eliminar la unidad didáctica.');
    desplazarArriba();
  } finally {
    eliminando.value = false;
  }
}
</script>

<template>
  <div>
    <!-- Sin módulos asociados -->
    <div v-if="programacion.modulos.length === 0" class="card border-0 shadow-sm">
      <div class="card-body text-center py-5 text-muted small">
        <i class="bi bi-journal-x fs-2 d-block mb-2"></i>
        Esta programación no tiene módulos profesionales asociados. Añádelos primero en la pestaña
        <strong>1. Datos generales</strong>.
      </div>
    </div>

    <template v-else>
      <!-- Cabecera de módulo y métricas de control -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body p-3">
          <div class="row g-3 align-items-center">
            <div v-if="programacion.modulos.length > 1" class="col-12 col-lg-5">
              <label for="selector-modulo-unidades" class="form-label small fw-semibold mb-1">
                Módulo profesional
              </label>
              <select
                id="selector-modulo-unidades"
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

            <div class="col-12" :class="programacion.modulos.length > 1 ? 'col-lg-7' : ''">
              <div class="d-flex flex-wrap align-items-center gap-2 small">
                <span class="badge bg-primary">
                  {{ unidadesResumen.length }} unidad(es)
                </span>

                <span
                  :class="[
                    'badge',
                    horasAsignadasUnidades === horasObjetivoModulo
                      ? 'bg-success'
                      : horasAsignadasUnidades > horasObjetivoModulo
                        ? 'bg-danger'
                        : 'bg-warning text-dark',
                  ]"
                >
                  <i class="bi bi-clock me-1"></i>
                  Horas: {{ horasAsignadasUnidades }} / {{ horasObjetivoModulo }} h
                </span>

                <span
                  v-if="todosCriteriosModulo.length > 0"
                  :class="[
                    'badge',
                    criteriosPendientesModulo.length === 0 ? 'bg-success' : 'bg-warning text-dark',
                  ]"
                >
                  <i class="bi bi-list-check me-1"></i>
                  CEs cubiertos: {{ idsCriteriosCubiertosModulo.size }} /
                  {{ todosCriteriosModulo.length }}
                  <template v-if="hayRasDualizadosModulo"> · con FFE</template>
                </span>

                <button
                  v-if="criteriosPendientesModulo.length > 0"
                  type="button"
                  class="btn btn-link btn-sm p-0 text-decoration-none"
                  @click="mostrarDetalleCobertura = !mostrarDetalleCobertura"
                >
                  {{ mostrarDetalleCobertura ? 'Ocultar CEs pendientes' : 'Ver CEs pendientes' }}
                </button>
              </div>

              <div
                v-if="mostrarDetalleCobertura && criteriosPendientesModulo.length > 0"
                class="alert alert-warning py-2 px-3 small mt-2 mb-0"
              >
                <div class="fw-semibold mb-1">
                  Criterios de evaluación aún sin asignar a ninguna unidad didáctica:
                </div>
                <div class="d-flex flex-wrap gap-1">
                  <span
                    v-for="ce in criteriosPendientesModulo"
                    :key="ce.id"
                    class="badge bg-light text-dark border"
                    :title="ce.descripcion"
                  >
                    {{ ce.raCodigo }}.{{ ce.codigo }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Alertas globales de la pestaña -->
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

      <div v-if="cargandoModulo" class="card border-0 shadow-sm">
        <div class="card-body text-center py-5">
          <div class="spinner-border text-primary" role="status"></div>
          <p class="small text-muted mt-2 mb-0">Cargando unidades didácticas...</p>
        </div>
      </div>

      <div v-else class="row g-3 align-items-start">
        <!-- Columna izquierda: Índice de Unidades Didácticas -->
        <div class="col-12 col-lg-4">
          <div class="card border-0 shadow-sm">
            <div
              class="card-header bg-light py-2 px-3 d-flex justify-content-between align-items-center"
            >
              <h2 class="h6 fw-bold mb-0">Unidades didácticas</h2>
              <button
                v-if="!soloLectura"
                type="button"
                class="btn btn-primary btn-sm py-0 px-2"
                @click="iniciarNuevaUnidad"
              >
                <i class="bi bi-plus-lg me-1"></i>Nueva UD
              </button>
            </div>

            <div class="list-group list-group-flush small">
              <div
                v-if="unidadesResumen.length === 0 && !modoCreacion"
                class="p-4 text-center text-muted"
              >
                No hay unidades didácticas definidas en este módulo.
              </div>

              <button
                v-for="ud in unidadesResumen"
                :key="ud.id"
                type="button"
                :class="[
                  'list-group-item list-group-item-action text-start py-2 px-3',
                  { active: !modoCreacion && unidadActiva?.id === ud.id },
                ]"
                @click="seleccionarUnidad(ud.id)"
              >
                <div class="d-flex justify-content-between align-items-start gap-2">
                  <div class="fw-semibold">UD {{ ud.numero }}. {{ ud.titulo }}</div>
                  <span
                    :class="[
                      'badge',
                      !modoCreacion && unidadActiva?.id === ud.id
                        ? 'bg-white text-primary'
                        : 'bg-light text-dark border',
                    ]"
                  >
                    {{ ud.horas }} h
                  </span>
                </div>

                <div class="d-flex flex-wrap gap-1 mt-1" style="font-size: 0.74rem;">
                  <span
                    :class="[
                      'badge',
                      !modoCreacion && unidadActiva?.id === ud.id
                        ? 'bg-light text-dark'
                        : 'bg-secondary',
                    ]"
                  >
                    {{ ud.trimestre }}º Trim.
                  </span>

                  <span
                    :class="[
                      'badge',
                      !modoCreacion && unidadActiva?.id === ud.id
                        ? 'bg-light text-dark'
                        : ud.totalCriterios > 0
                          ? 'bg-info text-dark'
                          : 'bg-warning text-dark',
                    ]"
                  >
                    {{ ud.totalCriterios }} CE(s)
                  </span>

                  <span
                    :class="[
                      'badge',
                      !modoCreacion && unidadActiva?.id === ud.id
                        ? 'bg-light text-dark'
                        : ud.tieneActividadesEnsenanza
                          ? 'bg-success'
                          : 'bg-warning text-dark',
                    ]"
                  >
                    {{ ud.tieneActividadesEnsenanza ? 'Act. OK' : 'Sin act.' }}
                  </span>

                  <span
                    :class="[
                      'badge',
                      !modoCreacion && unidadActiva?.id === ud.id
                        ? 'bg-light text-dark'
                        : Number(ud.sumaPonderacionInstrumentos) === 100
                          ? 'bg-success'
                          : 'bg-warning text-dark',
                    ]"
                  >
                    Eval: {{ Number(ud.sumaPonderacionInstrumentos).toFixed(0) }}%
                  </span>
                </div>
              </button>

              <div v-if="modoCreacion" class="list-group-item active py-2 px-3 fw-semibold">
                <i class="bi bi-plus-circle me-1"></i>
                Nueva UD {{ formCabecera.numero }} (sin guardar)
              </div>
            </div>
          </div>
        </div>

        <!-- Columna derecha: Editor unificado de la Unidad Didáctica activa -->
        <div class="col-12 col-lg-8">
          <div v-if="cargandoDetalle" class="card border-0 shadow-sm">
            <div class="card-body text-center py-5">
              <div class="spinner-border text-primary" role="status"></div>
            </div>
          </div>

          <div v-else-if="!modoCreacion && !unidadActiva" class="card border-0 shadow-sm">
            <div class="card-body text-center py-5 text-muted small">
              Selecciona una unidad didáctica de la lista o crea una nueva para comenzar.
            </div>
          </div>

          <div v-else class="card border-0 shadow-sm">
            <!-- Cabecera del panel de detalle -->
            <div
              class="card-header bg-light py-2 px-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
            >
              <h3 class="h6 fw-bold mb-0 text-primary">
                <template v-if="modoCreacion">
                  Alta de nueva unidad didáctica
                </template>
                <template v-else-if="unidadActiva">
                  UD {{ unidadActiva.numero }} — {{ unidadActiva.titulo }}
                </template>
              </h3>

              <button
                v-if="!soloLectura && !modoCreacion && unidadActiva"
                type="button"
                class="btn btn-outline-danger btn-sm py-0 px-2"
                :disabled="eliminando || guardandoTodo"
                @click="eliminarUnidadActual"
              >
                <span v-if="eliminando" class="spinner-border spinner-border-sm me-1"></span>
                <i v-else class="bi bi-trash me-1"></i>
                Eliminar UD
              </button>
            </div>

            <div class="card-body p-3">
              <!-- Sub-pestañas de la unidad (accesibles tanto en alta como en edición) -->
              <ul class="nav nav-pills subtabs-unidad bg-light rounded p-1 mb-3 small">
                <li class="nav-item">
                  <button
                    type="button"
                    :class="['nav-link py-1 w-100', { active: subTabActiva === 'cabecera' }]"
                    @click="subTabActiva = 'cabecera'"
                  >
                    1. Datos y CEs
                    <span v-if="cambiosCabecera" class="text-warning ms-1">●</span>
                  </button>
                </li>
                <li class="nav-item">
                  <button
                    type="button"
                    :class="['nav-link py-1 w-100', { active: subTabActiva === 'contenidos' }]"
                    @click="subTabActiva = 'contenidos'"
                  >
                    2. Contenidos ({{ totalBloquesContenidos }})
                    <span v-if="cambiosContenidos" class="text-warning ms-1">●</span>
                  </button>
                </li>
                <li class="nav-item">
                  <button
                    type="button"
                    :class="['nav-link py-1 w-100', { active: subTabActiva === 'actividades' }]"
                    @click="subTabActiva = 'actividades'"
                  >
                    3. Actividades
                    <span v-if="cambiosActividades" class="text-warning ms-1">●</span>
                  </button>
                </li>
                <li class="nav-item">
                  <button
                    type="button"
                    :class="['nav-link py-1 w-100', { active: subTabActiva === 'instrumentos' }]"
                    @click="subTabActiva = 'instrumentos'"
                  >
                    4. Instrumentos
                    <span v-if="cambiosInstrumentos" class="text-warning ms-1">●</span>
                  </button>
                </li>
              </ul>

              <!-- SUB-PESTAÑA 1: DATOS BÁSICOS, CRITERIOS Y COBERTURA PARCIAL DE RA -->
              <div v-if="subTabActiva === 'cabecera'">
                <div class="row g-3 mb-3">
                  <div class="col-4 col-sm-3">
                    <label class="form-label small fw-semibold">Nº UD *</label>
                    <input
                      v-model.number="formCabecera.numero"
                      type="number"
                      min="1"
                      class="form-control form-control-sm"
                      :disabled="soloLectura"
                      required
                    />
                  </div>

                  <div class="col-4 col-sm-3">
                    <label class="form-label small fw-semibold">Horas *</label>
                    <input
                      v-model.number="formCabecera.horas"
                      type="number"
                      min="1"
                      class="form-control form-control-sm"
                      :disabled="soloLectura"
                      required
                    />
                  </div>

                  <div class="col-4 col-sm-6">
                    <label class="form-label small fw-semibold">Trimestre *</label>
                    <select
                      v-model.number="formCabecera.trimestre"
                      class="form-select form-select-sm"
                      :disabled="soloLectura"
                      required
                    >
                      <option :value="1">1º Trimestre</option>
                      <option :value="2">2º Trimestre</option>
                      <option :value="3">3º Trimestre</option>
                    </select>
                  </div>

                  <div class="col-12">
                    <label class="form-label small fw-semibold">Título de la unidad *</label>
                    <input
                      v-model="formCabecera.titulo"
                      type="text"
                      class="form-control form-control-sm"
                      placeholder="Ej. Introducción a la programación orientada a objetos"
                      :disabled="soloLectura"
                      required
                    />
                  </div>
                </div>

                <!-- Selector de CEs agrupados por RA -->
                <div>
                  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                    <label class="form-label small fw-semibold mb-0">
                      Criterios de evaluación y cobertura en matriz curricular
                    </label>

                    <div class="d-flex flex-wrap align-items-center gap-3">
                      <div class="form-check form-switch mb-0">
                        <input
                          id="switch-ocultar-ces-cubiertos"
                          v-model="ocultarCesCubiertos"
                          class="form-check-input"
                          type="checkbox"
                        />
                        <label
                          class="form-check-label small text-muted"
                          for="switch-ocultar-ces-cubiertos"
                        >
                          Ocultar ya cubiertos en otras UDs
                        </label>
                      </div>

                      <span class="badge bg-light text-dark border">
                        {{ formCabecera.idsCriteriosEvaluacion.length }} CE(s) seleccionado(s)
                      </span>
                    </div>
                  </div>

                  <div
                    v-if="
                      !detalleModuloCatalogo ||
                      detalleModuloCatalogo.resultadosAprendizaje.length === 0
                    "
                    class="small text-muted border rounded p-3 bg-light"
                  >
                    Este módulo no tiene Resultados de Aprendizaje definidos en el catálogo.
                  </div>

                  <div
                    v-else-if="rasVisibles.length === 0"
                    class="small text-muted border rounded p-3 bg-light d-flex flex-wrap justify-content-between align-items-center gap-2"
                  >
                    <span>
                      Todos los criterios de evaluación del módulo ya están cubiertos en otras
                      unidades didácticas.
                    </span>
                    <button
                      type="button"
                      class="btn btn-outline-secondary btn-sm py-0 px-2"
                      @click="ocultarCesCubiertos = false"
                    >
                      Mostrar todos los CEs
                    </button>
                  </div>

                  <div
                    v-else
                    class="border rounded p-2 d-flex flex-column gap-2"
                    style="max-height: 410px; overflow-y: auto;"
                  >
                    <div
                      v-for="ra in rasVisibles"
                      :key="ra.id"
                      class="border rounded p-2 bg-light"
                    >
                      <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                        <div class="small fw-semibold">
                          {{ ra.codigo }}: {{ ra.descripcion }}
                          <span
                            v-if="dualPorRaMap[ra.id]?.dualizado"
                            class="badge bg-info text-dark ms-1"
                            style="font-size: 0.68rem;"
                          >
                            FFE: {{ Number(dualPorRaMap[ra.id]!.porcentajeDual).toFixed(2) }} %
                          </span>
                        </div>
                        <button
                          v-if="!soloLectura && obtenerCriteriosVisiblesRa(ra).length > 0"
                          type="button"
                          class="btn btn-outline-secondary btn-sm py-0 px-2 flex-shrink-0"
                          style="font-size: 0.72rem;"
                          @click="
                            toggleTodosCriteriosRa(
                              obtenerCriteriosVisiblesRa(ra).map((c) => c.id),
                            )
                          "
                        >
                          Todos / Ninguno
                        </button>
                      </div>

                      <div class="d-flex flex-column gap-1 ps-2">
                        <div
                          v-for="ce in obtenerCriteriosVisiblesRa(ra)"
                          :key="ce.id"
                          class="form-check mb-0 small"
                        >
                          <input
                            :id="`ud-ce-${ce.id}`"
                            v-model="formCabecera.idsCriteriosEvaluacion"
                            class="form-check-input"
                            type="checkbox"
                            :value="ce.id"
                            :disabled="soloLectura"
                          />
                          <label class="form-check-label" :for="`ud-ce-${ce.id}`">
                            <strong>{{ ra.codigo }}.{{ ce.codigo }}</strong> — {{ ce.descripcion }}
                            <span
                              v-if="!idsCriteriosCubiertosModulo.has(ce.id)"
                              class="badge bg-warning text-dark ms-1"
                              style="font-size: 0.68rem;"
                            >
                              Sin cubrir
                            </span>
                            <span
                              v-else-if="(otrasUnidadesPorCeMap[ce.id]?.length ?? 0) > 0"
                              class="badge bg-info-subtle text-info-emphasis border border-info-subtle ms-1"
                              style="font-size: 0.68rem;"
                            >
                              En UD {{ otrasUnidadesPorCeMap[ce.id]!.join(', UD ') }}
                            </span>
                          </label>
                        </div>
                      </div>

                      <!-- Porcentaje opcional de cobertura parcial del RA (solo si no cubre el 100 % de sus CEs) -->
                      <div
                        v-if="mostrarCajaCoberturaRa(ra)"
                        class="mt-2 pt-2 border-top d-flex flex-wrap align-items-center justify-content-between gap-2 ps-2"
                      >
                        <div class="d-flex flex-wrap align-items-center gap-2 small">
                          <label :for="`cob-ra-${ra.id}`" class="fw-semibold text-muted mb-0">
                            % {{ ra.codigo }} en esta UD (opc.):
                          </label>
                          <div class="input-group input-group-sm" style="width: 120px;">
                            <input
                              :id="`cob-ra-${ra.id}`"
                              v-model.number="formCabecera.coberturasRa[ra.id]"
                              type="number"
                              step="0.01"
                              min="0.01"
                              max="100"
                              class="form-control form-control-sm text-end"
                              :disabled="soloLectura"
                            />
                            <span class="input-group-text">%</span>
                          </div>

                          <button
                            v-if="
                              !soloLectura &&
                              !resumenCoberturaRaActual(ra.id).tieneActual &&
                              resumenCoberturaRaActual(ra.id).restantePorcentaje !== null
                            "
                            type="button"
                            class="btn btn-outline-primary btn-sm py-0 px-2"
                            style="font-size: 0.72rem;"
                            @click="
                              aplicarRestanteCoberturaRa(
                                ra.id,
                                resumenCoberturaRaActual(ra.id).restantePorcentaje!,
                              )
                            "
                          >
                            Completar ({{
                              resumenCoberturaRaActual(ra.id).restantePorcentaje!.toFixed(2)
                            }} %)
                          </button>
                        </div>

                        <div class="small d-flex flex-wrap align-items-center gap-2">
                          <span
                            v-if="resumenCoberturaRaActual(ra.id).otrasUds.length > 0"
                            class="text-muted"
                            style="font-size: 0.75rem;"
                          >
                            Otras UDs:
                            <template
                              v-for="(otra, idx) in resumenCoberturaRaActual(ra.id).otrasUds"
                              :key="otra.idUnidad"
                            >
                              <span v-if="idx > 0">, </span>
                              UD {{ otra.numero }}
                              <template v-if="otra.porcentaje !== null">
                                ({{ otra.porcentaje.toFixed(2) }} %)
                              </template>
                              <template v-else>(sin %)</template>
                            </template>
                          </span>

                          <span
                            v-if="!resumenCoberturaRaActual(ra.id).usaPorcentaje"
                            class="badge bg-light text-muted border"
                          >
                            Sin ponderar
                          </span>
                          <span
                            v-else
                            :class="[
                              'badge',
                              resumenCoberturaRaActual(ra.id).esValido
                                ? 'bg-success'
                                : 'bg-warning text-dark',
                            ]"
                          >
                            Total {{ ra.codigo }} entre UDs:
                            {{ resumenCoberturaRaActual(ra.id).totalPorcentaje.toFixed(2) }} %
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <!-- SUB-PESTAÑA 2: CONTENIDOS EN LISTA DE HASTA 2 NIVELES -->
              <div v-else-if="subTabActiva === 'contenidos'">
                <div class="mb-2 small text-muted">
                  Redacta o pega los contenidos de la unidad en formato lista de viñetas (hasta 2
                  niveles: bloques principales y subepígrafes).
                </div>

                <RichTextEditor
                  v-model="contenidosHtml"
                  :disabled="soloLectura"
                  :solo-listas="true"
                  min-height="260px"
                  placeholder="Escribe los bloques de contenidos y pulsa Tab para crear subepígrafes..."
                />
              </div>

              <!-- SUB-PESTAÑA 3: ACTIVIDADES DE ENSEÑANZA-APRENDIZAJE -->
              <div v-else-if="subTabActiva === 'actividades'">
                <div class="mb-2 small text-muted">
                  Describe las actividades de enseñanza-aprendizaje previstas para esta unidad
                  (obligatorio para validar o aprobar la programación).
                </div>

                <RichTextEditor
                  v-model="actividadesHtml"
                  :disabled="soloLectura"
                  min-height="240px"
                  placeholder="Redacta las actividades de enseñanza-aprendizaje, dinámicas de aula, prácticas guiadas o proyectos..."
                />
              </div>

              <!-- SUB-PESTAÑA 4: INSTRUMENTOS DE EVALUACIÓN Y CALIFICACIÓN -->
              <div v-else-if="subTabActiva === 'instrumentos'">
                <div
                  class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3"
                >
                  <div class="small text-muted">
                    Define los instrumentos de evaluación y calificación de la unidad (suma total:
                    <strong>100,00 %</strong>).
                  </div>

                  <div v-if="!soloLectura" class="d-flex gap-2">
                    <button
                      v-if="instrumentosForm.length > 0"
                      type="button"
                      class="btn btn-outline-dark btn-sm py-0 px-2"
                      @click="repartirInstrumentosEquitativamente"
                    >
                      <i class="bi bi-distribute-vertical me-1"></i>Repartir igual
                    </button>

                    <button
                      type="button"
                      class="btn btn-outline-primary btn-sm py-0 px-2"
                      @click="agregarInstrumento"
                    >
                      <i class="bi bi-plus-lg me-1"></i>Añadir instrumento
                    </button>
                  </div>
                </div>

                <div
                  v-if="instrumentosForm.length === 0"
                  class="text-center py-4 text-muted small border rounded bg-light"
                >
                  No hay instrumentos de evaluación configurados en esta unidad.
                </div>

                <div v-else class="table-responsive border rounded">
                  <table class="table table-sm align-middle mb-0 small">
                    <thead class="table-light">
                      <tr>
                        <th>Inst. evaluación</th>
                        <th>Inst. calificación</th>
                        <th>Actividad / Descripción (opc.)</th>
                        <th style="width: 130px;" class="text-end">Peso (%)</th>
                        <th v-if="!soloLectura" style="width: 48px;"></th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(fila, idx) in instrumentosForm" :key="fila.uid">
                        <td>
                          <select
                            v-model="fila.idInstrumentoEvaluacion"
                            class="form-select form-select-sm"
                            :disabled="soloLectura"
                          >
                            <option :value="null">-- Seleccionar --</option>
                            <option
                              v-for="ie in instrumentosEvaluacion"
                              :key="ie.id"
                              :value="ie.id"
                            >
                              {{ ie.nombre }}
                            </option>
                          </select>
                        </td>

                        <td>
                          <select
                            v-model="fila.idInstrumentoCalificacion"
                            class="form-select form-select-sm"
                            :disabled="soloLectura"
                          >
                            <option :value="null">-- Seleccionar --</option>
                            <option
                              v-for="ic in instrumentosCalificacion"
                              :key="ic.id"
                              :value="ic.id"
                            >
                              {{ ic.nombre }}
                            </option>
                          </select>
                        </td>

                        <td>
                          <input
                            v-model="fila.nombreActividad"
                            type="text"
                            class="form-control form-control-sm"
                            placeholder="Ej. Prueba práctica / Proyecto..."
                            :disabled="soloLectura"
                          />
                        </td>

                        <td>
                          <div class="input-group input-group-sm">
                            <input
                              v-model.number="fila.ponderacion"
                              type="number"
                              step="0.01"
                              min="0.01"
                              max="100"
                              class="form-control form-control-sm text-end"
                              :disabled="soloLectura"
                            />
                            <span class="input-group-text">%</span>
                          </div>
                        </td>

                        <td v-if="!soloLectura" class="text-end">
                          <button
                            type="button"
                            class="btn btn-outline-danger btn-sm py-0 px-2"
                            title="Eliminar fila"
                            @click="eliminarInstrumento(idx)"
                          >
                            <i class="bi bi-trash"></i>
                          </button>
                        </td>
                      </tr>
                    </tbody>
                    <tfoot class="table-light fw-bold">
                      <tr>
                        <td colspan="3" class="text-end">Total instrumentos de la unidad:</td>
                        <td class="text-end">
                          <span :class="esSumaInstrumentosValida ? 'text-success' : 'text-danger'">
                            {{ sumaInstrumentosTotal.toFixed(2) }} %
                          </span>
                        </td>
                        <td v-if="!soloLectura"></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <!-- PIE UNIFICADO DE LA UNIDAD DIDÁCTICA -->
              <div
                v-if="!soloLectura"
                class="d-flex flex-wrap justify-content-between align-items-center gap-2 pt-3 mt-3 border-top"
              >
                <span v-if="hayCambios" class="small text-warning-emphasis">
                  <i class="bi bi-dot fs-5 align-middle"></i>
                  Hay cambios pendientes de guardar en esta unidad.
                </span>
                <span v-else class="small text-muted">
                  Sin cambios pendientes en esta unidad.
                </span>

                <div class="d-flex gap-2 ms-auto">
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm"
                    :disabled="guardandoTodo || eliminando || !hayCambios"
                    @click="descartarCambiosUnidad"
                  >
                    <i class="bi bi-arrow-counterclockwise me-1"></i>
                    Descartar cambios
                  </button>

                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    :disabled="guardandoTodo || eliminando || (!modoCreacion && !hayCambios)"
                    @click="guardarUnidadCompleta"
                  >
                    <span
                      v-if="guardandoTodo"
                      class="spinner-border spinner-border-sm me-1"
                    ></span>
                    <i v-else class="bi bi-floppy me-1"></i>
                    {{ modoCreacion ? 'Crear unidad didáctica' : 'Guardar unidad didáctica' }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.subtabs-unidad {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.25rem;
}

@media (min-width: 576px) {
  .subtabs-unidad {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.subtabs-unidad .nav-item {
  display: flex;
}

.subtabs-unidad .nav-link {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}
</style>