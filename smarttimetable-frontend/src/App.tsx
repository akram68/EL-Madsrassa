import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { PrivateRoute, RoleRoute, RootRedirect } from '@/routes/guards';
import { useAuth } from '@/stores/authStore';
import Layout from '@/components/Layout';
import { Skeleton } from '@/components/ui';
import { ForgotPassword, Login } from '@/pages/auth/Login';
import Register from '@/pages/auth/Register';
import Profil from '@/pages/Profil';

const AdminDashboard = lazy(() => import('@/pages/admin/Dashboard'));
const Comptes = lazy(() => import('@/pages/admin/Comptes'));
const Audit = lazy(() => import('@/pages/admin/Audit'));
const Dashboard = lazy(() => import('@/pages/administration/Dashboard'));
const Referentiels = lazy(() => import('@/pages/administration/Referentiels'));
const Versions = lazy(() => import('@/pages/administration/Versions'));
const Editeur = lazy(() => import('@/pages/administration/Editeur'));
const Comparer = lazy(() => import('@/pages/administration/Comparer'));
const Remplacements = lazy(() => import('@/pages/administration/Remplacements'));
const Utilisateurs = lazy(() => import('@/pages/administration/Utilisateurs'));
const Contraintes = lazy(() => import('@/pages/administration/Contraintes'));
const Statistiques = lazy(() => import('@/pages/administration/Statistiques'));
const ens = () => import('@/pages/enseignant');
const EnsEdt = lazy(() => ens().then((m) => ({ default: m.EmploiDuTemps })));
const Indispos = lazy(() => ens().then((m) => ({ default: m.Indisponibilites })));
const Absences = lazy(() => ens().then((m) => ({ default: m.Absences })));
const EnsRempl = lazy(() => ens().then((m) => ({ default: m.MesRemplacements })));
const EleveEdt = lazy(() => import('@/pages/eleve'));
const ParentEdt = lazy(() => import('@/pages/parent'));

export default function App() {
  const token = useAuth((s) => s.token);
  const qc = useQueryClient();
  // Le cache ne doit jamais passer d'un compte à un autre. On ne vide qu'à la déconnexion :
  // vider au premier rendu annulerait les requêtes des pages publiques (liste des classes).
  const previous = useRef(token);
  useEffect(() => {
    if (previous.current && !token) qc.clear();
    previous.current = token;
  }, [token, qc]);

  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64" /></div>}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route element={<PrivateRoute />}>
          <Route element={<Layout />}>
            <Route path="/" element={<RootRedirect />} />
            <Route path="admin" element={<RoleRoute roles={['administrateur']} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="administrations" element={<Comptes />} />
              <Route path="audit" element={<Audit />} />
              <Route path="profil" element={<Profil />} />
            </Route>
            <Route path="administration" element={<RoleRoute roles={['administration', 'direction']} />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              {['niveaux', 'classes', 'matieres', 'programmes', 'enseignants', 'salles', 'creneaux', 'eleves'].map((t) => (
                <Route key={t} path={t} element={<Referentiels onglet={t} />} />
              ))}
              <Route path="versions" element={<Versions />} />
              <Route path="versions/comparer/:v1/:v2" element={<Comparer />} />
              <Route path="emploi-du-temps/:versionId" element={<Editeur />} />
              <Route path="remplacements" element={<Remplacements />} />
              <Route path="utilisateurs" element={<Utilisateurs />} />
              <Route path="contraintes" element={<Contraintes />} />
              <Route path="statistiques" element={<Statistiques />} />
              <Route path="profil" element={<Profil />} />
            </Route>
            <Route path="enseignant" element={<RoleRoute roles={['enseignant']} />}>
              <Route index element={<Navigate to="emploi-du-temps" replace />} />
              <Route path="emploi-du-temps" element={<EnsEdt />} />
              <Route path="indisponibilites" element={<Indispos />} />
              <Route path="absences" element={<Absences />} />
              <Route path="remplacements" element={<EnsRempl />} />
              <Route path="profil" element={<Profil />} />
            </Route>
            <Route path="eleve" element={<RoleRoute roles={['eleve']} />}>
              <Route index element={<Navigate to="emploi-du-temps" replace />} />
              <Route path="emploi-du-temps" element={<EleveEdt />} />
              <Route path="profil" element={<Profil />} />
            </Route>
            <Route path="parent" element={<RoleRoute roles={['parent']} />}>
              <Route index element={<Navigate to="emploi-du-temps" replace />} />
              <Route path="emploi-du-temps" element={<ParentEdt />} />
              <Route path="profil" element={<Profil />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<RootRedirect />} />
      </Routes>
    </Suspense>
  );
}
