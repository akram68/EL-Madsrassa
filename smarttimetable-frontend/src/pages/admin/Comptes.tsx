import { useState } from 'react';
import { KeyRound, Pencil, Plus, Power } from 'lucide-react';
import { useApi, useGet, useReferentiel, useUtilisateurs } from '@/api/hooks';
import { DataTable } from '@/components/DataTable';
import { Confirm, Form, PageHeader } from '@/components/common';
import { Badge, Button, Dialog, Select } from '@/components/ui';
import { compteSchema, identiteSchema } from '@/lib/schemas';
import { ROLE_LABELS } from '@/lib/constants';
import { z } from 'zod';
import type { Eleve, Utilisateur } from '@/types';

/** Gestion de comptes, partagée entre administrateur et administration. */
export function GestionComptes({ titre, roles }: { titre: string; roles: Exclude<Utilisateur['role'], 'administrateur'>[] }) {
  const { data, isLoading } = useUtilisateurs();
  const { data: ref } = useReferentiel();
  const avecEleves = roles.includes('eleve');
  const { data: eleves = [] } = useGet<(Eleve & { nom: string; prenom: string })[]>('/eleves', avecEleves);
  const api = useApi<{ mot_de_passe?: string }>();
  const [actif, setActif] = useState('tous');
  const [role, setRole] = useState('tous');
  const [edit, setEdit] = useState<Utilisateur | 'nouveau' | null>(null);
  const [temp, setTemp] = useState<string | null>(null);
  const rows = data?.filter((u) => (actif === 'tous' || u.actif === (actif === 'actif')) && (role === 'tous' || u.role === role));
  const creation = edit === 'nouveau';
  const parent = !creation && edit?.role === 'parent';
  const enfants = z.array(z.coerce.number());
  const schema = creation
    ? compteSchema
      .extend({
        role: z.string().refine((v) => (roles as string[]).includes(v), 'Choisissez un rôle'),
        classe_id: z.preprocess((v) => v || undefined, z.coerce.number().optional()),
        eleve_ids: enfants.optional(),
      })
      .refine((v) => v.role !== 'eleve' || v.classe_id, { path: ['classe_id'], message: 'Classe obligatoire pour un élève' })
      .refine((v) => v.role !== 'parent' || v.eleve_ids?.length, { path: ['eleve_ids'], message: 'Choisissez au moins un enfant' })
    : parent ? identiteSchema.extend({ eleve_ids: enfants.min(1, 'Choisissez au moins un enfant') }) : identiteSchema;
  const label = 'Nouveau compte';
  const champEnfants = {
    name: 'eleve_ids', label: creation ? 'Enfants (parent uniquement)' : 'Enfants', type: 'multi' as const,
    options: eleves.map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom} · ${ref?.classes.find((c) => c.id === e.classe_id)?.nom ?? ''}` })),
  };
  const nouveau = <Button onClick={() => setEdit('nouveau')}><Plus size={16} />{label}</Button>;

  return (
    <>
      <PageHeader title={titre}>{nouveau}</PageHeader>
      <DataTable rows={rows} loading={isLoading} action={nouveau}
        toolbar={<>
          <Select label="Filtre actif" value={actif} onChange={setActif} options={[{ value: 'tous', label: 'Tous les statuts' }, { value: 'actif', label: 'Actifs' }, { value: 'inactif', label: 'Inactifs' }]} />
          <Select label="Filtre rôle" value={role} onChange={setRole} options={[{ value: 'tous', label: 'Tous les rôles' }, ...roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))]} />
        </>}
        columns={[
          { header: 'Nom', value: (u) => u.nom }, { header: 'Prénom', value: (u) => u.prenom }, { header: 'Email', value: (u) => u.email },
          { header: 'Rôle', value: (u) => ROLE_LABELS[u.role] },
          { header: 'Statut', value: (u) => (u.actif ? 'Actif' : 'Inactif'), cell: (u) => <Badge tone={u.actif ? 'green' : 'gray'}>{u.actif ? 'Actif' : 'Inactif'}</Badge> },
          { header: 'Actions', cell: (u) => (
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" aria-label="Modifier" title="Modifier" onClick={() => setEdit(u)}><Pencil size={15} /></Button>
              <Confirm title="Réinitialiser le mot de passe ?" description={u.email}
                onConfirm={() => api.mutate({ method: 'post', url: `/utilisateurs/${u.id}/reset-password`, succes: 'Mot de passe réinitialisé' }, { onSuccess: (d) => setTemp(d.mot_de_passe ?? null) })}
                trigger={(open) => <Button variant="ghost" size="icon" aria-label="Réinitialiser le mot de passe" title="Réinitialiser le mot de passe" onClick={open}><KeyRound size={15} /></Button>} />
              <Confirm title={u.actif ? 'Désactiver ce compte ?' : 'Réactiver ce compte ?'} description={u.email}
                onConfirm={() => api.mutate({ method: 'patch', url: `/utilisateurs/${u.id}/actif`, data: { actif: !u.actif }, succes: 'Compte mis à jour' })}
                trigger={(open) => <Button variant="ghost" size="icon" aria-label={u.actif ? 'Désactiver' : 'Activer'} title={u.actif ? 'Désactiver' : 'Activer'} onClick={open}><Power size={15} /></Button>} />
            </div>
          ) },
        ]} />
      <Dialog open={!!edit} onOpenChange={() => setEdit(null)} title={creation ? label : 'Modifier le compte'}>
        {edit && <Form schema={schema} defaults={creation ? {} : (edit as Utilisateur)}
          fields={[
            { name: 'nom', label: 'Nom' }, { name: 'prenom', label: 'Prénom' }, { name: 'email', label: 'Email', type: 'email' },
            ...(creation ? [{ name: 'mot_de_passe', label: 'Mot de passe temporaire', type: 'password' as const }] : []),
            ...(creation ? [{ name: 'role', label: 'Rôle', type: 'select' as const, options: roles.map((r) => ({ value: r, label: ROLE_LABELS[r] })) }] : []),
            ...(creation && avecEleves ? [{ name: 'classe_id', label: 'Classe (élève uniquement)', type: 'select' as const, options: ref?.classes.map((c) => ({ value: c.id, label: c.nom })) ?? [] }] : []),
            ...((creation && avecEleves) || parent ? [champEnfants] : []),
          ]}
          onSubmit={async (v) => {
            await api.mutateAsync(creation
              ? { method: 'post', url: '/utilisateurs', data: v, succes: 'Compte créé' }
              : { method: 'put', url: `/utilisateurs/${(edit as Utilisateur).id}`, data: v, succes: 'Compte modifié' });
            setEdit(null);
          }} />}
      </Dialog>
      <Dialog open={!!temp} onOpenChange={() => setTemp(null)} title="Mot de passe temporaire" description="Affiché une seule fois. Transmettez-le à l’utilisateur.">
        <code className="block select-all rounded bg-subtle p-3">{temp}</code>
      </Dialog>
    </>
  );
}

export default function Comptes() {
  return <GestionComptes titre="Comptes administration et direction" roles={['administration', 'direction']} />;
}
