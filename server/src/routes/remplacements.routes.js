const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, id: parseId } = require('../utils/validate');
const { slotLabel, readDate, frenchDate } = require('../utils/calendar');
const { allow } = require('../middleware/auth');
const { findTeacher } = require('../services/comptes');
const { notifyUser, notifyRoles, notifyClass } = require('../services/journal');
const { SLOT } = require('../services/referentiel');
const { findSeance } = require('../services/seances');
const { withTimetableLock, findPublished } = require('../services/versions');

const router = express.Router();
const managers = allow('administration');
router.use(allow('administration', 'enseignant'));

// « termine » vient de l'ancienne API : pour le frontend, c'est un remplacement accepté
const SELECT_REPLACEMENTS = `
    SELECT r.id, r.seance_id, r.date_remplacement AS date_absence, r.enseignant_absent_id,
           r.enseignant_remplacant_id, r.motif, r.date_creation AS created_at,
           CASE r.statut WHEN 'termine' THEN 'accepte' ELSE r.statut END AS statut,
           json_build_object('id', s.id, 'version_id', s.version_id, 'classe_id', s.classe_id,
               'matiere_id', s.matiere_id, 'enseignant_id', s.enseignant_id,
               'salle_id', s.salle_id, 'creneau_id', s.creneau_id) AS seance
    FROM remplacement r JOIN seance s ON s.id = r.seance_id`;

async function findReplacement(db, id) {
    const { rows } = await db.query(`${SELECT_REPLACEMENTS} WHERE r.id = $1`, [parseId(id)]);
    if (rows.length === 0) throw new HttpError(404, 'Remplacement introuvable');
    return rows[0];
}

// Enseignants habilités, disponibles et libres sur le créneau ce jour-là, avec leur charge.
// Il leur faut un compte actif pour pouvoir répondre à la proposition.
async function listCandidates(db, { id, date_absence: date, enseignant_absent_id: absentId, seance }) {
    const { rows } = await db.query(
        `SELECT e.id, e.utilisateur_id, e.nom, e.prenom, e.volume_service_max AS volume_service_hebdo,
                ARRAY(SELECT matiere_id FROM enseignant_matiere WHERE enseignant_id = e.id) AS matiere_ids,
                (SELECT COUNT(*)::int FROM seance WHERE version_id = $1 AND enseignant_id = e.id) AS charge
         FROM enseignant e
         JOIN utilisateur u ON u.id = e.utilisateur_id AND u.actif
         WHERE e.actif AND e.id <> $2
           AND EXISTS (SELECT 1 FROM enseignant_matiere WHERE enseignant_id = e.id AND matiere_id = $3)
           AND NOT EXISTS (SELECT 1 FROM indisponibilite
                           WHERE enseignant_id = e.id AND creneau_id = $4
                             AND (date_absence IS NULL OR date_absence = $5))
           AND NOT EXISTS (SELECT 1 FROM seance
                           WHERE version_id = $1 AND enseignant_id = e.id AND creneau_id = $4)
           AND NOT EXISTS (SELECT 1 FROM remplacement r JOIN seance s ON s.id = r.seance_id
                           WHERE r.enseignant_remplacant_id = e.id AND r.date_remplacement = $5
                             AND s.creneau_id = $4 AND r.id <> $6 AND r.statut IN ('propose', 'accepte'))
           AND NOT EXISTS (SELECT 1 FROM remplacement
                           WHERE enseignant_absent_id = e.id AND date_remplacement = $5 AND statut <> 'annule')
         ORDER BY charge, e.nom, e.prenom`,
        [seance.version_id, absentId, seance.matiere_id, seance.creneau_id, date, id]
    );
    return rows;
}

router.get('/', async (req, res) => {
    if (req.user.role === 'administration') {
        const { rows } = await pool.query(`${SELECT_REPLACEMENTS} ORDER BY r.date_remplacement DESC, r.id DESC`);
        return res.json(rows);
    }

    const teacher = await findTeacher(pool, req.user.id);
    const { rows } = await pool.query(
        `${SELECT_REPLACEMENTS} WHERE $1 IN (r.enseignant_absent_id, r.enseignant_remplacant_id)
         ORDER BY r.date_remplacement DESC, r.id DESC`,
        [teacher.id]
    );
    res.json(rows);
});

// Déclaration d'une absence, pour une séance de la version publiée et une date précise
router.post('/', async (req, res) => {
    const { date, weekday } = readDate(req.body.date_absence);
    const reason = text(req.body.motif, 'Motif', { max: 255 });

    const replacement = await withTimetableLock(async (client) => {
        const seance = await findSeance(client, req.body.seance_id);
        const published = await findPublished(client);
        if (seance.version_id !== published?.id) {
            throw new HttpError(409, 'La séance doit appartenir à la version publiée');
        }
        if (req.user.role === 'enseignant'
            && seance.enseignant_id !== (await findTeacher(client, req.user.id)).id) {
            throw new HttpError(403, 'Cette séance n’est pas la vôtre');
        }

        const { rows: [slot] } = await client.query(`SELECT ${SLOT} FROM creneau WHERE id = $1`, [seance.creneau_id]);
        if (slot.jour !== weekday) {
            throw new HttpError(400, `La date ne correspond pas au jour du cours (${slotLabel(slot)})`);
        }

        const { rows: existing } = await client.query(
            "SELECT 1 FROM remplacement WHERE seance_id = $1 AND date_remplacement = $2 AND statut <> 'annule'",
            [seance.id, date]
        );
        if (existing.length > 0) throw new HttpError(409, 'Absence déjà déclarée pour cette séance');

        const { rows } = await client.query(
            `INSERT INTO remplacement (seance_id, date_remplacement, enseignant_absent_id, motif, statut)
             VALUES ($1, $2, $3, $4, 'en_attente') RETURNING id`,
            [seance.id, date, seance.enseignant_id, reason]
        );
        await notifyRoles(client, ['administration'], `Absence déclarée le ${frenchDate(date)}`, rows[0].id);
        return findReplacement(client, rows[0].id);
    });
    res.status(201).json(replacement);
});

router.get('/:id/candidats', managers, async (req, res) => {
    res.json(await listCandidates(pool, await findReplacement(pool, req.params.id)));
});

router.get('/:id/notifications', managers, async (req, res) => {
    const { rows } = await pool.query(
        `SELECT n.id, n.utilisateur_id, n.message, n.lu, n.remplacement_id, n.date_creation AS created_at,
                u.prenom || ' ' || u.nom AS destinataire
         FROM notification n JOIN utilisateur u ON u.id = n.utilisateur_id
         WHERE n.remplacement_id = $1 ORDER BY n.id DESC`,
        [parseId(req.params.id)]
    );
    res.json(rows);
});

// Chaque action appartient à un rôle et n'est possible que depuis certains statuts
const ACTIONS = {
    proposer: { role: 'administration', from: ['en_attente', 'refuse', 'propose'] },
    annuler: { role: 'administration', from: ['en_attente', 'propose', 'accepte', 'refuse'] },
    accepter: { role: 'enseignant', from: ['propose'] },
    refuser: { role: 'enseignant', from: ['propose'] }
};

async function applyAction(client, user, replacement, action, body) {
    const { id, seance } = replacement;
    const date = frenchDate(replacement.date_absence);
    const update = (statut, substituteId = replacement.enseignant_remplacant_id) => client.query(
        'UPDATE remplacement SET statut = $1, enseignant_remplacant_id = $2 WHERE id = $3',
        [statut, substituteId, id]
    );

    if (action === 'proposer') {
        const candidates = await listCandidates(client, replacement);
        const chosen = candidates.find((item) => item.id === Number(body.enseignant_id));
        if (!chosen) throw new HttpError(409, 'Ce remplaçant n’est pas disponible');
        await update('propose', chosen.id);
        await notifyUser(client, chosen.utilisateur_id, `Remplacement proposé le ${date}`, id);
        return;
    }

    if (action === 'annuler') {
        await update('annule');
        const { rows } = await client.query(
            'SELECT utilisateur_id FROM enseignant WHERE id = $1 AND utilisateur_id IS NOT NULL',
            [replacement.enseignant_remplacant_id]
        );
        if (rows.length > 0) await notifyUser(client, rows[0].utilisateur_id, `Remplacement du ${date} annulé`, id);
        return;
    }

    const teacher = await findTeacher(client, user.id);
    if (replacement.enseignant_remplacant_id !== teacher.id) {
        throw new HttpError(403, 'Cette proposition ne vous est pas adressée');
    }
    const accepted = action === 'accepter';
    const name = `${user.prenom} ${user.nom}`;
    await update(accepted ? 'accepte' : 'refuse');
    await notifyRoles(client, ['administration'],
        `${name} a ${accepted ? 'accepté' : 'refusé'} le remplacement du ${date}`, id);
    if (accepted) await notifyClass(client, seance.classe_id, `Cours du ${date} assuré par ${name}`, id);
}

router.patch('/:id', async (req, res) => {
    const rule = Object.hasOwn(ACTIONS, req.body.action) ? ACTIONS[req.body.action] : null;
    if (!rule) throw new HttpError(400, 'Action inconnue');
    if (rule.role !== req.user.role) throw new HttpError(403, 'Action non autorisée');

    res.json(await withTimetableLock(async (client) => {
        const replacement = await findReplacement(client, req.params.id);
        if (!rule.from.includes(replacement.statut)) {
            throw new HttpError(409, 'Ce remplacement a changé de statut, actualisez la page');
        }
        await applyAction(client, req.user, replacement, req.body.action, req.body);
        return findReplacement(client, replacement.id);
    }));
});

module.exports = router;
