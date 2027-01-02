const { currentSchoolYear } = require('../utils/calendar');

// Les noms renvoyés sont ceux de smarttimetable-frontend/src/types/index.ts
const SLOT = `id, jour_semaine AS jour, to_char(heure_debut, 'HH24:MI') AS heure_debut,
    to_char(heure_fin, 'HH24:MI') AS heure_fin, ordre, type_creneau = 'pause' AS est_pause,
    periode AS demi_journee`;
const CONTRAINTE = 'id, code, nom, description, type_contrainte AS type, poids, active';

// Tout ce qu'il faut pour afficher et contrôler un emploi du temps de l'année en cours
async function loadReferentiel(db) {
    const rows = async (sql, params) => (await db.query(sql, params)).rows;
    const year = currentSchoolYear();

    return {
        niveaux: await rows('SELECT id, nom, ordre FROM niveau ORDER BY ordre, nom'),
        classes: await rows(
            'SELECT id, niveau_id, nom, effectif FROM classe WHERE annee_scolaire = $1 ORDER BY nom', [year]
        ),
        matieres: await rows(
            `SELECT id, code, nom, exigeante, type_salle_requise AS type_salle_requis
             FROM matiere ORDER BY nom`
        ),
        programmes: await rows('SELECT niveau_id, matiere_id, volume_horaire FROM programme'),
        enseignants: await rows(
            `SELECT e.id, e.utilisateur_id, e.nom, e.prenom, e.email, e.actif,
                    e.volume_service_max AS volume_service_hebdo,
                    ARRAY(SELECT matiere_id FROM enseignant_matiere
                          WHERE enseignant_id = e.id ORDER BY matiere_id) AS matiere_ids
             FROM enseignant e ORDER BY e.nom, e.prenom`
        ),
        salles: await rows(
            'SELECT id, nom, type_salle AS type, capacite, disponible FROM salle ORDER BY nom'
        ),
        creneaux: await rows(`SELECT ${SLOT} FROM creneau ORDER BY jour_semaine, ordre`),
        // Une absence datée relève d'un remplacement, pas de la planification hebdomadaire
        indisponibilites: await rows(
            `SELECT id, enseignant_id, creneau_id, motif FROM indisponibilite
             WHERE date_absence IS NULL ORDER BY id`
        ),
        contraintes: await rows(
            `SELECT ${CONTRAINTE} FROM contrainte WHERE code IS NOT NULL ORDER BY type_contrainte, id`
        )
    };
}

module.exports = { SLOT, CONTRAINTE, loadReferentiel };
