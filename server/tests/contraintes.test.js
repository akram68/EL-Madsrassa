// Tests unitaires : au moins un test par contrainte du cahier des charges, sans base de données.
// Exécutés à chaque push par la CI (npm run test:contraintes).
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { MANDATORY_RULES, findConflict, countWarnings, missingVolumes, computeScore } = require('../src/services/regles');
const { generate } = require('../src/services/generateur');

// École minimale : 2 classes, 2 matières, 5 jours de 6 h (4 le matin, 2 l'après-midi) et une pause
function school(overrides = {}) {
    const creneaux = [1, 2, 3, 4, 5].flatMap((jour) => [1, 2, 3, 4, 5, 6, 7].map((ordre) => ({
        id: jour * 10 + ordre,
        jour,
        ordre,
        est_pause: ordre === 3,
        demi_journee: ordre <= 5 ? 'matin' : 'apres_midi'
    })));
    return {
        creneaux,
        classes: [
            { id: 1, nom: 'A', niveau_id: 1, effectif: 30 },
            { id: 2, nom: 'B', niveau_id: 1, effectif: 30 }
        ],
        matieres: [
            { id: 1, nom: 'Maths', exigeante: true, type_salle_requis: 'classe' },
            { id: 2, nom: 'Sciences', exigeante: false, type_salle_requis: 'laboratoire' }
        ],
        programmes: [
            { niveau_id: 1, matiere_id: 1, volume_horaire: 5 },
            { niveau_id: 1, matiere_id: 2, volume_horaire: 3 }
        ],
        enseignants: [
            { id: 1, prenom: 'Nadia', nom: 'B', actif: true, volume_service_hebdo: 20, matiere_ids: [1] },
            { id: 2, prenom: 'Karim', nom: 'H', actif: true, volume_service_hebdo: 20, matiere_ids: [1, 2] }
        ],
        salles: [
            { id: 1, nom: 'S1', type: 'classe', capacite: 35, disponible: true },
            { id: 2, nom: 'S2', type: 'classe', capacite: 35, disponible: true },
            { id: 3, nom: 'Labo', type: 'laboratoire', capacite: 35, disponible: true },
            { id: 4, nom: 'Petite', type: 'classe', capacite: 10, disponible: true }
        ],
        indisponibilites: [],
        ...overrides
    };
}

let nextId = 100;
const course = (fields = {}) => ({
    id: nextId++, classe_id: 1, matiere_id: 1, enseignant_id: 1, salle_id: 1, creneau_id: 11, ...fields
});
// Un autre cours au même moment, sans aucun conflit avec course()
const parallel = (fields = {}) => course({ classe_id: 2, enseignant_id: 2, salle_id: 2, ...fields });

const rule = (code, poids, active = true) => ({ contraintes: [{ code, poids, active }] });
const refusedBy = (code, seance, seances, ref = school()) => assert.equal(findConflict(seance, seances, ref)?.code, code);
const accepted = (seance, seances, ref = school()) => assert.equal(findConflict(seance, seances, ref), null);

describe('Contraintes obligatoires', () => {
    it('une séance sans conflit est acceptée', () => accepted(parallel(), [course()]));

    it('CLASSE_UNIQUE : une classe à la fois', () => {
        refusedBy('CLASSE_UNIQUE', parallel({ classe_id: 1 }), [course()]);
        accepted(parallel({ classe_id: 1, creneau_id: 12 }), [course()]);
    });

    it('ENSEIGNANT_UNIQUE : un enseignant à la fois', () => {
        refusedBy('ENSEIGNANT_UNIQUE', parallel({ enseignant_id: 1 }), [course()]);
        accepted(parallel({ enseignant_id: 1, creneau_id: 12 }), [course()]);
    });

    it('SALLE_UNIQUE : une salle à la fois', () => {
        refusedBy('SALLE_UNIQUE', parallel({ salle_id: 1 }), [course()]);
        accepted(parallel({ salle_id: 1, creneau_id: 12 }), [course()]);
    });

    it('VOLUME_HORAIRE : le programme n’est pas dépassé, et les heures manquantes sont comptées', () => {
        const placed = [11, 12, 21, 22, 31].map((creneau_id) => course({ creneau_id }));
        refusedBy('VOLUME_HORAIRE', course({ creneau_id: 32 }), placed);
        accepted(course({ creneau_id: 32 }), placed.slice(1));
        refusedBy('VOLUME_HORAIRE', course(), [], school({ programmes: [] }));

        const missing = missingVolumes(placed.slice(2), school());
        assert.equal(missing.find((item) => item.classe_id === 1 && item.matiere_id === 1).reste, 2);
        assert.equal(missing.reduce((total, item) => total + item.reste, 0), 16 - 3);
    });

    it('DISPONIBILITE : pas de cours sur un créneau indisponible', () => {
        const ref = school({ indisponibilites: [{ enseignant_id: 1, creneau_id: 11 }] });
        refusedBy('DISPONIBILITE', course(), [], ref);
        accepted(course({ creneau_id: 12 }), [], ref);
        accepted(course({ enseignant_id: 2 }), [], ref);
        assert.equal(countWarnings([course()], ref).DISPONIBILITE, 1, 'déclarée après le placement');

        const inactive = school();
        inactive.enseignants[0].actif = false;
        refusedBy('DISPONIBILITE', course(), [], inactive);
    });

    it('HABILITATION : l’enseignant enseigne la matière', () => {
        refusedBy('HABILITATION', course({ matiere_id: 2, salle_id: 3 }), []);
        accepted(course({ matiere_id: 2, salle_id: 3, enseignant_id: 2 }), []);
    });

    it('SALLE_ADAPTEE : type, capacité et disponibilité de la salle', () => {
        refusedBy('SALLE_ADAPTEE', course({ salle_id: 3 }), []);
        refusedBy('SALLE_ADAPTEE', course({ salle_id: 4 }), []);
        const closed = school();
        closed.salles[0].disponible = false;
        refusedBy('SALLE_ADAPTEE', course(), [], closed);
        const unknown = school();
        unknown.salles[3].capacite = null;
        accepted(course({ salle_id: 4 }), [], unknown);
    });

    it('aucune séance pendant une pause', () => refusedBy('PAUSE', course({ creneau_id: 13 }), []));

    it('une séance déplacée n’entre pas en conflit avec elle-même', () => {
        const seance = course();
        accepted({ ...seance, salle_id: 2 }, [seance]);
    });

    it('chaque règle du code est décrite dans database/schema.sql', () => {
        const schema = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../database/schema.sql'), 'utf8');
        for (const code of Object.keys(MANDATORY_RULES)) assert.match(schema, new RegExp(`'${code}', .*'obligatoire'`));
        for (const code of Object.keys(countWarnings([], school())).filter((item) => item !== 'DISPONIBILITE')) {
            assert.match(schema, new RegExp(`'${code}', .*'preference'`));
        }
    });
});

describe('Contraintes de préférence', () => {
    it('HEURES_CONSECUTIVES : pas plus de deux heures de suite de la même matière', () => {
        const hours = (...slots) => countWarnings(slots.map((creneau_id) => course({ creneau_id })), school()).HEURES_CONSECUTIVES;
        assert.equal(hours(11, 12), 0);
        assert.equal(hours(11, 12, 14), 1, 'la pause ne coupe pas la série');
        assert.equal(hours(11, 12, 15), 0, 'une heure libre coupe la série');
        assert.equal(hours(11, 12, 21), 0, 'sur deux jours différents');
    });

    it('MATIERES_EXIGEANTES_MATIN : les matières exigeantes plutôt le matin', () => {
        const count = (fields) => countWarnings([course(fields)], school()).MATIERES_EXIGEANTES_MATIN;
        assert.equal(count({ creneau_id: 15 }), 0);
        assert.equal(count({ creneau_id: 16 }), 1);
        assert.equal(count({ creneau_id: 16, matiere_id: 2, enseignant_id: 2, salle_id: 3 }), 0, 'matière non exigeante');
    });

    it('REPARTITION_EQUILIBREE : heures étalées sur la semaine', () => {
        const count = (...slots) => countWarnings(slots.map((creneau_id) => course({ creneau_id })), school()).REPARTITION_EQUILIBREE;
        assert.equal(count(11, 21, 31, 41, 51), 0);
        assert.equal(count(11, 12, 21, 31), 0, 'deux heures d’écart sont tolérées');
        assert.equal(count(11, 12, 14, 21), 1);
    });

    it('SERVICE_ENSEIGNANT : le volume de service n’est pas dépassé', () => {
        const ref = school();
        ref.enseignants[0].volume_service_hebdo = 2;
        assert.equal(countWarnings([course(), course({ creneau_id: 12 })], ref).SERVICE_ENSEIGNANT, 0);
        assert.equal(countWarnings([course(), course({ creneau_id: 12 }), course({ creneau_id: 21 })], ref).SERVICE_ENSEIGNANT, 1);
    });
});

describe('Score de qualité', () => {
    const afternoon = [course({ creneau_id: 16 })];
    const morning = [course({ creneau_id: 11 })];

    it('vaut 0 sans cours, et baisse quand une préférence n’est pas respectée', () => {
        assert.equal(computeScore([], school()), 0);
        assert.ok(computeScore(afternoon, school()) < computeScore(morning, school()));
    });

    it('suit le poids réglé, et ignore une préférence désactivée', () => {
        const score = (poids, active) => computeScore(afternoon, school(rule('MATIERES_EXIGEANTES_MATIN', poids, active)));
        assert.ok(score(3, true) < score(1, true));
        assert.equal(score(10, false), computeScore(morning, school()));
    });
});

describe('Génération automatique', () => {
    // Plusieurs essais, car l'heuristique contient une part de hasard
    const runs = (ref, check) => { for (let i = 0; i < 5; i += 1) check(generate(ref).map((item, id) => ({ id, ...item }))); };

    it('place tout le programme sans violer de contrainte obligatoire', () => {
        const ref = school({ indisponibilites: [{ enseignant_id: 1, creneau_id: 11 }, { enseignant_id: 1, creneau_id: 12 }] });
        runs(ref, (seances) => {
            assert.deepEqual(missingVolumes(seances, ref), []);
            for (const seance of seances) assert.equal(findConflict(seance, seances, ref), null);
        });
    });

    it('respecte les préférences quand c’est possible', () => {
        runs(school(), (seances) => assert.equal(computeScore(seances, school()), 100));
    });

    it('laisse des heures non placées plutôt que de violer une contrainte', () => {
        const ref = school({ enseignants: [{ ...school().enseignants[0], volume_service_hebdo: 4 }] });
        runs(ref, (seances) => {
            assert.equal(seances.length, 4);
            assert.ok(seances.every((item) => item.matiere_id === 1));
        });
    });
});
