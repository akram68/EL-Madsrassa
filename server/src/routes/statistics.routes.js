const express = require('express');
const pool = require('../config/db');
const { getScore, getMissingHours, getConflicts } = require('../services/metrics');
const { resolveVersion, versionToApi } = require('../services/versions');

const router = express.Router();

const percent = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

// ?version=draft|published|<id>, par défaut la version de travail
router.get('/', async (req, res) => {
    const version = await resolveVersion(pool, req.query.version);
    const versionId = version?.id ?? null;

    const { rows: teachers } = await pool.query(
        `SELECT e.id, e.prenom || ' ' || e.nom AS name, e.volume_service_max AS "maxHours",
                COALESCE(SUM(s.duree_minutes), 0)::float / 60 AS load
         FROM enseignant e
         LEFT JOIN seance s ON s.enseignant_id = e.id AND s.version_id = $1
         WHERE e.actif
         GROUP BY e.id ORDER BY load DESC, name`,
        [versionId]
    );
    const { rows: rooms } = await pool.query(
        `SELECT sa.id, sa.nom AS name, COUNT(s.id)::int AS used
         FROM salle sa
         LEFT JOIN seance s ON s.salle_id = sa.id AND s.version_id = $1
         GROUP BY sa.id ORDER BY used DESC, name`,
        [versionId]
    );
    const { rows: [{ slots }] } = await pool.query(
        "SELECT COUNT(*)::int AS slots FROM creneau WHERE type_creneau = 'cours'"
    );

    const totalLoad = teachers.reduce((total, teacher) => total + teacher.load, 0);
    const usedSlots = rooms.reduce((total, room) => total + room.used, 0);

    res.json({
        version: versionToApi(version),
        averageLoad: teachers.length > 0 ? Math.round((totalLoad / teachers.length) * 10) / 10 : 0,
        roomOccupancy: percent(usedSlots, slots * rooms.length),
        missingHours: version ? await getMissingHours(pool, version) : 0,
        conflicts: version ? await getConflicts(pool, version.id) : [],
        score: version ? await getScore(pool, version.id) : null,
        teachers,
        rooms: rooms.map((room) => ({ id: room.id, name: room.name, occupancy: percent(room.used, slots) }))
    });
});

module.exports = router;
