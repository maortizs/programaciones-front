import { http } from './http';
import type { LoginRequest, LoginResponse, UsuarioActual } from '../types/auth';

export const authApi = {
  async login(credenciales: LoginRequest): Promise<LoginResponse> {
    const { data } = await http.post<LoginResponse>('/auth/login', credenciales);
    return data;
  },

  async obtenerPerfilActual(): Promise<UsuarioActual> {
    const { data } = await http.get<UsuarioActual>('/auth/me');
    return data;
  },
};
