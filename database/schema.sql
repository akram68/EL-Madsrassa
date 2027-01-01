-- =====================================================================
-- SmartTimetable : schéma PostgreSQL
-- Thème 11 : Gestion des emplois du temps d'une école
-- À placer dans database/schema.sql
-- =====================================================================
--
-- =====================================================================
-- VUE D'ENSEMBLE DE L'ARCHITECTURE
-- =====================================================================
-- Ce schéma modélise la gestion complète des emplois du temps d'une école :
--   1. Les personnes (utilisateurs, élèves, enseignants) et leurs rôles.
--   2. Le référentiel pédagogique (niveaux, classes, matières, programmes).
--   3. Les ressources physiques (salles) et temporelles (créneaux).
--   4. Les emplois du temps eux-mêmes (versions, séances).
--   5. Les événements (indisponibilités, remplacements).
--
-- =====================================================================
-- PRINCIPES DE CONCEPTION
-- =====================================================================
-- A. IDENTITÉ UNIFIÉE
--    Toute personne possédant un compte de connexion est un
--    « utilisateur ». Les données spécifiques à un rôle sont stockées
--    dans une table dédiée (eleve, enseignant). Cette séparation évite
--    la duplication et permet d'ajouter un rôle sans modifier la table
--    utilisateur.
--
-- B. DÉFENSE EN PROFONDEUR
--    Les règles métier « obligatoires » du solveur d'emploi du temps
--    (un enseignant / une salle / une classe ne peut être à deux
--    endroits à la fois) sont traduites en INDEX UNIQUE au niveau de
--    PostgreSQL. Ainsi, même en cas de bug applicatif, la base refuse
--    un état incohérent.
--
-- C. INTÉGRITÉ RÉFÉRENTIELLE EXPLICITE
--    Chaque clé étrangère déclare explicitement son comportement en
--    cas de suppression :
--      * RESTRICT : refuse la suppression tant qu'il existe des
--        références (protection des données métier).
--      * CASCADE  : supprime les lignes dépendantes (relation de
--        composition : ex. les séances d'une version).
--      * SET NULL : conserve la ligne mais coupe le lien (ex. l'auteur
--        d'une version peut être supprimé sans effacer l'historique).
--
-- D. TYPAGE FORT
--    Les ENUM remplacent les chaînes libres pour les domaines fermés
--    (rôles, types de salle, statuts). Cela garantit l'absence de
--    valeurs aberrantes (« admnistrateur », « publiée » mal orthographié)
--    et rend le schéma auto-documenté.
--
-- E. SÉPARATION DES DONNÉES VOLATILES ET STRUCTURELLES
--    Les créneaux (grille horaire) et les programmes (volumes horaires)
--    décrivent la structure pédagogique réutilisable. Les versions et
--    séances capturent des instanciations concrètes de cette structure.
--
-- F. PERFORMANCE / DEVOPS
--    * duree_generation_ms sur « version » permet de détecter une
--      régression de performance entre deux générations (supervision).
--    * Les index secondaires (idx_seance_matiere, idx_seance_creneau,
--      idx_eleve_classe) accélèrent les rapports et jointures fréquents.
--
-- G. ORDRE DE CRÉATION
--    Imposé par les dépendances :
--    types -> utilisateur -> niveau -> classe -> eleve -> matiere
--    -> programme -> enseignant -> salle -> creneau -> version
--    -> seance -> indisponibilite -> remplacement.
-- =====================================================================


-- ---------------------------------------------------------------------
-- TYPES ÉNUMÉRÉS
-- ---------------------------------------------------------------------
-- Ces types définissent des domaines de valeurs fermés. Une fois créés,
-- ils sont réutilisables dans plusieurs tables et garantissent qu'aucune
-- valeur hors nomenclature ne peut être insérée.

-- Rôles (les droits de chacun sont appliqués dans le backend) :
--   administrateur : gère les comptes 'administration'
--   administration : gère élèves, enseignants, salles, créneaux, emplois du temps, remplacements
--   enseignant     : déclare ses indisponibilités et absences, accepte un remplacement
--   eleve          : consultation (compte élève ou parent, mêmes droits)
--
-- Remarque : il n'y a volontairement PAS de rôle 'parent'. Un parent
-- utilise un compte de rôle 'eleve' rattaché à la classe de son enfant
-- (les droits de consultation sont identiques). Cela évite de dupliquer
-- la logique d'affichage de l'emploi du temps.
CREATE TYPE role_utilisateur    AS ENUM ('eleve', 'enseignant', 'administration', 'administrateur');

-- Nature physique d'une salle. Utilisé en correspondance avec
-- matiere.type_salle_requis pour vérifier qu'une séance est planifiée
-- dans un local adapté (un TP de chimie ne peut pas se faire en gymnase).
CREATE TYPE type_salle          AS ENUM ('classe', 'laboratoire', 'informatique', 'gymnase');

-- Découpage de la journée utilisé pour la génération (le solveur peut
-- équilibrer les matières entre matin et après-midi) et pour l'affichage.
CREATE TYPE demi_journee        AS ENUM ('matin', 'apres_midi');

-- Cycle de vie d'une version d'emploi du temps :
--   brouillon : en cours d'édition, invisible des élèves
--   publiee   : visible, une seule à la fois (cf. index partiel uq_version_publiee)
--   archivee  : version historique conservée pour audit, non active
CREATE TYPE statut_version      AS ENUM ('brouillon', 'publiee', 'archivee');

-- Workflow d'un remplacement d'enseignant :
--   en_attente : l'absence est déclarée, aucun remplaçant n'est encore proposé
--   propose    : un remplaçant a été proposé, en attente de réponse
--   accepte    : le remplaçant a accepté, la séance est assurée
--   refuse     : le remplaçant a refusé (il faut en proposer un autre)
--   annule     : le remplacement est annulé (absence levée, séance annulée...)
CREATE TYPE statut_remplacement AS ENUM ('en_attente', 'propose', 'accepte', 'refuse', 'annule');


-- ---------------------------------------------------------------------
-- UTILISATEUR : table commune (identité, connexion, rôle).
-- Les données propres à un rôle sont dans sa table : eleve, enseignant.
-- Les rôles 'administration' et 'administrateur' n'ont pas de données
-- supplémentaires, donc pas de table dédiée.
-- ---------------------------------------------------------------------
-- Cette table ne stocke QUE ce qui est commun à tout compte :
--   * l'authentification (email + hash du mot de passe)
--   * l'identité de base (nom, prénom)
--   * le rôle
--   * l'état d'activation
-- Les données métier (classe de l'élève, volume de service de l'enseignant)
-- sont dans les tables eleve et enseignant : c'est le principe de
-- « table par rôle » (class-table inheritance simplifiée).
CREATE TABLE utilisateur (
    -- Identifiant interne auto-généré. Sert de FK dans eleve, enseignant,
    -- version (auteur), etc.
    id                 INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Identifiant de connexion. UNIQUE : deux comptes ne peuvent partager
    -- le même email. NOT NULL : l'email est obligatoire pour se connecter.
    email              VARCHAR(255) NOT NULL UNIQUE,
    -- Empreinte du mot de passe (bcrypt / argon2). JAMAIS le mot de passe
    -- en clair : la vérification se fait côté backend.
    mot_de_passe_hash  VARCHAR(255) NOT NULL,
    nom                VARCHAR(100) NOT NULL,
    prenom             VARCHAR(100) NOT NULL,
    -- Rôle principal. Pilote les autorisations dans l'application.
    -- Pas de contrainte FK : c'est une ENUM, donc intègre par construction.
    role               role_utilisateur NOT NULL,
    -- Désactivation logique (soft delete) : un compte désactivé ne peut
    -- plus se connecter mais reste présent pour l'historique et l'audit.
    -- Évite les problèmes de suppression en cascade sur les séances/versions.
    actif              BOOLEAN NOT NULL DEFAULT TRUE,
    -- Horodatage de création (UTC + fuseau), utile pour l'audit et les stats.
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ---------------------------------------------------------------------
-- 1. NIVEAU (ex : 1ère année, 2ème année...)
-- ---------------------------------------------------------------------
-- Un niveau est un échelon pédagogique (ex. « 1ère année », « 2ème année »).
-- Il est utilisé pour :
--   * rattacher les classes (une classe appartient à un niveau)
--   * définir le programme (ensemble des matières + volumes horaires)
CREATE TABLE niveau (
    id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Libellé unique du niveau. Pas de doublon possible.
    nom    VARCHAR(50) NOT NULL UNIQUE,
    -- Ordre de tri pour l'affichage (1 = premier niveau, 2 = suivant...).
    -- DEFAULT 0 pour tolérer des niveaux créés sans ordre explicite.
    ordre  SMALLINT NOT NULL DEFAULT 0
);


-- ---------------------------------------------------------------------
-- 2. CLASSE (une classe = un seul groupe)
-- ---------------------------------------------------------------------
-- Une classe est un groupe d'élèves indivisible du point de vue de la
-- planification : à un instant donné, une classe suit UN seul cours.
-- C'est pourquoi la table seance possède la contrainte uq_seance_classe.
CREATE TABLE classe (
    id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Rattachement au niveau. RESTRICT : impossible de supprimer un
    -- niveau tant qu'il contient des classes (protection métier).
    niveau_id  INT NOT NULL REFERENCES niveau(id) ON DELETE RESTRICT,
    -- Nom lisible (ex. « 1A », « 2B »). Non unique globalement : deux
    -- niveaux différents peuvent avoir une classe « A ».
    nom        VARCHAR(50) NOT NULL,
    -- Nombre d'élèves inscrits. Optionnel : peut être inconnu avant la
    -- rentrée. La contrainte CHECK impose une valeur strictement positive
    -- ou NULL. REMARQUE : ce champ est purement descriptif — aucun
    -- contrôle automatique n'est câblé entre effectif et salle.capacite
    -- dans ce schéma (c'est au solveur/backend de le faire).
    effectif   SMALLINT CHECK (effectif IS NULL OR effectif > 0),
    -- Unicité du nom DANS un niveau : (niveau, nom) forme la clé métier.
    UNIQUE (niveau_id, nom)
);


-- ---------------------------------------------------------------------
-- ELEVE (données propres au rôle 'eleve' ; identité et connexion dans utilisateur)
-- Chaque élève est affecté à une classe : c'est elle qui détermine
-- l'emploi du temps affiché.
-- ---------------------------------------------------------------------
-- Cette table matérialise la relation « un utilisateur de rôle eleve a
-- des données supplémentaires ». L'avantage par rapport à un simple
-- champ classe_id dans utilisateur :
--   * on n'ajoute pas de colonnes NULL aux autres rôles
--   * on peut enrichir l'élève (date de naissance, tuteur...) sans
--     toucher à la table utilisateur
--   * une FK garantit qu'un eleve a TOUJOURS une classe (NOT NULL)
CREATE TABLE eleve (
    id              INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Lien 1-1 avec utilisateur. UNIQUE : un utilisateur = au plus un élève.
    -- NOT NULL : un eleve ne peut exister sans compte.
    -- RESTRICT : impossible de supprimer un utilisateur encore élève
    -- (il faut d'abord traiter ses données pédagogiques).
    utilisateur_id  INT NOT NULL UNIQUE REFERENCES utilisateur(id) ON DELETE RESTRICT,
    -- Classe de l'élève. NOT NULL : tout élève DOIT avoir une classe
    -- (c'est elle qui détermine l'emploi du temps affiché).
    -- RESTRICT : impossible de supprimer une classe encore peuplée.
    classe_id       INT NOT NULL REFERENCES classe(id) ON DELETE RESTRICT
);

-- Index sur classe_id : accélère les requêtes du type « élèves de la
-- classe X » (listes d'appel, exports, affichage d'emploi du temps par
-- classe). Cet index est indispensable car la FK ci-dessus ne crée pas
-- automatiquement d'index sur la colonne référençante en PostgreSQL.
CREATE INDEX idx_eleve_classe ON eleve (classe_id);


-- ---------------------------------------------------------------------
-- 3. MATIERE
-- "exigeante" sert à la préférence "matières exigeantes plutôt le matin"
-- "type_salle_requis" : une matière de labo exige une salle de labo, etc.
-- ---------------------------------------------------------------------
-- Référentiel des matières enseignées dans l'école.
-- Une matière est réutilisée par plusieurs niveaux (via programme) et
-- plusieurs enseignants (via enseignant_matiere).
CREATE TABLE matiere (
    id                 INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Code court stable (ex. "MATH", "PHY-CHI"). UNIQUE : sert de clé
    -- métier lisible dans les imports/exports et les logs.
    code               VARCHAR(20) NOT NULL UNIQUE,
    -- Nom complet lisible. UNIQUE pour éviter les doublons de libellé
    -- (ex. « Mathématiques » et « Maths »).
    nom                VARCHAR(100) NOT NULL UNIQUE,
    -- Marqueur booléen : la matière est-elle « exigeante » (demande
    -- beaucoup de concentration) ? Utilisé par la préférence
    -- MATIERES_EXIGEANTES_MATIN du solveur. DEFAULT FALSE : par défaut,
    -- une matière n'est pas considérée comme exigeante.
    exigeante          BOOLEAN NOT NULL DEFAULT FALSE,
    -- Type de salle imposé par la matière. Le solveur s'en sert pour
    -- n'affecter que des salles compatibles (ex. une matière 'laboratoire'
    -- ne peut pas être planifiée en 'gymnase'). DEFAULT 'classe' : choix
    -- conservateur pour la majorité des matières.
    type_salle_requis  type_salle NOT NULL DEFAULT 'classe'
);


-- Volume horaire hebdomadaire d'une matière pour un niveau
-- ---------------------------------------------------------------------
-- Le programme est le « contrat pédagogique » : combien d'heures de
-- chaque matière doivent être placées chaque semaine, pour chaque niveau.
-- C'est la contrainte obligatoire VOLUME_HORAIRE du solveur.
CREATE TABLE programme (
    -- CASCADE : si un niveau disparaît, ses lignes de programme aussi
    -- (une ligne de programme n'a aucun sens sans son niveau).
    niveau_id         INT NOT NULL REFERENCES niveau(id)  ON DELETE CASCADE,
    -- Idem pour la matière : si la matière disparaît, on nettoie.
    matiere_id        INT NOT NULL REFERENCES matiere(id) ON DELETE CASCADE,
    -- Nombre d'heures à placer par semaine. CHECK > 0 : on refuse une
    -- ligne de programme à 0 heure (elle serait inutile).
    volume_horaire    SMALLINT NOT NULL CHECK (volume_horaire > 0),
    -- Clé primaire composite : un seul volume par couple (niveau, matière).
    -- Cela interdit d'avoir deux lignes contradictoires pour le même couple.
    PRIMARY KEY (niveau_id, matiere_id)
);


-- ---------------------------------------------------------------------
-- 4. ENSEIGNANT
-- ---------------------------------------------------------------------
-- Fiche métier de l'enseignant. Contrairement à la version précédente
-- du schéma, le nom/prénom/email ne sont PAS dupliqués : ils sont dans
-- la table utilisateur. L'enseignant est donc intrinsèquement lié à un
-- compte de connexion (obligatoire).
CREATE TABLE enseignant (
    id                    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Le nom, le prénom et l'email sont dans utilisateur (pas de doublon)
    -- UNIQUE : un compte ne peut être qu'un seul enseignant.
    -- NOT NULL : un enseignant doit avoir un compte (pour se connecter,
    -- déclarer ses indisponibilités, accepter des remplacements).
    -- RESTRICT : impossible de supprimer un utilisateur encore enseignant.
    utilisateur_id        INT NOT NULL UNIQUE REFERENCES utilisateur(id) ON DELETE RESTRICT,
    -- Charge hebdomadaire maximale (heures de service) : nombre d'heures
    -- que l'enseignant peut assurer par semaine. Sert au solveur pour ne
    -- pas le surcharger. CHECK > 0 : un service nul n'a pas de sens.
    volume_service_hebdo  SMALLINT NOT NULL CHECK (volume_service_hebdo > 0)
);


-- Matières qu'un enseignant peut enseigner
-- ---------------------------------------------------------------------
-- Table de jointure plusieurs-à-plusieurs : un enseignant peut enseigner
-- plusieurs matières, une matière peut être enseignée par plusieurs
-- enseignants. Cette table est référencée par la FK composite de la
-- table seance : cela garantit qu'on ne peut PAS planifier un enseignant
-- sur une matière qu'il n'est pas habilité à enseigner.
CREATE TABLE enseignant_matiere (
    -- CASCADE : si l'enseignant disparaît, ses habilitations aussi.
    enseignant_id  INT NOT NULL REFERENCES enseignant(id) ON DELETE CASCADE,
    -- Idem pour la matière.
    matiere_id     INT NOT NULL REFERENCES matiere(id)    ON DELETE CASCADE,
    -- Clé primaire composite : une habilitation = un couple unique.
    PRIMARY KEY (enseignant_id, matiere_id)
);


-- ---------------------------------------------------------------------
-- 5. SALLE
-- ---------------------------------------------------------------------
-- Référentiel des salles physiques. Le type de salle est utilisé par le
-- solveur pour vérifier la compatibilité avec matiere.type_salle_requis.
CREATE TABLE salle (
    id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Nom d'identification unique (ex. « Amphi A », « Labo 3 »).
    nom       VARCHAR(50) NOT NULL UNIQUE,
    -- Nature de la salle (classe, laboratoire, informatique, gymnase).
    type      type_salle NOT NULL,
    -- Capacité d'accueil. Optionnel : peut être inconnu. REMARQUE :
    -- comme classe.effectif, ce champ n'est PAS vérifié automatiquement
    -- par la base — c'est au solveur/backend d'imposer « capacite >= effectif ».
    capacite  SMALLINT CHECK (capacite IS NULL OR capacite > 0)
);


-- ---------------------------------------------------------------------
-- 6. CRENEAU (la "journée type" : heures de cours, pauses, demi-journées)
-- jour : 1 = lundi ... 7 = dimanche (norme ISO). L'école peut n'utiliser
-- que dimanche-jeudi : il suffit de ne créer des créneaux que pour ces jours.
-- ---------------------------------------------------------------------
-- Le créneau est la brique temporelle de base. Il décrit une « case »
-- de la grille horaire hebdomadaire (ex. lundi 08:00-09:00, ordre 1).
-- Une séance vient « remplir » un créneau. La grille est réutilisée
-- chaque semaine : il y a donc peu de créneaux (typiquement 30 à 50).
CREATE TABLE creneau (
    id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Jour de la semaine (1 = lundi ... 7 = dimanche). CHECK entre 1 et 7
    -- pour éviter les valeurs aberrantes (0, 8, -1...).
    jour         SMALLINT NOT NULL CHECK (jour BETWEEN 1 AND 7),
    heure_debut  TIME NOT NULL,
    heure_fin    TIME NOT NULL,
    -- Rang du créneau dans la journée : 1 = 1re heure, 2 = 2e heure...
    -- Sert au solveur pour détecter les heures consécutives.
    ordre        SMALLINT NOT NULL CHECK (ordre > 0),   -- 1re, 2e, 3e heure de la journée
    -- Un créneau de pause n'accueille aucune séance. Il reste utile pour
    -- représenter visuellement les récréations / repas et pour découper
    -- la journée en blocs.
    est_pause    BOOLEAN NOT NULL DEFAULT FALSE,
    -- Matin ou après-midi : utilisé par les préférences du solveur
    -- (ex. « matières exigeantes le matin ») et pour l'affichage.
    demi_journee demi_journee NOT NULL,
    -- Cohérence temporelle : l'heure de fin doit être strictement après
    -- l'heure de début (refuse un créneau à durée nulle ou négative).
    CHECK (heure_fin > heure_debut),
    -- Un créneau ne peut débuter deux fois à la même heure le même jour.
    -- Cela évite les chevauchements temporels.
    UNIQUE (jour, heure_debut),
    -- ... ni porter deux fois le même rang dans une même journée.
    -- Cela garantit que l'ordre est un identifiant de position unique
    -- au sein d'une journée (essentiel pour le calcul des heures
    -- consécutives par le solveur).
    UNIQUE (jour, ordre)
);


-- ---------------------------------------------------------------------
-- 7. VERSION (un emploi du temps = une version)
-- duree_generation_ms : temps de génération mesuré à chaque version
-- (exigence DevOps : détecter une régression de performance)
-- ---------------------------------------------------------------------
-- Une version est un « snapshot » d'emploi du temps. Toute modification
-- significative (re-génération, correction manuelle) produit une
-- nouvelle version, préservant ainsi l'historique et permettant de
-- revenir à un état antérieur.
CREATE TABLE version (
    id                   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Numéro séquentiel unique, affiché aux utilisateurs (v1, v2, v3...).
    numero               INT NOT NULL UNIQUE,
    -- Description libre : permet de documenter le contexte de la version
    -- (ex. « Version corrigée après absence de M. Dupont »).
    libelle              VARCHAR(150),
    -- Statut dans le workflow de publication. DEFAULT 'brouillon' :
    -- une nouvelle version n'est jamais publiée d'emblée.
    statut               statut_version NOT NULL DEFAULT 'brouillon',
    -- Origine de la version :
    --   'manuel'      : créée / éditée à la main par un administrateur
    --   'automatique' : produite par le moteur de génération
    -- CHECK : impossible de mettre autre chose que ces deux valeurs.
    mode_creation        VARCHAR(20) NOT NULL DEFAULT 'manuel' CHECK (mode_creation IN ('manuel', 'automatique')),
    -- Score de qualité calculé par le solveur (généralement 0..100).
    -- Permet de comparer objectivement deux versions. NUMERIC(6,2) :
    -- jusqu'à 9999.99 avec 2 décimales.
    score_qualite        NUMERIC(6,2),
    -- Durée mesurée de la génération en millisecondes. Sert au DevOps :
    -- une augmentation brutale entre deux versions signale une régression
    -- de performance (alerting possible). CHECK >= 0 pour la cohérence.
    duree_generation_ms  INT CHECK (duree_generation_ms IS NULL OR duree_generation_ms >= 0),
    -- Auteur de la version. SET NULL : si l'utilisateur est supprimé, la
    -- version est conservée sans auteur (historique préservé).
    cree_par             INT REFERENCES utilisateur(id) ON DELETE SET NULL,
    -- Horodatage de création.
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Horodatage de publication. NULL tant que la version n'est pas
    -- publiée, renseigné au moment du passage au statut 'publiee'.
    published_at         TIMESTAMPTZ
);

-- Une seule version publiée à la fois
-- ---------------------------------------------------------------------
-- Index UNIQUE partiel : la contrainte d'unicité ne s'applique QU'AUX
-- lignes dont statut = 'publiee'. Cela permet d'avoir plusieurs versions
-- en brouillon et plusieurs archivées, mais AU PLUS UNE publiée. C'est
-- un invariant fondamental du système (les élèves consultent LA version
-- publiée, pas plusieurs).
CREATE UNIQUE INDEX uq_version_publiee ON version (statut) WHERE statut = 'publiee';


-- ---------------------------------------------------------------------
-- 8. SEANCE (un cours placé dans un créneau)
-- ---------------------------------------------------------------------
-- Plus petite unité de l'emploi du temps. Une séance est une affectation :
--   classe + matière + enseignant + salle + créneau, dans une version.
-- C'est le résultat du travail du solveur (ou de la saisie manuelle).
CREATE TABLE seance (
    id             INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Toutes les séances d'une version disparaissent avec elle : relation
    -- de composition. Supprimer un brouillon ne laisse pas de séances
    -- orphelines.
    version_id     INT NOT NULL REFERENCES version(id) ON DELETE CASCADE,
    -- NOTE sur l'asymétrie des ON DELETE :
    --   classe_id : CASCADE (si la classe disparaît, ses séances n'ont
    --               plus de sens et sont supprimées).
    --   matiere_id, enseignant_id, salle_id, creneau_id : RESTRICT
    --               (ces entités sont partagées et structurantes ; les
    --               supprimer casserait l'historique d'autres séances).
    classe_id      INT NOT NULL REFERENCES classe(id)  ON DELETE CASCADE,
    matiere_id     INT NOT NULL REFERENCES matiere(id) ON DELETE RESTRICT,
    enseignant_id  INT NOT NULL REFERENCES enseignant(id) ON DELETE RESTRICT,
    salle_id       INT NOT NULL REFERENCES salle(id)   ON DELETE RESTRICT,
    creneau_id     INT NOT NULL REFERENCES creneau(id) ON DELETE RESTRICT,

    -- l'enseignant doit être habilité à enseigner cette matière
    -- -----------------------------------------------------------------
    -- FK COMPOSITE : plutôt qu'un simple contrôle applicatif, on délègue
    -- à PostgreSQL la vérification que le couple (enseignant_id,
    -- matiere_id) existe dans enseignant_matiere. Conséquence : il est
    -- physiquement impossible d'insérer une séance avec un enseignant
    -- non habilité pour la matière, même via une requête SQL directe.
    FOREIGN KEY (enseignant_id, matiere_id)
        REFERENCES enseignant_matiere (enseignant_id, matiere_id)
);

-- Contraintes obligatoires "à la fois" : garanties par la base elle-même
-- ---------------------------------------------------------------------
-- Ces trois index UNIQUE traduisent les contraintes OBLIGATOIRES du
-- solveur directement en SQL. Ils portent sur le triplet
-- (version_id, X, creneau_id) : l'unicité est garantie AU SEIN d'une
-- même version. Deux versions différentes peuvent donc planifier le
-- même enseignant / salle / classe sur le même créneau (ce qui est
-- normal : ce sont deux emplois du temps alternatifs).
-- * uq_seance_enseignant : un enseignant ne peut être à deux endroits
--   à la fois, dans la même version.
CREATE UNIQUE INDEX uq_seance_enseignant ON seance (version_id, enseignant_id, creneau_id);
-- * uq_seance_salle : une salle ne peut accueillir deux séances
--   simultanément, dans la même version.
CREATE UNIQUE INDEX uq_seance_salle      ON seance (version_id, salle_id, creneau_id);
-- * uq_seance_classe : une classe ne peut suivre deux cours en même temps,
--   dans la même version.
CREATE UNIQUE INDEX uq_seance_classe     ON seance (version_id, classe_id, creneau_id);

-- Index pour les consultations et les statistiques
-- ---------------------------------------------------------------------
-- Ces index ne contraignent rien : ils accélèrent uniquement les
-- requêtes fréquentes (jointures, agrégations). Utile pour :
--   * idx_seance_matiere : statistiques par matière (volume horaire
--     réellement placé, répartition dans la semaine...)
--   * idx_seance_creneau : vue par créneau (planning d'une salle, d'un
--     enseignant à une heure donnée...)
CREATE INDEX idx_seance_matiere ON seance (matiere_id);
CREATE INDEX idx_seance_creneau ON seance (creneau_id);


-- ---------------------------------------------------------------------
-- 9. INDISPONIBILITE (déclarée par l'enseignant)
-- ---------------------------------------------------------------------
-- Créneaux où un enseignant ne peut PAS être planifié (réunion, formation,
-- temps partiel, contrainte personnelle...). Alimente la contrainte
-- obligatoire DISPONIBILITE du solveur : aucune séance ne doit être
-- affectée à un enseignant sur un créneau qu'il a déclaré indisponible.
CREATE TABLE indisponibilite (
    id             INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- CASCADE : si l'enseignant est supprimé, ses indisponibilités aussi.
    enseignant_id  INT NOT NULL REFERENCES enseignant(id) ON DELETE CASCADE,
    -- CASCADE : si le créneau disparaît (refonte de la grille horaire),
    -- les indisponibilités associées n'ont plus de sens.
    creneau_id     INT NOT NULL REFERENCES creneau(id)    ON DELETE CASCADE,
    -- Raison libre (facultatif). Ne sert qu'à l'affichage / à l'information.
    motif          VARCHAR(255),
    -- Un enseignant ne peut déclarer qu'une seule fois le même créneau
    -- indisponible (pas de doublons inutiles).
    UNIQUE (enseignant_id, creneau_id)
);

-- NB : l'entité CONTRAINTE n'a pas de table. Les règles (obligatoires et
-- préférences, avec leurs poids) sont définies dans le code du backend.
-- ---------------------------------------------------------------------
-- Conséquence de ce choix de conception :
--   * Les règles ne sont PAS paramétrables à chaud depuis l'interface :
--     modifier un poids ou désactiver une préférence nécessite un
--     redéploiement du backend.
--   * En contrepartie, le schéma est plus simple (pas de table à gérer,
--     pas de jointure pour le solveur) et les règles sont versionnées
--     avec le code (Git).
--   * Le saut de numérotation 9 -> 11 ci-dessous est un rappel visuel
--     que la section 10 (contrainte) a été volontairement retirée.


-- ---------------------------------------------------------------------
-- 11. REMPLACEMENT (enseignant absent, remplaçant proposé)
-- Une séance est hebdomadaire : l'absence concerne une date précise.
-- ---------------------------------------------------------------------
-- Gère les absences ponctuelles d'enseignants. La séance hebdomadaire
-- n'est PAS modifiée : on crée une ligne de remplacement pour la date
-- précise de l'absence. Cela préserve l'emploi du temps standard tout
-- en traçant l'événement.
CREATE TABLE remplacement (
    id                       INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Séance concernée. CASCADE : si la séance est supprimée (re-génération
    -- complète de la version), le remplacement associé aussi.
    seance_id                INT NOT NULL REFERENCES seance(id) ON DELETE CASCADE,
    -- Date précise de l'absence (≠ jour du créneau : on gère un cas réel
    -- daté, pas un motif récurrent).
    date_absence             DATE NOT NULL,
    -- Enseignant titulaire qui sera absent ce jour-là.
    -- RESTRICT : impossible de supprimer un enseignant qui a des absences
    -- enregistrées (traçabilité).
    enseignant_absent_id     INT NOT NULL REFERENCES enseignant(id) ON DELETE RESTRICT,
    -- Enseignant remplaçant proposé. NULL tant qu'aucun n'a été trouvé :
    -- c'est le cas initial (statut 'en_attente').
    -- RESTRICT : impossible de supprimer un enseignant qui assure des
    -- remplacements (historique).
    enseignant_remplacant_id INT REFERENCES enseignant(id) ON DELETE RESTRICT,
    -- Raison de l'absence (facultatif) : maladie, formation, congé...
    motif                    VARCHAR(255),
    -- État du workflow. DEFAULT 'en_attente' : une absence est d'abord
    -- déclarée sans remplaçant, puis un remplaçant est proposé (statut
    -- 'propose'), et enfin accepté ou refusé.
    statut                   statut_remplacement NOT NULL DEFAULT 'en_attente',
    -- Horodatage de création de la ligne.
    created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Un enseignant ne peut pas se remplacer lui-même (garde-fou métier).
    CHECK (enseignant_remplacant_id IS NULL OR enseignant_remplacant_id <> enseignant_absent_id),
    -- Une seule ligne de remplacement par séance et par date : impossible
    -- de déclarer deux fois la même absence sur la même séance.
    UNIQUE (seance_id, date_absence)
);