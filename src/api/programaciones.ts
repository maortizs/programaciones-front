import axios from 'axios';
import { http as api } from './http';
import type {
  ProgramacionClonar,
  ProgramacionCreate,
  ProgramacionDetalle,
  ProgramacionEstado,
  ProgramacionFiltros,
  ProgramacionResumen,
} from '../types/programaciones';

export function extraerMensajeErrorApi(
  error: unknown,
  fallback = 'Ha ocurrido un error inesperado al comunicarse con el servidor.',
): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; mensaje?: string; error?: string; detail?: string }
      | string
      | undefined;

    if (typeof data === 'string' && data.trim()) {
      return data;
    }
    if (data && typeof data === 'object') {
      return data.message || data.mensaje || data.detail || data.error || fallback;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function limpiarFiltros(filtros?: ProgramacionFiltros): Record<string, string | number> | undefined {
  if (!filtros) return undefined;
  const params: Record<string, string | number> = {};

  if (filtros.cursoAcademico?.trim()) params.cursoAcademico = filtros.cursoAcademico.trim();
  if (filtros.idDepartamento) params.idDepartamento = filtros.idDepartamento;
  if (filtros.idCiclo) params.idCiclo = filtros.idCiclo;
  if (filtros.idModulo) params.idModulo = filtros.idModulo;
  if (filtros.estado?.trim()) params.estado = filtros.estado.trim();

  return Object.keys(params).length > 0 ? params : undefined;
}

function extraerNombreArchivo(contentDisposition: string | undefined, porDefecto: string): string {
  if (!contentDisposition) return porDefecto;

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]);
  }

  const asciiMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
  if (asciiMatch?.[1]) {
    return asciiMatch[1];
  }

  return porDefecto;
}

async function descargarDocumento(url: string, nombrePorDefecto: string): Promise<void> {
  const response = await api.get<Blob>(url, { responseType: 'blob' });
  const nombreArchivo = extraerNombreArchivo(
    response.headers['content-disposition'],
    nombrePorDefecto,
  );

  const blobUrl = window.URL.createObjectURL(response.data);
  const enlace = document.createElement('a');
  enlace.href = blobUrl;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.URL.revokeObjectURL(blobUrl);
}

export const programacionesApi = {
  async listar(filtros?: ProgramacionFiltros): Promise<ProgramacionResumen[]> {
    const { data } = await api.get<ProgramacionResumen[]>('/programaciones', {
      params: limpiarFiltros(filtros),
    });
    return data;
  },

  async obtenerDetalle(id: number): Promise<ProgramacionDetalle> {
    const { data } = await api.get<ProgramacionDetalle>(`/programaciones/${id}`);
    return data;
  },

  async crear(payload: ProgramacionCreate): Promise<ProgramacionDetalle> {
    const { data } = await api.post<ProgramacionDetalle>('/programaciones', payload);
    return data;
  },

  async cambiarEstado(id: number, payload: ProgramacionEstado): Promise<ProgramacionDetalle> {
    const { data } = await api.patch<ProgramacionDetalle>(`/programaciones/${id}/estado`, payload);
    return data;
  },

  async clonar(id: number, payload: ProgramacionClonar): Promise<ProgramacionDetalle> {
    const { data } = await api.post<ProgramacionDetalle>(`/programaciones/${id}/clonar`, payload);
    return data;
  },

  async eliminar(id: number): Promise<void> {
    await api.delete(`/programaciones/${id}`);
  },

  async descargarDocxOficial(id: number, nombreFallback = `programacion-${id}.docx`): Promise<void> {
    await descargarDocumento(`/programaciones/${id}/export/docx`, nombreFallback);
  },

  async descargarDocxBorrador(id: number, nombreFallback = `borrador-${id}.docx`): Promise<void> {
    await descargarDocumento(`/programaciones/${id}/export/docx/borrador`, nombreFallback);
  },
};