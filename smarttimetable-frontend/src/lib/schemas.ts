import { z } from 'zod';

const requis = z.string().trim().min(1, 'Champ obligatoire');
const email = z.string().trim().email('Email invalide');
const motDePasse = z.string().min(8, 'Au moins 8 caractères');
const positif = z.coerce.number().int('Nombre entier').positive('Doit être supérieur à 0');
const optionnel = z.preprocess((v) => (v === '' || v == null ? null : v), positif.nullable());

export const loginSchema = z.object({ email, mot_de_passe: z.string().min(1, 'Champ obligatoire') });
export const registerSchema = z
  .object({
    nom: requis, prenom: requis, email, mot_de_passe: motDePasse, confirmation: z.string(),
    role: z.literal('eleve'), classe_id: positif,
  })
  .refine((d) => d.mot_de_passe === d.confirmation, { path: ['confirmation'], message: 'Les mots de passe diffèrent' });
export const compteSchema = z.object({ nom: requis, prenom: requis, email, mot_de_passe: motDePasse });
export const identiteSchema = z.object({ nom: requis, prenom: requis, email });
export const passwordSchema = z
  .object({ ancien: requis, nouveau: motDePasse, confirmation: z.string() })
  .refine((d) => d.nouveau === d.confirmation, { path: ['confirmation'], message: 'Les mots de passe diffèrent' });
export const niveauSchema = z.object({ nom: requis, ordre: z.coerce.number().int().min(0) });
export const classeSchema = z.object({ nom: requis, niveau_id: positif, effectif: optionnel });
export const matiereSchema = z.object({
  code: requis.max(20), nom: requis, exigeante: z.boolean(),
  type_salle_requis: z.enum(['classe', 'laboratoire', 'informatique', 'gymnase']),
});
export const salleSchema = z.object({
  nom: requis, type: z.enum(['classe', 'laboratoire', 'informatique', 'gymnase']), capacite: optionnel,
});
export const enseignantSchema = z.object({
  utilisateur_id: positif, volume_service_hebdo: positif,
  matiere_ids: z.array(z.coerce.number()).min(1, 'Choisissez au moins une matière'),
});
export const creneauSchema = z
  .object({
    jour: z.coerce.number().int().min(1).max(7), heure_debut: requis, heure_fin: requis, ordre: positif,
    est_pause: z.boolean(), demi_journee: z.enum(['matin', 'apres_midi']),
  })
  .refine((c) => c.heure_fin > c.heure_debut, { path: ['heure_fin'], message: 'Doit être après le début' });
export const absenceSchema = z.object({
  seance_id: positif, date_absence: requis, motif: z.string().max(255).optional(),
});
