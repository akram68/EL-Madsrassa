const express = require('express');
const pool = require('../config/db');
const { currentSchoolYear, today } = require('../utils/calendar');
const { listSessions } = require('../services/sessions');
const { getScore } = require('../services/metrics');
const { getActiveVersion, versionToApi } = require('../services/versions');

const router = express.Router();

router.get('/', async (req, res) => {
    const now = new Date();
    const { date, weekday } = today(now);
    const currentHour = now.getHours() + now.getMinutes() / 60;

    const { rows: [counts] } = await pool.query(
        `SELECT
            (SELECT COALESCE(SUM(effectif), 0)::int FROM classe WHERE annee_scolaire = $1) AS students,
            (SELECT COUNT(*)::int FROM classe WHERE annee_scolaire = $1) AS classes,
            (SELECT COUNT(*)::int FROM enseignant WHERE actif) AS teachers,
            (SELECT COUNT(*)::int FROM enseignant e WHERE actif AND NOT EXISTS (
                SELECT 1 FROM indisponibilite i JOIN creneau cr ON cr.id = i.creneau_id
                WHERE i.enseignant_id = e.id AND cr.jour_semaine = $2
                  AND (i.date_absence IS NULL OR i.date_absence = $3))) AS "availableTeachers",
            (SELECT COUNT(*)::int FROM salle) AS rooms,
            (SELECT COUNT(*)::int FROM salle WHERE disponible) AS "availableRooms"`,
        [currentSchoolYear(now), weekday, date]
    );

    const version = await getActiveVersion(pool);
    const sessions = version ? await listSessions(pool, version.id, { weekday }) : [];

    res.json({
        ...counts,
        version: versionToApi(version),
        score: version ? await getScore(pool, version.id) : null,
        upcoming: sessions.filter((session) => session.start + session.duration > currentHour)
    });
});

module.exports = router;
