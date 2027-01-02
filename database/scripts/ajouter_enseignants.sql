-- =========================================================
-- AJOUTER DES ENSEIGNANTS
-- 1. Modifiez la liste ci-dessous : prénom, nom, email,
--    heures par semaine, matières enseignées.
-- 2. Lancez le script. Il peut être relancé sans risque :
--    un email déjà enregistré n'est pas créé une 2e fois.
--
-- Le compte de connexion est créé SANS mot de passe. Pour en
-- donner un : site > Administration > Utilisateurs >
-- « Réinitialiser le mot de passe ».
-- =========================================================

-- Pour que les accents soient bien lus depuis Windows
SET client_encoding = 'UTF8';

BEGIN;

CREATE TEMP TABLE nouvel_enseignant (
    prenom VARCHAR(100) NOT NULL,
    nom VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    service INTEGER NOT NULL,
    matieres TEXT[] NOT NULL
) ON COMMIT DROP;

INSERT INTO nouvel_enseignant (prenom, nom, email, service, matieres)
VALUES
    ('Lina', 'Mansouri', 'lina.mansouri@example.com', 20, ARRAY['Français', 'Anglais']),
    ('Omar', 'Belkacem', 'omar.belkacem@example.com', 20, ARRAY['Mathématiques']);

-- Le site enregistre les emails en minuscules
UPDATE nouvel_enseignant SET email = lower(email);

-- Arrête tout si une matière est mal écrite ou si l'email est celui d'un autre type de compte
DO $$
DECLARE
    probleme TEXT;
BEGIN
    SELECT string_agg(DISTINCT demandee.nom, ', ') INTO probleme
    FROM nouvel_enseignant, unnest(matieres) AS demandee (nom)
    WHERE NOT EXISTS (SELECT 1 FROM matiere WHERE matiere.nom = demandee.nom);
    IF probleme IS NOT NULL THEN
        RAISE EXCEPTION 'Matière inconnue : %', probleme;
    END IF;

    SELECT string_agg(u.email, ', ') INTO probleme
    FROM nouvel_enseignant JOIN utilisateur u USING (email)
    WHERE u.role <> 'enseignant';
    IF probleme IS NOT NULL THEN
        RAISE EXCEPTION 'Email déjà utilisé par un compte qui n''est pas enseignant : %', probleme;
    END IF;
END $$;

-- Compte de connexion. « ! » ne correspond à aucun mot de passe.
INSERT INTO utilisateur (prenom, nom, email, role, mot_de_passe_hash)
SELECT prenom, nom, email, 'enseignant', '!'
FROM nouvel_enseignant
ON CONFLICT (email) DO NOTHING;

-- Fiche enseignant, liée au compte
INSERT INTO enseignant (prenom, nom, email, volume_service_max, utilisateur_id)
SELECT n.prenom, n.nom, n.email, n.service, u.id
FROM nouvel_enseignant n
JOIN utilisateur u USING (email)
ON CONFLICT (email) DO NOTHING;

-- Matières enseignées
INSERT INTO enseignant_matiere (enseignant_id, matiere_id)
SELECT e.id, m.id
FROM nouvel_enseignant n
JOIN enseignant e USING (email)
JOIN matiere m ON m.nom = ANY (n.matieres)
ON CONFLICT DO NOTHING;

COMMIT;

-- Résultat
SELECT e.id, e.prenom, e.nom, e.email, e.volume_service_max AS heures,
       string_agg(m.nom, ', ' ORDER BY m.nom) AS matieres
FROM enseignant e
LEFT JOIN enseignant_matiere em ON em.enseignant_id = e.id
LEFT JOIN matiere m ON m.id = em.matiere_id
GROUP BY e.id
ORDER BY e.id;
