const express = require('express');

const router = express.Router();

router.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'SmartTimetable API is running!',
        status: 'healthy'
    });
});

module.exports = router;