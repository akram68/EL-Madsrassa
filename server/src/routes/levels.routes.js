const express = require('express');
const pool = require('../config/db');

const router = express.Router();

router.get('/', async (req, res) => {
    const { rows } = await pool.query('SELECT id, nom AS name FROM niveau ORDER BY nom');
    res.json(rows);
});

module.exports = router;
