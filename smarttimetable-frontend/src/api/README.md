# API attendue par le frontend

Base : `/api` (ou `VITE_API_URL`). JSON. Authentification : `Authorization: Bearer <JWT>`.
Erreurs : statut HTTP + `{ "message": "..." }` (affiché tel quel à l'utilisateur).
Implémentée dans `server/` (différences notées dans `server/README.md`) et simulée dans `src/mocks/handlers.ts`.

Rôles : **A** administrateur, **G** administration et direction (gestion), **E** enseignant, **L** élève, **P** parent, **\*** connecté.

## Authentification et profil
| Méthode | Route | Rôle | Corps → Réponse |
|---|---|---|---|
| POST | /auth/login | public | `{email, mot_de_passe}` → `{token, user}` ; 401 sinon |
| POST | /auth/register | public | `{nom, prenom, email, mot_de_passe, classe_id}` ; rôle toujours `eleve` |
| POST | /auth/forgot-password | public | `{email}` (réponse identique que le compte existe ou non) |
| GET | /public/classes | public | `[{id, nom}]` |
| PUT | /me | * | `{nom, prenom, email}` → Utilisateur |
| PUT | /me/password | * | `{ancien, nouveau}` |

## Comptes (A : `administration` et `direction` ; G : `enseignant`, `eleve` et `parent`)
| Méthode | Route | Rôle | Corps → Réponse |
|---|---|---|---|
| GET | /utilisateurs | A, G | Utilisateur[] (sans hash), avec `eleve_ids` pour un parent |
| POST | /utilisateurs | A, G | `{nom, prenom, email, mot_de_passe, role, classe_id?, eleve_ids?}` |
| PUT | /utilisateurs/:id | A, G | `{nom, prenom, email, eleve_ids?}` |
| PATCH | /utilisateurs/:id/actif | A, G | `{actif}` |
| POST | /utilisateurs/:id/reset-password | A, G | → `{mot_de_passe}` temporaire |
| GET | /audit | A | EntreeAudit[] |

## Référentiels
| Méthode | Route | Rôle | Corps → Réponse |
|---|---|---|---|
| GET | /referentiel | * | `{niveaux, classes, matieres, programmes, enseignants, salles, creneaux, indisponibilites, contraintes}` (données filtrées hors G) |
| POST, PUT, DELETE | /niveaux, /classes, /matieres, /salles, /creneaux, /enseignants (`/:id`) | G | colonnes du schéma ; `enseignants` porte `matiere_ids` |
| PUT | /contraintes/:id | G | `{poids, active}` ; 409 pour une contrainte obligatoire |
| PUT | /programmes | G | `{niveau_id, matiere_id, volume_horaire}` (0 = suppression) |
| GET | /eleves | G | Eleve + nom, prenom, email |
| PATCH | /eleves/:id | G | `{classe_id}` |
| POST | /eleves/import | G | `{lignes:[{nom, prenom, email, classe}]}` → `{crees, erreurs}` |

## Emplois du temps
| Méthode | Route | Rôle | Corps → Réponse |
|---|---|---|---|
| GET | /versions | G | Version[], avec `nb_seances` et `ralentissement` (rapport avec le temps habituel, ou null) |
| POST | /versions | G | `{mode_creation, libelle}` → Version (génère si `automatique`) |
| POST | /versions/:id/dupliquer, /publier, /archiver | G | publier archive l'ancienne ; 409 si volume incomplet ou indisponibilité violée |
| DELETE | /versions/:id | G | brouillon uniquement |
| GET, POST | /versions/:id/seances | G | Seance[] / Seance (409 si conflit) |
| PUT, DELETE | /seances/:id | G | brouillon uniquement |
| GET | /me/emploi-du-temps | E, L, P | `{version, seances}` (publiée, filtrée) ; `?eleve_id=` pour un parent |
| GET | /me/enfants | P | `[{id, classe_id, nom, prenom, classe}]` |
| PUT | /me/indisponibilites | E | `{items:[{creneau_id, motif}]}` (remplace tout) |

## Remplacements et notifications
| Méthode | Route | Rôle | Corps → Réponse |
|---|---|---|---|
| GET | /remplacements | G, E | Remplacement + `seance` |
| POST | /remplacements | G, E | `{seance_id, date_absence, motif}` |
| GET | /remplacements/:id/candidats | G | Enseignant + `charge` |
| PATCH | /remplacements/:id | G, E | `{action: proposer\|annuler\|accepter\|refuser, enseignant_id?}` |
| GET | /remplacements/:id/notifications | G | Notification + `destinataire` |
| GET | /notifications | * | Notification[] |
| POST | /notifications/lues | * | marque tout comme lu |
