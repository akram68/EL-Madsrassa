import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, messageErreur } from './client';
import type {
  Enfant, EntreeAudit, Notification, Referentiel, Remplacement, Seance, Utilisateur, Version,
} from '@/types';

export function useGet<T>(url: string, enabled = true) {
  return useQuery({ queryKey: [url], queryFn: async () => (await api.get<T>(url)).data, enabled });
}

export const useReferentiel = () => useGet<Referentiel>('/referentiel');
export const useUtilisateurs = () => useGet<Utilisateur[]>('/utilisateurs');
export const useVersions = () => useGet<Version[]>('/versions');
export const useSeances = (versionId?: number | string) =>
  useGet<Seance[]>(`/versions/${versionId}/seances`, !!versionId);
/** Séances de la version publiée, filtrées côté serveur selon le rôle. */
export const useMesSeances = (eleveId?: number) =>
  useGet<{ version: Version | null; seances: Seance[] }>(`/me/emploi-du-temps${eleveId ? `?eleve_id=${eleveId}` : ''}`);
export const useEnfants = () => useGet<Enfant[]>('/me/enfants');
export interface RemplacementDetail extends Remplacement {
  seance: Seance;
}
export const useRemplacements = () => useGet<RemplacementDetail[]>('/remplacements');
export const useNotifications = () => useGet<Notification[]>('/notifications');
export const useAudit = () => useGet<EntreeAudit[]>('/audit');

interface Requete { method: 'post' | 'put' | 'patch' | 'delete'; url: string; data?: unknown; succes?: string }

/** Mutation unique : toast de succès/erreur puis rafraîchissement du cache. */
export function useApi<T = unknown>() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ method, url, data }: Requete) => (await api.request<T>({ method, url, data })).data,
    onSuccess: (_d, v) => { if (v.succes) toast.success(v.succes); return qc.invalidateQueries(); },
    onError: (e) => toast.error(messageErreur(e)),
  });
}
