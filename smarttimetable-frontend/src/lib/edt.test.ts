import { describe, expect, it } from 'vitest';
import { avertissements, conflit, generer, volumesManquants } from './edt';
import type { Referentiel, Seance } from '@/types';

const ref: Referentiel = {
  niveaux: [{ id: 1, nom: 'N1', ordre: 1 }],
  classes: [{ id: 1, niveau_id: 1, nom: 'A', effectif: 30 }, { id: 2, niveau_id: 1, nom: 'B', effectif: 30 }],
  matieres: [{ id: 1, code: 'M', nom: 'Maths', exigeante: true, type_salle_requis: 'classe' }],
  programmes: [{ niveau_id: 1, matiere_id: 1, volume_horaire: 3 }],
  enseignants: [1, 2].map((id) => ({ id, utilisateur_id: id, volume_service_hebdo: 6, matiere_ids: [1], nom: `E${id}`, prenom: 'P', email: '' })),
  salles: [{ id: 1, nom: 'S1', type: 'classe', capacite: 35 }, { id: 2, nom: 'S2', type: 'classe', capacite: 35 }],
  creneaux: [1, 2].flatMap((jour) => [1, 2, 3, 4].map((ordre) => ({
    id: (jour - 1) * 4 + ordre, jour, ordre, heure_debut: `0${7 + ordre}:00`, heure_fin: `0${8 + ordre}:00`,
    est_pause: ordre === 4, demi_journee: 'matin' as const,
  }))),
  indisponibilites: [],
  contraintes: [],
};
const base: Seance = { id: 1, version_id: 1, classe_id: 1, matiere_id: 1, enseignant_id: 1, salle_id: 1, creneau_id: 1 };
const autre = { ...base, id: 2, classe_id: 2, enseignant_id: 2, salle_id: 2 };

describe('contraintes obligatoires', () => {
  it('accepte une séance sans conflit', () => expect(conflit(autre, [base], ref)).toBeNull());
  it('une classe à la fois', () => expect(conflit({ ...autre, classe_id: 1 }, [base], ref)).toMatch(/classe/));
  it('un enseignant à la fois', () => expect(conflit({ ...autre, enseignant_id: 1 }, [base], ref)).toMatch(/enseigne déjà/));
  it('une salle à la fois', () => expect(conflit({ ...autre, salle_id: 1 }, [base], ref)).toMatch(/occupée/));
  it('pas de séance pendant la pause', () => expect(conflit({ ...base, creneau_id: 4 }, [], ref)).toMatch(/pause/));
  it('volume horaire non dépassé', () => {
    const pleines = [1, 2, 3].map((n) => ({ ...base, id: n, creneau_id: n }));
    expect(conflit({ ...base, id: 9, creneau_id: 5 }, pleines, ref)).toMatch(/Volume/);
  });
  it('disponibilité : placement refusé, et avertissement bloquant si elle est déclarée ensuite', () => {
    const r = { ...ref, indisponibilites: [{ id: 1, enseignant_id: 1, creneau_id: 1, motif: null }] };
    expect(conflit(base, [], r)).toMatch(/indisponible/);
    expect(avertissements([base], r)[0]).toMatchObject({ type: 'indisponibilite', bloquant: true });
  });
});

describe('préférences et génération', () => {
  it('détecte 3 heures consécutives', () => {
    const s = [1, 2, 3].map((n) => ({ ...base, id: n, creneau_id: n }));
    expect(avertissements(s, ref).some((a) => a.type === 'consecutif')).toBe(true);
  });
  it('détecte une semaine déséquilibrée, sauf si la règle est désactivée', () => {
    const s = [1, 2, 3].map((n) => ({ ...base, id: n, creneau_id: n }));
    const regle = { id: 1, code: 'REPARTITION_EQUILIBREE', nom: '', description: '', type: 'preference' as const, poids: 3, active: false };
    expect(avertissements(s, ref).some((a) => a.type === 'repartition')).toBe(true);
    expect(avertissements(s, { ...ref, contraintes: [regle] }).some((a) => a.type === 'repartition')).toBe(false);
  });
  it('génère un emploi du temps complet et sans conflit', () => {
    const s = generer(1, ref).map((x, i) => ({ ...x, id: i + 1 }));
    expect(volumesManquants(s, ref)).toEqual([]);
    for (const x of s) expect(conflit(x, s, ref)).toBeNull();
  });
});
