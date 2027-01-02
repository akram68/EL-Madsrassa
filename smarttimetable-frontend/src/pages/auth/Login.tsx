import type { ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { CalendarDays } from 'lucide-react';
import { api, messageErreur } from '@/api/client';
import { useAuth } from '@/stores/authStore';
import { loginSchema } from '@/lib/schemas';
import { HOME } from '@/lib/constants';
import { Form } from '@/components/common';
import { Card } from '@/components/ui';
import type { Utilisateur } from '@/types';

export const AuthCard = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex min-h-screen items-center justify-center p-4">
    <Card className="w-full max-w-sm space-y-4 p-6">
      <div className="flex items-center justify-center gap-2 font-bold text-primary"><CalendarDays /> SmartTimetable</div>
      <h1 className="text-center text-xl font-semibold">{title}</h1>
      {children}
    </Card>
  </div>
);

export function Login() {
  const { role, login } = useAuth();
  if (role) return <Navigate to={HOME[role]} replace />;
  return (
    <AuthCard title="Connexion">
      <Form schema={loginSchema} submitLabel="Se connecter"
        fields={[{ name: 'email', label: 'Email', type: 'email' }, { name: 'mot_de_passe', label: 'Mot de passe', type: 'password' }]}
        onSubmit={async (v) => {
          try {
            const { data } = await api.post<{ token: string; user: Utilisateur }>('/auth/login', v);
            login(data.token, data.user);
          } catch (e) { toast.error(messageErreur(e)); }
        }} />
      <div className="flex justify-between text-sm text-primary">
        <Link to="/mot-de-passe-oublie">Mot de passe oublié</Link>
        <Link to="/register">Créer un compte</Link>
      </div>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const navigate = useNavigate();
  return (
    <AuthCard title="Mot de passe oublié">
      <Form schema={z.object({ email: z.string().email('Email invalide') })} submitLabel="Envoyer le lien"
        fields={[{ name: 'email', label: 'Email', type: 'email' }]}
        onSubmit={async (v) => {
          try {
            await api.post('/auth/forgot-password', v);
            toast.success('Si ce compte existe, un email a été envoyé');
            navigate('/login');
          } catch (e) { toast.error(messageErreur(e)); }
        }} />
      <Link className="block text-center text-sm text-primary" to="/login">Retour à la connexion</Link>
    </AuthCard>
  );
}
