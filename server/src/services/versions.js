const { HttpError } = require('../utils/http-error');
const { isEmpty, id: parseId } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { withTransaction } = require('../utils/transaction');

const STATES = { brouillon: 'Brouillon', publie: 'Publiée', archive: 'Archivée' };

// Clé arbitraire du verrou PostgreSQL qui sérialise les écritures de l'emploi du temps
const TIMETABLE_LOCK = 20262027;

// Les contrôles (volume horaire, disponibilité) lisent puis écrivent : sans verrou,
// deux ajouts simultanés pourraient dépasser ensemble une limite.
function withTimetableLock(work) {
    return withTransaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock($1)', [TIMETABLE_LOCK]);
        return work(client);
    });
}

async function findLatest(db, statut) {
    const { rows } = await db.query(
        `SELECT * FROM version_emploi
         WHERE annee_scolaire = $1 AND statut = $2
         ORDER BY numero_version DESC LIMIT 1`,
        [currentSchoolYear(), statut]
    );
    return rows[0] ?? null;
}

const getDraft = (db) => findLatest(db, 'brouillon');
const getPublished = (db) => findLatest(db, 'publie');

// Version en cours de préparation, pour l'administration
const getWorkingVersion = async (db) => await getDraft(db) ?? getPublished(db);

// Version réellement appliquée dans l'établissement
const getActiveVersion = async (db) => await getPublished(db) ?? getDraft(db);

// ?version= : draft, published ou un identifiant. Par défaut, la version de travail.
async function resolveVersion(db, selector) {
    if (isEmpty(selector)) return getWorkingVersion(db);
    if (selector === 'draft') return getDraft(db);
    if (selector === 'published') return getPublished(db);

    const { rows } = await db.query(
        'SELECT * FROM version_emploi WHERE id = $1',
        [parseId(selector, 'Version')]
    );
    if (rows.length === 0) throw new HttpError(404, 'Version introuvable');
    return rows[0];
}

// Une version publiée n'est jamais modifiée : on en crée une copie de travail
async function getOrCreateDraft(client) {
    const draft = await getDraft(client);
    if (draft) return draft;

    const year = currentSchoolYear();
    const { rows } = await client.query(
        `INSERT INTO version_emploi (nom, annee_scolaire, numero_version)
         SELECT 'Version ' || next.numero, $1, next.numero
         FROM (SELECT COALESCE(MAX(numero_version), 0) + 1 AS numero
               FROM version_emploi WHERE annee_scolaire = $1) AS next
         RETURNING *`,
        [year]
    );

    const published = await getPublished(client);
    if (published) {
        await client.query(
            `INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id, salle_id,
                                 creneau_id, duree_minutes, commentaire)
             SELECT $1, classe_id, matiere_id, enseignant_id, salle_id,
                    creneau_id, duree_minutes, commentaire
             FROM seance WHERE version_id = $2`,
            [rows[0].id, published.id]
        );
    }
    return rows[0];
}

const versionToApi = (version) => version && {
    id: version.id,
    name: version.nom,
    version: version.numero_version,
    schoolYear: version.annee_scolaire,
    state: STATES[version.statut],
    createdAt: version.date_creation,
    publishedAt: version.date_publication
};

module.exports = {
    withTimetableLock,
    getDraft,
    getWorkingVersion,
    getActiveVersion,
    resolveVersion,
    getOrCreateDraft,
    versionToApi
};
