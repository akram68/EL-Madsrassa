import { Lock } from 'lucide-react';
import { useApi, useReferentiel } from '@/api/hooks';
import { PageHeader } from '@/components/common';
import { Badge, Card, Select, Skeleton, Table } from '@/components/ui';
import type { Contrainte } from '@/types';

const POIDS = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));

export default function Contraintes() {
  const { data: ref } = useReferentiel();
  const api = useApi();
  if (!ref) return <Skeleton className="h-96" />;

  const regler = (c: Contrainte, patch: Partial<Contrainte>) => {
    const { poids, active } = { ...c, ...patch };
    api.mutate({ method: 'put', url: `/contraintes/${c.id}`, data: { poids, active }, succes: 'Contrainte mise à jour' });
  };
  const obligatoires = ref.contraintes.filter((c) => c.type === 'obligatoire');
  const preferences = ref.contraintes.filter((c) => c.type === 'preference');

  return (
    <>
      <PageHeader title="Contraintes" />
      <Card className="mb-4">
        <h2 className="font-semibold">Contraintes de préférence</h2>
        <p className="mb-2 text-sm text-muted">Elles orientent la génération et retirent des points au score. Plus le poids est élevé, plus la règle compte.</p>
        <Table>
          <thead><tr><th>Règle</th><th>Poids</th><th>Active</th></tr></thead>
          <tbody>
            {preferences.map((c) => (
              <tr key={c.id} className={c.active ? undefined : 'opacity-60'}>
                <td><span className="font-medium">{c.nom}</span><span className="block text-muted">{c.description}</span></td>
                <td><Select label={`Poids : ${c.nom}`} value={c.poids} onChange={(v) => regler(c, { poids: Number(v) })} options={POIDS} /></td>
                <td>
                  <input type="checkbox" className="h-4 w-4" aria-label={`Active : ${c.nom}`} checked={c.active} disabled={api.isPending}
                    onChange={(e) => regler(c, { active: e.target.checked })} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card>
        <h2 className="font-semibold">Contraintes obligatoires</h2>
        <p className="mb-2 text-sm text-muted">Toujours appliquées : un cours qui ne les respecte pas est refusé.</p>
        <Table>
          <thead><tr><th>Règle</th><th>État</th></tr></thead>
          <tbody>
            {obligatoires.map((c) => (
              <tr key={c.id}>
                <td><span className="font-medium">{c.nom}</span><span className="block text-muted">{c.description}</span></td>
                <td><Badge tone="green"><Lock size={11} className="mr-1 inline" />Obligatoire</Badge></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
