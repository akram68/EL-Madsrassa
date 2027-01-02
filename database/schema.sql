
-- =====================================================================
-- SMARTTIMETABLE : SCHEMA DE BASE DE DONNEES (PostgreSQL 15 ou plus)
-- Thème 11 : Emplois du temps d'une école
-- =====================================================================
--
-- Ce fichier décrit la base complète. En pratique, elle est créée et mise
-- à jour par database/migrations (npm run db:init, ou au démarrage de
-- Docker). Un test vérifie que les deux donnent exactement le même résultat.
--
-- DONNEES PRINCIPALES DU CAHIER DES CHARGES
--   Niveau            niveau, programme
--   Classe            classe, eleve, parent_eleve
--   Matière           matiere
--   Enseignant        enseignant, enseignant_matiere
--   Salle             salle
--   Créneau           creneau (la « journée type »)
--   Version           version_emploi
--   Séance            seance
--   Indisponibilité   indisponibilite
--   Contrainte        contrainte
--   Remplacement      remplacement, notification
--
-- PRINCIPES DE CONCEPTION
--   A. Identité unifiée. Toute personne qui se connecte est un utilisateur.
--      Ce qui est propre à un rôle est dans sa table (eleve, enseignant).
--   B. Défense en profondeur. Les règles « un enseignant, une salle, une
--      classe à la fois » et « enseignant habilité » sont des contraintes
--      SQL : même avec un bug dans l'API, la base refuse l'incohérence.
--   C. Suppressions explicites. Sans précision, une ligne encore utilisée ne
--      peut pas être supprimée. CASCADE : la ligne dépendante n'a plus de sens
--      seule (les séances d'une version). SET NULL : l'historique est conservé
--      sans le lien (l'auteur d'une version).
--   D. Domaines fermés. Rôles, statuts et types sont limités par des CHECK :
--      une valeur mal orthographiée est refusée.
--   E. Structure et instances séparées. Créneaux et programmes se réutilisent
--      chaque semaine ; versions et séances sont un emploi du temps précis.
-- =====================================================================

BEGIN;


-- ---------------------------------------------------------------------
-- 1. UTILISATEUR : connexion, identité et rôle
-- ---------------------------------------------------------------------
-- Droits de chaque rôle, appliqués par le backend :
--   eleve           consulte l'emploi du temps de sa classe
--   parent          consulte celui de ses enfants
--   enseignant      consulte le sien, déclare indisponibilités et absences
--   administration  crée, publie, gère les référentiels et remplacements
--   direction       mêmes droits que l'administration
--   administrateur  gère les comptes administration et direction, lit l'audit
CREATE TABLE IF NOT EXISTS utilisateur (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    -- Identifiant de connexion, enregistré en minuscules
    email VARCHAR(150) NOT NULL UNIQUE,
    -- Empreinte scrypt, jamais le mot de passe. « ! » = aucun mot de passe défini
    mot_de_passe_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN
        ('eleve', 'parent', 'enseignant', 'administration',
         'direction', 'administrateur')),
    -- Un compte désactivé ne peut plus se connecter, mais l'historique reste
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- ---------------------------------------------------------------------
-- 2. NIVEAU ET MATIERE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS niveau (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    -- Ordre d'affichage
    ordre SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS matiere (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) UNIQUE,
    -- Contrainte SALLE_ADAPTEE : un cours de laboratoire exige un laboratoire
    type_salle_requise VARCHAR(30) NOT NULL DEFAULT 'classe'
        CHECK (type_salle_requise IN
        ('classe', 'laboratoire', 'informatique', 'gymnase')),
    details TEXT,
    -- Préférence MATIERES_EXIGEANTES_MATIN
    exigeante BOOLEAN NOT NULL DEFAULT FALSE
);

-- Programme : heures par semaine de chaque matière, communes aux classes d'un
-- niveau. C'est la contrainte obligatoire VOLUME_HORAIRE.
CREATE TABLE IF NOT EXISTS programme (
    niveau_id INTEGER NOT NULL REFERENCES niveau(id) ON DELETE CASCADE,
    matiere_id INTEGER NOT NULL REFERENCES matiere(id) ON DELETE CASCADE,
    volume_horaire SMALLINT NOT NULL CHECK (volume_horaire > 0),
    PRIMARY KEY (niveau_id, matiere_id)
);


-- ---------------------------------------------------------------------
-- 3. ENSEIGNANT
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS enseignant (
    id SERIAL PRIMARY KEY,
    -- Copie du compte lié, tenue à jour par le backend
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE,
    telephone VARCHAR(30),
    -- Heures de service maximales par semaine
    volume_service_max INTEGER NOT NULL DEFAULT 20
        CHECK (volume_service_max > 0),
    actif BOOLEAN NOT NULL DEFAULT TRUE,
    details TEXT,
    -- Compte de connexion. NULL = l'enseignant ne se connecte pas
    utilisateur_id INTEGER UNIQUE
        REFERENCES utilisateur(id) ON DELETE SET NULL
);

-- Matières que l'enseignant est habilité à enseigner.
-- Référencée par seance : voir seance_habilitation_fkey.
CREATE TABLE IF NOT EXISTS enseignant_matiere (
    enseignant_id INTEGER REFERENCES enseignant(id) ON DELETE CASCADE,
    matiere_id INTEGER REFERENCES matiere(id) ON DELETE CASCADE,
    PRIMARY KEY (enseignant_id, matiere_id)
);


-- ---------------------------------------------------------------------
-- 4. CLASSE, ELEVE ET PARENT
-- ---------------------------------------------------------------------
-- Une classe forme un seul groupe : elle ne suit qu'un cours à la fois.
CREATE TABLE IF NOT EXISTS classe (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    niveau_id INTEGER NOT NULL REFERENCES niveau(id),
    annee_scolaire VARCHAR(20) NOT NULL,
    -- Comparé à la capacité de la salle. NULL = effectif inconnu
    effectif INTEGER DEFAULT 0 CHECK (effectif >= 0),
    enseignant_principal_id INTEGER
        REFERENCES enseignant(id) ON DELETE SET NULL,
    -- Un même nom revient chaque année
    UNIQUE (nom, annee_scolaire)
);

-- Ancien volume horaire par classe, remplacé par programme et conservé
CREATE TABLE IF NOT EXISTS classe_matiere (
    classe_id INTEGER REFERENCES classe(id) ON DELETE CASCADE,
    matiere_id INTEGER REFERENCES matiere(id) ON DELETE CASCADE,
    volume_horaire_hebdo NUMERIC(4,1) NOT NULL
        CHECK (volume_horaire_hebdo > 0),
    PRIMARY KEY (classe_id, matiere_id)
);

-- La classe de l'élève détermine l'emploi du temps qu'il consulte
CREATE TABLE IF NOT EXISTS eleve (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER UNIQUE REFERENCES utilisateur(id)
        ON DELETE CASCADE,
    classe_id INTEGER NOT NULL REFERENCES classe(id),
    matricule VARCHAR(50) UNIQUE
);

-- Un parent peut suivre plusieurs enfants, et un enfant avoir deux parents
CREATE TABLE IF NOT EXISTS parent_eleve (
    parent_id INTEGER NOT NULL REFERENCES utilisateur(id)
        ON DELETE CASCADE,
    eleve_id INTEGER NOT NULL REFERENCES eleve(id)
        ON DELETE CASCADE,
    lien_parente VARCHAR(50),
    PRIMARY KEY (parent_id, eleve_id)
);


-- ---------------------------------------------------------------------
-- 5. SALLE
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS salle (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    type_salle VARCHAR(30) NOT NULL
        CHECK (type_salle IN
        ('classe', 'laboratoire', 'informatique', 'gymnase')),
    capacite INTEGER CHECK (capacite > 0), -- NULL = capacité inconnue
    -- FALSE = en maintenance, ignorée par la génération
    disponible BOOLEAN NOT NULL DEFAULT TRUE,
    equipements TEXT
);


-- ---------------------------------------------------------------------
-- 6. CRENEAU : la journée type (heures de cours, pauses, demi-journées)
-- ---------------------------------------------------------------------
-- La même grille sert chaque semaine. L'école choisit ses jours : il suffit
-- de ne créer des créneaux que pour les jours travaillés.
CREATE TABLE IF NOT EXISTS creneau (
    id SERIAL PRIMARY KEY,
    -- 1 = lundi ... 7 = dimanche
    jour_semaine SMALLINT NOT NULL
        CHECK (jour_semaine BETWEEN 1 AND 7),
    heure_debut TIME NOT NULL,
    heure_fin TIME NOT NULL,
    -- Aucun cours n'est placé sur une pause
    type_creneau VARCHAR(20) NOT NULL DEFAULT 'cours'
        CHECK (type_creneau IN ('cours', 'pause')),
    periode VARCHAR(20) NOT NULL
        CHECK (periode IN ('matin', 'apres_midi')),
    -- Rang dans la journée, pour repérer les heures consécutives
    ordre SMALLINT NOT NULL CHECK (ordre > 0),
    CHECK (heure_fin > heure_debut),
    UNIQUE (jour_semaine, heure_debut, heure_fin),
    CONSTRAINT creneau_jour_ordre_key UNIQUE (jour_semaine, ordre),
    CONSTRAINT creneau_jour_debut_key UNIQUE (jour_semaine, heure_debut)
);


-- ---------------------------------------------------------------------
-- 7. INDISPONIBILITE
-- ---------------------------------------------------------------------
-- Contrainte obligatoire DISPONIBILITE : aucun cours n'est placé sur un
-- créneau déclaré indisponible par l'enseignant.
CREATE TABLE IF NOT EXISTS indisponibilite (
    id SERIAL PRIMARY KEY,
    enseignant_id INTEGER NOT NULL
        REFERENCES enseignant(id) ON DELETE CASCADE,
    creneau_id INTEGER NOT NULL
        REFERENCES creneau(id) ON DELETE CASCADE,
    motif TEXT,
    date_declaration TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    -- NULL = indisponibilité valable chaque semaine
    date_absence DATE,
    CONSTRAINT indisponibilite_enseignant_creneau_date_key
        UNIQUE NULLS NOT DISTINCT (enseignant_id, creneau_id, date_absence)
);

-- Table d'origine, non utilisée : un enseignant est disponible par défaut
CREATE TABLE IF NOT EXISTS disponibilite (
    id SERIAL PRIMARY KEY,
    enseignant_id INTEGER NOT NULL
        REFERENCES enseignant(id) ON DELETE CASCADE,
    creneau_id INTEGER NOT NULL
        REFERENCES creneau(id) ON DELETE CASCADE,
    disponible BOOLEAN DEFAULT TRUE,
    UNIQUE (enseignant_id, creneau_id)
);


-- ---------------------------------------------------------------------
-- 8. VERSION : un emploi du temps complet, avec son historique
-- ---------------------------------------------------------------------
--   brouillon  modifiable, invisible des élèves et des enseignants
--   publie     visible de tous, en lecture seule
--   archive    ancienne version, conservée pour l'historique
CREATE TABLE IF NOT EXISTS version_emploi (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(150) NOT NULL,
    annee_scolaire VARCHAR(20) NOT NULL,
    numero_version INTEGER NOT NULL DEFAULT 1,
    statut VARCHAR(20) NOT NULL DEFAULT 'brouillon'
        CHECK (statut IN ('brouillon', 'publie', 'archive')),
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    date_publication TIMESTAMP,
    mode_creation VARCHAR(20) NOT NULL DEFAULT 'manuel'
        CHECK (mode_creation IN ('manuel', 'automatique')),
    -- Mesuré à chaque génération pour détecter une régression de performance
    duree_generation_ms INTEGER CHECK (duree_generation_ms >= 0),
    cree_par INTEGER REFERENCES utilisateur(id) ON DELETE SET NULL,
    UNIQUE (annee_scolaire, numero_version)
);

-- Une seule version publiée par année scolaire
CREATE UNIQUE INDEX IF NOT EXISTS uq_version_publiee
    ON version_emploi (annee_scolaire) WHERE statut = 'publie';


-- ---------------------------------------------------------------------
-- 9. SEANCE : une classe, une matière, un enseignant, une salle, un créneau
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS seance (
    id SERIAL PRIMARY KEY,
    version_id INTEGER NOT NULL
        REFERENCES version_emploi(id) ON DELETE CASCADE,
    classe_id INTEGER NOT NULL REFERENCES classe(id),
    matiere_id INTEGER NOT NULL REFERENCES matiere(id),
    enseignant_id INTEGER NOT NULL REFERENCES enseignant(id),
    salle_id INTEGER NOT NULL REFERENCES salle(id),
    creneau_id INTEGER NOT NULL REFERENCES creneau(id),
    duree_minutes INTEGER NOT NULL DEFAULT 60
        CHECK (duree_minutes > 0),
    commentaire TEXT,

    -- Contraintes obligatoires « à la fois », garanties dans chaque version.
    -- CLASSE_UNIQUE
    UNIQUE (version_id, classe_id, creneau_id),
    -- ENSEIGNANT_UNIQUE
    UNIQUE (version_id, enseignant_id, creneau_id),
    -- SALLE_UNIQUE
    UNIQUE (version_id, salle_id, creneau_id),

    -- HABILITATION : le couple doit exister dans enseignant_matiere. Vérifié en
    -- fin de transaction, pour pouvoir remplacer la liste des matières.
    CONSTRAINT seance_habilitation_fkey
        FOREIGN KEY (enseignant_id, matiere_id)
        REFERENCES enseignant_matiere (enseignant_id, matiere_id)
        DEFERRABLE INITIALLY DEFERRED
);


-- ---------------------------------------------------------------------
-- 10. CONTRAINTE : règles appliquées par le backend
-- ---------------------------------------------------------------------
--   obligatoire  toujours active, bloque le placement ou la publication
--   preference   oriente la génération et retire des points au score ;
--                son poids et son activation se règlent dans l'interface
CREATE TABLE IF NOT EXISTS contrainte (
    id SERIAL PRIMARY KEY,
    version_id INTEGER REFERENCES version_emploi(id)
        ON DELETE CASCADE,
    nom VARCHAR(150) NOT NULL,
    description TEXT,
    type_contrainte VARCHAR(20) NOT NULL
        CHECK (type_contrainte IN ('obligatoire', 'preference')),
    poids INTEGER NOT NULL DEFAULT 1 CHECK (poids BETWEEN 1 AND 10),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    -- Relie la ligne à la règle du code (server/src/services/regles.js)
    code VARCHAR(40) UNIQUE
);


-- ---------------------------------------------------------------------
-- 11. REMPLACEMENT
-- ---------------------------------------------------------------------
-- Une séance revient chaque semaine, une absence concerne une date précise :
-- l'emploi du temps n'est donc pas modifié.
--   en_attente  absence déclarée, aucun remplaçant proposé
--   propose     remplaçant proposé, réponse attendue
--   accepte     séance assurée, la classe est prévenue
--   refuse      à proposer à quelqu'un d'autre
--   annule      absence levée
--   termine     ancien statut, équivalent à accepte
CREATE TABLE IF NOT EXISTS remplacement (
    id SERIAL PRIMARY KEY,
    seance_id INTEGER NOT NULL
        REFERENCES seance(id) ON DELETE CASCADE,
    enseignant_absent_id INTEGER NOT NULL
        REFERENCES enseignant(id),
    -- NULL tant qu'aucun remplaçant n'est proposé
    enseignant_remplacant_id INTEGER
        REFERENCES enseignant(id),
    motif TEXT,
    statut VARCHAR(20) NOT NULL DEFAULT 'en_attente'
        CHECK (statut IN ('en_attente', 'propose', 'accepte', 'refuse', 'annule', 'termine')),
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    date_remplacement DATE,
    CHECK (enseignant_absent_id <> enseignant_remplacant_id)
);

-- Une seule absence en cours par séance et par date
CREATE UNIQUE INDEX IF NOT EXISTS uq_remplacement_actif
    ON remplacement (seance_id, date_remplacement)
    WHERE statut IN ('en_attente', 'propose', 'accepte');


-- ---------------------------------------------------------------------
-- 12. NOTIFICATION ET JOURNAL D'AUDIT
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notification (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER NOT NULL
        REFERENCES utilisateur(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    lu BOOLEAN NOT NULL DEFAULT FALSE,
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    remplacement_id INTEGER REFERENCES remplacement(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS journal_audit (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER REFERENCES utilisateur(id) ON DELETE SET NULL,
    -- Nom au moment de l'action, conservé si le compte disparaît
    utilisateur VARCHAR(201) NOT NULL,
    action VARCHAR(100) NOT NULL,
    cible TEXT,
    date_action TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- ---------------------------------------------------------------------
-- 13. INDEX DES CONSULTATIONS FREQUENTES
-- ---------------------------------------------------------------------
-- PostgreSQL n'indexe pas automatiquement les clés étrangères
CREATE INDEX IF NOT EXISTS idx_seance_classe ON seance (classe_id);
CREATE INDEX IF NOT EXISTS idx_seance_enseignant ON seance (enseignant_id);
CREATE INDEX IF NOT EXISTS idx_seance_version ON seance (version_id);
CREATE INDEX IF NOT EXISTS idx_seance_creneau ON seance (creneau_id);
CREATE INDEX IF NOT EXISTS idx_seance_matiere ON seance (matiere_id);
CREATE INDEX IF NOT EXISTS idx_indisponibilite_enseignant ON indisponibilite (enseignant_id);
CREATE INDEX IF NOT EXISTS idx_notification_utilisateur ON notification (utilisateur_id);
CREATE INDEX IF NOT EXISTS idx_eleve_classe ON eleve (classe_id);
CREATE INDEX IF NOT EXISTS idx_parent_eleve_eleve ON parent_eleve (eleve_id);


-- ---------------------------------------------------------------------
-- 14. DONNEES DE BASE
-- ---------------------------------------------------------------------
-- Journée type du lundi au vendredi, à adapter à l'école dans l'interface.
-- Le vendredi n'a pas de cours l'après-midi.
INSERT INTO creneau
    (jour_semaine, heure_debut, heure_fin, type_creneau, periode, ordre)
SELECT jour, debut::time, fin::time, type_creneau, periode, ordre
FROM generate_series(1, 5) AS jour
CROSS JOIN (VALUES
    ('08:00', '09:00', 'cours', 'matin', 1),
    ('09:00', '10:00', 'cours', 'matin', 2),
    ('10:00', '10:15', 'pause', 'matin', 3),
    ('10:15', '11:15', 'cours', 'matin', 4),
    ('11:15', '12:15', 'cours', 'matin', 5),
    ('13:00', '14:00', 'cours', 'apres_midi', 6),
    ('14:00', '15:00', 'cours', 'apres_midi', 7)
) AS journee (debut, fin, type_creneau, periode, ordre)
WHERE NOT (jour = 5 AND periode = 'apres_midi')
ORDER BY jour, ordre
ON CONFLICT (jour_semaine, heure_debut, heure_fin) DO NOTHING;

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

COMMIT;
