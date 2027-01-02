
-- =========================================================
-- 003 - COMPTES, PROGRAMMES ET SUIVI DES REMPLACEMENTS
-- Ajoute ce que demande l'interface smarttimetable-frontend :
-- connexion par rôle, programme par niveau, versions générées,
-- absences sans remplaçant, notifications et journal d'audit.
-- Aucune donnée existante n'est supprimée.
-- =========================================================

BEGIN;

-- 1. COMPTES
ALTER TABLE utilisateur
    ADD COLUMN IF NOT EXISTS date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- Compte de connexion d'un enseignant (facultatif)
ALTER TABLE enseignant
    ADD COLUMN IF NOT EXISTS utilisateur_id INTEGER UNIQUE
        REFERENCES utilisateur(id) ON DELETE SET NULL;

-- 2. REFERENTIELS
ALTER TABLE niveau ADD COLUMN IF NOT EXISTS ordre SMALLINT NOT NULL DEFAULT 0;

-- Une matière exigeante est placée de préférence le matin
ALTER TABLE matiere ADD COLUMN IF NOT EXISTS exigeante BOOLEAN NOT NULL DEFAULT FALSE;

-- NULL = capacité inconnue
ALTER TABLE salle ALTER COLUMN capacite DROP NOT NULL;

-- Rang du créneau dans la journée, déduit des horaires existants
ALTER TABLE creneau ADD COLUMN IF NOT EXISTS ordre SMALLINT CHECK (ordre > 0);
UPDATE creneau SET ordre = rangs.rang
FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY jour_semaine ORDER BY heure_debut, heure_fin) AS rang
    FROM creneau
) AS rangs
WHERE rangs.id = creneau.id AND creneau.ordre IS NULL;
ALTER TABLE creneau ALTER COLUMN ordre SET NOT NULL;
ALTER TABLE creneau DROP CONSTRAINT IF EXISTS creneau_jour_ordre_key;
ALTER TABLE creneau ADD CONSTRAINT creneau_jour_ordre_key UNIQUE (jour_semaine, ordre);
ALTER TABLE creneau DROP CONSTRAINT IF EXISTS creneau_jour_debut_key;
ALTER TABLE creneau ADD CONSTRAINT creneau_jour_debut_key UNIQUE (jour_semaine, heure_debut);

-- Heures par semaine de chaque matière, communes aux classes d'un niveau.
-- Reprend les volumes déjà saisis par classe dans classe_matiere.
CREATE TABLE IF NOT EXISTS programme (
    niveau_id INTEGER NOT NULL REFERENCES niveau(id) ON DELETE CASCADE,
    matiere_id INTEGER NOT NULL REFERENCES matiere(id) ON DELETE CASCADE,
    volume_horaire SMALLINT NOT NULL CHECK (volume_horaire > 0),
    PRIMARY KEY (niveau_id, matiere_id)
);
INSERT INTO programme (niveau_id, matiere_id, volume_horaire)
SELECT c.niveau_id, cm.matiere_id, CEIL(MAX(cm.volume_horaire_hebdo))
FROM classe_matiere cm
JOIN classe c ON c.id = cm.classe_id
GROUP BY c.niveau_id, cm.matiere_id
ON CONFLICT (niveau_id, matiere_id) DO NOTHING;

-- classe_matiere n'est plus utilisée : elle ne doit pas bloquer la suppression d'une matière
ALTER TABLE classe_matiere DROP CONSTRAINT IF EXISTS classe_matiere_matiere_id_fkey;
ALTER TABLE classe_matiere ADD CONSTRAINT classe_matiere_matiere_id_fkey
    FOREIGN KEY (matiere_id) REFERENCES matiere(id) ON DELETE CASCADE;

-- 3. VERSIONS
ALTER TABLE version_emploi ALTER COLUMN nom TYPE VARCHAR(150);
ALTER TABLE version_emploi
    ADD COLUMN IF NOT EXISTS mode_creation VARCHAR(20) NOT NULL DEFAULT 'manuel'
        CHECK (mode_creation IN ('manuel', 'automatique'));
ALTER TABLE version_emploi ADD COLUMN IF NOT EXISTS duree_generation_ms INTEGER;
ALTER TABLE version_emploi
    ADD COLUMN IF NOT EXISTS cree_par INTEGER REFERENCES utilisateur(id) ON DELETE SET NULL;

-- Une seule version publiée par année scolaire
CREATE UNIQUE INDEX IF NOT EXISTS uq_version_publiee
    ON version_emploi (annee_scolaire) WHERE statut = 'publie';

-- 4. REMPLACEMENTS
-- Une absence est d'abord déclarée, puis un remplaçant est proposé
ALTER TABLE remplacement ALTER COLUMN enseignant_remplacant_id DROP NOT NULL;
ALTER TABLE remplacement DROP CONSTRAINT IF EXISTS remplacement_statut_check;
ALTER TABLE remplacement ADD CONSTRAINT remplacement_statut_check
    CHECK (statut IN ('en_attente', 'propose', 'accepte', 'refuse', 'annule', 'termine'));
ALTER TABLE remplacement ALTER COLUMN statut SET DEFAULT 'en_attente';
CREATE UNIQUE INDEX IF NOT EXISTS uq_remplacement_actif
    ON remplacement (seance_id, date_remplacement)
    WHERE statut IN ('en_attente', 'propose', 'accepte');

-- 5. NOTIFICATIONS ET JOURNAL
ALTER TABLE notification
    ADD COLUMN IF NOT EXISTS remplacement_id INTEGER REFERENCES remplacement(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS journal_audit (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER REFERENCES utilisateur(id) ON DELETE SET NULL,
    -- Nom au moment de l'action, conservé si le compte disparaît
    utilisateur VARCHAR(201) NOT NULL,
    action VARCHAR(100) NOT NULL,
    cible TEXT,
    date_action TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
