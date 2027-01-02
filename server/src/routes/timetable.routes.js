const express = require('express');
const pool = require('../config/db');
const { listSessions, createSession, updateSession, deleteSession } = require('../services/sessions');
const { generateTimetable } = require('../services/generator');
const { getScore } = require('../services/metrics');
const { withTimetableLock, resolveVersion, getOrCreateDraft, versionToApi } = require('../services/versions');

const router = express.Router();

// Filtres : ?version=draft|published|<id>&classId=&teacherId=&roomId=
router.get('/', async (req, res) => {
    const version = await resolveVersion(pool, req.query.version);
    res.json({
        version: versionToApi(version),
        sessions: version ? await listSessions(pool, version.id, req.query) : []
    });
});

// Formulaire « Ajouter un cours »
router.post('/', async (req, res) => {
    res.status(201).json(await withTimetableLock((client) => createSession(client, req.body)));
});

// Bouton « Générer ». { reset: true } vide le brouillon avant de le recalculer.
router.post('/generate', async (req, res) => {
    const result = await withTimetableLock(async (client) => {
        const version = await getOrCreateDraft(client);
        if (req.body.reset === true) {
            await client.query('DELETE FROM seance WHERE version_id = $1', [version.id]);
        }
        const generated = await generateTimetable(client, version);
        return {
            ...generated,
            version: versionToApi(version),
            score: await getScore(client, version.id)
        };
    });

    res.json({
        ...result,
        message: result.unplaced.length === 0
            ? `Emploi du temps généré : ${result.added} cours ajoutés`
            : `${result.added} cours ajoutés, ${result.unplaced.length} matière(s) incomplète(s)`
    });
});

// Glisser-déposer : { day, time } suffit, les autres champs gardent leur valeur
router.put('/:id', async (req, res) => {
    res.json(await withTimetableLock((client) => updateSession(client, req.params.id, req.body)));
});

router.delete('/:id', async (req, res) => {
    await withTimetableLock((client) => deleteSession(client, req.params.id));
    res.json({ message: 'Cours supprimé' });
});

module.exports = router;
