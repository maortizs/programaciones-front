export type RolUsuario = 'ADMIN' | 'PROFESOR';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UsuarioActual {
  token: string;
  tipoToken: string;
  id: number;
  username: string;
  nombreCompleto: string;
  email: string;
  rol: RolUsuario;
  idDepartamento: number | null;
  nombreDepartamento: string | null;
}

export type LoginResponse = UsuarioActual;

export interface ApiErrorPayload {
  timestamp?: string;
  status: number;
  error?: string;
  message: string;
}
