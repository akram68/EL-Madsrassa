-- =========================================================
-- AJOUTER DES CLASSES
-- 1. Modifiez la liste ci-dessous : nom, niveau, effectif.
-- 2. Lancez le script. Il peut être relancé sans risque :
--    une classe qui existe déjà cette année est ignorée.
-- =========================================================

-- Pour que les accents soient bien lus depuis Windows
SET client_encoding = 'UTF8';

BEGIN;

-- Niveaux utilisés par les classes, créés s'ils n'existent pas
INSERT INTO niveau (nom)
VALUES
    ('Collège'),
    ('Lycée')
ON CONFLICT (nom) DO NOTHING;

-- LEFT JOIN : un niveau mal écrit provoque une erreur au lieu d'être ignoré
INSERT INTO classe (nom, niveau_id, annee_scolaire, effectif)
SELECT nouvelle.nom, niveau.id, '2026/2027', nouvelle.effectif
FROM (
    VALUES
        ('6ème C', 'Collège', 25),
        ('5ème B', 'Collège', 28),
        ('2nde B', 'Lycée', 30)
) AS nouvelle (nom, niveau, effectif)
LEFT JOIN niveau ON niveau.nom = nouvelle.niveau
ON CONFLICT (nom, annee_scolaire) DO NOTHING;

COMMIT;

-- Résultat
SELECT classe.id, classe.nom, niveau.nom AS niveau, classe.effectif, classe.annee_scolaire
FROM classe
JOIN niveau ON niveau.id = classe.niveau_id
ORDER BY niveau.nom, classe.nom;
