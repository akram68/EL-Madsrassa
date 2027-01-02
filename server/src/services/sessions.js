const { HttpError } = require('../utils/http-error');
const { isEmpty, text, id: parseId } = require('../utils/validate');
const { dayName, weekdayFromDay, timeToHours } = require('../utils/calendar');
const { findReference, mergeFields } = require('../utils/references');
const { ROOM_TYPES } = require('../utils/room-types');
const { getOrCreateDraft } = require('./versions');

const SELECT_SESSIONS = `
    SELECT s.id, s.version_id AS "versionId",
           cr.jour_semaine, cr.heure_debut, cr.heure_fin, s.duree_minutes,
           s.classe_id AS "classId", c.nom AS "className",
           s.matiere_id AS "subjectId", m.nom AS subject,
           s.enseignant_id AS "teacherId", e.prenom || ' ' || e.nom AS teacher,
           s.salle_id AS "roomId", sa.nom AS room,
           s.creneau_id AS "slotId", s.commentaire AS comment
    FROM seance s
    JOIN creneau cr ON cr.id = s.creneau_id
    JOIN classe c ON c.id = s.classe_id
    JOIN matiere m ON m.id = s.matiere_id
    JOIN enseignant e ON e.id = s.enseignant_id
    JOIN salle sa ON sa.id = s.salle_id`;

// day (0 = lundi), start et duration suivent le format de la grille du calendrier
function toApi({ jour_semaine: weekday, heure_debut: start, heure_fin: end, duree_minutes: minutes, ...session }) {
    return {
        ...session,
        day: weekday - 1,
        dayName: dayName(weekday),
        start: timeToHours(start),
        duration: minutes / 60,
        startTime: start.slice(0, 5),
        endTime: end.slice(0, 5)
    };
}

async function listSessions(db, versionId, filters = {}) {
    const params = [versionId];
    const conditions = ['s.version_id = $1'];

    for (const [column, value] of Object.entries({
        's.classe_id': filters.classId,
        's.enseignant_id': filters.teacherId,
        's.salle_id': filters.roomId,
        'cr.jour_semaine': filters.weekday
    })) {
        if (isEmpty(value)) continue;
        params.push(parseId(value, 'Filtre'));
        conditions.push(`${column} = $${params.length}`);
    }

    const { rows } = await db.query(
        `${SELECT_SESSIONS} WHERE ${conditions.join(' AND ')}
         ORDER BY cr.jour_semaine, cr.heure_debut, c.nom`,
        params
    );
    return rows.map(toApi);
}

async function getSession(db, id) {
    const { rows } = await db.query(`${SELECT_SESSIONS} WHERE s.id = $1`, [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Cours introuvable');
    return toApi(rows[0]);
}

async function findSlot(db, body) {
    const weekday = weekdayFromDay(body.day);
    const time = text(body.time, 'Heure', { required: true });

    const { rows } = await db.query(
        `SELECT *, EXTRACT(EPOCH FROM heure_fin - heure_debut)::int / 60 AS minutes,
                to_char(heure_debut, 'HH24:MI') AS debut
         FROM creneau
         WHERE jour_semaine = $1 AND type_creneau = 'cours'
         ORDER BY heure_debut`,
        [weekday]
    );

    const slot = rows.find((row) => row.debut === time.slice(0, 5));
    if (slot) return slot;

    throw new HttpError(422, rows.length === 0
        ? `Aucun créneau de cours le ${dayName(weekday).toLowerCase()}`
        : `Aucun cours ne commence à ${time} le ${dayName(weekday).toLowerCase()}. Heures possibles : ${rows.map((row) => row.debut).join(', ')}`);
}

// Renvoie pourquoi l'enseignant ne peut pas être présent sur ce créneau, ou null.
// Sans date, seules comptent les indisponibilités hebdomadaires : une absence ponctuelle
// n'empêche pas de planifier un cours qui revient chaque semaine.
async function teacherUnavailability(db, teacherId, slotId, date = null) {
    const { rows } = await db.query(
        `SELECT motif FROM indisponibilite
         WHERE enseignant_id = $1 AND creneau_id = $2
           AND (date_absence IS NULL OR date_absence = $3::date)
         UNION ALL
         SELECT NULL FROM disponibilite
         WHERE enseignant_id = $1 AND creneau_id = $2 AND disponible = FALSE`,
        [teacherId, slotId, date]
    );
    if (rows.length === 0) return null;
    return rows[0].motif ? `indisponible (${rows[0].motif})` : 'indisponible';
}

async function plannedHours(db, versionId, excludedId, filter, params) {
    const { rows } = await db.query(
        `SELECT COALESCE(SUM(duree_minutes), 0)::float / 60 AS hours
         FROM seance WHERE version_id = $1 AND id IS DISTINCT FROM $2 AND ${filter}`,
        [versionId, excludedId, ...params]
    );
    return rows[0].hours;
}

// Contraintes obligatoires qui ne sont pas déjà garanties par les UNIQUE de la table seance
async function checkSession(db, version, { schoolClass, subject, teacher, room, slot }, excludedId = null) {
    const reject = (message) => { throw new HttpError(409, message); };
    const teacherName = `${teacher.prenom} ${teacher.nom}`;
    const hours = slot.minutes / 60;

    if (schoolClass.annee_scolaire !== version.annee_scolaire) {
        reject(`La classe ${schoolClass.nom} appartient à l’année ${schoolClass.annee_scolaire}`);
    }
    if (!teacher.actif) reject(`${teacherName} n’est plus en activité`);
    if (!room.disponible) reject(`${room.nom} est en maintenance`);
    if (room.capacite < schoolClass.effectif) {
        reject(`${room.nom} est trop petite : ${room.capacite} places pour ${schoolClass.effectif} élèves`);
    }
    // « classe » est la valeur par défaut : elle n'impose pas de salle particulière
    if (subject.type_salle_requise !== 'classe' && subject.type_salle_requise !== room.type_salle) {
        reject(`${subject.nom} demande une salle de type ${ROOM_TYPES[subject.type_salle_requise]}`);
    }

    const unavailability = await teacherUnavailability(db, teacher.id, slot.id);
    if (unavailability) reject(`${teacherName} est ${unavailability} sur ce créneau`);

    // Tant qu'aucune matière n'est déclarée pour l'enseignant, rien ne permet de refuser
    const { rows: taught } = await db.query(
        'SELECT matiere_id FROM enseignant_matiere WHERE enseignant_id = $1',
        [teacher.id]
    );
    if (taught.length > 0 && !taught.some((row) => row.matiere_id === subject.id)) {
        reject(`${teacherName} n’enseigne pas ${subject.nom}`);
    }

    const teacherHours = await plannedHours(db, version.id, excludedId, 'enseignant_id = $3', [teacher.id]);
    if (teacherHours + hours > teacher.volume_service_max) {
        reject(`${teacherName} dépasserait son service maximum de ${teacher.volume_service_max} h`);
    }

    const { rows: program } = await db.query(
        `SELECT volume_horaire_hebdo::float AS hours FROM classe_matiere
         WHERE classe_id = $1 AND matiere_id = $2`,
        [schoolClass.id, subject.id]
    );
    if (program.length > 0) {
        const classHours = await plannedHours(db, version.id, excludedId,
            'classe_id = $3 AND matiere_id = $4', [schoolClass.id, subject.id]);
        if (classHours + hours > program[0].hours) {
            reject(`${schoolClass.nom} a déjà ses ${program[0].hours} h hebdomadaires de ${subject.nom}`);
        }
    }
}

// Transforme les champs du formulaire « Ajouter un cours » en lignes de la base
async function readSession(db, body) {
    return {
        subject: await findReference(db, 'subject', { id: body.subjectId, name: body.subject }),
        schoolClass: await findReference(db, 'class', { id: body.classId, name: body.className }),
        teacher: await findReference(db, 'teacher', { id: body.teacherId, name: body.teacher }),
        room: await findReference(db, 'room', { id: body.roomId, name: body.room }),
        slot: await findSlot(db, body),
        comment: text(body.comment, 'Commentaire')
    };
}

const toParams = ({ schoolClass, subject, teacher, room, slot, comment }) => [
    schoolClass.id, subject.id, teacher.id, room.id, slot.id, slot.minutes, comment
];

async function createSession(client, body) {
    const values = await readSession(client, body);
    const version = await getOrCreateDraft(client);
    await checkSession(client, version, values);

    const { rows } = await client.query(
        `INSERT INTO seance (version_id, classe_id, matiere_id, enseignant_id, salle_id,
                             creneau_id, duree_minutes, commentaire)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [version.id, ...toParams(values)]
    );
    return getSession(client, rows[0].id);
}

// Séance modifiable correspondant à l'identifiant affiché. Pour un cours de la version
// publiée, c'est sa copie dans le brouillon, identifiée par la classe et le créneau.
async function findEditableSession(client, id) {
    const session = await getSession(client, id);
    const { rows: [version] } = await client.query(
        'SELECT * FROM version_emploi WHERE id = $1',
        [session.versionId]
    );

    if (version.statut === 'brouillon') return { session, version };
    if (version.statut === 'archive') {
        throw new HttpError(409, 'Cette version est archivée et ne peut plus être modifiée');
    }

    const draft = await getOrCreateDraft(client);
    const { rows } = await client.query(
        `SELECT id FROM seance
         WHERE version_id = $1 AND classe_id = $2 AND creneau_id = $3 AND matiere_id = $4`,
        [draft.id, session.classId, session.slotId, session.subjectId]
    );
    if (rows.length === 0) {
        throw new HttpError(409, 'Ce cours a déjà changé dans le brouillon en cours : modifiez-le dans le brouillon');
    }
    return { session: await getSession(client, rows[0].id), version: draft };
}

const SESSION_REFERENCES = [
    ['subject', 'subjectId'], ['className', 'classId'], ['teacher', 'teacherId'], ['room', 'roomId']
];

async function updateSession(client, id, body) {
    const { session, version } = await findEditableSession(client, id);
    const current = { ...session, time: session.startTime };
    const values = await readSession(client, mergeFields(current, body, SESSION_REFERENCES));
    await checkSession(client, version, values, session.id);

    await client.query(
        `UPDATE seance
         SET classe_id = $1, matiere_id = $2, enseignant_id = $3, salle_id = $4,
             creneau_id = $5, duree_minutes = $6, commentaire = $7
         WHERE id = $8`,
        [...toParams(values), session.id]
    );
    return getSession(client, session.id);
}

async function deleteSession(client, id) {
    const { session } = await findEditableSession(client, id);
    await client.query('DELETE FROM seance WHERE id = $1', [session.id]);
}

module.exports = {
    listSessions,
    createSession,
    updateSession,
    deleteSession,
    teacherUnavailability
};
