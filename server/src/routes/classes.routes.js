const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { isEmpty, text, number, id: parseId } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { findReference, findById, deleteById, mergeFields } = require('../utils/references');
const { withTransaction } = require('../utils/transaction');

const router = express.Router();

const SELECT_CLASSES = `
    SELECT c.id, c.nom AS name, n.nom AS level, c.effectif AS students,
           c.annee_scolaire AS "schoolYear",
           c.enseignant_principal_id AS "teacherId", e.prenom || ' ' || e.nom AS teacher,
           COALESCE((SELECT SUM(volume_horaire_hebdo) FROM classe_matiere
                     WHERE classe_id = c.id), 0)::float AS "weeklyHours"
    FROM classe c
    JOIN niveau n ON n.id = c.niveau_id
    LEFT JOIN enseignant e ON e.id = c.enseignant_principal_id`;

async function getClass(db, id) {
    const { rows } = await db.query(`${SELECT_CLASSES} WHERE c.id = $1`, [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Classe introuvable');
    return rows[0];
}

async function getProgram(db, classId) {
    const { rows } = await db.query(
        `SELECT m.id AS "subjectId", m.nom AS subject,
                cm.volume_horaire_hebdo::float AS "weeklyHours"
         FROM classe_matiere cm
         JOIN matiere m ON m.id = cm.matiere_id
         WHERE cm.classe_id = $1
         ORDER BY m.nom`,
        [classId]
    );
    return rows;
}

function readClass(body) {
    return {
        name: text(body.name, 'Nom de la classe', { required: true, max: 100 }),
        level: text(body.level, 'Niveau', { required: true, max: 100 }),
        students: number(body.students, 'Effectif') ?? 0,
        schoolYear: text(body.schoolYear, 'Année scolaire', { max: 20 }) ?? currentSchoolYear()
    };
}

// Le niveau est créé à la première utilisation
async function findOrCreateLevel(db, name) {
    await db.query('INSERT INTO niveau (nom) VALUES ($1) ON CONFLICT (nom) DO NOTHING', [name]);
    const { rows } = await db.query('SELECT id FROM niveau WHERE nom = $1', [name]);
    return rows[0].id;
}

async function findHeadTeacherId(db, body) {
    if (isEmpty(body.teacher) && isEmpty(body.teacherId)) return null;
    const teacher = await findReference(db, 'teacher', {
        id: body.teacherId, name: body.teacher, label: 'Enseignant principal'
    });
    return teacher.id;
}

router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        `${SELECT_CLASSES} WHERE c.annee_scolaire = $1 ORDER BY c.nom`,
        [req.query.year || currentSchoolYear()]
    );
    res.json(rows);
});

router.get('/:id', async (req, res) => {
    const schoolClass = await getClass(pool, req.params.id);
    res.json({ ...schoolClass, subjects: await getProgram(pool, schoolClass.id) });
});

router.post('/', async (req, res) => {
    const values = readClass(req.body);

    const created = await withTransaction(async (client) => {
        const levelId = await findOrCreateLevel(client, values.level);
        const { rows } = await client.query(
            `INSERT INTO classe (nom, niveau_id, annee_scolaire, effectif, enseignant_principal_id)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [values.name, levelId, values.schoolYear, values.students,
                await findHeadTeacherId(client, req.body)]
        );
        return getClass(client, rows[0].id);
    });

    res.status(201).json(created);
});

// Les champs absents gardent leur valeur actuelle
router.put('/:id', async (req, res) => {
    const updated = await withTransaction(async (client) => {
        const current = await getClass(client, req.params.id);
        const merged = mergeFields(current, req.body, [['teacher', 'teacherId']]);
        const values = readClass(merged);
        const levelId = await findOrCreateLevel(client, values.level);

        await client.query(
            `UPDATE classe
             SET nom = $1, niveau_id = $2, annee_scolaire = $3, effectif = $4,
                 enseignant_principal_id = $5
             WHERE id = $6`,
            [values.name, levelId, values.schoolYear, values.students,
                await findHeadTeacherId(client, merged), current.id]
        );
        return getClass(client, current.id);
    });

    res.json(updated);
});

router.delete('/:id', async (req, res) => {
    await deleteById(pool, 'class', req.params.id);
    res.json({ message: 'Classe supprimée' });
});

// Programme de la classe : volume horaire hebdomadaire par matière
router.get('/:id/subjects', async (req, res) => {
    const schoolClass = await findById(pool, 'class', req.params.id);
    res.json(await getProgram(pool, schoolClass.id));
});

// Remplace tout le programme : { subjects: [{ subject | subjectId, weeklyHours }] }
router.put('/:id/subjects', async (req, res) => {
    const { subjects } = req.body;
    if (!Array.isArray(subjects)) throw new HttpError(400, 'subjects : liste attendue');

    const program = await withTransaction(async (client) => {
        const schoolClass = await findById(client, 'class', req.params.id);
        await client.query('DELETE FROM classe_matiere WHERE classe_id = $1', [schoolClass.id]);

        for (const item of subjects) {
            const subject = await findReference(client, 'subject', {
                id: item?.subjectId,
                name: item?.subject
            });
            const hours = number(item.weeklyHours, `Volume horaire (${subject.nom})`, {
                required: true, min: 0.5, max: 40, integer: false
            });
            await client.query(
                `INSERT INTO classe_matiere (classe_id, matiere_id, volume_horaire_hebdo)
                 VALUES ($1, $2, $3)`,
                [schoolClass.id, subject.id, hours]
            );
        }
        return getProgram(client, schoolClass.id);
    });

    res.json(program);
});

module.exports = router;
