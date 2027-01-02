import { useState } from 'react';
import { useApi, useMesSeances, useReferentiel, useRemplacements, type RemplacementDetail } from '@/api/hooks';
import { useAuth } from '@/stores/authStore';
import { SemaineView } from '@/components/SemaineView';
import { AbsenceForm } from '@/components/AbsenceForm';
import { SeanceCard, TimetableGrid } from '@/components/TimetableGrid';
import { DataTable } from '@/components/DataTable';
import { Confirm, PageHeader } from '@/components/common';
import { Badge, Button, Card, Dialog, Input, Skeleton } from '@/components/ui';
import { libelleCreneau } from '@/lib/edt';
import { REMPLACEMENT_LABELS, REMPLACEMENT_TONE } from '@/lib/constants';
import { cn, fmtDate } from '@/lib/utils';
import type { Referentiel } from '@/types';

const useMoi = () => {
  const userId = useAuth((s) => s.user?.id);
  const { data: ref } = useReferentiel();
  return { ref, moi: ref?.enseignants.find((e) => e.utilisateur_id === userId) };
};
const libelle = (ref: Referentiel, r: RemplacementDetail) =>
  `${ref.matieres.find((m) => m.id === r.seance.matiere_id)?.nom} · ${ref.classes.find((c) => c.id === r.seance.classe_id)?.nom} · ${libelleCreneau(ref.creneaux.find((c) => c.id === r.seance.creneau_id))}`;
const statut = (r: RemplacementDetail) => <Badge tone={REMPLACEMENT_TONE[r.statut]}>{REMPLACEMENT_LABELS[r.statut]}</Badge>;

export function EmploiDuTemps() {
  const { moi } = useMoi();
  const { data: rempl } = useRemplacements();
  return <SemaineView vue="enseignant" remplacements={rempl?.filter((r) => r.enseignant_absent_id === moi?.id)} />;
}

type Dispo = Record<number, string>; // creneau_id -> motif

function GrilleDispo({ refData, initial }: { refData: Referentiel; initial: Dispo }) {
  const [items, setItems] = useState<Dispo>(initial);
  const api = useApi();
  const toggle = (id: number) => setItems((prev) => {
    const next = { ...prev };
    if (id in next) delete next[id]; else next[id] = '';
    return next;
  });
  return (
    <>
      <PageHeader title="Mes indisponibilités">
        <Button variant="outline" onClick={() => setItems(initial)}>Réinitialiser</Button>
        <Button disabled={api.isPending} onClick={() => api.mutate({ method: 'put', url: '/me/indisponibilites', succes: 'Indisponibilités enregistrées', data: { items: Object.entries(items).map(([id, motif]) => ({ creneau_id: Number(id), motif: motif || null })) } })}>Enregistrer</Button>
      </PageHeader>
      <TimetableGrid creneaux={refData.creneaux} cell={(c) => (
        <button aria-pressed={c.id in items} aria-label={libelleCreneau(c)} onClick={() => toggle(c.id)}
          className={cn('h-full min-h-14 w-full rounded-md border', c.id in items ? 'border-red-600 bg-red-500/30 font-medium' : 'hover:bg-subtle')}>
          {c.id in items ? 'Indisponible' : ''}
        </button>
      )} />
      {Object.keys(items).length > 0 && (
        <Card className="mt-4 max-w-2xl space-y-2">
          <h2 className="font-semibold">Motifs</h2>
          {Object.entries(items).map(([id, motif]) => (
            <label key={id} className="flex items-center gap-3 text-sm">
              <span className="w-48 shrink-0">{libelleCreneau(refData.creneaux.find((c) => c.id === Number(id)))}</span>
              <Input value={motif} maxLength={255} placeholder="Motif (facultatif)" onChange={(e) => setItems({ ...items, [id]: e.target.value })} />
            </label>
          ))}
        </Card>
      )}
    </>
  );
}

export function Indisponibilites() {
  const { ref, moi } = useMoi();
  if (!ref || !moi) return <Skeleton className="h-96" />;
  const initial: Dispo = Object.fromEntries(ref.indisponibilites.filter((i) => i.enseignant_id === moi.id).map((i) => [i.creneau_id, i.motif ?? '']));
  return <GrilleDispo key={JSON.stringify(initial)} refData={ref} initial={initial} />;
}

export function Absences() {
  const { ref, moi } = useMoi();
  const { data: edt } = useMesSeances();
  const { data: rempl, isLoading } = useRemplacements();
  const [reset, setReset] = useState(0);
  if (!ref || !edt) return <Skeleton className="h-96" />;
  return (
    <>
      <PageHeader title="Mes absences" />
      <Card className="mb-4 max-w-xl">
        {edt.seances.length ? <AbsenceForm key={reset} refData={ref} seances={edt.seances} onDone={() => setReset(reset + 1)} />
          : <p className="text-sm text-muted">Aucune séance dans la version publiée.</p>}
      </Card>
      <DataTable loading={isLoading} rows={rempl?.filter((r) => r.enseignant_absent_id === moi?.id)} empty="Aucune absence déclarée" columns={[
        { header: 'Date', value: (r) => r.date_absence, cell: (r) => fmtDate(r.date_absence) },
        { header: 'Séance', value: (r) => libelle(ref, r) }, { header: 'Motif', value: (r) => r.motif },
        { header: 'Statut', value: (r) => REMPLACEMENT_LABELS[r.statut], cell: statut },
      ]} />
    </>
  );
}

export function MesRemplacements() {
  const { ref, moi } = useMoi();
  const { data, isLoading } = useRemplacements();
  const api = useApi();
  const [voir, setVoir] = useState<RemplacementDetail | null>(null);
  if (!ref) return <Skeleton className="h-96" />;
  const repondre = (id: number, action: 'accepter' | 'refuser') =>
    api.mutate({ method: 'patch', url: `/remplacements/${id}`, data: { action }, succes: action === 'accepter' ? 'Remplacement accepté' : 'Remplacement refusé' });
  return (
    <>
      <PageHeader title="Remplacements" />
      <DataTable loading={isLoading} rows={data?.filter((r) => r.enseignant_remplacant_id === moi?.id)} empty="Aucun remplacement proposé" columns={[
        { header: 'Date', value: (r) => r.date_absence, cell: (r) => fmtDate(r.date_absence) },
        { header: 'Séance', value: (r) => libelle(ref, r) },
        { header: 'Statut', value: (r) => REMPLACEMENT_LABELS[r.statut], cell: statut },
        { header: 'Actions', cell: (r) => (
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setVoir(r)}>Voir la séance</Button>
            {r.statut === 'propose' && <>
              <Button size="sm" onClick={() => repondre(r.id, 'accepter')}>Accepter</Button>
              <Confirm title="Refuser ce remplacement ?" onConfirm={() => repondre(r.id, 'refuser')}
                trigger={(o) => <Button variant="outline" size="sm" onClick={o}>Refuser</Button>} />
            </>}
          </div>
        ) },
      ]} />
      <Dialog open={!!voir} onOpenChange={() => setVoir(null)} title="Séance" description={voir ? `${fmtDate(voir.date_absence)} · ${libelle(ref, voir)}` : undefined}>
        {voir && <SeanceCard seance={voir.seance} refData={ref} vue="classe" />}
      </Dialog>
    </>
  );
}
