const express = require('express');
const pool = require('../config/db');
const { dayName } = require('../utils/calendar');

const router = express.Router();

// Créneaux de la journée type, utiles pour proposer les heures de cours possibles
router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        `SELECT id, jour_semaine, type_creneau AS type, periode AS period,
                to_char(heure_debut, 'HH24:MI') AS "startTime",
                to_char(heure_fin, 'HH24:MI') AS "endTime"
         FROM creneau
         ORDER BY jour_semaine, heure_debut`
    );

    res.json(rows.map(({ jour_semaine: weekday, ...slot }) => ({
        ...slot,
        day: weekday - 1,
        dayName: dayName(weekday)
    })));
});

module.exports = router;
