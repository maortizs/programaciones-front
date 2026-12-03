export interface OpcionCatalogo {
  id: number;
  nombre: string;
}

export interface CentroCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  municipio: string | null;
}

export interface GradoCatalogo {
  id: number;
  codigo?: string;
  nombre: string;
  siglas?: string;
}

export interface PoliticaRedondeoCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  requiereDecimales: boolean;
  orden: number;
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

export interface CicloBasico {
  id: number;
  codigo: string;
  nombre: string;
  siglas: string;
}

export interface ModuloResumenCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  curso: number;
  horasTotales: number | null;
  variante: string | null;
  creditosEcts: number | null;
  ponderacionPersonalizable: boolean;
}

export interface RecursoCatalogo {
  id: number;
  tipo: string;
  nombre: string;
  descripcion: string | null;
  esGenerico: boolean;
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
  ponderacion: number | null;
  afectaPrl: boolean;
  criteriosEvaluacion?: CriterioEvaluacionCatalogo[];
  criterios?: CriterioEvaluacionCatalogo[];
}

export interface ModuloDetalleCatalogo {
  id: number;
  codigo: string;
  nombre: string;
  curso: number;
  horasTotales: number | null;
  variante: string | null;
  creditosEcts: number | null;
  ponderacionPersonalizable: boolean;
  ciclos: CicloBasico[];
  resultadosAprendizaje: ResultadoAprendizajeCatalogo[];
}

export interface InstrumentoCatalogo {
  id: number;
  nombre: string;
  descripcion: string | null;
}