
# SmartTimetable

Application web intelligente de gestion et de génération
automatique des emplois du temps scolaires.

```text
SmartTimetable/
│
├── smarttimetable-frontend/ # Application frontend React
├── server/                 # API backend Node.js / Express (et ses tests)
├── database/
│   ├── schema.sql          # Schéma complet de la base
│   └── migrations/         # Scripts SQL appliqués au démarrage
├── client/                 # Ancien frontend, qui n'est plus déployé
├── docs/videos/            # Démonstration filmée de chaque fonctionnalité
├── .github/
│   └── workflows/
│       └── ci.yml          # Pipeline CI/CD
│
├── docker-compose.yml      # Orchestration des services
├── .env.example            # Exemple de configuration
├── .gitignore
└── README.md
```

Faciliter la gestion des établissements scolaires en permettant
la gestion des classes, enseignants, matières, salles et emplois
du temps hebdomadaires.

L'application est composée de trois services :

| Service | Technologie | Port |
|---|---|---|
| Frontend | React + Nginx | 8080 |
| Backend | Node.js + Express | 3000 |
| Database | PostgreSQL 17 | 5434 |

Le frontend communique avec le backend via `/api`.
Le backend communique avec PostgreSQL via le réseau Docker interne.

Un volume Docker nommé `postgres_data` permet de conserver les données PostgreSQL.

## 5. Prérequis

Pour lancer le projet :

- Docker Desktop
- Docker Compose
- Git (facultatif pour le lancement depuis Docker Hub)

Docker Desktop doit être démarré avant l'exécution des commandes.

## 6. Installation et lancement

### Étape 1 : récupérer le projet

```powershell
git clone https://github.com/akram68/EL-Madsrassa.git
cd EL-Madsrassa
```

### Étape 2 : configurer les variables d'environnement

Créer le fichier `.env` à partir du modèle :

```powershell
Copy-Item .env.example .env
```

Modifier ensuite le fichier `.env` et définir un mot de passe PostgreSQL robuste.

Variables nécessaires :

```env
POSTGRES_DB=smarttimetable
POSTGRES_USER=smarttimetable
POSTGRES_PASSWORD=CHANGE_ME
JWT_SECRET=
```

`JWT_SECRET` signe les sessions de connexion. Si elle reste vide, les utilisateurs sont déconnectés
à chaque redémarrage. Pour en créer une :

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Ne jamais publier le fichier `.env` sur GitHub.

### Étape 3 : construire et démarrer l'application

```powershell
docker compose up -d --build
```

Les tables sont créées ou mises à jour automatiquement, sans perte de données.

### Étape 4 : ajouter les données et les comptes de démonstration (facultatif)

```powershell
docker compose exec server npm run db:seed
```

Les comptes sont listés dans `server/README.md`. Leur mot de passe est public : ne les créez pas
sur une installation accessible depuis Internet.

### Étape 5 : vérifier les conteneurs

```powershell
docker compose ps
```

Les trois services doivent être démarrés, et `db` et `server` doivent afficher l'état `healthy`.

## 7. Accès à l'application

Après le démarrage :

- Frontend : http://localhost:8080
- API Backend : http://localhost:3000/api/health
- Vérification PostgreSQL : http://localhost:3000/api/db-health

## 8. Vérification du fonctionnement

Depuis PowerShell :

```powershell
Invoke-WebRequest http://localhost:8080 -UseBasicParsing
```

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

```powershell
Invoke-RestMethod http://localhost:3000/api/db-health
```

Les endpoints de santé permettent de vérifier la disponibilité de l'API et sa connexion à PostgreSQL.

## 9. CI/CD avec GitHub Actions

Le pipeline est défini dans :

`.github/workflows/ci.yml`

Il comporte cinq jobs :

### Frontend checks
- Installation des dépendances avec `npm ci`.
- Tests des règles d'emploi du temps, et de leur parité avec celles de l'API.
- Vérification TypeScript et compilation avec `npm run build`.

### Backend checks
- Installation des dépendances.
- Vérification syntaxique des fichiers JavaScript avec `node --check`.
- Un test unitaire par contrainte d'emploi du temps.
- Tests de l'API sur une base PostgreSQL temporaire.

### Generation performance
- Comparaison du temps de génération avec la version précédente : le job échoue en cas de régression.

### Docker build
- Construction des images du frontend et du backend.
- Démarrage de l'application complète et test d'une connexion.

### Publish images to Docker Hub
Après un push sur la branche `develop`, si les jobs précédents réussissent :
- Connexion à Docker Hub via les secrets GitHub.
- Construction et publication de l'image frontend.
- Construction et publication de l'image backend.
- Publication avec les tags `latest` et le SHA du commit.

## 10. Images Docker Hub

Les images publiées sont :

- Frontend : https://hub.docker.com/r/akk68/smarttimetable-client
- Backend : https://hub.docker.com/r/akk68/smarttimetable-server

## 11. Arrêter l'application

```powershell
docker compose down
```

Les instructions d'installation et de lancement seront
complétées au fur et à mesure du développement.

## Équipe

Projet réalisé par une équipe de 5 étudiants dans le cadre
du module DevOps, année universitaire 2026/2027.


## Thème

Thème 11 : Gestion des emplois du temps d'une école.
