import { useState } from 'react';
import { useApi } from '@/api/hooks';
import { useAuth } from '@/stores/authStore';
import { identiteSchema, passwordSchema } from '@/lib/schemas';
import { Form, PageHeader } from '@/components/common';
import { Card } from '@/components/ui';
import type { Utilisateur } from '@/types';

export default function Profil() {
  const { user, setUser } = useAuth();
  const api = useApi<Utilisateur>();
  const [reset, setReset] = useState(0);
  // Un élève ne modifie que son email et son mot de passe.
  const eleve = user!.role === 'eleve';
  return (
    <>
      <PageHeader title="Mon profil" />
      <div className="grid max-w-3xl items-start gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Informations</h2>
          {eleve && <p className="mb-3 text-sm text-muted">{user!.prenom} {user!.nom}</p>}
          <Form schema={eleve ? identiteSchema.pick({ email: true }) : identiteSchema} defaults={user!}
            fields={[...(eleve ? [] : [{ name: 'nom', label: 'Nom' }, { name: 'prenom', label: 'Prénom' }]), { name: 'email', label: 'Email', type: 'email' as const }]}
            onSubmit={async (v) => setUser(await api.mutateAsync({ method: 'put', url: '/me', data: { ...user, ...v }, succes: 'Profil mis à jour' }))} />
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Mot de passe</h2>
          <Form key={reset} schema={passwordSchema}
            fields={[{ name: 'ancien', label: 'Mot de passe actuel', type: 'password' }, { name: 'nouveau', label: 'Nouveau', type: 'password' }, { name: 'confirmation', label: 'Confirmation', type: 'password' }]}
            onSubmit={async (v) => { await api.mutateAsync({ method: 'put', url: '/me/password', data: v, succes: 'Mot de passe modifié' }); setReset(reset + 1); }} />
        </Card>
      </div>
    </>
  );
}
