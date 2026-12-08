import axios from 'axios';
import type {
  ModoBloqueMoodle,
  ProgramacionClonarPayload,
  ProgramacionCreatePayload,
  ProgramacionDetalle,
  ProgramacionEstadoPayload,
  ProgramacionFiltros,
  ProgramacionRecursoSavePayload,
  ProgramacionRecursoCreatePayload,
  ProgramacionResumen,
  ProgramacionUpdatePayload,
  PonderacionModulo,
  RaPonderacionUpdatePayload,
  TextoRanuraSavePayload,
  ContenidoNodoSavePayload,
  UnidadDidacticaDetalle,
  UnidadDidacticaResumen,
  UnidadDidacticaSavePayload,
  UnidadInstrumentoSavePayload,
} from '../types/programaciones';
import { http } from './http';

function dispararDescargaBlob(blob: Blob, nombreArchivo: string): void {
  const url = window.URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.URL.revokeObjectURL(url);
}

function extraerNombreArchivoDescarga(
  contentDisposition: string | undefined,
  respaldo: string,
): string {
  if (!contentDisposition) {
    return respaldo;
  }

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }

  const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }

  return respaldo;
}

export function extraerMensajeErrorApi(error: unknown, respaldo: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) {
      return data.message;
    }
  }
  return respaldo;
}

export const programacionesApi = {
  async listar(filtros: ProgramacionFiltros = {}): Promise<ProgramacionResumen[]> {
    const params: Record<string, string | number> = {};
    if (filtros.cursoAcademico?.trim()) {
      params.cursoAcademico = filtros.cursoAcademico.trim();
    }
    if (filtros.idDepartamento) {
      params.idDepartamento = filtros.idDepartamento;
    }
    if (filtros.idCiclo) {
      params.idCiclo = filtros.idCiclo;
    }
    if (filtros.idModulo) {
      params.idModulo = filtros.idModulo;
    }
    if (filtros.estado) {
      params.estado = filtros.estado;
    }

    const { data } = await http.get<ProgramacionResumen[]>('/programaciones', { params });
    return data;
  },

  async obtenerDetalle(id: number): Promise<ProgramacionDetalle> {
    const { data } = await http.get<ProgramacionDetalle>(`/programaciones/${id}`);
    return data;
  },

  async crear(payload: ProgramacionCreatePayload): Promise<ProgramacionDetalle> {
    const { data } = await http.post<ProgramacionDetalle>('/programaciones', payload);
    return data;
  },

  async actualizar(id: number, payload: ProgramacionUpdatePayload): Promise<ProgramacionDetalle> {
    const { data } = await http.put<ProgramacionDetalle>(`/programaciones/${id}`, payload);
    return data;
  },

  async guardarRanuras(
    id: number,
    textos: TextoRanuraSavePayload[],
  ): Promise<ProgramacionDetalle> {
    const { data } = await http.put<ProgramacionDetalle>(
      `/programaciones/${id}/ranuras`,
      textos,
    );
    return data;
  },

  async guardarRecursos(
    id: number,
    recursos: ProgramacionRecursoSavePayload[],
  ): Promise<ProgramacionDetalle> {
    const { data } = await http.put<ProgramacionDetalle>(
      `/programaciones/${id}/recursos`,
      recursos,
    );
    return data;
  },

  async crearRecursoEspecifico(
    id: number,
    payload: ProgramacionRecursoCreatePayload,
  ): Promise<ProgramacionDetalle> {
    const { data } = await http.post<ProgramacionDetalle>(
      `/programaciones/${id}/recursos`,
      payload,
    );
    return data;
  },

  async cambiarEstado(
    id: number,
    payload: ProgramacionEstadoPayload,
  ): Promise<ProgramacionDetalle> {
    const { data } = await http.patch<ProgramacionDetalle>(
      `/programaciones/${id}/estado`,
      payload,
    );
    return data;
  },

  async clonar(id: number, payload: ProgramacionClonarPayload): Promise<ProgramacionDetalle> {
    const { data } = await http.post<ProgramacionDetalle>(
      `/programaciones/${id}/clonar`,
      payload,
    );
    return data;
  },

  async eliminar(id: number): Promise<void> {
    await http.delete(`/programaciones/${id}`);
  },

  async descargarDocxOficial(id: number, nombreArchivo = `programacion-${id}.docx`): Promise<void> {
    const { data } = await http.get<Blob>(`/programaciones/${id}/export/docx`, {
      responseType: 'blob',
    });
    dispararDescargaBlob(data, nombreArchivo);
  },

  async descargarDocxBorrador(id: number, nombreArchivo = `borrador-${id}.docx`): Promise<void> {
    const { data } = await http.get<Blob>(`/programaciones/${id}/export/docx/borrador`, {
      responseType: 'blob',
    });
    dispararDescargaBlob(data, nombreArchivo);
  },

  async descargarCalificadorMoodle(
    id: number,
    opciones: {
      excluirVacias: boolean;
      modoBloque: ModoBloqueMoodle;
      borrador: boolean;
      nombreRespaldo?: string;
    },
  ): Promise<void> {
    const ruta = opciones.borrador
      ? `/programaciones/${id}/export/moodle/borrador`
      : `/programaciones/${id}/export/moodle`;

    const respaldo =
      opciones.nombreRespaldo ??
      (opciones.modoBloque === 'SEPARADO'
        ? `calificadores-moodle-${id}.zip`
        : `calificador-moodle-${id}.mbz`);

    try {
      const response = await http.get<Blob>(ruta, {
        params: {
          excluirVacias: opciones.excluirVacias,
          modoBloque: opciones.modoBloque,
        },
        responseType: 'blob',
      });

      const disposition = response.headers['content-disposition'] as string | undefined;
      const nombreArchivo = extraerNombreArchivoDescarga(disposition, respaldo);
      dispararDescargaBlob(response.data, nombreArchivo);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
        const texto = await err.response.data.text();
        try {
          const json = JSON.parse(texto) as { message?: string; detail?: string };
          throw new Error(json.message || json.detail || texto);
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message !== texto) {
            throw parseErr;
          }
          throw new Error(texto || 'No se pudo generar el calificador de Moodle.');
        }
      }
      throw err;
    }
  },

  async obtenerPonderacionesModulo(
    idProgramacion: number,
    idModulo: number,
  ): Promise<PonderacionModulo> {
    const { data } = await http.get<PonderacionModulo>(
      `/programaciones/${idProgramacion}/modulos/${idModulo}/ponderaciones`,
    );
    return data;
  },

  async guardarPonderacionesModulo(
    idProgramacion: number,
    idModulo: number,
    actualizaciones: RaPonderacionUpdatePayload[],
  ): Promise<PonderacionModulo> {
    const { data } = await http.put<PonderacionModulo>(
      `/programaciones/${idProgramacion}/modulos/${idModulo}/ponderaciones`,
      actualizaciones,
    );
    return data;
  },

  async restaurarPonderacionesModulo(
    idProgramacion: number,
    idModulo: number,
  ): Promise<PonderacionModulo> {
    const { data } = await http.delete<PonderacionModulo>(
      `/programaciones/${idProgramacion}/modulos/${idModulo}/ponderaciones`,
    );
    return data;
  },

  async listarUnidadesModulo(
    idProgramacion: number,
    idModulo: number,
  ): Promise<UnidadDidacticaResumen[]> {
    const { data } = await http.get<UnidadDidacticaResumen[]>(
      `/programaciones/${idProgramacion}/modulos/${idModulo}/unidades`,
    );
    return data;
  },

  async crearUnidad(
    idProgramacion: number,
    idModulo: number,
    payload: UnidadDidacticaSavePayload,
  ): Promise<UnidadDidacticaDetalle> {
    const { data } = await http.post<UnidadDidacticaDetalle>(
      `/programaciones/${idProgramacion}/modulos/${idModulo}/unidades`,
      payload,
    );
    return data;
  },

  async obtenerDetalleUnidad(idUnidad: number): Promise<UnidadDidacticaDetalle> {
    const { data } = await http.get<UnidadDidacticaDetalle>(`/unidades/${idUnidad}`);
    return data;
  },

  async actualizarUnidad(
    idUnidad: number,
    payload: UnidadDidacticaSavePayload,
  ): Promise<UnidadDidacticaDetalle> {
    const { data } = await http.put<UnidadDidacticaDetalle>(`/unidades/${idUnidad}`, payload);
    return data;
  },

  async eliminarUnidad(idUnidad: number): Promise<void> {
    await http.delete(`/unidades/${idUnidad}`);
  },

  async guardarActividadEnsenanza(
    idUnidad: number,
    actividadesEnsenanzaHtml: string,
  ): Promise<UnidadDidacticaDetalle> {
    const { data } = await http.put<UnidadDidacticaDetalle>(
      `/unidades/${idUnidad}/actividades-ensenanza`,
      { actividadesEnsenanzaHtml },
    );
    return data;
  },

  async guardarContenidosUnidad(
    idUnidad: number,
    bloques: ContenidoNodoSavePayload[],
  ): Promise<UnidadDidacticaDetalle> {
    const { data } = await http.put<UnidadDidacticaDetalle>(
      `/unidades/${idUnidad}/contenidos`,
      bloques,
    );
    return data;
  },

  async guardarInstrumentosUnidad(
    idUnidad: number,
    instrumentos: UnidadInstrumentoSavePayload[],
  ): Promise<UnidadDidacticaDetalle> {
    const { data } = await http.put<UnidadDidacticaDetalle>(
      `/unidades/${idUnidad}/instrumentos`,
      instrumentos,
    );
    return data;
  },
};