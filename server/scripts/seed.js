// Données de démonstration, avec les noms déjà affichés dans les formulaires.
// Ne fait rien si la base contient déjà des enseignants, des classes, des matières ou des salles.
require('dotenv').config({ quiet: true });

const pool = require('../src/config/db');
const { withTransaction } = require('../src/utils/transaction');
const { currentSchoolYear } = require('../src/utils/calendar');

const DEFAULT_EQUIPMENT = 'Projecteur, tableau';

// [nom, code, type de salle, heures par semaine et par classe]
const SUBJECTS = [
    ['Mathématiques', 'MATH', 'classe', 4],
    ['Français', 'FR', 'classe', 4],
    ['Sciences', 'SCI', 'laboratoire', 2],
    ['Histoire-Géo', 'HG', 'classe', 2],
    ['Anglais', 'EN', 'classe', 2],
    ['Arts plastiques', 'ART', 'classe', 1]
];

const TEACHERS = [
    ['Nadia', 'Benali', ['Mathématiques']],
    ['Karim', 'Haddad', ['Sciences']],
    ['Sophie', 'Martin', ['Français']],
    ['Youssef', 'Amrani', ['Histoire-Géo']],
    ['Claire', 'Dubois', ['Anglais', 'Français']],
    ['Thomas', 'Leroy', ['Mathématiques', 'Arts plastiques']]
];

const CLASSES = [
    ['6ème A', 'Collège', 28, 'Nadia Benali'],
    ['6ème B', 'Collège', 26, 'Karim Haddad'],
    ['5ème A', 'Collège', 30, 'Sophie Martin'],
    ['4ème A', 'Collège', 27, 'Youssef Amrani'],
    ['3ème A', 'Collège', 29, 'Claire Dubois'],
    ['2nde A', 'Lycée', 32, 'Thomas Leroy']
];

const ROOMS = [
    ['Salle 204', 'classe', 32],
    ['Salle 205', 'classe', 32],
    ['Salle 108', 'classe', 32],
    ['Salle 112', 'classe', 32],
    ['Salle 302', 'classe', 32],
    ['Laboratoire 1', 'laboratoire', 32, 'Paillasses, microscopes'],
    ['Salle informatique', 'informatique', 32, '32 postes, vidéoprojecteur'],
    ['Gymnase', 'gymnase', 80, 'Vestiaires, gradins']
];

const CONSTRAINTS = [
    ['Un enseignant à la fois', 'Aucun chevauchement pour un enseignant', 'obligatoire', 10],
    ['Une salle disponible', 'Capacité et équipement compatibles', 'obligatoire', 10],
    ['Volume horaire matière', 'Respect des heures hebdomadaires', 'obligatoire', 10],
    ['Pas plus de deux heures consécutives', 'Une même matière', 'preference', 5],
    ['Répartition équilibrée', 'Sur les cinq jours ouvrés', 'preference', 3]
];

const withoutAccents = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

async function seed() {
    return withTransaction(async (client) => {
        const { rows: [{ filled }] } = await client.query(
            `SELECT EXISTS (SELECT 1 FROM enseignant) OR EXISTS (SELECT 1 FROM classe)
                 OR EXISTS (SELECT 1 FROM matiere) OR EXISTS (SELECT 1 FROM salle) AS filled`
        );
        if (filled) return false;

        for (const [name, code, roomType] of SUBJECTS) {
            await client.query(
                'INSERT INTO matiere (nom, code, type_salle_requise) VALUES ($1, $2, $3)',
                [name, code, roomType]
            );
        }

        for (const [firstName, lastName, subjects] of TEACHERS) {
            const { rows } = await client.query(
                'INSERT INTO enseignant (prenom, nom, email) VALUES ($1, $2, $3) RETURNING id',
                [firstName, lastName, `${withoutAccents(firstName)}.${withoutAccents(lastName)}@example.com`]
            );
            await client.query(
                `INSERT INTO enseignant_matiere (enseignant_id, matiere_id)
                 SELECT $1, id FROM matiere WHERE nom = ANY($2)`,
                [rows[0].id, subjects]
            );
        }

        for (const [name, level, students, headTeacher] of CLASSES) {
            await client.query('INSERT INTO niveau (nom) VALUES ($1) ON CONFLICT (nom) DO NOTHING', [level]);
            await client.query(
                `INSERT INTO classe (nom, niveau_id, annee_scolaire, effectif, enseignant_principal_id)
                 SELECT $1, n.id, $2, $3, e.id FROM niveau n, enseignant e
                 WHERE n.nom = $4 AND e.prenom || ' ' || e.nom = $5`,
                [name, currentSchoolYear(), students, level, headTeacher]
            );
        }

        for (const [name, , , hours] of SUBJECTS) {
            await client.query(
                `INSERT INTO classe_matiere (classe_id, matiere_id, volume_horaire_hebdo)
                 SELECT c.id, m.id, $2 FROM classe c CROSS JOIN matiere m WHERE m.nom = $1`,
                [name, hours]
            );
        }

        for (const [name, type, capacity, equipment = DEFAULT_EQUIPMENT] of ROOMS) {
            await client.query(
                'INSERT INTO salle (nom, type_salle, capacite, equipements) VALUES ($1, $2, $3, $4)',
                [name, type, capacity, equipment]
            );
        }

        for (const constraint of CONSTRAINTS) {
            await client.query(
                `INSERT INTO contrainte (nom, description, type_contrainte, poids)
                 VALUES ($1, $2, $3, $4)`,
                constraint
            );
        }
        return true;
    });
}

if (require.main === module) {
    seed()
        .then((inserted) => console.log(inserted
            ? 'Données de démonstration ajoutées.'
            : 'La base contient déjà des données : rien n’a été modifié.'))
        .catch((error) => {
            console.error('Échec du remplissage :', error.message || error.code);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}

module.exports = { seed };
