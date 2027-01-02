// Score de qualité d'une version : part des heures prévues au programme des classes
// réellement planifiées, en pourcentage. null si aucun programme n'est défini.
async function getScores(db, versionIds) {
    const { rows } = await db.query(
        `SELECT v.id,
                SUM(LEAST(COALESCE(planned.hours, 0), cm.volume_horaire_hebdo))
                    / SUM(cm.volume_horaire_hebdo) * 100 AS score
         FROM version_emploi v
         JOIN classe c ON c.annee_scolaire = v.annee_scolaire
         JOIN classe_matiere cm ON cm.classe_id = c.id
         LEFT JOIN LATERAL (
             SELECT SUM(duree_minutes) / 60.0 AS hours FROM seance
             WHERE version_id = v.id AND classe_id = cm.classe_id AND matiere_id = cm.matiere_id
         ) planned ON TRUE
         WHERE v.id = ANY($1)
         GROUP BY v.id`,
        [versionIds]
    );
    return new Map(rows.map((row) => [row.id, Math.round(Number(row.score))]));
}

async function getScore(db, versionId) {
    return (await getScores(db, [versionId])).get(versionId) ?? null;
}

// Heures prévues au programme mais pas encore planifiées
async function getMissingHours(db, version) {
    const { rows } = await db.query(
        `SELECT COALESCE(SUM(GREATEST(cm.volume_horaire_hebdo - COALESCE(planned.hours, 0), 0)), 0)::float AS hours
         FROM classe_matiere cm
         JOIN classe c ON c.id = cm.classe_id AND c.annee_scolaire = $2
         LEFT JOIN LATERAL (
             SELECT SUM(duree_minutes) / 60.0 AS hours FROM seance
             WHERE version_id = $1 AND classe_id = cm.classe_id AND matiere_id = cm.matiere_id
         ) planned ON TRUE`,
        [version.id, version.annee_scolaire]
    );
    return rows[0].hours;
}

// Cours devenus impossibles chaque semaine après leur planification (indisponibilité
// hebdomadaire, salle fermée, effectif…). Une absence datée relève d'un remplacement.
async function getConflicts(db, versionId) {
    const { rows } = await db.query(
        `SELECT s.id AS "sessionId", c.nom AS "className", m.nom AS subject,
                e.prenom || ' ' || e.nom AS teacher, sa.nom AS room,
                CASE
                    WHEN NOT e.actif THEN 'Enseignant inactif'
                    WHEN i.id IS NOT NULL OR d.id IS NOT NULL THEN 'Enseignant indisponible'
                    WHEN NOT sa.disponible THEN 'Salle en maintenance'
                    ELSE 'Salle trop petite'
                END AS reason
         FROM seance s
         JOIN classe c ON c.id = s.classe_id
         JOIN matiere m ON m.id = s.matiere_id
         JOIN enseignant e ON e.id = s.enseignant_id
         JOIN salle sa ON sa.id = s.salle_id
         LEFT JOIN indisponibilite i
             ON i.enseignant_id = s.enseignant_id AND i.creneau_id = s.creneau_id
             AND i.date_absence IS NULL
         LEFT JOIN disponibilite d
             ON d.enseignant_id = s.enseignant_id AND d.creneau_id = s.creneau_id AND NOT d.disponible
         WHERE s.version_id = $1
           AND (NOT e.actif OR i.id IS NOT NULL OR d.id IS NOT NULL
                OR NOT sa.disponible OR sa.capacite < c.effectif)
         ORDER BY s.id`,
        [versionId]
    );
    return rows;
}

module.exports = { getScores, getScore, getMissingHours, getConflicts };
