# API SmartTimetable

Express 5 + PostgreSQL 15 ou plus, utilisée par `smarttimetable-frontend/`.

## Démarrer

`server/.env` (non versionné) :

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5434
DB_NAME=smarttimetable
DB_USER=smarttimetable
DB_PASSWORD=...
JWT_SECRET=...
```

`JWT_SECRET` signe les sessions. Pour en créer un :
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
S'il manque, l'API en invente un à chaque démarrage et tout le monde est déconnecté.

| Commande (dans `server/`) | Effet |
|---|---|
| `npm install` | Installe les dépendances |
| `npm run db:init` | Applique les migrations manquantes, sans perdre de données |
| `npm run db:seed` | Ajoute les données et les comptes de démonstration s'il n'y en a pas |
| `npm run dev` | Lance l'API avec rechargement automatique |
| `npm test` | Lance les tests dans des bases temporaires, supprimées à la fin |

`npm test` demande un utilisateur PostgreSQL autorisé à créer des bases, ce qui est le cas
avec `docker-compose.yml`.

Pour faire évoluer la base : ajouter `database/migrations/00X_....sql` et reporter le changement
dans `schema.sql`. `npm test` vérifie que les deux donnent la même base.

Variable facultative : `ANNEE_SCOLAIRE` (ex. `2026/2027`, calculée par défaut).

## Comptes de démonstration

Mot de passe : `admin123`. Réservés au développement : `db:seed` refuse de les créer avec
`NODE_ENV=production`.

| Email | Rôle |
|---|---|
| `admin@demo.fr` | Administrateur : comptes de l'administration, journal d'audit |
| `administration@demo.fr` | Administration : référentiels, emplois du temps, remplacements |
| `enseignant@demo.fr` | Enseignante (Nadia Benali, mathématiques) |
| `thomas.leroy@example.com` | Enseignant de mathématiques, pour tester un remplacement |
| `eleve@demo.fr` | Élève |

Les autres enseignants se connectent avec l'email affiché dans « Référentiels > Enseignants ».

## Routes

Le contrat complet est dans `smarttimetable-frontend/src/api/README.md`. Différences :

- `POST /auth/forgot-password` répond 501 : aucun service d'email n'est configuré.
  L'administration peut donner un mot de passe temporaire depuis « Utilisateurs ».
- Une classe qui a des séances ne peut pas être supprimée.
- Une absence annulée peut être déclarée à nouveau pour la même séance et la même date.
- Les élèves importés par CSV n'ont pas de mot de passe : il faut le réinitialiser pour chacun.

Erreurs : `{ "message": "..." }`, affichable tel quel. 400 champ invalide, 401 session expirée,
403 rôle insuffisant, 404 introuvable, 409 conflit, 503 base injoignable ou à mettre à jour.

## Organisation

| Dossier | Contenu |
|---|---|
| `src/routes` | Une route par ressource, avec les rôles autorisés |
| `src/services/regles.js` | Règles d'emploi du temps, à garder identiques à `src/lib/edt.ts` du frontend |
| `src/services/generateur.js` | Génération automatique |
| `src/services/auth.js` | Mots de passe (scrypt) et jetons de session (JWT, 8 h) |

La génération fait 30 essais et garde le meilleur : le plus d'heures placées, puis le meilleur
score, avec si possible un seul enseignant par matière dans une classe.

## Limites connues

- Pas de blocage après plusieurs échecs de connexion : à ajouter avant une mise en ligne.
- L'inscription libre permet de choisir n'importe quelle classe.
- Les tables `contrainte`, `classe_matiere` et `disponibilite`, et les champs `equipements`,
  `details` et `enseignant_principal_id`, n'ont pas d'écran dans ce frontend.
