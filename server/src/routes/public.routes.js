const express = require('express');
const pool = require('../config/db');
const { currentSchoolYear } = require('../utils/calendar');

const router = express.Router();

// Liste de classes du formulaire d'inscription
router.get('/classes', async (req, res) => {
    const { rows } = await pool.query(
        'SELECT id, nom FROM classe WHERE annee_scolaire = $1 ORDER BY nom',
        [currentSchoolYear()]
    );
    res.json(rows);
});

module.exports = router;
