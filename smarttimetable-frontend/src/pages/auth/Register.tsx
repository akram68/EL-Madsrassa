import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { api, messageErreur } from '@/api/client';
import { useGet } from '@/api/hooks';
import { registerSchema } from '@/lib/schemas';
import { Form } from '@/components/common';
import { AuthCard } from './Login';

export default function Register() {
  const navigate = useNavigate();
  const { data: classes } = useGet<{ id: number; nom: string }[]>('/public/classes');
  return (
    <AuthCard title="Créer un compte">
      <Form schema={registerSchema} defaults={{ role: 'eleve' }} submitLabel="S’inscrire"
        fields={[
          { name: 'nom', label: 'Nom' }, { name: 'prenom', label: 'Prénom' },
          { name: 'email', label: 'Email', type: 'email' },
          { name: 'mot_de_passe', label: 'Mot de passe', type: 'password' },
          { name: 'confirmation', label: 'Confirmation', type: 'password' },
          { name: 'role', label: 'Rôle', type: 'select', options: [{ value: 'eleve', label: 'Élève / Parent' }] },
          { name: 'classe_id', label: 'Classe', type: 'select', options: classes?.map((c) => ({ value: c.id, label: c.nom })) ?? [] },
        ]}
        onSubmit={async ({ confirmation: _c, ...v }) => {
          try {
            await api.post('/auth/register', v);
            toast.success('Compte créé, connectez-vous');
            navigate('/login');
          } catch (e) { toast.error(messageErreur(e)); }
        }} />
      <Link className="block text-center text-sm text-primary" to="/login">J’ai déjà un compte</Link>
    </AuthCard>
  );
}
