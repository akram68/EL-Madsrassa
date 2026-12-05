
# SmartTimetable

Application web de gestion des emplois du temps scolaires. SmartTimetable permet de centraliser la gestion des classes, des matières, des salles et des emplois du temps.

Projet réalisé dans le cadre du module **DevOps**, thème 11, année universitaire 2026/2027.

## 1. Objectifs du projet

L'objectif est de faciliter l'organisation des établissements scolaires grâce à une application web permettant de gérer les ressources nécessaires à la planification des emplois du temps.

## 2. Technologies utilisées

- **Frontend :** React, Vite
- **Backend :** Node.js, Express
- **Base de données :** PostgreSQL 17
- **Conteneurisation :** Docker, Docker Compose
- **CI/CD :** GitHub Actions
- **Publication des images :** Docker Hub
- **Gestion du code source :** Git et GitHub

## 3. Architecture du projet

```text
SmartTimetable/
│
├── client/                 # Application frontend React
├── server/                 # API backend Node.js / Express
├── database/
│   └── migrations/         # Scripts SQL
├── tests/                  # Espace des tests
├── .github/
│   └── workflows/
│       └── ci.yml          # Pipeline CI/CD
│
├── docker-compose.yml      # Orchestration des services
├── .env.example            # Exemple de configuration
├── .gitignore
└── README.md
```

## 4. Architecture Docker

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
```

Ne jamais publier le fichier `.env` sur GitHub.

### Étape 3 : télécharger les images Docker

```powershell
docker compose pull
```

### Étape 4 : démarrer l'application

```powershell
docker compose up -d
```

### Étape 5 : vérifier les conteneurs

```powershell
docker compose ps
```

Les trois services doivent être démarrés et PostgreSQL doit afficher l'état `healthy`.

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

Il comporte quatre jobs :

### Frontend checks
- Installation des dépendances avec `npm ci`.
- Vérification du code avec ESLint.
- Compilation du frontend avec `npm run build`.

### Backend checks
- Installation des dépendances.
- Vérification syntaxique des fichiers JavaScript avec `node --check`.

### Docker build
- Construction de l'image Docker du frontend.
- Construction de l'image Docker du backend.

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

Pour arrêter les conteneurs sans supprimer les données :

```powershell
docker compose down
```

Le volume PostgreSQL est conservé pour les prochains démarrages.

## 12. Équipe

Projet réalisé par une équipe de cinq étudiants :

**Les Masters**

Module : DevOps
Thème 11 : Gestion des emplois du temps d'une école.
Année universitaire : 2026/2027.
