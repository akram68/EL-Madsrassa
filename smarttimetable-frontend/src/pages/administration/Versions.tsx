import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Wand2 } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { z } from 'zod';
import { useApi, useVersions } from '@/api/hooks';
import { DataTable } from '@/components/DataTable';
import { Confirm, Form, PageHeader } from '@/components/common';
import { Badge, Button, Card, Dialog } from '@/components/ui';
import { VERSION_LABELS, VERSION_TONE } from '@/lib/constants';
import { fmtDate } from '@/lib/utils';
import type { Version } from '@/types';

/** Temps de génération de chaque version : une barre rouge signale une régression de performance. */
function TempsGeneration({ versions }: { versions: Version[] }) {
  const mesures = versions.filter((v) => v.duree_generation_ms != null).sort((a, b) => a.numero - b.numero).slice(-20);
  if (!mesures.length) return null;
  const lentes = mesures.filter((v) => v.ralentissement);
  return (
    <Card className="mt-4">
      <h2 className="font-semibold">Temps de génération par version</h2>
      <p className="mb-2 text-sm text-muted">
        {lentes.length ? `Ralentissement détecté : ${lentes.map((v) => `v${v.numero} (× ${v.ralentissement})`).join(', ')}.`
          : 'Aucun ralentissement détecté. Une version deux fois plus lente que d’habitude, à nombre de cours égal, apparaît en rouge.'}
      </p>
      <ResponsiveContainer height={180}>
        <BarChart data={mesures.map((v) => ({ nom: `v${v.numero}`, 'Durée (ms)': v.duree_generation_ms, lente: !!v.ralentissement }))}>
          <XAxis dataKey="nom" /><YAxis unit=" ms" width={70} /><Tooltip />
          <Bar dataKey="Durée (ms)" maxBarSize={48}>{mesures.map((v) => <Cell key={v.id} fill={v.ralentissement ? '#dc2626' : '#4f46e5'} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}

export default function Versions() {
  const { data, isLoading } = useVersions();
  const api = useApi<Version>();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Version | null>(null);
  const act = (v: Version, action: string, succes: string) => api.mutate({ method: 'post', url: `/versions/${v.id}/${action}`, succes });
  const bouton = <Button onClick={() => { setResult(null); setOpen(true); }}><Wand2 size={16} />Générer automatiquement</Button>;

  return (
    <>
      <PageHeader title="Emplois du temps">{bouton}</PageHeader>
      <DataTable rows={data && [...data].sort((a, b) => b.numero - a.numero)} loading={isLoading} action={bouton}
        columns={[
          { header: 'N°', value: (v) => v.numero, cell: (v) => `v${v.numero}` },
          { header: 'Libellé', value: (v) => v.libelle },
          { header: 'Statut', value: (v) => VERSION_LABELS[v.statut], cell: (v) => <Badge tone={VERSION_TONE[v.statut]}>{VERSION_LABELS[v.statut]}</Badge> },
          { header: 'Score', value: (v) => v.score_qualite },
          { header: 'Mode', value: (v) => v.mode_creation },
          { header: 'Génération', value: (v) => v.duree_generation_ms, cell: (v) => (v.duree_generation_ms == null ? '—' : <>{v.duree_generation_ms} ms {v.ralentissement && <Badge tone="red">Lent × {v.ralentissement}</Badge>}</>) },
          { header: 'Date', value: (v) => v.created_at, cell: (v) => fmtDate(v.created_at) },
          { header: 'Actions', cell: (v) => (
            <div className="flex gap-1">
              <Button asChild variant="outline" size="sm"><Link to={`/administration/emploi-du-temps/${v.id}`}>Voir</Link></Button>
              <Button variant="ghost" size="sm" onClick={() => act(v, 'dupliquer', 'Version dupliquée')}>Dupliquer</Button>
              {v.statut === 'brouillon' && (
                <Confirm title={`Publier la v${v.numero} ?`} description="La version publiée actuelle sera archivée." onConfirm={() => act(v, 'publier', 'Version publiée')}
                  trigger={(o) => <Button variant="ghost" size="sm" onClick={o}>Publier</Button>} />
              )}
              {v.statut !== 'archivee' && (
                <Confirm title={`Archiver la v${v.numero} ?`} description={v.statut === 'publiee' ? 'Plus aucun emploi du temps ne sera visible par les élèves.' : undefined} onConfirm={() => act(v, 'archiver', 'Version archivée')}
                  trigger={(o) => <Button variant="ghost" size="sm" onClick={o}>Archiver</Button>} />
              )}
              {v.statut === 'brouillon' && (
                <Confirm title={`Supprimer la v${v.numero} ?`} description="Ses séances seront supprimées." onConfirm={() => api.mutate({ method: 'delete', url: `/versions/${v.id}`, succes: 'Version supprimée' })}
                  trigger={(o) => <Button variant="ghost" size="sm" className="text-red-600" onClick={o}>Supprimer</Button>} />
              )}
            </div>
          ) },
        ]} />
      {data && <TempsGeneration versions={data} />}
      <Dialog open={open} onOpenChange={setOpen} title="Nouvelle version" description="Crée un brouillon, vide ou généré par heuristique.">
        {api.isPending ? (
          <div className="flex flex-col items-center gap-3 py-8" role="status"><Loader2 size={40} className="animate-spin text-primary" />Génération en cours…</div>
        ) : result ? (
          <div className="space-y-3">
            <p>Version <b>v{result.numero}</b> créée.</p>
            {result.mode_creation === 'automatique' && <p>Durée : <b>{result.duree_generation_ms} ms</b> · Score : <b>{result.score_qualite}</b></p>}
            <Button asChild><Link to={`/administration/emploi-du-temps/${result.id}`}>Ouvrir l’éditeur</Link></Button>
          </div>
        ) : (
          <Form schema={z.object({ mode_creation: z.enum(['automatique', 'manuel']), libelle: z.string().max(150) })} defaults={{ mode_creation: 'automatique' }} submitLabel="Créer"
            fields={[{ name: 'mode_creation', label: 'Mode', type: 'select', options: [{ value: 'automatique', label: 'Automatique' }, { value: 'manuel', label: 'Manuel (vide)' }] }, { name: 'libelle', label: 'Libellé' }]}
            onSubmit={async (v) => setResult(await api.mutateAsync({ method: 'post', url: '/versions', data: v, succes: 'Brouillon créé' }))} />
        )}
      </Dialog>
    </>
  );
}
