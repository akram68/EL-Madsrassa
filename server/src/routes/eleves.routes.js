const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { text, isEmail, id: parseId } = require('../utils/validate');
const { currentSchoolYear } = require('../utils/calendar');
const { withTransaction } = require('../utils/transaction');
const { allow } = require('../middleware/auth');
const { NO_PASSWORD } = require('../services/auth');
const { createAccount } = require('../services/comptes');
const { log } = require('../services/journal');

const router = express.Router();
router.use(allow('administration'));

router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        `SELECT e.id, e.utilisateur_id, e.classe_id, u.nom, u.prenom, u.email
         FROM eleve e JOIN utilisateur u ON u.id = e.utilisateur_id
         ORDER BY u.nom, u.prenom`
    );
    res.json(rows);
});

router.patch('/:id', async (req, res) => {
    const { rowCount } = await pool.query(
        'UPDATE eleve SET classe_id = $1 WHERE id = $2',
        [parseId(req.body.classe_id, 'Classe'), parseId(req.params.id)]
    );
    if (rowCount === 0) throw new HttpError(404, 'Élève introuvable');
    res.json({ ok: true });
});

// Import CSV : { lignes: [{ nom, prenom, email, classe }] }. Les lignes valides sont créées,
// les autres sont signalées. Les comptes attendent un mot de passe temporaire.
router.post('/import', async (req, res) => {
    const { lignes } = req.body;
    if (!Array.isArray(lignes)) throw new HttpError(400, 'lignes : liste attendue');

    const result = await withTransaction(async (client) => {
        const { rows: classes } = await client.query(
            'SELECT id, lower(nom) AS nom FROM classe WHERE annee_scolaire = $1',
            [currentSchoolYear()]
        );
        const { rows: accounts } = await client.query('SELECT email FROM utilisateur');
        const classIds = new Map(classes.map((row) => [row.nom, row.id]));
        const emails = new Set(accounts.map((row) => row.email.toLowerCase()));
        const erreurs = [];
        let crees = 0;

        for (const [index, ligne] of lignes.entries()) {
            const number = index + 2; // la ligne 1 du fichier est l'en-tête
            const email = String(ligne?.email ?? '').trim().toLowerCase();
            const classeId = classIds.get(String(ligne?.classe ?? '').trim().toLowerCase());
            const nom = text(ligne?.nom, 'Nom');
            const prenom = text(ligne?.prenom, 'Prénom');

            if (!nom || !prenom || nom.length > 100 || prenom.length > 100
                || !isEmail(email) || email.length > 150 || !classeId) {
                erreurs.push(`Ligne ${number} : données invalides ou classe inconnue`);
            } else if (emails.has(email)) {
                erreurs.push(`Ligne ${number} : email déjà utilisé`);
            } else {
                await createAccount(client, { nom, prenom, email, role: 'eleve', passwordHash: NO_PASSWORD, classeId });
                emails.add(email);
                crees += 1;
            }
        }
        await log(client, req.user, 'Import CSV', `${crees} élève(s)`);
        return { crees, erreurs };
    });

    res.status(201).json(result);
});

module.exports = router;
