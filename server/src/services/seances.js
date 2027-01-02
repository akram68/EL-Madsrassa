const { HttpError } = require('../utils/http-error');
const { id: parseId } = require('../utils/validate');
const { loadReferentiel } = require('./referentiel');
const { findConflict } = require('./regles');
const { SEANCE, findDraft, listSeances, insertSeances } = require('./versions');

const FIELDS = {
    classe_id: 'Classe', matiere_id: 'Matière', enseignant_id: 'Enseignant', salle_id: 'Salle', creneau_id: 'Créneau'
};

// Les champs absents gardent leur valeur actuelle
const readSeance = (body, current = {}) => Object.fromEntries(
    Object.entries(FIELDS).map(([field, label]) => [field, parseId(body[field] ?? current[field], label)])
);

async function assertPlaceable(db, versionId, seance) {
    const conflict = findConflict(seance, await listSeances(db, versionId), await loadReferentiel(db));
    if (conflict) throw new HttpError(409, conflict.message, { contrainte: conflict.code });
}

async function findSeance(db, id) {
    const { rows } = await db.query(`SELECT ${SEANCE} FROM seance WHERE id = $1`, [parseId(id, 'Séance')]);
    if (rows.length === 0) throw new HttpError(404, 'Séance introuvable');
    return rows[0];
}

async function createSeance(client, versionId, body) {
    const version = await findDraft(client, versionId);
    const seance = readSeance(body);
    await assertPlaceable(client, version.id, seance);
    return (await insertSeances(client, version.id, [seance]))[0];
}

async function updateSeance(client, id, body) {
    const current = await findSeance(client, id);
    await findDraft(client, current.version_id);

    const seance = { id: current.id, ...readSeance(body, current) };
    await assertPlaceable(client, current.version_id, seance);

    const { rows } = await client.query(
        `UPDATE seance
         SET classe_id = $1, matiere_id = $2, enseignant_id = $3, salle_id = $4, creneau_id = $5,
             duree_minutes = (SELECT EXTRACT(EPOCH FROM heure_fin - heure_debut)::int / 60
                              FROM creneau WHERE id = $5)
         WHERE id = $6 RETURNING ${SEANCE}`,
        [seance.classe_id, seance.matiere_id, seance.enseignant_id, seance.salle_id, seance.creneau_id, seance.id]
    );
    return rows[0];
}

async function deleteSeance(client, id) {
    const seance = await findSeance(client, id);
    await findDraft(client, seance.version_id);
    await client.query('DELETE FROM seance WHERE id = $1', [seance.id]);
}

module.exports = { findSeance, createSeance, updateSeance, deleteSeance };
