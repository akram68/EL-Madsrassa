const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { choice, id: parseId } = require('../utils/validate');
const { withTimetableLock } = require('../services/versions');
const {
    STATUSES, listReplacements, createReplacements, listCandidates, changeStatus
} = require('../services/replacements');

const router = express.Router();

router.get('/', async (req, res) => {
    res.json(await listReplacements(pool));
});

// Remplaçants disponibles : ?absent=&className=&date=
router.get('/candidates', async (req, res) => {
    res.json(await listCandidates(pool, req.query));
});

// Formulaire « Proposer un remplacement » : un remplacement par cours concerné ce jour-là
router.post('/', async (req, res) => {
    const replacements = await withTimetableLock((client) => createReplacements(client, req.body));
    res.status(201).json({ replacements });
});

// Bouton « Valider » : { status: "Validé" }. Aussi « Refusé » et « Terminé ».
router.patch('/:id', async (req, res) => {
    const status = choice(req.body.status, 'Statut', STATUSES);
    res.json(await withTimetableLock((client) => changeStatus(client, req.params.id, status)));
});

router.delete('/:id', async (req, res) => {
    const { rowCount } = await pool.query(
        'DELETE FROM remplacement WHERE id = $1',
        [parseId(req.params.id)]
    );
    if (rowCount === 0) throw new HttpError(404, 'Remplacement introuvable');
    res.json({ message: 'Remplacement supprimé' });
});

module.exports = router;
