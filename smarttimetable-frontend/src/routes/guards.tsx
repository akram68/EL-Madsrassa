import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/stores/authStore';
import { HOME } from '@/lib/constants';
import type { RoleUtilisateur } from '@/types';

export function PrivateRoute() {
  const token = useAuth((s) => s.token);
  const location = useLocation();
  return token ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />;
}

export function RoleRoute({ roles }: { roles: RoleUtilisateur[] }) {
  const current = useAuth((s) => s.role);
  if (current && roles.includes(current)) return <Outlet />;
  return (
    <div className="py-24 text-center">
      <p className="text-5xl font-bold">403</p>
      <p className="my-3 text-muted">Vous n’avez pas accès à cette page.</p>
      {current && <Link className="text-primary underline" to={HOME[current]}>Retour à mon espace</Link>}
    </div>
  );
}

export function RootRedirect() {
  const role = useAuth((s) => s.role);
  return <Navigate to={role ? HOME[role] : '/login'} replace />;
}
