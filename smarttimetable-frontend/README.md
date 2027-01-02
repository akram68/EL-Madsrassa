# SmartTimetable — frontend

Gestion des emplois du temps d'une école. Utilise l'API de `server/`, ou une API simulée par MSW.

## Installation et lancement
Node 20 ou plus. Lancez d'abord l'API (voir `server/README.md`) : `/api` est transmis à
`http://localhost:3000`, ou à l'adresse de la variable `API_URL`.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # règles d'emploi du temps, et parité avec celles de server/
npm run build    # vérification TypeScript + build
```

## Comptes de démo de l'API simulée (mot de passe : `admin123`)
Avec le vrai backend, voir la liste dans `server/README.md`.

| Email | Rôle |
|---|---|
| admin@demo.fr | administrateur |
| administration@demo.fr | administration |
| direction@demo.fr | direction (mêmes droits) |
| enseignant@demo.fr | enseignant (Karim Benali) |
| nadia.cherif@demo.fr | enseignante, pour tester l'acceptation d'un remplacement |
| eleve@demo.fr | élève (classe 1A) |
| parent@demo.fr | parent de cet élève |

Les données du mock sont gardées dans `localStorage` (clé `st-mock-db-v2`). Supprimez-la pour repartir de zéro.

## Travailler sans backend
Créez `.env.local` :
```
VITE_USE_MOCKS=true
```
Endpoints de l'API : `src/api/README.md`.

## Stack
React 18, Vite, TypeScript, React Router 6, Tailwind, composants style shadcn/ui (Radix), TanStack Query,
React Hook Form + Zod, Axios, Zustand, dnd-kit, Recharts, date-fns, sonner, MSW, jsPDF, ExcelJS.

## Structure
```
src/
  api/         client Axios, hooks React Query, documentation des endpoints
  components/  ui/, Layout, DataTable, formulaires, grille hebdomadaire
  lib/         constantes, schémas Zod, règles d'emploi du temps (edt.ts), exports
  mocks/       base en mémoire et handlers MSW
  pages/       auth/, admin/, administration/, enseignant/, eleve/, parent/
  routes/      PrivateRoute, RoleRoute
  stores/      authStore
  types/       types alignés sur schema.sql
```

Écarts avec la convention shadcn : les composants sont regroupés dans `components/ui/index.tsx`
(pas de CLI), et les notifications utilisent sonner à la place du Toast shadcn.

## Écarts entre le cahier des charges et schema.sql (à trancher côté backend)
1. **Journal d'audit, connexions, notifications** : aucune table. Le mock les invente.
2. **Mot de passe oublié / temporaire** : il manque un jeton de réinitialisation et un indicateur
   « doit changer son mot de passe ». L'écran « oublié » n'envoie rien avec le mock.
3. **Inscription libre** : `eleve.classe_id` est obligatoire, donc le formulaire demande la classe.
   N'importe qui peut ainsi s'inscrire dans n'importe quelle classe : prévoir une validation par
   l'administration ou un code d'invitation.
4. **JWT dans localStorage** (demandé) : lisible par tout script en cas de faille XSS.
   Un cookie `HttpOnly` est plus sûr.
5. **Indisponibilités, type de salle, capacité, volume** : non garantis par la base.
   Le backend doit les vérifier (voir `lib/edt.ts`).
6. **Remplacements** : rien n'empêche en base de donner à un remplaçant deux cours au même moment.
   Un refus suivi d'une nouvelle proposition écrase la même ligne (historique perdu).
7. **Suppression d'une version** : les remplacements partent en cascade avec les séances. De plus,
   après publication d'une nouvelle version, les anciens remplacements pointent vers les anciennes séances.

## Limites
- La génération est une heuristique gloutonne : elle peut laisser des heures non placées sur des
  données plus contraintes que la démo.
- Le score (0–100) est une formule du mock, à remplacer par celle du backend.
- Les exports ICS répètent la semaine 30 fois, sans tenir compte des vacances.
