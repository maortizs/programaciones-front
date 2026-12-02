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

export interface PoliticaEvaluacionCatalogo {
  id: number;
  nombre: string;
  reglaRedondeoRa: string;
  decimalesRa: number;
  reglaRedondeoModulo: string;
  exigeMinimoTodosRa: boolean;
  notaMinimaSuperacionRa: number | null;
  notaMaximaSiFallaRa: number | null;
  guardaRaOrdinaria: boolean;
  guardaRaExtraordinaria: boolean;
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