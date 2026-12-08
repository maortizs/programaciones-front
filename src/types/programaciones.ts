import type {
  CicloBasico,
  ModuloResumenCatalogo,
  OpcionCatalogo,
} from './catalogos';

export type EstadoProgramacion = 'BORRADOR' | 'REVISION' | 'APROBADA' | 'DEFINITIVA';

export type ModoBloqueMoodle = 'UNIFICADO' | 'SEPARADO';

export interface ProgramacionResumen {
  id: number;
  titulo: string;
  cursoAcademico: string;
  curso: number;
  estado: EstadoProgramacion;
  fechaAprobacion: string | null;
  fechaRevision: string | null;
  idCentro: number;
  nombreCentro: string;
  idDepartamento: number;
  nombreDepartamento: string;
  idModalidad: number;
  nombreModalidad: string;
  ciclos: CicloBasico[];
  regimenes: OpcionCatalogo[];
  modulos: ModuloResumenCatalogo[];
}

export interface ProgramacionModulo {
  idModulo: number;
  codigo: string;
  nombre: string;
  curso: number;
  horasTotales: number | null;
  variante: string | null;
  creditosEcts: number | null;
  ponderacionPersonalizable: boolean;
  orden: number;
  horasSemanales: number | null;
  horasCentro: number | null;
}

export interface TextoPredefinidoOpcion {
  id: number;
  tituloOpcion: string;
  contenido: string;
  esDefecto: boolean;
}

export interface RanuraProgramacion {
  codigo: string;
  seccion: string;
  tituloSelector: string;
  descripcionAyuda: string | null;
  ordenSeccion: number;
  ordenEnSeccion: number;
  esObligatorio: boolean;
  permiteTextoLibre: boolean;
  idTextoPredefinidoSeleccionado: number | null;
  tituloTextoPredefinidoSeleccionado: string | null;
  textoPersonalizado: string | null;
  contenidoEfectivo: string;
  opcionesPredefinidas: TextoPredefinidoOpcion[];
}

export interface ProgramacionRecurso {
  idRecurso: number;
  tipo: string;
  nombre: string;
  descripcion: string | null;
  idModulo: number | null;
  codigoModulo: string | null;
  nombreModulo: string | null;
  esImprescindible: boolean;
}

export interface ProgramacionDetalle {
  id: number;
  titulo: string;
  cursoAcademico: string;
  curso: number;
  estado: EstadoProgramacion;
  fechaAprobacion: string | null;
  fechaRevision: string | null;
  nombreArchivo: string | null;
  idCentro: number;
  codigoCentro: string;
  nombreCentro: string;
  idDepartamento: number;
  nombreDepartamento: string;
  idModalidad: number;
  nombreModalidad: string;
  idPoliticaRedondeoRa: number;
  codigoPoliticaRedondeoRa: string;
  nombrePoliticaRedondeoRa: string;
  decimalesRa: number | null;
  idPoliticaRedondeoModulo: number;
  codigoPoliticaRedondeoModulo: string;
  nombrePoliticaRedondeoModulo: string;
  decimalesModulo: number | null;
  exigeMinimoTodosRa: boolean;
  notaMinimaSuperacionRa: number;
  notaMaximaSiFallaRa: number | null;
  guardaRaOrdinaria: boolean;
  guardaRaExtraordinaria: boolean;
  ciclos: CicloBasico[];
  regimenes: OpcionCatalogo[];
  modulos: ProgramacionModulo[];
  ranuras: RanuraProgramacion[];
  recursos: ProgramacionRecurso[];
}

export interface ProgramacionFiltros {
  cursoAcademico?: string;
  idDepartamento?: number;
  idCiclo?: number;
  idModulo?: number;
  estado?: EstadoProgramacion | '';
}

export interface ProgramacionModuloSavePayload {
  idModulo: number;
  orden: number | null;
  horasSemanales: number | null;
  horasCentro: number | null;
}

export type ProgramacionModuloSave = ProgramacionModuloSavePayload;

export interface ProgramacionCreatePayload {
  idCentro: number;
  idDepartamento: number;
  idModalidad: number;
  idPoliticaRedondeoRa: number;
  decimalesRa: number | null;
  idPoliticaRedondeoModulo: number;
  decimalesModulo: number | null;
  exigeMinimoTodosRa: boolean;
  notaMinimaSuperacionRa: number;
  notaMaximaSiFallaRa: number | null;
  guardaRaOrdinaria: boolean;
  guardaRaExtraordinaria: boolean;
  titulo: string;
  cursoAcademico: string;
  curso: number;
  nombreArchivo: string | null;
  idsCiclos: number[];
  idsRegimenes: number[];
  modulos: ProgramacionModuloSavePayload[];
}

export interface ProgramacionUpdatePayload {
  idModalidad: number;
  idPoliticaRedondeoRa: number;
  decimalesRa: number | null;
  idPoliticaRedondeoModulo: number;
  decimalesModulo: number | null;
  exigeMinimoTodosRa: boolean;
  notaMinimaSuperacionRa: number;
  notaMaximaSiFallaRa: number | null;
  guardaRaOrdinaria: boolean;
  guardaRaExtraordinaria: boolean;
  titulo: string;
  cursoAcademico: string;
  curso: number;
  fechaAprobacion: string | null;
  fechaRevision: string | null;
  nombreArchivo: string | null;
  idsCiclos: number[];
  idsRegimenes: number[];
  modulos: ProgramacionModuloSavePayload[];
}

export interface TextoRanuraSavePayload {
  ranura: string;
  idTextoPredefinido: number | null;
  textoPersonalizado: string | null;
}

export interface ProgramacionRecursoSavePayload {
  idRecurso: number;
  idModulo: number | null;
  esImprescindible: boolean;
}

export interface ProgramacionRecursoCreatePayload {
  tipo: string;
  nombre: string;
  descripcion: string | null;
  idModulo: number | null;
  esImprescindible: boolean;
}

export interface ProgramacionEstadoPayload {
  estado: EstadoProgramacion;
  fechaAprobacion: string | null;
  fechaRevision: string | null;
}

export interface ProgramacionClonarPayload {
  nuevoCursoAcademico: string;
  nuevoTitulo: string | null;
  idCentroDestino: number | null;
  idDepartamentoDestino: number | null;
  idModalidadDestino: number | null;
}

export interface CePonderacion {
  idCe: number;
  codigo: string;
  descripcion: string;
  orden: number;
  ponderacionBase: number | null;
  ponderacionEfectiva: number | null;
}

export interface RaPonderacion {
  idRa: number;
  codigo: string;
  descripcion: string;
  orden: number;
  ponderacionBase: number | null;
  ponderacionEfectiva: number | null;
  dualizado: boolean;
  porcentajeDual: number | null;
  criterios: CePonderacion[];
}

export interface PonderacionModulo {
  idProgramacion: number;
  idModulo: number;
  moduloCodigo: string;
  moduloNombre: string;
  horasTotales: number;
  horasCentro: number;
  personalizable: boolean;
  personalizadaEnProgramacion: boolean;
  tieneDualizacionEnProgramacion: boolean;
  resultadosAprendizaje: RaPonderacion[];
}

export interface RaPonderacionUpdatePayload {
  idRa: number;
  ponderacion: number | null;
  dualizado: boolean;
  porcentajeDual: number | null;
  criterios: CePonderacionUpdatePayload[];
}

export interface CePonderacionUpdatePayload {
  idCe: number;
  ponderacion: number;
}

export interface CriterioUnidad {
  idCe: number;
  raCodigo: string;
  ceCodigo: string;
  descripcion: string;
}

export interface ContenidoNodo {
  id: number;
  orden: number;
  descripcion: string;
  subcontenidos: ContenidoNodo[];
}

export interface ContenidoNodoSavePayload {
  descripcion: string;
  subcontenidos: string[];
}

export interface UnidadInstrumento {
  id: number;
  idInstrumentoEvaluacion: number;
  nombreInstrumentoEvaluacion: string;
  idInstrumentoCalificacion: number;
  nombreInstrumentoCalificacion: string;
  nombreActividad: string | null;
  ponderacion: number;
}

export interface UnidadInstrumentoSavePayload {
  idInstrumentoEvaluacion: number;
  idInstrumentoCalificacion: number;
  nombreActividad: string | null;
  ponderacion: number;
}

export interface UnidadDidacticaResumen {
  id: number;
  numero: number;
  titulo: string;
  horas: number;
  trimestre: number;
  totalCriterios: number;
  tieneActividadesEnsenanza: boolean;
  sumaPonderacionInstrumentos: number;
}

export interface UnidadDidacticaDetalle {
  id: number;
  idProgramacion: number;
  idModulo: number;
  numero: number;
  titulo: string;
  horas: number;
  trimestre: number;
  actividadesEnsenanzaHtml: string | null;
  tieneActividadesEnsenanza: boolean;
  criterios: CriterioUnidad[];
  coberturasRa: UnidadRaCobertura[];
  contenidos: ContenidoNodo[];
  instrumentos: UnidadInstrumento[];
}

export interface UnidadDidacticaSavePayload {
  numero: number;
  titulo: string;
  horas: number;
  trimestre: number;
  actividadesEnsenanzaHtml: string | null;
  idsCriteriosEvaluacion: number[];
  coberturasRa?: UnidadRaCoberturaSavePayload[];
}

export interface UnidadRaCobertura {
  idRa: number;
  raCodigo: string;
  porcentaje: number;
}

export interface UnidadRaCoberturaSavePayload {
  idRa: number;
  porcentaje: number | null;
}