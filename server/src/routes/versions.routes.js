const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, oneOf } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { managers } = require('../middleware/auth');
const { loadReferentiel } = require('../services/referentiel');
const { computeScore, countWarnings, missingVolumes } = require('../services/regles');
const { generate } = require('../services/generateur');
const { findSlowdowns } = require('../services/performance');
const { log, notifyRoles } = require('../services/journal');
const { createSeance } = require('../services/seances');
const {
    SEANCE, withTimetableLock, versionToApi, findVersion, findDraft, listSeances, createVersion, insertSeances
} = require('../services/versions');

const router = express.Router();
router.use(managers);

async function listVersions(db) {
    const { rows: versions } = await db.query(
        'SELECT * FROM version_emploi WHERE annee_scolaire = $1 ORDER BY numero_version',
        [currentSchoolYear()]
    );
    const { rows: seances } = await db.query(
        `SELECT ${SEANCE} FROM seance WHERE version_id = ANY($1)`,
        [versions.map((version) => version.id)]
    );
    const byVersion = Map.groupBy(seances, (seance) => seance.version_id);
    const ref = await loadReferentiel(db);
    const slowdowns = findSlowdowns(versions.map((version) => ({
        id: version.id,
        numero: version.numero_version,
        duree_generation_ms: version.duree_generation_ms,
        nb_seances: byVersion.get(version.id)?.length ?? 0
    })));

    return versions.map((version) => {
        const placed = byVersion.get(version.id) ?? [];
        return versionToApi(version, computeScore(placed, ref), {
            seanceCount: placed.length, slowdown: slowdowns.get(version.id) ?? null
        });
    });
}

router.get('/', async (req, res) => {
    res.json(await listVersions(pool));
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

        const result = (await listVersions(client)).find((item) => item.id === created.id);
        if (result.ralentissement) {
            console.warn(`Génération lente : version ${result.numero}, ${duration} ms, ${result.ralentissement} fois le temps habituel`);
            await log(client, req.user, 'Génération ralentie',
                `Version ${result.numero} : ${duration} ms, ${result.ralentissement} fois le temps habituel`);
        }
        return result;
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
        const { DISPONIBILITE: unavailable } = countWarnings(seances, ref);

        if (seances.length === 0) throw new HttpError(409, 'Publication refusée : cette version est vide');
        if (missing > 0 || unavailable > 0) {
            throw new HttpError(409,
                `Publication refusée : ${missing} h non placée(s), ${unavailable} indisponibilité(s) non respectée(s)`);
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
        await notifyRoles(client, ['eleve', 'parent', 'enseignant'], `Nouvel emploi du temps publié (v${version.numero_version})`);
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
