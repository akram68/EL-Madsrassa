const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, oneOf } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { allow } = require('../middleware/auth');
const { loadReferentiel } = require('../services/referentiel');
const { computeScore, countWarnings, missingVolumes } = require('../services/regles');
const { generate } = require('../services/generateur');
const { log, notifyRoles } = require('../services/journal');
const { createSeance } = require('../services/seances');
const {
    SEANCE, withTimetableLock, versionToApi, findVersion, findDraft, listSeances, createVersion, insertSeances
} = require('../services/versions');

const router = express.Router();
router.use(allow('administration'));

router.get('/', async (req, res) => {
    const { rows: versions } = await pool.query(
        'SELECT * FROM version_emploi WHERE annee_scolaire = $1 ORDER BY numero_version',
        [currentSchoolYear()]
    );
    const { rows: seances } = await pool.query(
        `SELECT ${SEANCE} FROM seance WHERE version_id = ANY($1)`,
        [versions.map((version) => version.id)]
    );
    const byVersion = Map.groupBy(seances, (seance) => seance.version_id);
    const ref = await loadReferentiel(pool);

    res.json(versions.map((version) => versionToApi(
        version, computeScore(byVersion.get(version.id) ?? [], ref)
    )));
});

// Nouveau brouillon, vide ou généré
router.post('/', async (req, res) => {
    const mode = oneOf(req.body.mode_creation, 'Mode', ['manuel', 'automatique']);
    const libelle = text(req.body.libelle, 'Libellé', { max: 150 });

    const version = await withTimetableLock(async (client) => {
        const ref = await loadReferentiel(client);
        let seances = [];
        let duration = null;

        if (mode === 'automatique') {
            const start = performance.now();
            seances = generate(ref);
            duration = Math.round(performance.now() - start);
            if (seances.length === 0) {
                throw new HttpError(422, 'Aucun cours à placer : vérifiez les programmes, les enseignants, les salles et les créneaux');
            }
        }

        const created = await createVersion(client, { libelle, mode, duration, userId: req.user.id });
        await insertSeances(client, created.id, seances);
        await log(client, req.user, 'Création de version', `Version ${created.numero_version}`);
        return versionToApi(created, computeScore(seances, ref));
    });
    res.status(201).json(version);
});

router.post('/:id/dupliquer', async (req, res) => {
    const version = await withTimetableLock(async (client) => {
        const source = await findVersion(client, req.params.id);
        const created = await createVersion(client, {
            libelle: `Copie de v${source.numero_version}`, mode: 'manuel', userId: req.user.id
        });
        const seances = await insertSeances(client, created.id, await listSeances(client, source.id));
        return versionToApi(created, computeScore(seances, await loadReferentiel(client)));
    });
    res.status(201).json(version);
});

router.post('/:id/publier', async (req, res) => {
    await withTimetableLock(async (client) => {
        const version = await findDraft(client, req.params.id);
        const ref = await loadReferentiel(client);
        const seances = await listSeances(client, version.id);
        const missing = missingVolumes(seances, ref).reduce((total, item) => total + item.reste, 0);
        const { indisponibilite } = countWarnings(seances, ref);

        if (seances.length === 0) throw new HttpError(409, 'Publication refusée : cette version est vide');
        if (missing > 0 || indisponibilite > 0) {
            throw new HttpError(409,
                `Publication refusée : ${missing} h non placée(s), ${indisponibilite} indisponibilité(s) non respectée(s)`);
        }

        await client.query(
            "UPDATE version_emploi SET statut = 'archive' WHERE annee_scolaire = $1 AND statut = 'publie'",
            [version.annee_scolaire]
        );
        await client.query(
            "UPDATE version_emploi SET statut = 'publie', date_publication = CURRENT_TIMESTAMP WHERE id = $1",
            [version.id]
        );
        await log(client, req.user, 'Publication', `Version ${version.numero_version}`);
        await notifyRoles(client, ['eleve', 'enseignant'], `Nouvel emploi du temps publié (v${version.numero_version})`);
    });
    res.json({ ok: true });
});

router.post('/:id/archiver', async (req, res) => {
    await withTimetableLock(async (client) => {
        const version = await findVersion(client, req.params.id);
        await client.query("UPDATE version_emploi SET statut = 'archive' WHERE id = $1", [version.id]);
        await log(client, req.user, 'Archivage', `Version ${version.numero_version}`);
    });
    res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
    await withTimetableLock(async (client) => {
        const version = await findDraft(client, req.params.id);
        await client.query('DELETE FROM version_emploi WHERE id = $1', [version.id]);
        await log(client, req.user, 'Suppression de version', `Version ${version.numero_version}`);
    });
    res.json({ ok: true });
});

router.get('/:id/seances', async (req, res) => {
    const version = await findVersion(pool, req.params.id);
    res.json(await listSeances(pool, version.id));
});

router.post('/:id/seances', async (req, res) => {
    const seance = await withTimetableLock((client) => createSeance(client, req.params.id, req.body));
    res.status(201).json(seance);
});

module.exports = router;
