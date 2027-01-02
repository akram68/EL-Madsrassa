const express = require('express');
const pool = require('../config/db');
const { allow } = require('../middleware/auth');

const router = express.Router();

router.get('/', allow('administrateur'), async (req, res) => {
    const { rows } = await pool.query(
        `SELECT id, date_action AS date, utilisateur, action, cible
         FROM journal_audit ORDER BY id DESC LIMIT 1000`
    );
    res.json(rows);
});

module.exports = router;
