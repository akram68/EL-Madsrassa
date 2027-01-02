const pool = require('../config/db');
const { HttpError } = require('../utils/http-error');
const { readToken } = require('../services/auth');
const { findAccount } = require('../services/comptes');

// Le compte est relu à chaque requête : une désactivation s'applique immédiatement
async function authenticate(req, res, next) {
    const token = req.get('Authorization')?.replace(/^Bearer /, '');
    const id = token ? readToken(token) : null;
    const user = id ? await findAccount(pool, id) : null;

    if (!user?.actif) throw new HttpError(401, 'Session expirée, reconnectez-vous');
    req.user = user;
    next();
}

const allow = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) throw new HttpError(403, 'Accès interdit');
    next();
};

// La direction a les mêmes droits que l'administration
const MANAGERS = ['administration', 'direction'];
const managers = allow(...MANAGERS);

module.exports = { authenticate, allow, MANAGERS, managers };
