// Règles d'emploi du temps, pures et testables. Utilisées par l'éditeur et par le mock.
// Le backend les applique aussi (server/src/services/regles.js) : le contrôle client n'est qu'un
// confort. parite.test.js vérifie que les deux restent identiques.
import type { Creneau, Referentiel, Seance } from '@/types';
import { JOURS } from './constants';

export type Candidat = Omit<Seance, 'id'> & { id?: number };

const ens = (r: Referentiel, id: number) => r.enseignants.find((e) => e.id === id);
const nomEns = (r: Referentiel, id: number) => `${ens(r, id)?.prenom} ${ens(r, id)?.nom}`;
export const libelleCreneau = (c?: Creneau) => (c ? `${JOURS[c.jour]} ${c.heure_debut}–${c.heure_fin}` : '—');

export function volumeRequis(r: Referentiel, classeId: number, matiereId: number) {
  const niveau = r.classes.find((c) => c.id === classeId)?.niveau_id;
  return r.programmes.find((p) => p.niveau_id === niveau && p.matiere_id === matiereId)?.volume_horaire ?? 0;
}

/** Renvoie le motif du refus, ou null si la séance peut être placée. */
export function conflit(s: Candidat, seances: Seance[], r: Referentiel): string | null {
  const creneau = r.creneaux.find((c) => c.id === s.creneau_id);
  if (!creneau || creneau.est_pause) return 'Aucune séance sur un créneau de pause';
  const autres = seances.filter((x) => x.version_id === s.version_id && x.id !== s.id);
  const meme = autres.filter((x) => x.creneau_id === s.creneau_id);
  if (meme.some((x) => x.classe_id === s.classe_id)) return 'Cette classe a déjà un cours sur ce créneau';
  if (meme.some((x) => x.enseignant_id === s.enseignant_id)) return `${nomEns(r, s.enseignant_id)} enseigne déjà sur ce créneau`;
  if (meme.some((x) => x.salle_id === s.salle_id)) return 'La salle est déjà occupée sur ce créneau';
  if (ens(r, s.enseignant_id)?.actif === false) return `${nomEns(r, s.enseignant_id)} n’est plus en activité`;
  if (indisponible(r, s.enseignant_id, s.creneau_id)) return `${nomEns(r, s.enseignant_id)} est indisponible sur ce créneau`;
  if (!ens(r, s.enseignant_id)?.matiere_ids.includes(s.matiere_id)) return 'Enseignant non habilité pour cette matière';
  const matiere = r.matieres.find((m) => m.id === s.matiere_id);
  const salle = r.salles.find((x) => x.id === s.salle_id);
  if (salle?.disponible === false) return `${salle.nom} n’est pas disponible`;
  if (salle?.type !== matiere?.type_salle_requis) return 'Type de salle incompatible avec la matière';
  const classe = r.classes.find((c) => c.id === s.classe_id);
  if (salle?.capacite && classe?.effectif && salle.capacite < classe.effectif) return 'Salle trop petite pour la classe';
  const places = autres.filter((x) => x.classe_id === s.classe_id && x.matiere_id === s.matiere_id).length;
  if (places >= volumeRequis(r, s.classe_id, s.matiere_id)) return 'Volume horaire déjà atteint pour cette matière';
  return null;
}

export const indisponible = (r: Referentiel, enseignantId: number, creneauId: number) =>
  r.indisponibilites.some((i) => i.enseignant_id === enseignantId && i.creneau_id === creneauId);

export interface Avertissement { type: 'indisponibilite' | 'apres_midi' | 'service' | 'consecutif' | 'repartition'; message: string; bloquant: boolean }

/** Contrainte et poids par défaut de chaque préférence. */
const PREFERENCES = {
  apres_midi: { code: 'MATIERES_EXIGEANTES_MATIN', poids: 2 },
  service: { code: 'SERVICE_ENSEIGNANT', poids: 6 },
  consecutif: { code: 'HEURES_CONSECUTIVES', poids: 4 },
  repartition: { code: 'REPARTITION_EQUILIBREE', poids: 3 },
};
const POIDS_OBLIGATOIRE = 10;
/** Écart toléré entre le jour le plus chargé et le plus léger d'une classe. */
const ECART_MAX_JOURS = 2;

/** Poids réglé dans la page Contraintes, 0 si la préférence est désactivée. */
function poids(r: Referentiel, type: Avertissement['type']) {
  if (type === 'indisponibilite') return POIDS_OBLIGATOIRE;
  const c = r.contraintes?.find((x) => x.code === PREFERENCES[type].code);
  if (!c) return PREFERENCES[type].poids;
  return c.active ? c.poids : 0;
}

export function avertissements(seances: Seance[], r: Referentiel): Avertissement[] {
  const out: Avertissement[] = [];
  const cr = new Map(r.creneaux.map((c) => [c.id, c]));
  const classe = (id: number) => r.classes.find((c) => c.id === id)?.nom;
  const matiere = (id: number) => r.matieres.find((m) => m.id === id);
  for (const s of seances) {
    const c = cr.get(s.creneau_id)!;
    if (indisponible(r, s.enseignant_id, s.creneau_id))
      out.push({ type: 'indisponibilite', bloquant: true, message: `${nomEns(r, s.enseignant_id)} est indisponible : ${libelleCreneau(c)} (${classe(s.classe_id)})` });
    if (matiere(s.matiere_id)?.exigeante && c.demi_journee === 'apres_midi')
      out.push({ type: 'apres_midi', bloquant: false, message: `${matiere(s.matiere_id)?.nom} l'après-midi : ${classe(s.classe_id)}, ${libelleCreneau(c)}` });
  }
  for (const e of r.enseignants) {
    const n = seances.filter((s) => s.enseignant_id === e.id).length;
    if (n > e.volume_service_hebdo)
      out.push({ type: 'service', bloquant: false, message: `${e.prenom} ${e.nom} : ${n} h placées pour un service de ${e.volume_service_hebdo} h` });
  }
  // Plus de deux heures consécutives de la même matière (une pause ne coupe pas la série).
  const parJour = new Map<string, number[]>();
  const rang = (c: Creneau) => r.creneaux.filter((x) => x.jour === c.jour && !x.est_pause && x.ordre < c.ordre).length;
  for (const s of seances) {
    const c = cr.get(s.creneau_id)!;
    const k = `${s.classe_id}|${s.matiere_id}|${c.jour}`;
    parJour.set(k, [...(parJour.get(k) ?? []), rang(c)]);
  }
  for (const [k, rangs] of parJour) {
    rangs.sort((a, b) => a - b);
    if (rangs.some((x, i) => rangs[i + 2] === x + 2)) {
      const [cl, m, j] = k.split('|').map(Number);
      out.push({ type: 'consecutif', bloquant: false, message: `Plus de 2 h consécutives de ${matiere(m)?.nom} : ${classe(cl)}, ${JOURS[j]}` });
    }
  }
  const jours = [...new Set(r.creneaux.filter((c) => !c.est_pause).map((c) => c.jour))];
  for (const id of new Set(seances.map((s) => s.classe_id))) {
    const heures = jours.map((j) => seances.filter((s) => s.classe_id === id && cr.get(s.creneau_id)!.jour === j).length);
    const [min, max] = [Math.min(...heures), Math.max(...heures)];
    if (max - min > ECART_MAX_JOURS)
      out.push({ type: 'repartition', bloquant: false, message: `Semaine déséquilibrée : ${classe(id)}, de ${min} h à ${max} h par jour` });
  }
  return out.filter((a) => poids(r, a.type) > 0);
}

export function volumesManquants(seances: Seance[], r: Referentiel) {
  return r.classes.flatMap((c) =>
    r.programmes.filter((p) => p.niveau_id === c.niveau_id).flatMap((p) => {
      const reste = p.volume_horaire - seances.filter((s) => s.classe_id === c.id && s.matiere_id === p.matiere_id).length;
      return reste > 0 ? [{ classe_id: c.id, matiere_id: p.matiere_id, reste }] : [];
    }),
  );
}

/** Score 0–100 : part du volume placée, moins les pénalités de préférence. */
export function score(seances: Seance[], r: Referentiel) {
  const requis = r.classes.reduce((t, c) => t + r.programmes.filter((p) => p.niveau_id === c.niveau_id).reduce((a, p) => a + p.volume_horaire, 0), 0);
  if (!requis) return 0;
  const penalite = avertissements(seances, r).reduce((t, a) => t + poids(r, a.type), 0);
  const placement = (seances.length / requis) * 100;
  return Math.max(0, Math.round((placement - (penalite / requis) * 15) * 100) / 100);
}

/** Heuristique gloutonne : matières les plus contraintes d'abord, meilleur créneau à chaque heure. */
export function generer(versionId: number, r: Referentiel): Omit<Seance, 'id'>[] {
  const res: Seance[] = [];
  const charge = (id: number) => res.filter((s) => s.enseignant_id === id).length;
  const matiere = (id: number) => r.matieres.find((m) => m.id === id)!;
  const besoins = r.classes
    .flatMap((c) => r.programmes.filter((p) => p.niveau_id === c.niveau_id).map((p) => ({ c, p, m: matiere(p.matiere_id) })))
    .sort((a, b) => Number(a.m.type_salle_requis === 'classe') - Number(b.m.type_salle_requis === 'classe')
      || Number(b.m.exigeante) - Number(a.m.exigeante) || b.p.volume_horaire - a.p.volume_horaire);

  for (const { c, p, m } of besoins) {
    const profs = r.enseignants.filter((e) => e.matiere_ids.includes(m.id))
      .sort((a, b) => (b.volume_service_hebdo - charge(b.id)) - (a.volume_service_hebdo - charge(a.id)));
    const salles = r.salles.filter((s) => s.type === m.type_salle_requis);
    // Même enseignant pour toute la matière dans la classe, si son service le permet.
    const titulaire = profs.find((e) => e.volume_service_hebdo - charge(e.id) >= p.volume_horaire) ?? profs[0];
    if (!titulaire) continue;
    for (let h = 0; h < p.volume_horaire; h++) {
      let best: { s: Seance; cout: number } | null = null;
      for (const cr of r.creneaux) {
        if (cr.est_pause || indisponible(r, titulaire.id, cr.id) || charge(titulaire.id) >= titulaire.volume_service_hebdo) continue;
        const duJour = res.filter((s) => s.classe_id === c.id && r.creneaux.find((x) => x.id === s.creneau_id)!.jour === cr.jour);
        const cout = duJour.filter((s) => s.matiere_id === m.id).length * 10 + duJour.length
          + (m.exigeante && cr.demi_journee === 'apres_midi' ? 8 : 0) + cr.ordre * 0.1;
        if (best && cout >= best.cout) continue;
        for (const salle of salles) {
          const s: Seance = { id: res.length + 1, version_id: versionId, classe_id: c.id, matiere_id: m.id, enseignant_id: titulaire.id, salle_id: salle.id, creneau_id: cr.id };
          if (!conflit({ ...s, id: undefined }, res, r)) { best = { s, cout }; break; }
        }
      }
      if (best) res.push(best.s);
    }
  }
  return res.map(({ id: _id, ...s }) => s);
}
