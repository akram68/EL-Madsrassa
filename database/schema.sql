
-- =========================================================
-- SMARTTIMETABLE - SCHEMA DE BASE DE DONNEES
-- PostgreSQL / pgAdmin
-- =========================================================

BEGIN;

-- 1. NIVEAUX ET CLASSES
CREATE TABLE IF NOT EXISTS niveau (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    ordre SMALLINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS classe (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    niveau_id INTEGER NOT NULL REFERENCES niveau(id),
    annee_scolaire VARCHAR(20) NOT NULL,
    effectif INTEGER DEFAULT 0 CHECK (effectif >= 0),
    UNIQUE (nom, annee_scolaire)
);

-- 2. MATIERES ET ENSEIGNANTS
CREATE TABLE IF NOT EXISTS matiere (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) UNIQUE,
    type_salle_requise VARCHAR(30) DEFAULT 'classe'
        CHECK (type_salle_requise IN
        ('classe', 'laboratoire', 'informatique', 'gymnase')),
    details TEXT,
    -- Une matière exigeante est placée de préférence le matin
    exigeante BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS enseignant (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE,
    telephone VARCHAR(30),
    volume_service_max INTEGER NOT NULL DEFAULT 20
        CHECK (volume_service_max > 0),
    actif BOOLEAN DEFAULT TRUE,
    details TEXT
);

-- Enseignant principal d'une classe (ajouté ici car enseignant est créé après classe)
ALTER TABLE classe
    ADD COLUMN IF NOT EXISTS enseignant_principal_id INTEGER
        REFERENCES enseignant(id) ON DELETE SET NULL;

-- Matières enseignées par chaque enseignant
CREATE TABLE IF NOT EXISTS enseignant_matiere (
    enseignant_id INTEGER REFERENCES enseignant(id) ON DELETE CASCADE,
    matiere_id INTEGER REFERENCES matiere(id) ON DELETE CASCADE,
    PRIMARY KEY (enseignant_id, matiere_id)
);

-- Programme : heures par semaine de chaque matière, communes aux classes d'un niveau
CREATE TABLE IF NOT EXISTS programme (
    niveau_id INTEGER NOT NULL REFERENCES niveau(id) ON DELETE CASCADE,
    matiere_id INTEGER NOT NULL REFERENCES matiere(id) ON DELETE CASCADE,
    volume_horaire SMALLINT NOT NULL CHECK (volume_horaire > 0),
    PRIMARY KEY (niveau_id, matiere_id)
);

-- Ancien volume horaire par classe, remplacé par programme et conservé pour l'historique
CREATE TABLE IF NOT EXISTS classe_matiere (
    classe_id INTEGER REFERENCES classe(id) ON DELETE CASCADE,
    matiere_id INTEGER REFERENCES matiere(id) ON DELETE CASCADE,
    volume_horaire_hebdo NUMERIC(4,1) NOT NULL
        CHECK (volume_horaire_hebdo > 0),
    PRIMARY KEY (classe_id, matiere_id)
);

-- 3. SALLES
CREATE TABLE IF NOT EXISTS salle (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL UNIQUE,
    type_salle VARCHAR(30) NOT NULL
        CHECK (type_salle IN
        ('classe', 'laboratoire', 'informatique', 'gymnase')),
    capacite INTEGER CHECK (capacite > 0), -- NULL = capacité inconnue
    disponible BOOLEAN DEFAULT TRUE,
    equipements TEXT
);

-- 4. JOURS ET CRENEAUX HORAIRES
CREATE TABLE IF NOT EXISTS creneau (
    id SERIAL PRIMARY KEY,
    jour_semaine SMALLINT NOT NULL
        CHECK (jour_semaine BETWEEN 1 AND 7),
    heure_debut TIME NOT NULL,
    heure_fin TIME NOT NULL,
    type_creneau VARCHAR(20) DEFAULT 'cours'
        CHECK (type_creneau IN ('cours', 'pause')),
    periode VARCHAR(20)
        CHECK (periode IN ('matin', 'apres_midi')),
    ordre SMALLINT NOT NULL CHECK (ordre > 0), -- rang dans la journée
    CHECK (heure_fin > heure_debut),
    UNIQUE (jour_semaine, heure_debut, heure_fin),
    CONSTRAINT creneau_jour_ordre_key UNIQUE (jour_semaine, ordre),
    CONSTRAINT creneau_jour_debut_key UNIQUE (jour_semaine, heure_debut)
);

-- 5. DISPONIBILITES DES ENSEIGNANTS
CREATE TABLE IF NOT EXISTS disponibilite (
    id SERIAL PRIMARY KEY,
    enseignant_id INTEGER NOT NULL
        REFERENCES enseignant(id) ON DELETE CASCADE,
    creneau_id INTEGER NOT NULL
        REFERENCES creneau(id) ON DELETE CASCADE,
    disponible BOOLEAN DEFAULT TRUE,
    UNIQUE (enseignant_id, creneau_id)
);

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

-- 6. VERSIONS DES EMPLOIS DU TEMPS
CREATE TABLE IF NOT EXISTS version_emploi (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(150) NOT NULL,
    annee_scolaire VARCHAR(20) NOT NULL,
    numero_version INTEGER NOT NULL DEFAULT 1,
    statut VARCHAR(20) DEFAULT 'brouillon'
        CHECK (statut IN ('brouillon', 'publie', 'archive')),
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    date_publication TIMESTAMP,
    mode_creation VARCHAR(20) NOT NULL DEFAULT 'manuel'
        CHECK (mode_creation IN ('manuel', 'automatique')),
    duree_generation_ms INTEGER,
    UNIQUE (annee_scolaire, numero_version)
);

-- Une seule version publiée par année scolaire
CREATE UNIQUE INDEX IF NOT EXISTS uq_version_publiee
    ON version_emploi (annee_scolaire) WHERE statut = 'publie';

-- 7. SEANCES DE COURS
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

    -- Une classe ne peut avoir deux cours au même créneau
    UNIQUE (version_id, classe_id, creneau_id),

    -- Un enseignant ne peut assurer deux cours au même créneau
    UNIQUE (version_id, enseignant_id, creneau_id),

    -- Une salle ne peut accueillir deux cours au même créneau
    UNIQUE (version_id, salle_id, creneau_id)
);

-- 8. CONTRAINTES PEDAGOGIQUES
CREATE TABLE IF NOT EXISTS contrainte (
    id SERIAL PRIMARY KEY,
    version_id INTEGER REFERENCES version_emploi(id)
        ON DELETE CASCADE,
    nom VARCHAR(150) NOT NULL,
    description TEXT,
    type_contrainte VARCHAR(20) NOT NULL
        CHECK (type_contrainte IN ('obligatoire', 'preference')),
    poids INTEGER DEFAULT 1 CHECK (poids BETWEEN 1 AND 10),
    active BOOLEAN DEFAULT TRUE
);

-- 9. ABSENCES ET REMPLACEMENTS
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
    statut VARCHAR(20) DEFAULT 'en_attente'
        CHECK (statut IN ('en_attente', 'propose', 'accepte', 'refuse', 'annule', 'termine')),
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    date_remplacement DATE,
    CHECK (enseignant_absent_id <> enseignant_remplacant_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_remplacement_actif
    ON remplacement (seance_id, date_remplacement)
    WHERE statut IN ('en_attente', 'propose', 'accepte');

-- 10. UTILISATEURS ET CONSULTATION
CREATE TABLE IF NOT EXISTS utilisateur (
    id SERIAL PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    mot_de_passe_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN
        ('eleve', 'parent', 'enseignant', 'administration',
         'direction', 'administrateur')),
    actif BOOLEAN DEFAULT TRUE,
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comptes liés (ajoutés ici car utilisateur est créé après ces tables)
ALTER TABLE enseignant
    ADD COLUMN IF NOT EXISTS utilisateur_id INTEGER UNIQUE
        REFERENCES utilisateur(id) ON DELETE SET NULL;
ALTER TABLE version_emploi
    ADD COLUMN IF NOT EXISTS cree_par INTEGER REFERENCES utilisateur(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS eleve (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER UNIQUE REFERENCES utilisateur(id)
        ON DELETE CASCADE,
    classe_id INTEGER NOT NULL REFERENCES classe(id),
    matricule VARCHAR(50) UNIQUE
);

CREATE TABLE IF NOT EXISTS parent_eleve (
    parent_id INTEGER NOT NULL REFERENCES utilisateur(id)
        ON DELETE CASCADE,
    eleve_id INTEGER NOT NULL REFERENCES eleve(id)
        ON DELETE CASCADE,
    lien_parente VARCHAR(50),
    PRIMARY KEY (parent_id, eleve_id)
);

-- 11. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notification (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER NOT NULL
        REFERENCES utilisateur(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    lu BOOLEAN DEFAULT FALSE,
    date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    remplacement_id INTEGER REFERENCES remplacement(id) ON DELETE CASCADE
);

-- Journal d'audit
CREATE TABLE IF NOT EXISTS journal_audit (
    id SERIAL PRIMARY KEY,
    utilisateur_id INTEGER REFERENCES utilisateur(id) ON DELETE SET NULL,
    -- Nom au moment de l'action, conservé si le compte disparaît
    utilisateur VARCHAR(201) NOT NULL,
    action VARCHAR(100) NOT NULL,
    cible TEXT,
    date_action TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 12. INDEX POUR AMELIORER LES RECHERCHES
CREATE INDEX IF NOT EXISTS idx_seance_classe
    ON seance(classe_id);

CREATE INDEX IF NOT EXISTS idx_seance_enseignant
    ON seance(enseignant_id);

CREATE INDEX IF NOT EXISTS idx_seance_version
    ON seance(version_id);

CREATE INDEX IF NOT EXISTS idx_seance_creneau
    ON seance(creneau_id);

CREATE INDEX IF NOT EXISTS idx_indisponibilite_enseignant
    ON indisponibilite(enseignant_id);

CREATE INDEX IF NOT EXISTS idx_notification_utilisateur
    ON notification(utilisateur_id);

-- 13. CRENEAUX HORAIRES DE BASE
-- 1 = lundi, 2 = mardi, ... 5 = vendredi
-- Les horaires sont des exemples à adapter à l'école.

INSERT INTO creneau
    (jour_semaine, heure_debut, heure_fin, type_creneau, periode, ordre)
VALUES
    (1, '08:00', '09:00', 'cours', 'matin', 1),
    (1, '09:00', '10:00', 'cours', 'matin', 2),
    (1, '10:00', '10:15', 'pause', 'matin', 3),
    (1, '10:15', '11:15', 'cours', 'matin', 4),
    (1, '11:15', '12:15', 'cours', 'matin', 5),
    (1, '13:00', '14:00', 'cours', 'apres_midi', 6),
    (1, '14:00', '15:00', 'cours', 'apres_midi', 7),

    (2, '08:00', '09:00', 'cours', 'matin', 1),
    (2, '09:00', '10:00', 'cours', 'matin', 2),
    (2, '10:00', '10:15', 'pause', 'matin', 3),
    (2, '10:15', '11:15', 'cours', 'matin', 4),
    (2, '11:15', '12:15', 'cours', 'matin', 5),
    (2, '13:00', '14:00', 'cours', 'apres_midi', 6),
    (2, '14:00', '15:00', 'cours', 'apres_midi', 7),

    (3, '08:00', '09:00', 'cours', 'matin', 1),
    (3, '09:00', '10:00', 'cours', 'matin', 2),
    (3, '10:00', '10:15', 'pause', 'matin', 3),
    (3, '10:15', '11:15', 'cours', 'matin', 4),
    (3, '11:15', '12:15', 'cours', 'matin', 5),
    (3, '13:00', '14:00', 'cours', 'apres_midi', 6),
    (3, '14:00', '15:00', 'cours', 'apres_midi', 7),

    (4, '08:00', '09:00', 'cours', 'matin', 1),
    (4, '09:00', '10:00', 'cours', 'matin', 2),
    (4, '10:00', '10:15', 'pause', 'matin', 3),
    (4, '10:15', '11:15', 'cours', 'matin', 4),
    (4, '11:15', '12:15', 'cours', 'matin', 5),
    (4, '13:00', '14:00', 'cours', 'apres_midi', 6),
    (4, '14:00', '15:00', 'cours', 'apres_midi', 7),

    (5, '08:00', '09:00', 'cours', 'matin', 1),
    (5, '09:00', '10:00', 'cours', 'matin', 2),
    (5, '10:00', '10:15', 'pause', 'matin', 3),
    (5, '10:15', '11:15', 'cours', 'matin', 4),
    (5, '11:15', '12:15', 'cours', 'matin', 5)
ON CONFLICT (jour_semaine, heure_debut, heure_fin) DO NOTHING;

COMMIT;
