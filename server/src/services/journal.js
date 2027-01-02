const log = (db, user, action, target) => db.query(
    'INSERT INTO journal_audit (utilisateur_id, utilisateur, action, cible) VALUES ($1, $2, $3, $4)',
    [user.id, `${user.prenom} ${user.nom}`, action, target]
);

const notifyUser = (db, userId, message, replacementId = null) => db.query(
    'INSERT INTO notification (utilisateur_id, message, remplacement_id) VALUES ($1, $2, $3)',
    [userId, message, replacementId]
);

const notifyRoles = (db, roles, message, replacementId = null) => db.query(
    `INSERT INTO notification (utilisateur_id, message, remplacement_id)
     SELECT id, $2, $3 FROM utilisateur WHERE role = ANY($1) AND actif`,
    [roles, message, replacementId]
);

const notifyClass = (db, classId, message, replacementId = null) => db.query(
    `INSERT INTO notification (utilisateur_id, message, remplacement_id)
     SELECT e.utilisateur_id, $2, $3 FROM eleve e
     JOIN utilisateur u ON u.id = e.utilisateur_id AND u.actif
     WHERE e.classe_id = $1`,
    [classId, message, replacementId]
);

module.exports = { log, notifyUser, notifyRoles, notifyClass };
