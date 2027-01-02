# Vidéos des fonctionnalités

Chaque vidéo est filmée dans la vraie application, avec une base de démonstration. Les légendes
sont affichées à l'écran. Les fichiers `.webm` se lisent dans Chrome, Edge, Firefox ou VLC.
Depuis GitHub, téléchargez-les avec le bouton « Download raw file ».

| Vidéo | Cahier des charges |
|---|---|
| [01 – Connexion et rôles](01-connexion-et-roles.webm) | Acteurs et droits, indisponibilités de l'enseignant |
| [02 – Référentiels](02-referentiels.webm) | Niveaux, classes, matières et volumes, enseignants, salles, journée type |
| [03 – Contraintes et génération](03-contraintes-et-generation.webm) | Préférences, score de qualité, génération automatique, temps mesuré |
| [04 – Édition manuelle](04-edition-manuelle.webm) | Glisser-déposer, contraintes obligatoires, volume horaire |
| [05 – Publication et versions](05-publication-et-versions.webm) | Publication, historique, comparaison, publication refusée |
| [06 – Remplacements](06-remplacements.webm) | Absence, remplaçants disponibles, notification de la classe |
| [07 – Consultation et exports](07-consultation-et-exports.webm) | Parent et direction, impression, PDF, Excel, ICS |
| [08 – Statistiques](08-statistiques.webm) | Charge des enseignants, occupation des salles, heures creuses |

## Refaire les vidéos

Le script `enregistrer.mjs` pilote Chrome et refait les vidéos après une évolution de l'interface.
Il écrit dans la base : utilisez une base neuve remplie avec `npm run db:seed`.

Depuis un dossier temporaire, avec l'application lancée sur http://localhost:8080 :

```powershell
npm install playwright-core
npx playwright-core install ffmpeg
Copy-Item <projet>\docs\videos\enregistrer.mjs .
node enregistrer.mjs
```

`node enregistrer.mjs 04 05` ne refait que ces vidéos. 04 a besoin du brouillon créé par 03 ;
01, 06, 07 et 08, de la version publiée par 05. Variables facultatives : `SITE` (adresse de l'application),
`SORTIE` (dossier des vidéos), `NAVIGATEUR` (`msedge` au lieu de `chrome`).
