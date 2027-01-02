const express = require('express');
const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { boolean, oneOf, newPassword, id: parseId } = require('../utils/validate');
const { withTransaction } = require('../utils/transaction');
const { allow, MANAGERS } = require('../middleware/auth');
const { hashPassword, temporaryPassword } = require('../services/auth');
const {
    findAccount, readIdentity, createAccount, updateIdentity, setActive, setChildren
} = require('../services/comptes');
const { log } = require('../services/journal');

const router = express.Router();
router.use(allow('administrateur', ...MANAGERS));

// L'administrateur gère l'administration et la direction, qui gèrent les autres comptes
const managedRoles = (user) => (
    user.role === 'administrateur' ? MANAGERS : ['enseignant', 'eleve', 'parent']
);

function readChildren(value) {
    if (!Array.isArray(value) || value.length === 0) {
        throw new HttpError(400, 'Enfants : choisissez au moins un élève');
    }
    return value.map((item) => parseId(item, 'Élève'));
}

async function findManaged(db, req) {
    const account = await findAccount(db, parseId(req.params.id));
    if (!account) throw new HttpError(404, 'Compte introuvable');
    if (!managedRoles(req.user).includes(account.role)) {
        throw new HttpError(403, 'Ce compte ne relève pas de votre rôle');
    }
    return account;
}

router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        `SELECT id, email, nom, prenom, role, actif, date_creation AS created_at,
                ARRAY(SELECT eleve_id FROM parent_eleve WHERE parent_id = utilisateur.id) AS eleve_ids
         FROM utilisateur WHERE role = ANY($1) ORDER BY nom, prenom`,
        [managedRoles(req.user)]
    );
    res.json(rows);
});

router.post('/', async (req, res) => {
    const role = oneOf(req.body.role, 'Rôle', managedRoles(req.user));
    const identity = readIdentity(req.body);
    const classeId = role === 'eleve' ? parseId(req.body.classe_id, 'Classe') : null;
    const eleveIds = role === 'parent' ? readChildren(req.body.eleve_ids) : null;
    const passwordHash = await hashPassword(newPassword(req.body.mot_de_passe));

    const account = await withTransaction(async (client) => {
        const created = await createAccount(client, {
            ...identity, role, passwordHash, classeId, eleveIds
        });
        await log(client, req.user, 'Création du compte', created.email);
        return created;
    });
    res.status(201).json(account);
});

router.put('/:id', async (req, res) => {
    const identity = readIdentity(req.body);
    res.json(await withTransaction(async (client) => {
        const account = await findManaged(client, req);
        const updated = await updateIdentity(client, account.id, identity);
        if (account.role === 'parent' && req.body.eleve_ids !== undefined) {
            await setChildren(client, account.id, readChildren(req.body.eleve_ids));
        }
        await log(client, req.user, 'Modification du compte', updated.email);
        return updated;
    }));
});

router.patch('/:id/actif', async (req, res) => {
    const active = boolean(req.body.actif, 'Actif');
    await withTransaction(async (client) => {
        const account = await findManaged(client, req);
        await setActive(client, account.id, active);
        await log(client, req.user, active ? 'Activation' : 'Désactivation', account.email);
    });
    res.json({ ok: true });
});

// Le mot de passe temporaire n'est renvoyé qu'une fois et n'est jamais stocké en clair
router.post('/:id/reset-password', async (req, res) => {
    const password = temporaryPassword();
    const hash = await hashPassword(password);
    await withTransaction(async (client) => {
        const account = await findManaged(client, req);
        await client.query('UPDATE utilisateur SET mot_de_passe_hash = $1 WHERE id = $2', [hash, account.id]);
        await log(client, req.user, 'Réinitialisation du mot de passe', account.email);
    });
    res.json({ mot_de_passe: password });
});

module.exports = router;
