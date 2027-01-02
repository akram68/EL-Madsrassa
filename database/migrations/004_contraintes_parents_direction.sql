
-- =========================================================
-- 004 - CONTRAINTES PARAMETRABLES ET REGLES RENFORCEES
-- Complète le schéma selon le cahier des charges (thème 11) et
-- reprend les points forts de la branche feature/database-schema-ayb :
-- habilitation garantie par la base, colonnes obligatoires, index.
-- Aucune donnée existante n'est supprimée.
-- =========================================================

BEGIN;

-- 1. CONTRAINTES
-- Chaque règle appliquée par le backend est identifiée par un code
ALTER TABLE contrainte ADD COLUMN IF NOT EXISTS code VARCHAR(40) UNIQUE;

-- Règles déjà présentes sous forme de texte dans les données de démonstration
UPDATE contrainte SET code = connue.code
FROM (VALUES
    ('Un enseignant à la fois', 'ENSEIGNANT_UNIQUE'),
    ('Une salle disponible', 'SALLE_ADAPTEE'),
    ('Volume horaire matière', 'VOLUME_HORAIRE'),
    ('Pas plus de deux heures consécutives', 'HEURES_CONSECUTIVES'),
    ('Répartition équilibrée', 'REPARTITION_EQUILIBREE')
) AS connue (nom, code)
WHERE contrainte.code IS NULL
  AND contrainte.id = (SELECT MIN(c.id) FROM contrainte c WHERE c.nom = connue.nom)
  AND NOT EXISTS (SELECT 1 FROM contrainte c WHERE c.code = connue.code);

INSERT INTO contrainte (code, nom, description, type_contrainte, poids)
VALUES
    ('CLASSE_UNIQUE', 'Une classe à la fois', 'Une classe ne suit qu''un cours par créneau', 'obligatoire', 10),
    ('ENSEIGNANT_UNIQUE', 'Un enseignant à la fois', 'Un enseignant n''assure qu''un cours par créneau', 'obligatoire', 10),
    ('SALLE_UNIQUE', 'Une salle à la fois', 'Une salle n''accueille qu''un cours par créneau', 'obligatoire', 10),
    ('VOLUME_HORAIRE', 'Volume horaire respecté', 'Le programme du niveau n''est ni dépassé ni incomplet', 'obligatoire', 10),
    ('DISPONIBILITE', 'Disponibilité des enseignants', 'Aucun cours sur un créneau déclaré indisponible', 'obligatoire', 10),
    ('HABILITATION', 'Enseignant habilité', 'L''enseignant enseigne cette matière', 'obligatoire', 10),
    ('SALLE_ADAPTEE', 'Salle adaptée', 'Type de salle requis et capacité suffisante', 'obligatoire', 10),
    ('HEURES_CONSECUTIVES', 'Pas plus de deux heures consécutives', 'Une même matière ne dépasse pas deux heures d''affilée', 'preference', 4),
    ('MATIERES_EXIGEANTES_MATIN', 'Matières exigeantes le matin', 'Les matières marquées « exigeante » sont placées plutôt le matin', 'preference', 2),
    ('REPARTITION_EQUILIBREE', 'Répartition équilibrée', 'Les heures d''une classe sont étalées sur la semaine', 'preference', 3),
    ('SERVICE_ENSEIGNANT', 'Service des enseignants', 'Un enseignant ne dépasse pas son volume de service', 'preference', 6)
ON CONFLICT (code) DO NOTHING;

-- 2. HABILITATION GARANTIE PAR LA BASE
-- Une séance ne peut pas exister si l'enseignant n'enseigne pas la matière.
-- Vérifiée en fin de transaction, pour pouvoir remplacer la liste des matières.
INSERT INTO enseignant_matiere (enseignant_id, matiere_id)
SELECT DISTINCT enseignant_id, matiere_id FROM seance
ON CONFLICT DO NOTHING;

ALTER TABLE seance DROP CONSTRAINT IF EXISTS seance_habilitation_fkey;
ALTER TABLE seance ADD CONSTRAINT seance_habilitation_fkey
    FOREIGN KEY (enseignant_id, matiere_id)
    REFERENCES enseignant_matiere (enseignant_id, matiere_id)
    DEFERRABLE INITIALLY DEFERRED;

-- 3. COLONNES OBLIGATOIRES
UPDATE utilisateur SET actif = COALESCE(actif, TRUE), date_creation = COALESCE(date_creation, CURRENT_TIMESTAMP)
WHERE actif IS NULL OR date_creation IS NULL;
UPDATE matiere SET type_salle_requise = 'classe' WHERE type_salle_requise IS NULL;
UPDATE enseignant SET actif = TRUE WHERE actif IS NULL;
UPDATE salle SET disponible = TRUE WHERE disponible IS NULL;
UPDATE creneau SET type_creneau = COALESCE(type_creneau, 'cours'),
    periode = COALESCE(periode, CASE WHEN heure_debut < '12:30' THEN 'matin' ELSE 'apres_midi' END)
WHERE type_creneau IS NULL OR periode IS NULL;
UPDATE version_emploi SET statut = COALESCE(statut, 'brouillon'), date_creation = COALESCE(date_creation, CURRENT_TIMESTAMP)
WHERE statut IS NULL OR date_creation IS NULL;
UPDATE contrainte SET poids = COALESCE(poids, 1), active = COALESCE(active, TRUE)
WHERE poids IS NULL OR active IS NULL;
UPDATE remplacement SET statut = 'en_attente' WHERE statut IS NULL;
UPDATE notification SET lu = FALSE WHERE lu IS NULL;

ALTER TABLE utilisateur ALTER COLUMN actif SET NOT NULL, ALTER COLUMN date_creation SET NOT NULL;
ALTER TABLE matiere ALTER COLUMN type_salle_requise SET NOT NULL;
ALTER TABLE enseignant ALTER COLUMN actif SET NOT NULL;
ALTER TABLE salle ALTER COLUMN disponible SET NOT NULL;
ALTER TABLE creneau ALTER COLUMN type_creneau SET NOT NULL, ALTER COLUMN periode SET NOT NULL;
ALTER TABLE version_emploi ALTER COLUMN statut SET NOT NULL, ALTER COLUMN date_creation SET NOT NULL;
ALTER TABLE contrainte ALTER COLUMN poids SET NOT NULL, ALTER COLUMN active SET NOT NULL;
ALTER TABLE remplacement ALTER COLUMN statut SET NOT NULL;
ALTER TABLE notification ALTER COLUMN lu SET NOT NULL;

ALTER TABLE version_emploi DROP CONSTRAINT IF EXISTS version_emploi_duree_generation_ms_check;
ALTER TABLE version_emploi ADD CONSTRAINT version_emploi_duree_generation_ms_check
    CHECK (duree_generation_ms >= 0);

-- 4. INDEX DES CONSULTATIONS FREQUENTES
CREATE INDEX IF NOT EXISTS idx_eleve_classe ON eleve (classe_id);
CREATE INDEX IF NOT EXISTS idx_seance_matiere ON seance (matiere_id);
CREATE INDEX IF NOT EXISTS idx_parent_eleve_eleve ON parent_eleve (eleve_id);

COMMIT;
