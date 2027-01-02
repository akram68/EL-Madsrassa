// Base en mémoire du mock, persistée dans localStorage pour survivre au rechargement.
import type {
  Classe, Contrainte, Creneau, Eleve, Enseignant, EntreeAudit, Indisponibilite, Matiere, Niveau, Notification,
  Programme, Referentiel, Remplacement, Salle, Seance, Utilisateur, Version,
} from '@/types';
import { generer, score } from '@/lib/edt';

export type Compte = Utilisateur & { mot_de_passe: string };

export interface Db {
  utilisateurs: Compte[]; niveaux: Niveau[]; classes: Classe[]; eleves: Eleve[]; matieres: Matiere[];
  programmes: Programme[]; enseignants: Enseignant[]; salles: Salle[]; creneaux: Creneau[];
  versions: Version[]; seances: Seance[]; indisponibilites: Indisponibilite[];
  remplacements: Remplacement[]; notifications: Notification[]; audit: EntreeAudit[];
  contraintes: Contrainte[]; parents: { parent_id: number; eleve_id: number }[];
}

const KEY = 'st-mock-db-v2';

const contraintes: Contrainte[] = ([
  ['CLASSE_UNIQUE', 'Une classe à la fois', 'Une classe ne suit qu’un cours par créneau', 'obligatoire', 10],
  ['ENSEIGNANT_UNIQUE', 'Un enseignant à la fois', 'Un enseignant n’assure qu’un cours par créneau', 'obligatoire', 10],
  ['SALLE_UNIQUE', 'Une salle à la fois', 'Une salle n’accueille qu’un cours par créneau', 'obligatoire', 10],
  ['VOLUME_HORAIRE', 'Volume horaire respecté', 'Le programme du niveau n’est ni dépassé ni incomplet', 'obligatoire', 10],
  ['DISPONIBILITE', 'Disponibilité des enseignants', 'Aucun cours sur un créneau déclaré indisponible', 'obligatoire', 10],
  ['HABILITATION', 'Enseignant habilité', 'L’enseignant enseigne cette matière', 'obligatoire', 10],
  ['SALLE_ADAPTEE', 'Salle adaptée', 'Type de salle requis et capacité suffisante', 'obligatoire', 10],
  ['HEURES_CONSECUTIVES', 'Pas plus de deux heures consécutives', 'Une même matière ne dépasse pas deux heures d’affilée', 'preference', 4],
  ['MATIERES_EXIGEANTES_MATIN', 'Matières exigeantes le matin', 'Les matières marquées « exigeante » sont placées plutôt le matin', 'preference', 2],
  ['REPARTITION_EQUILIBREE', 'Répartition équilibrée', 'Les heures d’une classe sont étalées sur la semaine', 'preference', 3],
  ['SERVICE_ENSEIGNANT', 'Service des enseignants', 'Un enseignant ne dépasse pas son volume de service', 'preference', 6],
] as const).map(([code, nom, description, type, poids], i) => ({ id: i + 1, code, nom, description, type, poids, active: true }));

export const nextId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;

export function referentiel(db: Db): Referentiel {
  const { niveaux, classes, matieres, programmes, salles, creneaux, indisponibilites } = db;
  const enseignants = db.enseignants.map((e) => {
    const u = db.utilisateurs.find((x) => x.id === e.utilisateur_id)!;
    return { ...e, nom: u.nom, prenom: u.prenom, email: u.email };
  });
  return { niveaux, classes, matieres, programmes, salles, creneaux, indisponibilites, enseignants, contraintes: db.contraintes };
}

function seed(): Db {
  const now = new Date().toISOString();
  const utilisateurs: Compte[] = [];
  const user = (prenom: string, nom: string, role: Utilisateur['role'], email?: string) => {
    const id = utilisateurs.length + 1;
    utilisateurs.push({ id, prenom, nom, role, actif: true, created_at: now, mot_de_passe: 'admin123', email: email ?? `${prenom}.${nom}@demo.fr`.toLowerCase() });
    return id;
  };
  user('Admin', 'Système', 'administrateur', 'admin@demo.fr');
  user('Samira', 'Haddad', 'administration', 'administration@demo.fr');

  const profs: [string, string, number[], string?][] = [
    ['Karim', 'Benali', [1], 'enseignant@demo.fr'], ['Nadia', 'Cherif', [1]], ['Yacine', 'Mansouri', [2]],
    ['Lila', 'Amrani', [3]], ['Omar', 'Belkacem', [4]], ['Sonia', 'Kaci', [5]], ['Farid', 'Ziani', [6]],
  ];
  const enseignants: Enseignant[] = profs.map(([p, n, matiere_ids, mail], i) => ({
    id: i + 1, utilisateur_id: user(p, n, 'enseignant', mail), volume_service_hebdo: 18, matiere_ids,
  }));
  const eleves: Eleve[] = [
    ['Amine', 'Saadi', 1, 'eleve@demo.fr'], ['Ines', 'Rahmani', 1], ['Walid', 'Toumi', 2], ['Meriem', 'Slimani', 3],
  ].map(([p, n, c, mail], i) => ({ id: i + 1, utilisateur_id: user(p as string, n as string, 'eleve', mail as string), classe_id: c as number }));

  user('Rachid', 'Mokrani', 'direction', 'direction@demo.fr');
  const parents = [{ parent_id: user('Leila', 'Saadi', 'parent', 'parent@demo.fr'), eleve_id: 1 }];

  const creneaux: Creneau[] = [];
  const grille = [
    ['08:00', '09:00'], ['09:00', '10:00'], ['10:00', '10:15'], ['10:15', '11:15'], ['11:15', '12:15'],
    ['12:15', '13:30'], ['13:30', '14:30'], ['14:30', '15:30'],
  ];
  for (const jour of [7, 1, 2, 3, 4])
    grille.forEach(([heure_debut, heure_fin], i) => creneaux.push({
      id: creneaux.length + 1, jour, heure_debut, heure_fin, ordre: i + 1,
      est_pause: i === 2 || i === 5, demi_journee: i < 5 ? 'matin' : 'apres_midi',
    }));

  const matieres: Matiere[] = (
    [['MATH', 'Mathématiques', true, 'classe'], ['PHY', 'Physique', true, 'laboratoire'], ['FR', 'Français', false, 'classe'],
     ['ANG', 'Anglais', false, 'classe'], ['INFO', 'Informatique', false, 'informatique'], ['EPS', 'Sport', false, 'gymnase']] as const
  ).map(([code, nom, exigeante, type_salle_requis], i) => ({ id: i + 1, code, nom, exigeante, type_salle_requis }));

  const db: Db = {
    utilisateurs, enseignants, eleves, creneaux, matieres, contraintes, parents,
    niveaux: [{ id: 1, nom: '1ère année', ordre: 1 }, { id: 2, nom: '2ème année', ordre: 2 }],
    classes: [{ id: 1, niveau_id: 1, nom: '1A', effectif: 30 }, { id: 2, niveau_id: 1, nom: '1B', effectif: 28 }, { id: 3, niveau_id: 2, nom: '2A', effectif: 26 }],
    programmes: [1, 2].flatMap((niveau_id) => [5, 3, 4, 3, 2, 2].map((v, i) => ({ niveau_id, matiere_id: i + 1, volume_horaire: v }))),
    salles: [
      { id: 1, nom: 'Salle 1', type: 'classe', capacite: 35 }, { id: 2, nom: 'Salle 2', type: 'classe', capacite: 35 },
      { id: 3, nom: 'Salle 3', type: 'classe', capacite: 32 }, { id: 4, nom: 'Labo 1', type: 'laboratoire', capacite: 30 },
      { id: 5, nom: 'Salle info', type: 'informatique', capacite: 30 }, { id: 6, nom: 'Gymnase', type: 'gymnase', capacite: 60 },
    ],
    indisponibilites: [{ id: 1, enseignant_id: 1, creneau_id: 1, motif: 'Réunion pédagogique' }],
    versions: [
      { id: 1, numero: 1, libelle: 'Rentrée (publiée)', statut: 'publiee', mode_creation: 'automatique', score_qualite: null, duree_generation_ms: 42, nb_seances: null, ralentissement: null, cree_par: 2, created_at: now, published_at: now },
      { id: 2, numero: 2, libelle: 'Brouillon à compléter', statut: 'brouillon', mode_creation: 'manuel', score_qualite: null, duree_generation_ms: null, nb_seances: null, ralentissement: null, cree_par: 2, created_at: now, published_at: null },
    ],
    seances: [], remplacements: [], notifications: [],
    audit: [{ id: 1, date: now, utilisateur: 'Admin Système', action: 'Création du compte', cible: 'administration@demo.fr' }],
  };
  const base = generer(1, referentiel(db));
  const copie = base.filter((_, i) => i % 6 !== 0).map((s) => ({ ...s, version_id: 2 }));
  db.seances = [...base, ...copie].map((s, i) => ({ ...s, id: i + 1 }));
  for (const v of db.versions) v.score_qualite = score(db.seances.filter((s) => s.version_id === v.id), referentiel(db));
  return db;
}

export function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Db;
  } catch { /* stockage indisponible ou corrompu : on repart du jeu de démo */ }
  return seed();
}
export function save(db: Db) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* ignoré */ }
}
