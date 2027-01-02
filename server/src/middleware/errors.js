const { HttpError } = require('../utils/http-error');

// Messages lisibles pour les contraintes UNIQUE de database/schema.sql
const UNIQUE_MESSAGES = {
    classe_nom_annee_scolaire_key: 'Cette classe existe déjà pour cette année scolaire',
    matiere_nom_key: 'Cette matière existe déjà',
    matiere_code_key: 'Ce code matière est déjà utilisé',
    enseignant_email_key: 'Cet email est déjà utilisé par un autre enseignant',
    salle_nom_key: 'Cette salle existe déjà',
    seance_version_id_classe_id_creneau_id_key: 'Cette classe a déjà un cours sur ce créneau',
    seance_version_id_enseignant_id_creneau_id_key: 'Cet enseignant a déjà un cours sur ce créneau',
    seance_version_id_salle_id_creneau_id_key: 'Cette salle est déjà occupée sur ce créneau'
};

const DATABASE_DOWN = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P03']);

function fromDatabaseError(error) {
    switch (error.code) {
        case '23505':
            return new HttpError(409, UNIQUE_MESSAGES[error.constraint] || 'Cet élément existe déjà');
        case '23503':
            return new HttpError(409, 'Cet élément est utilisé ailleurs (cours, classe…) et ne peut pas être supprimé');
        case '22001':
        case '22003':
        case '22P02':
        case '23502':
        case '23514':
            return new HttpError(400, 'Une des valeurs envoyées est invalide');
        case '42P01':
        case '42703':
            // Table ou colonne absente : les migrations n'ont pas été appliquées
            console.error('Schéma incomplet, lancez « npm run db:init » :', error.message);
            return new HttpError(503, 'La base de données doit être mise à jour');
        default:
            return DATABASE_DOWN.has(error.code)
                ? new HttpError(503, 'Base de données indisponible')
                : null;
    }
}

function notFound(req, res) {
    res.status(404).json({ message: 'Route introuvable' });
}

// Express reconnaît un gestionnaire d'erreurs à ses quatre paramètres
function errorHandler(error, req, res, next) {
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'JSON invalide' });
    }

    const known = error instanceof HttpError ? error : fromDatabaseError(error);

    if (known) {
        return res.status(known.status).json({ message: known.message, ...known.details });
    }

    if (error.status >= 400 && error.status < 500) {
        return res.status(error.status).json({ message: 'Requête invalide' });
    }

    console.error(`${req.method} ${req.originalUrl}:`, error);
    res.status(500).json({ message: 'Erreur serveur' });
}

module.exports = { notFound, errorHandler };
