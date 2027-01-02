const { HttpError } = require('../utils/http-error');
const { id: parseId } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { withTransaction } = require('../utils/transaction');

// Statut en base -> statut attendu par le frontend
const STATUSES = { brouillon: 'brouillon', publie: 'publiee', archive: 'archivee' };

const SEANCE = 'id, version_id, classe_id, matiere_id, enseignant_id, salle_id, creneau_id';

// Clé arbitraire du verrou PostgreSQL qui sérialise les écritures de l'emploi du temps
const TIMETABLE_LOCK = 20262027;

// Les contrôles lisent puis écrivent : sans verrou, deux ajouts simultanés pourraient
// dépasser ensemble une limite.
function withTimetableLock(work) {
    return withTransaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock($1)', [TIMETABLE_LOCK]);
        return work(client);
    });
}

const versionToApi = (version, score, { seanceCount = null, slowdown = null } = {}) => ({
    id: version.id,
    numero: version.numero_version,
    libelle: version.nom,
    statut: STATUSES[version.statut],
    mode_creation: version.mode_creation,
    score_qualite: score,
    duree_generation_ms: version.duree_generation_ms,
    nb_seances: seanceCount,
    // Rapport avec le temps habituel si la génération a nettement ralenti, sinon null
    ralentissement: slowdown,
    cree_par: version.cree_par,
    created_at: version.date_creation,
    published_at: version.date_publication
});

async function findVersion(db, id) {
    const { rows } = await db.query('SELECT * FROM version_emploi WHERE id = $1', [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Version introuvable');
    return rows[0];
}

async function findDraft(db, id) {
    const version = await findVersion(db, id);
    if (version.statut !== 'brouillon') throw new HttpError(409, 'Seul un brouillon est modifiable');
    return version;
}

async function findPublished(db) {
    const { rows } = await db.query(
        "SELECT * FROM version_emploi WHERE annee_scolaire = $1 AND statut = 'publie'",
        [currentSchoolYear()]
    );
    return rows[0] ?? null;
}

async function listSeances(db, versionId) {
    const { rows } = await db.query(`SELECT ${SEANCE} FROM seance WHERE version_id = $1 ORDER BY id`, [versionId]);
    return rows;
}

async function createVersion(client, { libelle, mode, duration = null, userId }) {
    const { rows } = await client.query(
        `INSERT INTO version_emploi (nom, annee_scolaire, numero_version, mode_creation, duree_generation_ms, cree_par)
         SELECT COALESCE($2, 'Version ' || next.numero), $1, next.numero, $3, $4, $5
         FROM (SELECT COALESCE(MAX(numero_version), 0) + 1 AS numero
               FROM version_emploi WHERE annee_scolaire = $1) AS next
         RETURNING *`,
        [currentSchoolYear(), libelle, mode, duration, userId]
    );
    return rows[0];
}

async function insertSeances(client, versionId, seances) {
    const column = (name) => seances.map((seance) => seance[name]);
    const { rows } = await client.query(
        `INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id, salle_id, creneau_id, duree_minutes)
         SELECT $1, s.classe_id, s.matiere_id, s.enseignant_id, s.salle_id, s.creneau_id,
                EXTRACT(EPOCH FROM c.heure_fin - c.heure_debut)::int / 60
         FROM unnest($2::int[], $3::int[], $4::int[], $5::int[], $6::int[])
              AS s (classe_id, matiere_id, enseignant_id, salle_id, creneau_id)
         JOIN creneau c ON c.id = s.creneau_id
         RETURNING ${SEANCE}`,
        [versionId, column('classe_id'), column('matiere_id'), column('enseignant_id'),
            column('salle_id'), column('creneau_id')]
    );
    return rows;
}

module.exports = {
    SEANCE, withTimetableLock, versionToApi, findVersion, findDraft, findPublished,
    listSeances, createVersion, insertSeances
};
