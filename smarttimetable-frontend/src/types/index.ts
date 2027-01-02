// Types alignés sur database/schema.sql (noms de colonnes conservés).
export type RoleUtilisateur = 'eleve' | 'parent' | 'enseignant' | 'administration' | 'direction' | 'administrateur';
export type TypeSalle = 'classe' | 'laboratoire' | 'informatique' | 'gymnase';
export type DemiJournee = 'matin' | 'apres_midi';
export type StatutVersion = 'brouillon' | 'publiee' | 'archivee';
export type StatutRemplacement = 'en_attente' | 'propose' | 'accepte' | 'refuse' | 'annule';
export type ModeCreation = 'manuel' | 'automatique';

export interface Utilisateur {
  id: number; email: string; nom: string; prenom: string;
  role: RoleUtilisateur; actif: boolean; created_at: string;
  /** Enfants suivis, pour un parent (GET /utilisateurs) */
  eleve_ids?: number[];
}
/** Élève rattaché au compte d'un parent */
export interface Enfant { id: number; classe_id: number; nom: string; prenom: string; classe: string }
export interface Niveau { id: number; nom: string; ordre: number }
export interface Classe { id: number; niveau_id: number; nom: string; effectif: number | null }
export interface Eleve { id: number; utilisateur_id: number; classe_id: number }
export interface Matiere {
  id: number; code: string; nom: string; exigeante: boolean; type_salle_requis: TypeSalle;
}
export interface Programme { niveau_id: number; matiere_id: number; volume_horaire: number }
export interface Enseignant {
  id: number; utilisateur_id: number; volume_service_hebdo: number;
  /** Jointure enseignant_matiere */
  matiere_ids: number[];
}
export interface Salle { id: number; nom: string; type: TypeSalle; capacite: number | null }
export interface Creneau {
  id: number; jour: number; heure_debut: string; heure_fin: string;
  ordre: number; est_pause: boolean; demi_journee: DemiJournee;
}
export interface Version {
  id: number; numero: number; libelle: string | null; statut: StatutVersion;
  mode_creation: ModeCreation; score_qualite: number | null;
  duree_generation_ms: number | null; nb_seances: number | null; cree_par: number | null;
  /** Rapport avec le temps de génération habituel si elle a nettement ralenti, sinon null */
  ralentissement: number | null;
  created_at: string; published_at: string | null;
}
export interface Seance {
  id: number; version_id: number; classe_id: number; matiere_id: number;
  enseignant_id: number; salle_id: number; creneau_id: number;
}
export interface Indisponibilite { id: number; enseignant_id: number; creneau_id: number; motif: string | null }
/** Règle appliquée par le backend. Seules les préférences se règlent. */
export interface Contrainte {
  id: number; code: string; nom: string; description: string;
  type: 'obligatoire' | 'preference'; poids: number; active: boolean;
}
export interface Remplacement {
  id: number; seance_id: number; date_absence: string; enseignant_absent_id: number;
  enseignant_remplacant_id: number | null; motif: string | null;
  statut: StatutRemplacement; created_at: string;
}
// Entités absentes du schéma SQL (voir README) :
export interface Notification { id: number; utilisateur_id: number; message: string; lu: boolean; remplacement_id: number | null; created_at: string }
export interface EntreeAudit { id: number; date: string; utilisateur: string; action: string; cible: string }

/** Tout ce qu'un écran d'emploi du temps doit connaître (GET /referentiel). */
export interface Referentiel {
  niveaux: Niveau[]; classes: Classe[]; matieres: Matiere[]; programmes: Programme[];
  enseignants: (Enseignant & { nom: string; prenom: string; email: string; actif?: boolean })[];
  salles: (Salle & { disponible?: boolean })[]; creneaux: Creneau[]; indisponibilites: Indisponibilite[];
  contraintes: Contrainte[];
}
