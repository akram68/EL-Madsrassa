const crypto = require('node:crypto');
const { promisify } = require('node:util');
const jwt = require('jsonwebtoken');

const scrypt = promisify(crypto.scrypt);

const SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SESSION_DURATION = '8h';

// Aucun mot de passe ne correspond à cette valeur : le compte attend une réinitialisation
const NO_PASSWORD = '!';

if (!process.env.JWT_SECRET) {
    console.warn('JWT_SECRET n’est pas défini : les sessions seront perdues à chaque redémarrage.');
}
const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = await scrypt(password, salt, 32, SCRYPT);
    return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
    const [algorithm, salt, hash] = String(stored).split('$');
    if (algorithm !== 'scrypt' || !salt || !hash) return false;

    const expected = Buffer.from(hash, 'base64');
    const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, SCRYPT);
    return crypto.timingSafeEqual(actual, expected);
}

const temporaryPassword = () => `Tmp-${crypto.randomBytes(8).toString('base64url')}`;

const createToken = (userId) => jwt.sign({}, SECRET, {
    subject: String(userId), algorithm: 'HS256', expiresIn: SESSION_DURATION
});

// Identifiant du compte, ou null si le jeton est absent, falsifié ou expiré
function readToken(token) {
    try {
        return Number(jwt.verify(token, SECRET, { algorithms: ['HS256'] }).sub);
    } catch {
        return null;
    }
}

module.exports = { NO_PASSWORD, hashPassword, verifyPassword, temporaryPassword, createToken, readToken };
