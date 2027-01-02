import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { format, subDays } from 'date-fns';
import { useAudit, useUtilisateurs } from '@/api/hooks';
import { Kpi, PageHeader } from '@/components/common';
import { Card } from '@/components/ui';
import { fmtDate, isoDate } from '@/lib/utils';

export default function AdminDashboard() {
  const { data: users = [] } = useUtilisateurs();
  const { data: audit = [] } = useAudit();
  const connexions = audit.filter((a) => a.action === 'Connexion');
  const jours = Array.from({ length: 7 }, (_, i) => {
    const d = subDays(new Date(), 6 - i);
    return { jour: format(d, 'dd/MM'), connexions: connexions.filter((c) => isoDate(new Date(c.date)) === isoDate(d)).length };
  });
  return (
    <>
      <PageHeader title="Tableau de bord" />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Kpi label="Comptes administration" value={users.length} />
        <Kpi label="Comptes administration actifs" value={users.filter((u) => u.actif).length} />
        <Kpi label="Connexions sur 7 jours" value={jours.reduce((t, j) => t + j.connexions, 0)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-2 font-semibold">Connexions par jour</h2>
          <ResponsiveContainer height={260}>
            <BarChart data={jours}><XAxis dataKey="jour" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="connexions" fill="#4f46e5" /></BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <h2 className="mb-2 font-semibold">Dernières connexions</h2>
          <ul className="space-y-2 text-sm">
            {connexions.slice(0, 6).map((c) => <li key={c.id}>{c.utilisateur}<div className="text-muted">{fmtDate(c.date, 'd MMM à HH:mm')}</div></li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}
