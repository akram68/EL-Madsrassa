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

// Les formulaires HTML envoient les nombres sous forme de texte
function number(value, label, { required = false, min = 0, max = MAX_INTEGER, integer = true } = {}) {
    if (isEmpty(value)) {
        if (required) throw new HttpError(400, `${label} : champ obligatoire`);
        return null;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || (integer && !Number.isInteger(parsed))) {
        throw new HttpError(400, `${label} : nombre ${integer ? 'entier ' : ''}attendu`);
    }
    if (parsed < min || parsed > max) {
        throw new HttpError(400, max === MAX_INTEGER
            ? `${label} : minimum ${min}`
            : `${label} : valeur attendue entre ${min} et ${max}`);
    }
    return parsed;
}

function boolean(value, label) {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    throw new HttpError(400, `${label} : true ou false attendu`);
}

function email(value) {
    const clean = text(value, 'Email', { max: 150 });
    if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        throw new HttpError(400, 'Email : adresse invalide');
    }
    return clean;
}

// Traduit un libellé du formulaire en valeur SQL. La valeur SQL est aussi acceptée.
function choice(value, label, labels) {
    const clean = text(value, label, { required: true });
    const match = Object.entries(labels)
        .find(([key, display]) => key === clean || display.toLowerCase() === clean.toLowerCase());

    if (!match) {
        throw new HttpError(400, `${label} : valeurs possibles : ${Object.values(labels).join(', ')}`);
    }
    return match[0];
}

function id(value, label = 'Identifiant') {
    return number(value, label, { required: true, min: 1 });
}

module.exports = { isEmpty, text, number, boolean, email, choice, id };
