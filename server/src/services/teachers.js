const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { isEmpty, text, number, boolean, email, id: parseId } = require('../utils/validate');
const { dayName, today } = require('../utils/calendar');
const { findReference } = require('../utils/references');
const { withTransaction } = require('../utils/transaction');
const { getWorkingVersion } = require('./versions');

// $1 : version de l'emploi du temps dont on compte les heures (load), $2 : date du jour
const SELECT_TEACHERS = `
    SELECT e.id, e.prenom AS "firstName", e.nom AS "lastName",
           e.prenom || ' ' || e.nom AS name, e.email, e.telephone AS phone,
           e.volume_service_max AS "maxHours", e.actif AS active, e.details,
           ARRAY(SELECT m.nom FROM enseignant_matiere em
                 JOIN matiere m ON m.id = em.matiere_id
                 WHERE em.enseignant_id = e.id ORDER BY m.nom) AS subjects,
           ARRAY(SELECT DISTINCT c.nom FROM seance s
                 JOIN classe c ON c.id = s.classe_id
                 WHERE s.enseignant_id = e.id AND s.version_id = $1 ORDER BY c.nom) AS classes,
           COALESCE((SELECT SUM(duree_minutes) / 60.0 FROM seance
                     WHERE enseignant_id = e.id AND version_id = $1), 0)::float AS load,
           ARRAY(SELECT DISTINCT cr.jour_semaine FROM indisponibilite i
                 JOIN creneau cr ON cr.id = i.creneau_id
                 WHERE i.enseignant_id = e.id AND i.date_absence IS NULL
                 ORDER BY cr.jour_semaine) AS absent_days,
           EXISTS (SELECT 1 FROM indisponibilite
                   WHERE enseignant_id = e.id AND date_absence = $2) AS absent_today
    FROM enseignant e`;

function toApi({ absent_days: absentDays, absent_today: absentToday, ...teacher }) {
    let availability = 'Disponible';
    if (!teacher.active) availability = 'Inactif';
    else if (absentToday) availability = 'Absent aujourd’hui';
    else if (absentDays.length > 0) {
        availability = `Indisponible ${absentDays.map((day) => dayName(day).toLowerCase()).join(', ')}`;
    }

    return {
        ...teacher,
        subject: teacher.subjects.join(', '),
        classes: teacher.classes.join(', '),
        initials: (teacher.firstName[0] + teacher.lastName[0]).toUpperCase(),
        availability
    };
}

// Le formulaire envoie un seul champ : « Nadia Benali » -> prénom Nadia, nom Benali
function readNames(body) {
    let { firstName, lastName } = body;

    if (isEmpty(firstName) && isEmpty(lastName)) {
        const fullName = text(body.name, 'Nom', { required: true, max: 200 });
        [firstName, ...lastName] = fullName.split(/\s+/);
        lastName = lastName.join(' ');
        if (!lastName) throw new HttpError(400, 'Nom : indiquez le prénom puis le nom de l’enseignant');
    }

    return [
        text(firstName, 'Prénom', { required: true, max: 100 }),
        text(lastName, 'Nom', { required: true, max: 100 })
    ];
}

function readTeacher(body) {
    return [
        ...readNames(body),
        email(body.email),
        text(body.phone, 'Téléphone', { max: 30 }),
        number(body.maxHours, 'Volume de service', { min: 1, max: 60 }) ?? 20,
        boolean(body.active ?? true, 'Actif'),
        text(body.details, 'Détails')
    ];
}

// subjects : noms ou identifiants des matières enseignées. Remplace la liste existante.
async function saveSubjects(client, teacherId, subjects) {
    if (!Array.isArray(subjects)) throw new HttpError(400, 'subjects : liste attendue');

    await client.query('DELETE FROM enseignant_matiere WHERE enseignant_id = $1', [teacherId]);
    for (const item of subjects) {
        const subject = await findReference(client, 'subject',
            typeof item === 'number' ? { id: item } : { name: item });
        await client.query(
            `INSERT INTO enseignant_matiere (enseignant_id, matiere_id) VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [teacherId, subject.id]
        );
    }
}

async function listTeachers() {
    const version = await getWorkingVersion(pool);
    const { rows } = await pool.query(
        `${SELECT_TEACHERS} ORDER BY e.nom, e.prenom`,
        [version?.id ?? null, today().date]
    );
    return rows.map(toApi);
}

async function getTeacher(id, db = pool) {
    const version = await getWorkingVersion(db);
    const { rows } = await db.query(
        `${SELECT_TEACHERS} WHERE e.id = $3`,
        [version?.id ?? null, today().date, parseId(id)]
    );
    if (rows.length === 0) throw new HttpError(404, 'Enseignant introuvable');
    return toApi(rows[0]);
}

async function createTeacher(body) {
    const values = readTeacher(body);

    return withTransaction(async (client) => {
        const { rows } = await client.query(
            `INSERT INTO enseignant (prenom, nom, email, telephone, volume_service_max, actif, details)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            values
        );
        if (body.subjects !== undefined) await saveSubjects(client, rows[0].id, body.subjects);
        return getTeacher(rows[0].id, client);
    });
}

async function updateTeacher(id, body) {
    return withTransaction(async (client) => {
        const current = await getTeacher(id, client);

        // Un nouveau nom complet remplace le prénom et le nom enregistrés
        if (!isEmpty(body.name) && isEmpty(body.firstName) && isEmpty(body.lastName)) {
            delete current.firstName;
            delete current.lastName;
        }

        await client.query(
            `UPDATE enseignant
             SET prenom = $1, nom = $2, email = $3, telephone = $4,
                 volume_service_max = $5, actif = $6, details = $7
             WHERE id = $8`,
            [...readTeacher({ ...current, ...body }), current.id]
        );
        if (body.subjects !== undefined) await saveSubjects(client, current.id, body.subjects);
        return getTeacher(current.id, client);
    });
}

module.exports = { listTeachers, getTeacher, createTeacher, updateTeacher };
