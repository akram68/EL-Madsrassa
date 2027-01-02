import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApi, useGet, useReferentiel, useRemplacements, useSeances, useVersions, type RemplacementDetail } from '@/api/hooks';
import { DataTable } from '@/components/DataTable';
import { AbsenceForm } from '@/components/AbsenceForm';
import { Confirm, PageHeader } from '@/components/common';
import { Badge, Button, Calendar, Dialog, Select, Sheet } from '@/components/ui';
import { libelleCreneau } from '@/lib/edt';
import { REMPLACEMENT_LABELS, REMPLACEMENT_TONE } from '@/lib/constants';
import { cn, fmtDate, isoDate, nomComplet } from '@/lib/utils';
import type { Enseignant, Notification, StatutRemplacement } from '@/types';

type Candidat = Enseignant & { nom: string; prenom: string; charge: number };

function Proposer({ id, onDone }: { id: number; onDone: () => void }) {
  const { data, isLoading } = useGet<Candidat[]>(`/remplacements/${id}/candidats`);
  const api = useApi();
  if (isLoading) return <p>Recherche…</p>;
  if (!data?.length) return <p className="text-sm text-muted">Aucun enseignant habilité et disponible sur ce créneau.</p>;
  return (
    <ul className="space-y-2">
      {data.map((c) => (
        <li key={c.id} className="flex items-center justify-between rounded-md border p-2 text-sm">
          <span>{nomComplet(c)}<span className="block text-muted">Charge : {c.charge} / {c.volume_service_hebdo} h</span></span>
          <Button size="sm" disabled={api.isPending} onClick={() => api.mutate({ method: 'patch', url: `/remplacements/${id}`, data: { action: 'proposer', enseignant_id: c.id }, succes: 'Proposition envoyée' }, { onSuccess: onDone })}>Proposer</Button>
        </li>
      ))}
    </ul>
  );
}

function Suivi({ r }: { r: RemplacementDetail }) {
  const { data: notifs } = useGet<(Notification & { destinataire: string })[]>(`/remplacements/${r.id}/notifications`);
  const repondu = r.statut === 'accepte' || r.statut === 'refuse';
  const etapes: [string, boolean][] = [
    ['Absence déclarée', true], ['Remplaçant proposé', !!r.enseignant_remplacant_id],
    [r.statut === 'refuse' ? 'Refusé' : 'Accepté', repondu],
    ...(r.statut === 'annule' ? [['Annulé', true] as [string, boolean]] : []),
  ];
  return (
    <>
      <ol className="mb-6 border-l-2 pl-4">
        {etapes.map(([label, fait]) => <li key={label} className={cn('relative pb-3', !fait && 'text-muted')}><span className={cn('absolute -left-[23px] top-1.5 h-3 w-3 rounded-full', fait ? 'bg-primary' : 'bg-subtle')} />{label}</li>)}
      </ol>
      <h3 className="mb-2 font-semibold">Notifications envoyées</h3>
      <ul className="space-y-2 text-sm">{notifs?.map((n) => <li key={n.id} className="rounded-md border p-2">{n.message}<div className="text-muted">à {n.destinataire} · {fmtDate(n.created_at, 'd MMM HH:mm')}</div></li>)}</ul>
    </>
  );
}

export default function Remplacements() {
  const { data, isLoading } = useRemplacements();
  const { data: ref } = useReferentiel();
  const { data: versions } = useVersions();
  const { data: seances = [] } = useSeances(versions?.find((v) => v.statut === 'publiee')?.id);
  const api = useApi();
  const [statut, setStatut] = useState('tous');
  const [jour, setJour] = useState<Date>();
  const [cal, setCal] = useState(false);
  const [absence, setAbsence] = useState(false);
  const [proposer, setProposer] = useState<number | null>(null);
  const [detail, setDetail] = useState<number | null>(null);
  const prof = (id: number | null) => (id ? nomComplet(ref?.enseignants.find((e) => e.id === id)) : '—');
  const seanceLabel = (r: RemplacementDetail) =>
    `${ref?.matieres.find((m) => m.id === r.seance.matiere_id)?.nom} · ${ref?.classes.find((c) => c.id === r.seance.classe_id)?.nom} · ${libelleCreneau(ref?.creneaux.find((c) => c.id === r.seance.creneau_id))}`;
  const rows = data?.filter((r) => (statut === 'tous' || r.statut === statut) && (!jour || r.date_absence === isoDate(jour)));
  const selected = data?.find((r) => r.id === detail);
  const bouton = <Button onClick={() => setAbsence(true)}><Plus size={16} />Déclarer une absence</Button>;

  return (
    <>
      <PageHeader title="Remplacements">{bouton}</PageHeader>
      <DataTable rows={rows} loading={isLoading} empty="Aucun remplacement" action={bouton}
        toolbar={<>
          <Select label="Filtre statut" value={statut} onChange={setStatut} options={[{ value: 'tous', label: 'Tous les statuts' }, ...Object.entries(REMPLACEMENT_LABELS).map(([value, label]) => ({ value, label }))]} />
          <Button variant="outline" onClick={() => setCal(true)}>{jour ? fmtDate(isoDate(jour)) : 'Toutes les dates'}</Button>
          {jour && <Button variant="ghost" size="sm" onClick={() => setJour(undefined)}>Effacer</Button>}
        </>}
        columns={[
          { header: 'Séance', value: seanceLabel },
          { header: 'Date', value: (r) => r.date_absence, cell: (r) => fmtDate(r.date_absence) },
          { header: 'Absent', value: (r) => prof(r.enseignant_absent_id) },
          { header: 'Remplaçant', value: (r) => prof(r.enseignant_remplacant_id) },
          { header: 'Statut', value: (r) => REMPLACEMENT_LABELS[r.statut], cell: (r) => <Badge tone={REMPLACEMENT_TONE[r.statut as StatutRemplacement]}>{REMPLACEMENT_LABELS[r.statut]}</Badge> },
          { header: 'Actions', cell: (r) => (
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" onClick={() => setDetail(r.id)}>Détail</Button>
              {['en_attente', 'refuse'].includes(r.statut) && <Button variant="outline" size="sm" onClick={() => setProposer(r.id)}>Proposer un remplaçant</Button>}
              {r.statut !== 'annule' && (
                <Confirm title="Annuler ce remplacement ?" onConfirm={() => api.mutate({ method: 'patch', url: `/remplacements/${r.id}`, data: { action: 'annuler' }, succes: 'Remplacement annulé' })}
                  trigger={(o) => <Button variant="ghost" size="sm" className="text-red-600" onClick={o}>Annuler</Button>} />
              )}
            </div>
          ) },
        ]} />
      <Dialog open={cal} onOpenChange={setCal} title="Filtrer par date"><Calendar selected={jour} onSelect={(d) => { setJour(d); setCal(false); }} /></Dialog>
      <Dialog open={absence} onOpenChange={setAbsence} title="Déclarer une absence">{ref && <AbsenceForm refData={ref} seances={seances} onDone={() => setAbsence(false)} />}</Dialog>
      <Dialog open={!!proposer} onOpenChange={() => setProposer(null)} title="Proposer un remplaçant">{proposer && <Proposer id={proposer} onDone={() => setProposer(null)} />}</Dialog>
      <Sheet open={!!selected} onOpenChange={() => setDetail(null)} title="Détail du remplacement" description={selected && seanceLabel(selected)}>{selected && <Suivi r={selected} />}</Sheet>
    </>
  );
}
