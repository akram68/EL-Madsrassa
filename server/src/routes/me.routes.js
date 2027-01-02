const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, newPassword, id: parseId } = require('../utils/validate');
const { withTransaction } = require('../utils/transaction');
const { allow } = require('../middleware/auth');
const { hashPassword, verifyPassword } = require('../services/auth');
const { readIdentity, updateIdentity, findTeacher, listChildren } = require('../services/comptes');
const { findPublished, listSeances, versionToApi } = require('../services/versions');

const router = express.Router();

// Un élève ne modifie que son email : son nom est géré par l'administration
router.put('/', async (req, res) => {
    const { nom, prenom, role } = req.user;
    const identity = readIdentity(role === 'eleve' ? { ...req.body, nom, prenom } : req.body);
    res.json(await withTransaction((client) => updateIdentity(client, req.user.id, identity)));
});

router.put('/password', async (req, res) => {
    const password = newPassword(req.body.nouveau, 'Nouveau mot de passe');
    const { rows } = await pool.query('SELECT mot_de_passe_hash FROM utilisateur WHERE id = $1', [req.user.id]);

    if (!await verifyPassword(String(req.body.ancien ?? '').slice(0, 200), rows[0].mot_de_passe_hash)) {
        throw new HttpError(400, 'Mot de passe actuel incorrect');
    }
    await pool.query(
        'UPDATE utilisateur SET mot_de_passe_hash = $1 WHERE id = $2',
        [await hashPassword(password), req.user.id]
    );
    res.json({ ok: true });
});

// Enfants suivis par un parent
router.get('/enfants', allow('parent'), async (req, res) => {
    res.json(await listChildren(pool, req.user.id));
});

// Classe consultée : celle de l'élève, ou celle de l'enfant choisi par le parent (?eleve_id=)
async function findViewedClass(user, eleveId) {
    if (user.role === 'eleve') {
        const { rows } = await pool.query('SELECT classe_id FROM eleve WHERE utilisateur_id = $1', [user.id]);
        return rows[0]?.classe_id;
    }

    const children = await listChildren(pool, user.id);
    if (eleveId === undefined) return children[0]?.classe_id;
    const child = children.find((item) => item.id === parseId(eleveId, 'Élève'));
    if (!child) throw new HttpError(403, 'Cet élève n’est pas rattaché à votre compte');
    return child.classe_id;
}

// Cours de la version publiée qui concernent l'enseignant, l'élève ou l'enfant du parent
router.get('/emploi-du-temps', allow('enseignant', 'eleve', 'parent'), async (req, res) => {
    const version = await findPublished(pool);
    if (!version) return res.json({ version: null, seances: [] });

    let concerns;
    if (req.user.role === 'enseignant') {
        const teacher = await findTeacher(pool, req.user.id);
        concerns = (seance) => seance.enseignant_id === teacher.id;
    } else {
        const classeId = await findViewedClass(req.user, req.query.eleve_id);
        concerns = (seance) => seance.classe_id === classeId;
    }

    const seances = await listSeances(pool, version.id);
    res.json({ version: versionToApi(version, null), seances: seances.filter(concerns) });
});

// Remplace toutes les indisponibilités hebdomadaires de l'enseignant
router.put('/indisponibilites', allow('enseignant'), async (req, res) => {
    const { items } = req.body;
    if (!Array.isArray(items)) throw new HttpError(400, 'items : liste attendue');
    const slots = items.map((item) => parseId(item?.creneau_id, 'Créneau'));
    const reasons = items.map((item) => text(item.motif, 'Motif', { max: 255 }));

    await withTransaction(async (client) => {
        const teacher = await findTeacher(client, req.user.id);
        await client.query(
            'DELETE FROM indisponibilite WHERE enseignant_id = $1 AND date_absence IS NULL',
            [teacher.id]
        );
        await client.query(
            `INSERT INTO indisponibilite (enseignant_id, creneau_id, motif)
             SELECT $1, * FROM unnest($2::int[], $3::text[])
             ON CONFLICT (enseignant_id, creneau_id, date_absence) DO NOTHING`,
            [teacher.id, slots, reasons]
        );
    });
    res.json({ ok: true });
});

module.exports = router;
