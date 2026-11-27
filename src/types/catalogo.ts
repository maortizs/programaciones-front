export interface OpcionCatalogo {
  id: number;
  nombre: string;
}

export interface CentroCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  municipio: string;
}

export interface GradoCatalogo {
  id: number;
  nombre: string;
  siglas: string;
}

export interface CicloBasico {
  id: number;
  codigo: string;
  nombre: string;
  siglas: string;
}

export interface CicloCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  siglas: string;
  competenciaGeneral: string | null;
  idGrado: number;
  nombreGrado: string;
  siglasGrado: string;
  idDepartamento: number;
  nombreDepartamento: string;
}

export interface PoliticaEvaluacionCatalogo {
  id: number;
  nombre: string;
  reglaRedondeoRa: string;
  decimalesRa: number;
  reglaRedondeoModulo: string;
  exigeMinimoTodosRa: boolean;
  notaMinimaSuperacionRa: number;
  notaMaximaSiFallaRa: number;
  guardaRaOrdinaria: boolean;
  guardaRaExtraordinaria: boolean;
}

export interface InstrumentoCatalogo {
  id: number;
  nombre: string;
  descripcion: string | null;
}

export interface RecursoCatalogo {
  id: number;
  tipo: string;
  nombre: string;
  descripcion: string | null;
  esGenerico: boolean;
}

export interface ModuloResumenCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  curso: number;
  horasTotales: number;
  variante: string;
  creditosEcts: number | null;
  ponderacionPersonalizable: boolean;
}

export interface CriterioEvaluacionCatalogo {
  id: number;
  codigo: string;
  descripcion: string;
  orden: number;
  ponderacion: number | null;
}

export interface ResultadoAprendizajeCatalogo {
  id: number;
  codigo: string;
  descripcion: string;
  orden: number;
  ponderacion: number;
  afectaPrl: boolean;
  criteriosEvaluacion: CriterioEvaluacionCatalogo[];
}

export interface ModuloDetalleCatalogo extends ModuloResumenCatalogo {
  ciclos: CicloBasico[];
  resultadosAprendizaje: ResultadoAprendizajeCatalogo[];
}
