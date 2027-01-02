const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { getScores, getScore, getConflicts } = require('../services/metrics');
const { withTimetableLock, getDraft, versionToApi } = require('../services/versions');

const router = express.Router();

// Historique des versions, la plus récente en premier
router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        'SELECT * FROM version_emploi ORDER BY annee_scolaire DESC, numero_version DESC'
    );
    const scores = await getScores(pool, rows.map((version) => version.id));

    res.json(rows.map((version) => ({
        ...versionToApi(version),
        score: scores.get(version.id) ?? null
    })));
});

// Bouton « Publier la version actuelle » : publie le brouillon et archive la version précédente
router.post('/', async (req, res) => {
    const published = await withTimetableLock(async (client) => {
        const draft = await getDraft(client);
        if (!draft) throw new HttpError(409, 'Aucune modification à publier');

        const { rows: [{ total }] } = await client.query(
            'SELECT COUNT(*)::int AS total FROM seance WHERE version_id = $1',
            [draft.id]
        );
        if (total === 0) throw new HttpError(409, 'Le brouillon ne contient aucun cours');

        const conflicts = await getConflicts(client, draft.id);
        if (conflicts.length > 0) {
            throw new HttpError(409, `${conflicts.length} conflit(s) à résoudre avant la publication`, { conflicts });
        }

        await client.query(
            `UPDATE version_emploi SET statut = 'archive'
             WHERE annee_scolaire = $1 AND statut = 'publie'`,
            [draft.annee_scolaire]
        );
        const { rows } = await client.query(
            `UPDATE version_emploi SET statut = 'publie', date_publication = CURRENT_TIMESTAMP
             WHERE id = $1 RETURNING *`,
            [draft.id]
        );
        return { ...versionToApi(rows[0]), score: await getScore(client, draft.id) };
    });

    res.status(201).json(published);
});

module.exports = router;
