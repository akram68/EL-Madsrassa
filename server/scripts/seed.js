// Données de démonstration, réservées au développement : les mots de passe sont publics.
// Chaque partie n'est ajoutée que si elle est absente : rien n'est écrasé.
require('dotenv').config({ quiet: true });

const pool = require('../src/config/db');
const { withTransaction } = require('../src/utils/transaction');
const { currentSchoolYear } = require('../src/utils/calendar');
const { hashPassword } = require('../src/services/auth');
const { createAccount, updateIdentity } = require('../src/services/comptes');

const DEMO_PASSWORD = 'admin123';

const LEVELS = ['Collège', 'Lycée'];

// [nom, code, type de salle, heures par semaine, exigeante]
const SUBJECTS = [
    ['Mathématiques', 'MATH', 'classe', 4, true],
    ['Français', 'FR', 'classe', 4, false],
    ['Sciences', 'SCI', 'laboratoire', 2, true],
    ['Histoire-Géo', 'HG', 'classe', 2, false],
    ['Anglais', 'EN', 'classe', 2, false],
    ['Arts plastiques', 'ART', 'classe', 1, false]
];

const TEACHERS = [
    ['Nadia', 'Benali', ['Mathématiques']],
    ['Karim', 'Haddad', ['Sciences']],
    ['Sophie', 'Martin', ['Français']],
    ['Youssef', 'Amrani', ['Histoire-Géo']],
    ['Claire', 'Dubois', ['Anglais', 'Français']],
    ['Thomas', 'Leroy', ['Mathématiques', 'Arts plastiques']]
];

// [nom, niveau, effectif]
const CLASSES = [
    ['6ème A', 'Collège', 28],
    ['6ème B', 'Collège', 26],
    ['5ème A', 'Collège', 30],
    ['4ème A', 'Collège', 27],
    ['3ème A', 'Collège', 29],
    ['2nde A', 'Lycée', 32]
];

const ROOMS = [
    ['Salle 204', 'classe', 32],
    ['Salle 205', 'classe', 32],
    ['Salle 108', 'classe', 32],
    ['Salle 112', 'classe', 32],
    ['Salle 302', 'classe', 32],
    ['Laboratoire 1', 'laboratoire', 32],
    ['Salle informatique', 'informatique', 32],
    ['Gymnase', 'gymnase', 80]
];

const withoutAccents = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

async function seedReferentiel(client) {
    for (const [index, name] of LEVELS.entries()) {
        await client.query(
            'INSERT INTO niveau (nom, ordre) VALUES ($1, $2) ON CONFLICT (nom) DO NOTHING',
            [name, index + 1]
        );
    }
    for (const [name, code, roomType, hours, demanding] of SUBJECTS) {
        const { rows } = await client.query(
            `INSERT INTO matiere (nom, code, type_salle_requise, exigeante)
             VALUES ($1, $2, $3, $4) RETURNING id`,
            [name, code, roomType, demanding]
        );
        await client.query(
            `INSERT INTO programme (niveau_id, matiere_id, volume_horaire)
             SELECT id, $1, $2 FROM niveau WHERE nom = ANY($3)`,
            [rows[0].id, hours, LEVELS]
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
    for (const [name, level, students] of CLASSES) {
        await client.query(
            `INSERT INTO classe (nom, niveau_id, annee_scolaire, effectif)
             SELECT $1, id, $2, $3 FROM niveau WHERE nom = $4`,
            [name, currentSchoolYear(), students, level]
        );
    }
    for (const room of ROOMS) {
        await client.query('INSERT INTO salle (nom, type_salle, capacite) VALUES ($1, $2, $3)', room);
    }
}

// Comptes de smarttimetable-frontend/README.md, plus un compte par enseignant existant
async function seedAccounts(client, passwordHash) {
    const { rows: existing } = await client.query('SELECT email FROM utilisateur');
    const emails = new Set(existing.map((row) => row.email));
    let created = 0;
    const create = async (prenom, nom, email, role, links) => {
        if (emails.has(email)) return null;
        created += 1;
        return createAccount(client, { prenom, nom, email, role, passwordHash, ...links });
    };

    await create('Admin', 'Système', 'admin@demo.fr', 'administrateur');
    await create('Samira', 'Haddad', 'administration@demo.fr', 'administration');
    await create('Rachid', 'Mokrani', 'direction@demo.fr', 'direction');

    const { rows: teachers } = await client.query(
        'SELECT id, prenom, nom, email FROM enseignant WHERE utilisateur_id IS NULL ORDER BY id'
    );
    for (const [index, teacher] of teachers.entries()) {
        const email = index === 0
            ? 'enseignant@demo.fr'
            : (teacher.email ?? `enseignant${teacher.id}@demo.fr`).toLowerCase();
        const account = await create(teacher.prenom, teacher.nom, email, 'enseignant');
        if (!account) continue;
        await client.query('UPDATE enseignant SET utilisateur_id = $1 WHERE id = $2', [account.id, teacher.id]);
        await updateIdentity(client, account.id, account);
    }

    const { rows: [classe] } = await client.query(
        'SELECT id FROM classe WHERE annee_scolaire = $1 ORDER BY id LIMIT 1',
        [currentSchoolYear()]
    );
    if (classe) await create('Amine', 'Saadi', 'eleve@demo.fr', 'eleve', { classeId: classe.id });

    const { rows: [child] } = await client.query(
        "SELECT e.id FROM eleve e JOIN utilisateur u ON u.id = e.utilisateur_id WHERE u.email = 'eleve@demo.fr'"
    );
    if (child) await create('Leila', 'Saadi', 'parent@demo.fr', 'parent', { eleveIds: [child.id] });
    return created;
}

async function seed() {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('les comptes de démonstration sont interdits en production');
    }
    const passwordHash = await hashPassword(DEMO_PASSWORD);

    return withTransaction(async (client) => {
        const { rows: [state] } = await client.query(
            `SELECT EXISTS (SELECT 1 FROM enseignant) OR EXISTS (SELECT 1 FROM classe)
                 OR EXISTS (SELECT 1 FROM matiere) OR EXISTS (SELECT 1 FROM salle) AS has_data,
                 EXISTS (SELECT 1 FROM utilisateur) AS has_accounts,
                 EXISTS (SELECT 1 FROM utilisateur WHERE email = 'admin@demo.fr') AS is_demo`
        );
        if (!state.has_data) await seedReferentiel(client);
        // Jamais de mot de passe public à côté de vrais comptes : on ne complète qu'une base de démo
        const accounts = !state.has_accounts || state.is_demo ? await seedAccounts(client, passwordHash) : 0;
        return { data: !state.has_data, accounts };
    });
}

if (require.main === module) {
    seed()
        .then(({ data, accounts }) => {
            console.log(data ? 'Classes, matières, enseignants et salles ajoutés.' : 'Référentiels déjà présents : inchangés.');
            console.log(accounts > 0
                ? `${accounts} compte(s) de démonstration ajouté(s), voir server/README.md.`
                : 'Comptes déjà présents : inchangés.');
        })
        .catch((error) => {
            console.error('Échec du remplissage :', error.message || error.code);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}

module.exports = { seed, DEMO_PASSWORD };
