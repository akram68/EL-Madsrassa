const { HttpError } = require('../utils/http-error');
const { text, id: parseId } = require('../utils/validate');
const { dayName, readDate } = require('../utils/calendar');
const { findReference } = require('../utils/references');
const { getActiveVersion } = require('./versions');
const { teacherUnavailability } = require('./sessions');

const STATUSES = { propose: 'Proposé', accepte: 'Validé', refuse: 'Refusé', termine: 'Terminé' };

// Un remplacement refusé ou terminé ne bloque plus personne
const ACTIVE = "r.statut IN ('propose', 'accepte')";

// Un ancien remplacement sans date concerne toutes les semaines
const sameDate = (param) => `(r.date_remplacement IS NULL OR r.date_remplacement = ${param}::date)`;

const SELECT_REPLACEMENTS = `
    SELECT r.id, r.seance_id AS "sessionId", r.date_remplacement AS date, r.statut, r.motif AS reason,
           r.date_creation AS "createdAt",
           r.enseignant_absent_id AS "absentId", a.prenom || ' ' || a.nom AS absent,
           r.enseignant_remplacant_id AS "replacementId", b.prenom || ' ' || b.nom AS replacement,
           c.nom AS "className", m.nom AS subject, sa.nom AS room,
           s.creneau_id AS "slotId", s.version_id AS "versionId", cr.jour_semaine,
           to_char(cr.heure_debut, 'HH24:MI') AS "startTime",
           to_char(cr.heure_fin, 'HH24:MI') AS "endTime"
    FROM remplacement r
    JOIN enseignant a ON a.id = r.enseignant_absent_id
    JOIN enseignant b ON b.id = r.enseignant_remplacant_id
    JOIN seance s ON s.id = r.seance_id
    JOIN classe c ON c.id = s.classe_id
    JOIN matiere m ON m.id = s.matiere_id
    JOIN salle sa ON sa.id = s.salle_id
    JOIN creneau cr ON cr.id = s.creneau_id`;

const toApi = ({ jour_semaine: weekday, statut, ...replacement }) => ({
    ...replacement,
    day: weekday - 1,
    dayName: dayName(weekday),
    status: STATUSES[statut]
});

async function listReplacements(db) {
    const { rows } = await db.query(
        `${SELECT_REPLACEMENTS}
         ORDER BY r.date_remplacement DESC NULLS LAST, cr.heure_debut, r.id`
    );
    return rows.map(toApi);
}

async function getReplacement(db, id) {
    const { rows } = await db.query(`${SELECT_REPLACEMENTS} WHERE r.id = $1`, [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Remplacement introuvable');
    return toApi(rows[0]);
}

// Cours concernés par le formulaire : ceux de l'absent avec cette classe, le jour de la date
async function findSessions(db, body) {
    const { date, weekday } = readDate(body.date);
    const absent = await findReference(db, 'teacher', {
        id: body.absentId, name: body.absent, label: 'Enseignant absent'
    });
    const schoolClass = await findReference(db, 'class', { id: body.classId, name: body.className });
    const version = await getActiveVersion(db);

    const { rows: sessions } = await db.query(
        `SELECT s.*, cr.heure_debut FROM seance s
         JOIN creneau cr ON cr.id = s.creneau_id
         WHERE s.version_id = $1 AND s.enseignant_id = $2 AND s.classe_id = $3 AND cr.jour_semaine = $4
         ORDER BY cr.heure_debut`,
        [version?.id ?? null, absent.id, schoolClass.id, weekday]
    );
    if (sessions.length === 0) {
        throw new HttpError(422,
            `${absent.prenom} ${absent.nom} n’a pas cours avec ${schoolClass.nom} le ${dayName(weekday).toLowerCase()}`);
    }
    return { absent, sessions, date };
}

// Renvoie pourquoi l'enseignant ne peut pas remplacer sur ce cours, ou null
async function replacementProblem(db, teacher, session, date, excludedId = null) {
    if (!teacher.actif) return 'n’est plus en activité';

    const unavailability = await teacherUnavailability(db, teacher.id, session.creneau_id, date);
    if (unavailability) return `est ${unavailability}`;

    const { rows } = await db.query(
        `SELECT 'a déjà un cours' AS problem FROM seance
         WHERE version_id = $1 AND enseignant_id = $2 AND creneau_id = $3
         UNION ALL
         SELECT 'assure déjà un autre remplacement' FROM remplacement r
         JOIN seance s ON s.id = r.seance_id
         WHERE r.enseignant_remplacant_id = $2 AND s.creneau_id = $3
           AND r.id IS DISTINCT FROM $4 AND ${ACTIVE} AND ${sameDate('$5')}`,
        [session.version_id, teacher.id, session.creneau_id, excludedId, date]
    );
    return rows[0]?.problem ?? null;
}

function assertAvailable(problem, teacher, session) {
    if (!problem) return;
    const time = session.heure_debut.slice(0, 5);
    throw new HttpError(409, `${teacher.prenom} ${teacher.nom} ${problem} à ${time}`);
}

async function createReplacements(client, body) {
    const { absent, sessions, date } = await findSessions(client, body);
    const substitute = await findReference(client, 'teacher', {
        id: body.replacementId, name: body.replacement, label: 'Remplaçant'
    });
    if (substitute.id === absent.id) {
        throw new HttpError(400, 'Le remplaçant doit être différent de l’enseignant absent');
    }

    const { rows: covered } = await client.query(
        `SELECT 1 FROM remplacement r JOIN seance s ON s.id = r.seance_id
         WHERE s.classe_id = $1 AND s.creneau_id = ANY($2) AND ${ACTIVE} AND ${sameDate('$3')}`,
        [sessions[0].classe_id, sessions.map((session) => session.creneau_id), date]
    );
    if (covered.length > 0) throw new HttpError(409, 'Un remplacement est déjà prévu pour ce cours à cette date');

    const created = [];
    for (const session of sessions) {
        assertAvailable(await replacementProblem(client, substitute, session, date), substitute, session);
        const { rows } = await client.query(
            `INSERT INTO remplacement (seance_id, enseignant_absent_id, enseignant_remplacant_id,
                                       motif, date_remplacement)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [session.id, absent.id, substitute.id, text(body.reason, 'Motif'), date]
        );
        created.push(await getReplacement(client, rows[0].id));
    }
    return created;
}

// Enseignants libres sur tous les cours concernés, ceux de la matière en premier
async function listCandidates(db, query) {
    const { absent, sessions, date } = await findSessions(db, query);
    const { rows: teachers } = await db.query(
        `SELECT e.*, EXISTS (SELECT 1 FROM enseignant_matiere
                             WHERE enseignant_id = e.id AND matiere_id = $2) AS qualified
         FROM enseignant e WHERE e.actif AND e.id <> $1
         ORDER BY qualified DESC, e.nom, e.prenom`,
        [absent.id, sessions[0].matiere_id]
    );

    const candidates = [];
    for (const teacher of teachers) {
        let free = true;
        for (const session of sessions) {
            if (await replacementProblem(db, teacher, session, date)) {
                free = false;
                break;
            }
        }
        if (free) {
            candidates.push({
                id: teacher.id,
                name: `${teacher.prenom} ${teacher.nom}`,
                qualified: teacher.qualified
            });
        }
    }
    return candidates;
}

const NEXT_STATUSES = { propose: ['accepte', 'refuse'], accepte: ['termine', 'refuse'], refuse: [], termine: [] };

async function changeStatus(client, id, next) {
    const { rows } = await client.query(
        `SELECT r.*, s.creneau_id, s.version_id, cr.heure_debut
         FROM remplacement r
         JOIN seance s ON s.id = r.seance_id
         JOIN creneau cr ON cr.id = s.creneau_id
         WHERE r.id = $1`,
        [parseId(id)]
    );
    if (rows.length === 0) throw new HttpError(404, 'Remplacement introuvable');

    const current = rows[0];
    if (!NEXT_STATUSES[current.statut].includes(next)) {
        throw new HttpError(409,
            `Un remplacement « ${STATUSES[current.statut]} » ne peut pas devenir « ${STATUSES[next]} »`);
    }

    // Le remplaçant a pu devenir indisponible depuis la proposition
    if (next === 'accepte') {
        const substitute = await findReference(client, 'teacher', { id: current.enseignant_remplacant_id });
        const problem = await replacementProblem(
            client, substitute, current, current.date_remplacement, current.id
        );
        assertAvailable(problem, substitute, current);
    }

    await client.query('UPDATE remplacement SET statut = $1 WHERE id = $2', [next, current.id]);
    return getReplacement(client, current.id);
}

module.exports = { STATUSES, listReplacements, createReplacements, listCandidates, changeStatus };
