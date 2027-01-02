import type { DemiJournee, RoleUtilisateur, StatutRemplacement, StatutVersion, TypeSalle } from '@/types';

export const ROLE_LABELS: Record<RoleUtilisateur, string> = {
  administrateur: 'Administrateur', administration: 'Administration', direction: 'Direction',
  enseignant: 'Enseignant', eleve: 'Élève', parent: 'Parent',
};
export const HOME: Record<RoleUtilisateur, string> = {
  administrateur: '/admin', administration: '/administration', direction: '/administration',
  enseignant: '/enseignant', eleve: '/eleve', parent: '/parent',
};
export const TYPE_SALLE_LABELS: Record<TypeSalle, string> = {
  classe: 'Salle de classe', laboratoire: 'Laboratoire',
  informatique: 'Salle informatique', gymnase: 'Gymnase',
};
export const DEMI_JOURNEE_LABELS: Record<DemiJournee, string> = { matin: 'Matin', apres_midi: 'Après-midi' };
export const VERSION_LABELS: Record<StatutVersion, string> = {
  brouillon: 'Brouillon', publiee: 'Publiée', archivee: 'Archivée',
};
export const REMPLACEMENT_LABELS: Record<StatutRemplacement, string> = {
  en_attente: 'En attente', propose: 'Proposé', accepte: 'Accepté', refuse: 'Refusé', annule: 'Annulé',
};

export type Tone = 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'violet';
export const TYPE_SALLE_TONE: Record<TypeSalle, Tone> = { classe: 'blue', laboratoire: 'violet', informatique: 'green', gymnase: 'amber' };
export const VERSION_TONE: Record<StatutVersion, Tone> = { brouillon: 'amber', publiee: 'green', archivee: 'gray' };
export const REMPLACEMENT_TONE: Record<StatutRemplacement, Tone> = {
  en_attente: 'amber', propose: 'blue', accepte: 'green', refuse: 'red', annule: 'gray',
};

export const MATIERE_COLORS = ['#4f46e5', '#0891b2', '#16a34a', '#d97706', '#dc2626', '#9333ea', '#db2777', '#65a30d'];
export const matiereColor = (id: number) => MATIERE_COLORS[(id - 1) % MATIERE_COLORS.length];

/** Jour ISO (1 = lundi). L'ordre d'affichage commence le dimanche (semaine dimanche–jeudi). */
export const JOURS: Record<number, string> = {
  1: 'Lundi', 2: 'Mardi', 3: 'Mercredi', 4: 'Jeudi', 5: 'Vendredi', 6: 'Samedi', 7: 'Dimanche',
};
export const JOURS_ORDRE = [7, 1, 2, 3, 4, 5, 6];
