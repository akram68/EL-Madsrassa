import { GestionComptes } from '@/pages/admin/Comptes';

export default function Utilisateurs() {
  return <GestionComptes titre="Utilisateurs" roles={['enseignant', 'eleve', 'parent']} />;
}
