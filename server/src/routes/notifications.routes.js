const express = require('express');
const pool = require('../config/db');

const router = express.Router();

router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        `SELECT id, utilisateur_id, message, lu, remplacement_id, date_creation AS created_at
         FROM notification WHERE utilisateur_id = $1 ORDER BY id DESC LIMIT 100`,
        [req.user.id]
    );
    res.json(rows);
});

router.post('/lues', async (req, res) => {
    await pool.query('UPDATE notification SET lu = TRUE WHERE utilisateur_id = $1 AND NOT lu', [req.user.id]);
    res.json({ ok: true });
});

module.exports = router;
