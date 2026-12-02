import type { EstadoProgramacion } from '../types/programaciones';

export interface OpcionTransicionEstado {
  valor: EstadoProgramacion;
  etiqueta: string;
  descripcion: string;
  requiereFechaAprobacion?: boolean;
  requiereFechaRevision?: boolean;
}

export function esProgramacionEditable(estado: EstadoProgramacion): boolean {
  return estado === 'BORRADOR' || estado === 'REVISION';
}

export function esProgramacionEliminable(estado: EstadoProgramacion): boolean {
  return estado === 'BORRADOR';
}

export function mostrarDescargaBorrador(estado: EstadoProgramacion): boolean {
  return estado === 'BORRADOR' || estado === 'REVISION';
}

export function mostrarDescargaOficial(estado: EstadoProgramacion): boolean {
  return estado === 'APROBADA' || estado === 'REVISION' || estado === 'DEFINITIVA';
}

export function obtenerTransicionesPermitidas(
  estadoActual: EstadoProgramacion,
  esAdmin: boolean,
): OpcionTransicionEstado[] {
  switch (estadoActual) {
    case 'BORRADOR':
      return [
        {
          valor: 'APROBADA',
          etiqueta: 'APROBADA (validar y aprobar)',
          descripcion:
            'Valida ponderaciones RA/CE, horas de unidades y apartados obligatorios, y bloquea la edición.',
          requiereFechaAprobacion: true,
        },
      ];

    case 'APROBADA': {
      const opciones: OpcionTransicionEstado[] = [
        {
          valor: 'REVISION',
          etiqueta: 'REVISION (reabrir para modificar)',
          descripcion:
            'Habilita de nuevo la edición para aplicar correcciones dejando constancia de la fecha de revisión.',
          requiereFechaRevision: true,
        },
      ];
      if (esAdmin) {
        opciones.push(
          {
            valor: 'DEFINITIVA',
            etiqueta: 'DEFINITIVA (cierre de curso)',
            descripcion:
              'Congela la programación definitivamente al finalizar el curso para archivo oficial.',
          },
          {
            valor: 'BORRADOR',
            etiqueta: 'BORRADOR (devolver a borrador)',
            descripcion: 'Solo administradores. Permite editar libremente o eliminar.',
          },
        );
      }
      return opciones;
    }

    case 'REVISION': {
      const opciones: OpcionTransicionEstado[] = [
        {
          valor: 'APROBADA',
          etiqueta: 'APROBADA (validar y aprobar revisión)',
          descripcion:
            'Revalida la programación completa y vuelve a bloquear su edición.',
          requiereFechaAprobacion: true,
        },
      ];
      if (esAdmin) {
        opciones.push(
          {
            valor: 'DEFINITIVA',
            etiqueta: 'DEFINITIVA (cierre de curso)',
            descripcion:
              'Congela la programación definitivamente al finalizar el curso para archivo oficial.',
          },
          {
            valor: 'BORRADOR',
            etiqueta: 'BORRADOR (devolver a borrador)',
            descripcion: 'Solo administradores. Permite editar libremente o eliminar.',
          },
        );
      }
      return opciones;
    }

    case 'DEFINITIVA':
      if (!esAdmin) {
        return [];
      }
      return [
        {
          valor: 'REVISION',
          etiqueta: 'REVISION (reabrir programación definitiva)',
          descripcion:
            'Solo administradores. Habilita la edición registrando fecha de revisión.',
          requiereFechaRevision: true,
        },
        {
          valor: 'BORRADOR',
          etiqueta: 'BORRADOR (devolver a borrador)',
          descripcion: 'Solo administradores. Permite editar libremente o eliminar.',
        },
      ];
  }
}

export function puedeCambiarEstado(estadoActual: EstadoProgramacion, esAdmin: boolean): boolean {
  return obtenerTransicionesPermitidas(estadoActual, esAdmin).length > 0;
}