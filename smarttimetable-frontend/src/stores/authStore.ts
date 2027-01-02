import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { RoleUtilisateur, Utilisateur } from '@/types';

interface AuthState {
  user: Utilisateur | null;
  token: string | null;
  role: RoleUtilisateur | null;
  login: (token: string, user: Utilisateur) => void;
  setUser: (user: Utilisateur) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      user: null, token: null, role: null,
      login: (token, user) => set({ token, user, role: user.role }),
      setUser: (user) => set({ user, role: user.role }),
      logout: () => set({ token: null, user: null, role: null }),
    }),
    { name: 'st-auth' },
  ),
);
