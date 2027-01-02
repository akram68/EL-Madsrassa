import { useState } from 'react';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useReferentiel, useSeances, useVersions } from '@/api/hooks';
import { TimetableGrid } from '@/components/TimetableGrid';
import { EmptyState, PageHeader } from '@/components/common';
import { Card, Select, Skeleton, Table } from '@/components/ui';
import { matiereColor } from '@/lib/constants';
import { libelleCreneau } from '@/lib/edt';
import { ChargeChart, tauxOccupation } from './Dashboard';

export default function Statistiques() {
  const { data: ref } = useReferentiel();
  const { data: versions } = useVersions();
  const publiee = versions?.find((v) => v.statut === 'publiee');
  const { data: seances } = useSeances(publiee?.id);
  const [niveau, setNiveau] = useState<number>();
  const [qui, setQui] = useState('classe');
  if (!ref || !versions) return <Skeleton className="h-96" />;
  if (!publiee) return <EmptyState message="Publiez une version pour voir les statistiques" />;
  if (!seances) return <Skeleton className="h-96" />;

  const niveauId = niveau ?? ref.niveaux[0]?.id;
  const repartition = ref.programmes.filter((p) => p.niveau_id === niveauId)
    .map((p) => ({ id: p.matiere_id, name: ref.matieres.find((m) => m.id === p.matiere_id)!.nom, value: p.volume_horaire }));
  const libres = ref.creneaux.filter((c) => !c.est_pause);
  const entites = qui === 'classe'
    ? ref.classes.map((c) => ({ id: c.id, nom: c.nom, k: 'classe_id' as const }))
    : ref.enseignants.map((e) => ({ id: e.id, nom: `${e.prenom} ${e.nom}`, k: 'enseignant_id' as const }));

  return (
    <>
      <PageHeader title={`Statistiques — version ${publiee.numero}`} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><h2 className="mb-2 font-semibold">Charge des enseignants</h2><ChargeChart refData={ref} seances={seances} /></Card>
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Répartition des matières</h2>
            <Select label="Niveau" value={niveauId} onChange={(v) => setNiveau(Number(v))} options={ref.niveaux.map((n) => ({ value: n.id, label: n.nom }))} />
          </div>
          <ResponsiveContainer height={260}>
            <PieChart>
              <Pie data={repartition} dataKey="value" nameKey="name" outerRadius={90} label>{repartition.map((d) => <Cell key={d.id} fill={matiereColor(d.id)} />)}</Pie>
              <Tooltip /><Legend />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>
      <Card className="mt-4">
        <h2 className="mb-2 font-semibold">Occupation des salles ({tauxOccupation(ref, seances)} %)</h2>
        <TimetableGrid creneaux={ref.creneaux} cell={(c) => {
          const n = seances.filter((s) => s.creneau_id === c.id).length;
          const t = ref.salles.length ? n / ref.salles.length : 0;
          return <div className="flex h-full min-h-14 items-center justify-center rounded font-semibold" style={{ background: `rgba(79,70,229,${t * 0.8})`, color: t > 0.5 ? 'white' : undefined }}>{n}/{ref.salles.length}</div>;
        }} />
      </Card>
      <Card className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Heures creuses</h2>
          <Select label="Par" value={qui} onChange={setQui} options={[{ value: 'classe', label: 'Par classe' }, { value: 'enseignant', label: 'Par enseignant' }]} />
        </div>
        <p className="mb-2 text-sm text-muted">Créneaux libres entre deux cours d’une même journée.</p>
        <Table>
          <thead><tr><th>{qui === 'classe' ? 'Classe' : 'Enseignant'}</th><th>Nombre</th><th>Créneaux</th></tr></thead>
          <tbody>
            {entites.map((e) => {
              const pris = new Set(seances.filter((s) => s[e.k] === e.id).map((s) => s.creneau_id));
              const creux = libres.filter((c) => !pris.has(c.id)
                && libres.some((x) => x.jour === c.jour && x.ordre < c.ordre && pris.has(x.id))
                && libres.some((x) => x.jour === c.jour && x.ordre > c.ordre && pris.has(x.id)));
              return <tr key={e.id}><td>{e.nom}</td><td>{creux.length}</td><td className="text-muted">{creux.map(libelleCreneau).join(', ') || '—'}</td></tr>;
            })}
          </tbody>
        </Table>
      </Card>
    </>
  );
}
