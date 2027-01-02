const { HttpError } = require('../utils/http-error');
const { text, email } = require('../utils/validate');

const ACCOUNT = 'id, email, nom, prenom, role, actif, date_creation AS created_at';

async function findAccount(db, id) {
    const { rows } = await db.query(`SELECT ${ACCOUNT} FROM utilisateur WHERE id = $1`, [id]);
    return rows[0] ?? null;
}

const readIdentity = (body) => ({
    nom: text(body.nom, 'Nom', { required: true, max: 100 }),
    prenom: text(body.prenom, 'Prénom', { required: true, max: 100 }),
    email: email(body.email)
});

// passwordHash est calculé avant la transaction : le calcul est volontairement lent
async function createAccount(db, { nom, prenom, email: address, role, passwordHash, classeId }) {
    const { rows } = await db.query(
        `INSERT INTO utilisateur (nom, prenom, email, role, mot_de_passe_hash)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${ACCOUNT}`,
        [nom, prenom, address, role, passwordHash]
    );
    if (role === 'eleve') {
        await db.query('INSERT INTO eleve (utilisateur_id, classe_id) VALUES ($1, $2)', [rows[0].id, classeId]);
    }
    return rows[0];
}

// La fiche enseignant garde une copie du nom et de l'email : les deux changent ensemble
async function updateIdentity(db, id, { nom, prenom, email: address }) {
    const { rows } = await db.query(
        `UPDATE utilisateur SET nom = $1, prenom = $2, email = $3 WHERE id = $4 RETURNING ${ACCOUNT}`,
        [nom, prenom, address, id]
    );
    await db.query(
        'UPDATE enseignant SET nom = $1, prenom = $2, email = $3 WHERE utilisateur_id = $4',
        [nom, prenom, address, id]
    );
    return rows[0];
}

async function setActive(db, id, active) {
    await db.query('UPDATE utilisateur SET actif = $1 WHERE id = $2', [active, id]);
    await db.query('UPDATE enseignant SET actif = $1 WHERE utilisateur_id = $2', [active, id]);
}

async function findTeacher(db, userId) {
    const { rows } = await db.query('SELECT * FROM enseignant WHERE utilisateur_id = $1', [userId]);
    if (rows.length === 0) throw new HttpError(404, 'Aucune fiche enseignant n’est liée à ce compte');
    return rows[0];
}

module.exports = { findAccount, readIdentity, createAccount, updateIdentity, setActive, findTeacher };
