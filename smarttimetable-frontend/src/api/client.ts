import axios from 'axios';
import { useAuth } from '@/stores/authStore';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api' });

api.interceptors.request.use((config) => {
  const { token } = useAuth.getState();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (error) => {
    // Session expirée : on déconnecte (le 401 du formulaire de login est géré sur place).
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) useAuth.getState().logout();
    return Promise.reject(error);
  },
);

export const messageErreur = (e: unknown) =>
  (axios.isAxiosError(e) && (e.response?.data as { message?: string })?.message) || 'Une erreur est survenue';
