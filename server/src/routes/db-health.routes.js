
const express = require('express');
const pool = require('../config/db');

const router = express.Router();

router.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW() AS server_time');

        res.status(200).json({
            success: true,
            message: 'PostgreSQL is connected!',
            database: 'smarttimetable',
            serverTime: result.rows[0].server_time
        });

    } catch (error) {
        console.error('Database health check failed:', error.message);

        res.status(500).json({
            success: false,
            message: 'Database connection failed'
        });
    }
});

module.exports = router;
