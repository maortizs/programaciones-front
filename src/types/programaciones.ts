import type {
  CicloBasico,
  ModuloResumenCatalogo,
  OpcionCatalogo,
} from './catalogos';

export type EstadoProgramacion = 'BORRADOR' | 'REVISION' | 'APROBADA' | 'DEFINITIVA';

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
  idPoliticaEvaluacion: number;
  nombrePoliticaEvaluacion: string;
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

export interface ProgramacionCreatePayload {
  idCentro: number;
  idDepartamento: number;
  idModalidad: number;
  idPoliticaEvaluacion: number;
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
  idPoliticaEvaluacion: number;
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