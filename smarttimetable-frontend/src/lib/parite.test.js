// Les règles existent deux fois : ici pour réagir pendant le glisser-déposer, et dans l'API pour
// les garantir. Ce test vérifie que les deux donnent toujours le même résultat.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { avertissements, conflit, score, volumesManquants } from './edt';

const require = createRequire(import.meta.url);
const serveur = require('../../../server/src/services/regles.js');
const { generate } = require('../../../server/src/services/generateur.js');

const CODES = {
  indisponibilite: 'DISPONIBILITE', apres_midi: 'MATIERES_EXIGEANTES_MATIN', service: 'SERVICE_ENSEIGNANT',
  consecutif: 'HEURES_CONSECUTIVES', repartition: 'REPARTITION_EQUILIBREE',
};

// Hasard reproductible : un échec se rejoue à l'identique
function hasard(graine) {
  let x = graine;
  return (n) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
}

function ecole(alea) {
  const creneaux = [1, 2, 3, 4, 5].flatMap((jour) => [1, 2, 3, 4, 5, 6, 7].map((ordre) => ({
    id: jour * 10 + ordre, jour, ordre, heure_debut: `0${ordre}:00`, heure_fin: `0${ordre}:55`,
    est_pause: ordre === 3, demi_journee: ordre <= 5 ? 'matin' : 'apres_midi',
  })));
  return {
    creneaux,
    niveaux: [{ id: 1, nom: 'N', ordre: 1 }],
    classes: [1, 2, 3].map((id) => ({ id, nom: `C${id}`, niveau_id: 1, effectif: [25, 30, null][alea(3)] })),
    matieres: [1, 2, 3].map((id) => ({ id, nom: `M${id}`, code: `M${id}`, exigeante: alea(2) === 0, type_salle_requis: id === 3 ? 'laboratoire' : 'classe' })),
    programmes: [1, 2, 3].map((matiere_id) => ({ niveau_id: 1, matiere_id, volume_horaire: 2 + alea(4) })),
    enseignants: [1, 2, 3, 4].map((id) => ({ id, nom: `E${id}`, prenom: 'P', email: '', utilisateur_id: id, actif: true, volume_service_hebdo: 4 + alea(10), matiere_ids: [(id % 3) + 1, ((id + 1) % 3) + 1] })),
    salles: [1, 2, 3, 4].map((id) => ({ id, nom: `S${id}`, type: id === 4 ? 'laboratoire' : 'classe', capacite: [20, 30, null][alea(3)], disponible: true })),
    indisponibilites: [1, 2, 3].map((id) => ({ id, enseignant_id: id, creneau_id: creneaux[alea(creneaux.length)].id, motif: null })),
    contraintes: ['HEURES_CONSECUTIVES', 'MATIERES_EXIGEANTES_MATIN', 'REPARTITION_EQUILIBREE', 'SERVICE_ENSEIGNANT']
      .map((code, i) => ({ id: i + 1, code, nom: code, description: '', type: 'preference', poids: 1 + alea(10), active: alea(4) > 0 })),
  };
}

describe('règles identiques à celles du serveur', () => {
  it('même refus ou même accord pour chaque placement', () => {
    const alea = hasard(7);
    const refus = new Set();
    for (let n = 0; n < 1500; n++) {
      const r = ecole(alea);
      const seance = (id) => ({
        id, version_id: 1, classe_id: 1 + alea(3), matiere_id: 1 + alea(3), enseignant_id: 1 + alea(4), salle_id: 1 + alea(4),
        creneau_id: 11 + alea(3),
      });
      const seances = Array.from({ length: alea(8) }, (_, i) => seance(i + 1));
      const candidat = seance(99);
      const attendu = serveur.findConflict(candidat, seances, r);
      expect(conflit(candidat, seances, r)).toBe(attendu?.message ?? null);
      refus.add(attendu?.code);
    }
    // Le tirage a bien couvert toutes les règles, et des placements acceptés
    expect([...refus].filter(Boolean).sort()).toEqual([...Object.keys(serveur.MANDATORY_RULES), 'PAUSE'].sort());
    expect(refus.has(undefined)).toBe(true);
  });

  it('mêmes avertissements, même score, mêmes heures manquantes', () => {
    const alea = hasard(42);
    for (let n = 0; n < 150; n++) {
      const r = ecole(alea);
      const cours = r.creneaux.filter((c) => !c.est_pause);
      const seances = n % 3 === 0
        ? generate(r).map((s, i) => ({ id: i + 1, version_id: 1, ...s }))
        : Array.from({ length: 5 + alea(25) }, (_, i) => ({
          id: i + 1, version_id: 1, classe_id: 1 + alea(3), matiere_id: 1 + alea(3), enseignant_id: 1 + alea(4), salle_id: 1 + alea(4),
          creneau_id: cours[alea(cours.length)].id,
        }));
      const compte = Object.fromEntries(Object.values(CODES).map((c) => [c, 0]));
      for (const a of avertissements(seances, r)) compte[CODES[a.type]] += 1;
      expect(compte).toEqual(serveur.countWarnings(seances, r));
      expect(score(seances, r)).toBe(serveur.computeScore(seances, r));
      const trier = (l) => [...l].sort((a, b) => a.classe_id - b.classe_id || a.matiere_id - b.matiere_id);
      expect(trier(volumesManquants(seances, r))).toEqual(trier(serveur.missingVolumes(seances, r)));
    }
  }, 20_000);
});
