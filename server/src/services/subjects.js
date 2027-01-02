const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, choice, id: parseId } = require('../utils/validate');
const { ROOM_TYPES } = require('../utils/room-types');

// weeklyHours : volume moyen parmi les classes qui suivent la matière
const SELECT_SUBJECTS = `
    SELECT m.id, m.nom AS name, m.code AS short, m.type_salle_requise AS room_type, m.details,
           COALESCE((SELECT ROUND(AVG(volume_horaire_hebdo), 1) FROM classe_matiere
                     WHERE matiere_id = m.id), 0)::float AS "weeklyHours",
           (SELECT COUNT(*) FROM enseignant_matiere em
            JOIN enseignant e ON e.id = em.enseignant_id AND e.actif
            WHERE em.matiere_id = m.id)::int AS "teacherCount"
    FROM matiere m`;

const toApi = ({ room_type: roomType, ...subject }) => ({
    ...subject,
    roomType: ROOM_TYPES[roomType]
});

function readSubject(body) {
    return [
        text(body.name, 'Nom', { required: true, max: 100 }),
        text(body.short, 'Code', { max: 20 }),
        choice(body.roomType ?? 'classe', 'Type de salle', ROOM_TYPES),
        text(body.details, 'Détails')
    ];
}

async function listSubjects() {
    const { rows } = await pool.query(`${SELECT_SUBJECTS} ORDER BY m.nom`);
    return rows.map(toApi);
}

async function getSubject(id) {
    const { rows } = await pool.query(`${SELECT_SUBJECTS} WHERE m.id = $1`, [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Matière introuvable');
    return toApi(rows[0]);
}

async function createSubject(body) {
    const { rows } = await pool.query(
        `INSERT INTO matiere (nom, code, type_salle_requise, details)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        readSubject(body)
    );
    return getSubject(rows[0].id);
}

async function updateSubject(id, body) {
    const current = await getSubject(id);
    await pool.query(
        `UPDATE matiere SET nom = $1, code = $2, type_salle_requise = $3, details = $4
         WHERE id = $5`,
        [...readSubject({ ...current, ...body }), current.id]
    );
    return getSubject(current.id);
}

module.exports = { listSubjects, getSubject, createSubject, updateSubject };
