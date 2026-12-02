import axios, { type AxiosError } from 'axios';
import type { ApiErrorPayload } from '../types/auth';

export const TOKEN_STORAGE_KEY = 'programaciones_jwt';

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorPayload | Blob>) => {
    const status = error.response?.status;

    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    let payload = error.response?.data;
    if (payload instanceof Blob) {
      try {
        const texto = await payload.text();
        payload = JSON.parse(texto) as ApiErrorPayload;
      } catch {
        // Si la respuesta binaria no es JSON, se mantiene el mensaje por defecto
      }
    }

    const mensajeServidor =
      payload && !(payload instanceof Blob) ? payload.message : undefined;

    const mensaje =
      mensajeServidor ||
      (status === 403
        ? 'No tienes permisos suficientes para realizar esta operación.'
        : 'Error de comunicación con el servidor.');

    return Promise.reject(new Error(mensaje));
  }
);