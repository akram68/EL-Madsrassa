const express = require('express');
const { allow } = require('../middleware/auth');
const { updateSeance, deleteSeance } = require('../services/seances');
const { withTimetableLock } = require('../services/versions');

const router = express.Router();
router.use(allow('administration'));

router.put('/:id', async (req, res) => {
    res.json(await withTimetableLock((client) => updateSeance(client, req.params.id, req.body)));
});

router.delete('/:id', async (req, res) => {
    await withTimetableLock((client) => deleteSeance(client, req.params.id));
    res.json({ ok: true });
});

module.exports = router;
