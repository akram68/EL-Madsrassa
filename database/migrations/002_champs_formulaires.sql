
-- =========================================================
-- 002 - CHAMPS DES FORMULAIRES
-- Ajoute les informations saisies dans l'interface mais absentes
-- du schéma initial. Les données existantes sont conservées et le
-- script peut être relancé sans risque.
-- =========================================================

BEGIN;

-- Enseignant principal d'une classe
ALTER TABLE classe
    ADD COLUMN IF NOT EXISTS enseignant_principal_id INTEGER
        REFERENCES enseignant(id) ON DELETE SET NULL;

-- Détails libres d'une matière ou d'un enseignant
ALTER TABLE matiere ADD COLUMN IF NOT EXISTS details TEXT;
ALTER TABLE enseignant ADD COLUMN IF NOT EXISTS details TEXT;

-- Equipements d'une salle
ALTER TABLE salle ADD COLUMN IF NOT EXISTS equipements TEXT;

-- Date d'une absence. NULL = indisponibilité valable chaque semaine
ALTER TABLE indisponibilite ADD COLUMN IF NOT EXISTS date_absence DATE;

-- Un enseignant peut être absent sur le même créneau à des dates différentes
ALTER TABLE indisponibilite
    DROP CONSTRAINT IF EXISTS indisponibilite_enseignant_id_creneau_id_key;
ALTER TABLE indisponibilite
    DROP CONSTRAINT IF EXISTS indisponibilite_enseignant_creneau_date_key;
ALTER TABLE indisponibilite
    ADD CONSTRAINT indisponibilite_enseignant_creneau_date_key
        UNIQUE NULLS NOT DISTINCT (enseignant_id, creneau_id, date_absence);

-- Date du cours remplacé
ALTER TABLE remplacement ADD COLUMN IF NOT EXISTS date_remplacement DATE;

COMMIT;
