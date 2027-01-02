import { Link } from 'react-router-dom';
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useReferentiel, useRemplacements, useSeances, useVersions } from '@/api/hooks';
import { Kpi, PageHeader } from '@/components/common';
import { Badge, Card, Skeleton } from '@/components/ui';
import { VERSION_LABELS, VERSION_TONE } from '@/lib/constants';
import type { Referentiel, Seance } from '@/types';

export function ChargeChart({ refData, seances }: { refData: Referentiel; seances: Seance[] }) {
  const data = refData.enseignants.map((e) => ({
    nom: e.nom, Service: e.volume_service_hebdo, Placées: seances.filter((s) => s.enseignant_id === e.id).length,
  }));
  return (
    <ResponsiveContainer height={280}>
      <BarChart data={data}><XAxis dataKey="nom" interval={0} fontSize={11} /><YAxis allowDecimals={false} /><Tooltip /><Legend />
        <Bar dataKey="Service" fill="#94a3b8" /><Bar dataKey="Placées" fill="#4f46e5" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export const tauxOccupation = (r: Referentiel, seances: Seance[]) => {
  const total = r.salles.length * r.creneaux.filter((c) => !c.est_pause).length;
  return total ? Math.round((seances.length / total) * 100) : 0;
};

export default function Dashboard() {
  const { data: ref } = useReferentiel();
  const { data: versions = [] } = useVersions();
  const { data: rempl = [] } = useRemplacements();
  const publiee = versions.find((v) => v.statut === 'publiee');
  const { data: seances = [] } = useSeances(publiee?.id);
  if (!ref) return <Skeleton className="h-96" />;
  return (
    <>
      <PageHeader title="Tableau de bord" />
      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-6">
        <Kpi label="Classes" value={ref.classes.length} />
        <Kpi label="Enseignants" value={ref.enseignants.length} />
        <Kpi label="Salles" value={ref.salles.length} />
        <Kpi label="Version publiée" value={publiee ? `v${publiee.numero}` : '—'} />
        <Kpi label="Remplacements en attente" value={rempl.filter((r) => r.statut === 'en_attente').length} />
        <Kpi label="Occupation des salles" value={`${tauxOccupation(ref, seances)} %`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><h2 className="mb-2 font-semibold">Charge des enseignants</h2><ChargeChart refData={ref} seances={seances} /></Card>
        <Card>
          <h2 className="mb-2 font-semibold">Dernières versions</h2>
          <ul className="space-y-3 text-sm">
            {[...versions].sort((a, b) => b.numero - a.numero).slice(0, 5).map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2">
                <Link className="text-primary" to={`/administration/emploi-du-temps/${v.id}`}>v{v.numero} · {v.libelle ?? 'Sans libellé'}</Link>
                <Badge tone={VERSION_TONE[v.statut]}>{VERSION_LABELS[v.statut]}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
