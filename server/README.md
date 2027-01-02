# API SmartTimetable

Express 5 + PostgreSQL 15 ou plus. Le schéma de référence est `database/schema.sql`.

## Démarrer

`server/.env` (non versionné) :

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5434
DB_NAME=smarttimetable
DB_USER=smarttimetable
DB_PASSWORD=...
```

| Commande (dans `server/`) | Effet |
|---|---|
| `npm install` | Installe les dépendances |
| `npm run db:init` | Crée ou met à jour la base avec `database/migrations`, sans perdre de données |
| `npm run db:seed` | Ajoute des données de démonstration si la base est vide |
| `npm run dev` | Lance l'API avec rechargement automatique |
| `npm test` | Lance les tests dans une base temporaire, supprimée à la fin |

`npm test` demande un utilisateur PostgreSQL autorisé à créer des bases, ce qui est le cas
avec `docker-compose.yml`.

Pour faire évoluer la base : ajouter un fichier `database/migrations/00X_....sql` qui peut être
relancé sans risque, et reporter le changement dans `schema.sql`. `npm test` vérifie que les deux
donnent la même base.

Variables facultatives : `ANNEE_SCOLAIRE` (ex. `2026/2027`, calculée par défaut) et `TZ`
(ex. `Africa/Algiers`), utilisée pour les « prochains cours » du tableau de bord.

## Formulaires → API

Les noms des champs sont ceux de `client/src/App.jsx`. Chaque liste déroulante accepte le nom
affiché ou un identifiant (`teacherId`, `subjectId`, `classId`, `roomId`, `absentId`,
`replacementId`), plus sûr en cas d'homonymes.

| Formulaire | Requête | Champs |
|---|---|---|
| `course` | `POST /api/timetable` | `subject`, `className`, `teacher`, `room`, `day`, `time` |
| `classes` | `POST /api/classes` | `name`, `level`, `students`, `teacher` |
| `resources` | `POST /api/resources` | `type`, `name`, `details` |
| `rooms` | `POST /api/rooms` | `name`, `type`, `capacity`, `equipment` |
| `absences` | `POST /api/absences` | `teacher`, `date`, `period`, `reason`, `weekly` (facultatif) |
| `replacements` | `POST /api/replacements` | `absent`, `replacement`, `date`, `className` |
| `constraint` | `POST /api/constraints` | `name`, `category`, `weight`, `detail` |

Une absence vaut pour la date choisie : elle n'empêche pas de planifier un cours hebdomadaire, mais
demande un remplaçant ce jour-là (`affectedSessions` donne le nombre de cours concernés). Avec
`weekly: true`, elle se répète chaque semaine et bloque aussi la planification et la génération.

Format des erreurs : `{ "message": "..." }`, affichable tel quel.

| Code | Signification |
|---|---|
| 400 | Champ manquant ou invalide |
| 404 | Élément introuvable |
| 409 | Conflit : créneau occupé, enseignant indisponible, doublon, élément utilisé |
| 422 | Demande impossible : aucun cours à cette heure, aucun programme défini |
| 503 | Base de données injoignable |

## Autres routes

| Route | Rôle |
|---|---|
| `GET, PUT, DELETE /api/{classes,subjects,teachers,rooms}/:id` | Lire, modifier, supprimer |
| `PUT, DELETE /api/constraints/:id` | Modifier, supprimer |
| `GET, PUT /api/classes/:id/subjects` | Programme : `{ subjects: [{ subject, weeklyHours }] }` |
| `PUT /api/teachers/:id` avec `{ subjects: ["Français"] }` | Matières enseignées |
| `GET /api/levels`, `GET /api/slots` | Niveaux, créneaux horaires |
| `GET /api/timetable?version=&classId=&teacherId=&roomId=` | Cours au format de la grille |
| `PUT /api/timetable/:id` avec `{ day, time }` | Glisser-déposer |
| `DELETE /api/timetable/:id` | Supprimer un cours |
| `POST /api/timetable/generate` | Bouton « Générer » |
| `DELETE /api/absences/:id` | Supprimer une indisponibilité |
| `GET /api/replacements/candidates?absent=&className=&date=` | Remplaçants libres |
| `PATCH /api/replacements/:id` avec `{ status: "Validé" }` | Bouton « Valider » |
| `GET, POST /api/publications` | Historique, publier le brouillon |
| `GET /api/dashboard`, `GET /api/statistics` | Indicateurs |

### Brouillon et version publiée

Les modifications vont toujours dans un brouillon, créé automatiquement à partir de la version
publiée. `GET /api/timetable` renvoie le brouillon s'il existe, sinon la version publiée ;
`?version=published` renvoie celle que voient les enseignants, élèves et parents.
Modifier un cours publié renvoie donc la copie du brouillon, avec un nouvel `id`.

### Génération

Elle complète le volume horaire de chaque classe sans toucher aux cours déjà placés.
`{ "reset": true }` vide d'abord le brouillon. Il faut avoir défini le programme des classes et
les matières des enseignants. Les cours impossibles à placer sont listés dans `unplaced` avec
leur raison. Les règles saisies dans « Contraintes » sont du texte libre : elles sont enregistrées
mais pas interprétées par le générateur.

## Brancher le frontend (`feature/frontend`)

1. Ajouter dans `vite.config.js` : `server: { proxy: { '/api': 'http://localhost:3000' } }`.
   En production, `nginx.conf` redirige déjà `/api`.
2. Envoyer les formulaires avec `Object.fromEntries(new FormData(event.currentTarget))`.
3. Remplir les listes déroulantes et les pages depuis l'API à la place de `mockData.js`.
4. Calculer `color` et `icon` côté client : l'API ne renvoie que des données.
5. Ajouter la saisie du programme des classes et des matières enseignées, absente des
   formulaires actuels et nécessaire à la génération, et une case « Chaque semaine » (`weekly`)
   au formulaire d'indisponibilité.
6. Retirer la colonne « Statut » des indisponibilités, ou l'ajouter au schéma : elle n'existe
   que dans `mockData.js`.
