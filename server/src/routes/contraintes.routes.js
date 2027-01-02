const express = require('express');
const { HttpError } = require('../utils/http-error');
const { integer, boolean, id: parseId } = require('../utils/validate');
const { withTransaction } = require('../utils/transaction');
const { managers } = require('../middleware/auth');
const { log } = require('../services/journal');
const { CONTRAINTE } = require('../services/referentiel');

const router = express.Router();

// Règle le poids et l'activation d'une préférence. La liste est dans GET /referentiel.
router.put('/:id', managers, async (req, res) => {
    const weight = integer(req.body.poids, 'Poids', { required: true, min: 1, max: 10 });
    const active = boolean(req.body.active, 'Active');

    res.json(await withTransaction(async (client) => {
        const { rows: [rule] } = await client.query(
            'SELECT nom, type_contrainte FROM contrainte WHERE id = $1 AND code IS NOT NULL',
            [parseId(req.params.id)]
        );
        if (!rule) throw new HttpError(404, 'Contrainte introuvable');
        if (rule.type_contrainte === 'obligatoire') {
            throw new HttpError(409, 'Une contrainte obligatoire est toujours active');
        }

        const { rows } = await client.query(
            `UPDATE contrainte SET poids = $1, active = $2 WHERE id = $3 RETURNING ${CONTRAINTE}`,
            [weight, active, req.params.id]
        );
        await log(client, req.user, 'Réglage d’une contrainte',
            `${rule.nom} : ${active ? `poids ${weight}` : 'désactivée'}`);
        return rows[0];
    }));
});

module.exports = router;
