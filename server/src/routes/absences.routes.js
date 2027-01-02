const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, boolean, choice, id: parseId } = require('../utils/validate');
const { dayName, readDate } = require('../utils/calendar');
const { findReference } = require('../utils/references');
const { withTransaction } = require('../utils/transaction');
const { getActiveVersion } = require('../services/versions');

const router = express.Router();

const PERIODS = { journee: 'Toute la journée', matin: 'Matin', apres_midi: 'Après-midi' };

// Une déclaration occupe plusieurs créneaux, donc plusieurs lignes. Elles partagent la même
// date_declaration (heure de la transaction), ce qui permet de les regrouper.
const SELECT_ABSENCES = `
    SELECT MIN(i.id) AS id, e.id AS "teacherId", e.prenom || ' ' || e.nom AS teacher,
           i.date_absence AS date, cr.jour_semaine, i.motif AS reason,
           i.date_declaration AS "declaredAt",
           COUNT(*) FILTER (WHERE cr.periode = 'matin')::int AS mornings,
           COUNT(*) FILTER (WHERE cr.periode = 'apres_midi')::int AS afternoons,
           COUNT(*)::int AS slots,
           (SELECT COUNT(*) FROM creneau
            WHERE jour_semaine = cr.jour_semaine AND type_creneau = 'cours')::int AS day_slots
    FROM indisponibilite i
    JOIN enseignant e ON e.id = i.enseignant_id
    JOIN creneau cr ON cr.id = i.creneau_id
    GROUP BY e.id, i.date_absence, cr.jour_semaine, i.motif, i.date_declaration`;

function toApi({ jour_semaine: weekday, mornings, afternoons, slots, day_slots: daySlots, ...absence }) {
    let period = 'Partielle';
    if (slots >= daySlots) period = PERIODS.journee;
    else if (afternoons === 0) period = PERIODS.matin;
    else if (mornings === 0) period = PERIODS.apres_midi;

    return {
        ...absence,
        weekly: absence.date === null,
        day: weekday - 1,
        dayName: dayName(weekday),
        period
    };
}

router.get('/', async (req, res) => {
    const { rows } = await pool.query(`${SELECT_ABSENCES} ORDER BY i.date_declaration DESC, id`);
    res.json(rows.map(toApi));
});

// Formulaire « Déclarer une indisponibilité ». { weekly: true } la répète chaque semaine,
// le jour de la date choisie : elle bloque alors aussi la planification.
router.post('/', async (req, res) => {
    const { date, weekday } = readDate(req.body.date);
    const weekly = boolean(req.body.weekly ?? false, 'Chaque semaine');
    const period = choice(req.body.period, 'Période', PERIODS);
    const reason = text(req.body.reason, 'Motif');
    const day = dayName(weekday).toLowerCase();

    const result = await withTransaction(async (client) => {
        const teacher = await findReference(client, 'teacher', {
            id: req.body.teacherId,
            name: req.body.teacher
        });

        // Redéclarer un créneau met à jour son motif
        const { rows: slots } = await client.query(
            `INSERT INTO indisponibilite (enseignant_id, creneau_id, motif, date_absence)
             SELECT $1, id, $2, $5::date FROM creneau
             WHERE jour_semaine = $3 AND type_creneau = 'cours' AND ($4 = 'journee' OR periode = $4)
             ON CONFLICT (enseignant_id, creneau_id, date_absence)
             DO UPDATE SET motif = EXCLUDED.motif, date_declaration = EXCLUDED.date_declaration
             RETURNING creneau_id`,
            [teacher.id, reason, weekday, period, weekly ? null : date]
        );
        if (slots.length === 0) {
            throw new HttpError(422, `Aucun cours n’a lieu le ${day} sur cette période`);
        }

        const { rows } = await client.query(
            `${SELECT_ABSENCES}
             HAVING e.id = $1 AND cr.jour_semaine = $2 AND i.date_declaration = CURRENT_TIMESTAMP::timestamp`,
            [teacher.id, weekday]
        );

        // Cours de la version appliquée qui ont maintenant besoin d'un remplaçant
        const version = await getActiveVersion(client);
        const { rows: affected } = await client.query(
            `SELECT COUNT(*)::int AS total FROM seance
             WHERE version_id = $1 AND enseignant_id = $2 AND creneau_id = ANY($3)`,
            [version?.id ?? null, teacher.id, slots.map((slot) => slot.creneau_id)]
        );
        return { ...toApi(rows[0]), affectedSessions: affected[0].total };
    });

    res.status(201).json(result);
});

// Supprime tous les créneaux de la déclaration
router.delete('/:id', async (req, res) => {
    const { rowCount } = await pool.query(
        `DELETE FROM indisponibilite i
         USING indisponibilite target, creneau cr, creneau target_cr
         WHERE target.id = $1
           AND target_cr.id = target.creneau_id
           AND cr.id = i.creneau_id
           AND i.enseignant_id = target.enseignant_id
           AND i.date_declaration = target.date_declaration
           AND i.date_absence IS NOT DISTINCT FROM target.date_absence
           AND i.motif IS NOT DISTINCT FROM target.motif
           AND cr.jour_semaine = target_cr.jour_semaine`,
        [parseId(req.params.id)]
    );
    if (rowCount === 0) throw new HttpError(404, 'Indisponibilité introuvable');
    res.json({ message: 'Indisponibilité supprimée' });
});

module.exports = router;
