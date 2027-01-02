const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { newPassword, id: parseId } = require('../utils/validate');
const { withTransaction } = require('../utils/transaction');
const { hashPassword, verifyPassword, createToken } = require('../services/auth');
const { findAccount, readIdentity, createAccount } = require('../services/comptes');
const { log } = require('../services/journal');

const router = express.Router();

// Comparé quand le compte n'existe pas, pour que la réponse prenne le même temps
const decoyHash = hashPassword('compte inexistant');

router.post('/login', async (req, res) => {
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.mot_de_passe ?? '').slice(0, 200);

    const { rows } = await pool.query(
        'SELECT id, actif, mot_de_passe_hash FROM utilisateur WHERE email = $1',
        [email]
    );
    const valid = await verifyPassword(password, rows[0]?.mot_de_passe_hash ?? await decoyHash);
    if (!valid || !rows[0]?.actif) throw new HttpError(401, 'Email ou mot de passe incorrect');

    const user = await findAccount(pool, rows[0].id);
    await log(pool, user, 'Connexion', user.email);
    res.json({ token: createToken(user.id), user });
});

// Inscription libre : toujours un élève, quel que soit le rôle envoyé
router.post('/register', async (req, res) => {
    const identity = readIdentity(req.body);
    const classeId = parseId(req.body.classe_id, 'Classe');
    const passwordHash = await hashPassword(newPassword(req.body.mot_de_passe));

    await withTransaction((client) => createAccount(client, {
        ...identity, role: 'eleve', passwordHash, classeId
    }));
    res.status(201).json({ ok: true });
});

// Aucun service d'envoi d'email n'est configuré : on l'indique au lieu de promettre un message
router.post('/forgot-password', () => {
    throw new HttpError(501, 'L’envoi d’email n’est pas disponible. Demandez un mot de passe temporaire à l’administration.');
});

module.exports = router;
