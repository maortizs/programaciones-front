import { http as api } from './http';
import type {
  CentroCatalogo,
  CicloCatalogo,
  GradoCatalogo,
  ModuloResumenCatalogo,
  OpcionCatalogo,
  PoliticaRedondeoCatalogo,
  RecursoCatalogo,
  InstrumentoCatalogo,
  ModuloDetalleCatalogo
} from '../types/catalogos';

export const catalogosApi = {
  async listarCentros(): Promise<CentroCatalogo[]> {
    const { data } = await api.get<CentroCatalogo[]>('/catalogos/centros');
    return data;
  },

  async listarDepartamentos(idCentro?: number): Promise<OpcionCatalogo[]> {
    const { data } = await api.get<OpcionCatalogo[]>('/catalogos/departamentos', {
      params: idCentro ? { idCentro } : undefined,
    });
    return data;
  },

  async listarGrados(): Promise<GradoCatalogo[]> {
    const { data } = await api.get<GradoCatalogo[]>('/catalogos/grados');
    return data;
  },

  async listarModalidades(): Promise<OpcionCatalogo[]> {
    const { data } = await api.get<OpcionCatalogo[]>('/catalogos/modalidades');
    return data;
  },

  async listarRegimenes(): Promise<OpcionCatalogo[]> {
    const { data } = await api.get<OpcionCatalogo[]>('/catalogos/regimenes');
    return data;
  },

  async listarPoliticasRedondeo(): Promise<PoliticaRedondeoCatalogo[]> {
    const { data } = await api.get<PoliticaRedondeoCatalogo[]>('/catalogos/politicas-redondeo');
    return data;
  },

  async listarCiclos(idDepartamento?: number): Promise<CicloCatalogo[]> {
    const { data } = await api.get<CicloCatalogo[]>('/catalogos/ciclos', {
      params: idDepartamento ? { idDepartamento } : undefined,
    });
    return data;
  },

  async obtenerCiclo(id: number): Promise<CicloCatalogo> {
    const { data } = await api.get<CicloCatalogo>(`/catalogos/ciclos/${id}`);
    return data;
  },

  async listarModulos(idCiclo?: number): Promise<ModuloResumenCatalogo[]> {
    const { data } = await api.get<ModuloResumenCatalogo[]>('/catalogos/modulos', {
      params: idCiclo ? { idCiclo } : undefined,
    });
    return data;
  },

  async listarRecursos(soloGenericos?: boolean): Promise<RecursoCatalogo[]> {
    const { data } = await api.get<RecursoCatalogo[]>('/catalogos/recursos', {
      params: soloGenericos !== undefined ? { soloGenericos } : undefined,
    });
    return data;
  },

  async obtenerModuloDetalle(id: number): Promise<ModuloDetalleCatalogo> {
    const { data } = await api.get<ModuloDetalleCatalogo>(`/catalogos/modulos/${id}`);
    return data;
  },

  async listarInstrumentosEvaluacion(): Promise<InstrumentoCatalogo[]> {
    const { data } = await api.get<InstrumentoCatalogo[]>('/catalogos/instrumentos-evaluacion');
    return data;
  },

  async listarInstrumentosCalificacion(): Promise<InstrumentoCatalogo[]> {
    const { data } = await api.get<InstrumentoCatalogo[]>('/catalogos/instrumentos-calificacion');
    return data;
  },
};