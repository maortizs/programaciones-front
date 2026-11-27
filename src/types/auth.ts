export type RolUsuario = 'ADMIN' | 'PROFESOR';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  tipoToken?: string;
  expiresIn?: number;
}

export interface UsuarioActual {
  id: number;
  username: string;
  nombre: string;
  apellidos: string;
  email: string;
  rol: RolUsuario;
  idDepartamento: number | null;
  nombreDepartamento: string | null;
  activo: boolean;
}

export interface ApiErrorPayload {
  timestamp?: string;
  status: number;
  error?: string;
  message: string;
}
