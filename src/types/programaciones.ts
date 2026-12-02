import type { CicloBasico, ModuloResumenCatalogo, OpcionCatalogo } from './catalogos';

export type EstadoProgramacion = 'BORRADOR' | 'REVISION' | 'APROBADA' | 'DEFINITIVA';

export interface ProgramacionFiltros {
  cursoAcademico?: string;
  idDepartamento?: number;
  idCiclo?: number;
  idModulo?: number;
  estado?: EstadoProgramacion | '';
}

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

export interface ProgramacionModuloSave {
  idModulo: number;
  orden: number | null;
  horasSemanales: number | null;
  horasCentro: number | null;
}

export interface ProgramacionCreate {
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
  modulos: ProgramacionModuloSave[];
}

export interface ProgramacionClonar {
  nuevoCursoAcademico: string;
  nuevoTitulo: string | null;
  idCentroDestino: number | null;
  idDepartamentoDestino: number | null;
  idModalidadDestino: number | null;
}

export interface ProgramacionEstado {
  estado: EstadoProgramacion;
  fechaAprobacion: string | null;
  fechaRevision: string | null;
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
  modulos: unknown[];
  ranuras: unknown[];
  recursos: unknown[];
}