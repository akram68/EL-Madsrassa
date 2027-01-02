const { HttpError } = require('./http-error');

const MAX_INTEGER = 2147483647;

const isEmpty = (value) => value === undefined || value === null || String(value).trim() === '';

function text(value, label, { required = false, max = 1000 } = {}) {
    if (isEmpty(value)) {
        if (required) throw new HttpError(400, `${label} : champ obligatoire`);
        return null;
    }

    const clean = String(value).trim();
    if (clean.length > max) throw new HttpError(400, `${label} : ${max} caractères maximum`);
    return clean;
}

// Les formulaires HTML peuvent envoyer les nombres sous forme de texte
function integer(value, label, { required = false, min = 0, max = MAX_INTEGER } = {}) {
    if (isEmpty(value)) {
        if (required) throw new HttpError(400, `${label} : champ obligatoire`);
        return null;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed)) throw new HttpError(400, `${label} : nombre entier attendu`);
    if (parsed < min || parsed > max) {
        throw new HttpError(400, max === MAX_INTEGER
            ? `${label} : minimum ${min}`
            : `${label} : valeur attendue entre ${min} et ${max}`);
    }
    return parsed;
}

function boolean(value, label) {
    if (typeof value !== 'boolean') throw new HttpError(400, `${label} : true ou false attendu`);
    return value;
}

function oneOf(value, label, choices) {
    if (!choices.includes(value)) {
        throw new HttpError(400, `${label} : valeurs possibles : ${choices.join(', ')}`);
    }
    return value;
}

function time(value, label) {
    const clean = text(value, label, { required: true }).slice(0, 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clean)) throw new HttpError(400, `${label} : format HH:MM attendu`);
    return clean;
}

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Enregistré en minuscules, pour que la connexion ne dépende pas de la casse
function email(value) {
    const clean = text(value, 'Email', { required: true, max: 150 }).toLowerCase();
    if (!isEmail(clean)) throw new HttpError(400, 'Email : adresse invalide');
    return clean;
}

// Jamais nettoyé : un espace peut faire partie du mot de passe
function newPassword(value, label = 'Mot de passe') {
    if (typeof value !== 'string' || value.length < 8) {
        throw new HttpError(400, `${label} : au moins 8 caractères`);
    }
    if (value.length > 200) throw new HttpError(400, `${label} : 200 caractères maximum`);
    return value;
}

const id = (value, label = 'Identifiant') => integer(value, label, { required: true, min: 1 });

module.exports = { isEmpty, text, integer, boolean, oneOf, time, isEmail, email, newPassword, id };
