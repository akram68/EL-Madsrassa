import { useState, type ReactNode } from 'react';
import { addWeeks } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMesSeances, useReferentiel } from '@/api/hooks';
import { SeanceCard, TimetableGrid } from './TimetableGrid';
import { EmptyState, PageHeader } from './common';
import { Button, Skeleton } from './ui';
import { exportIcs, exportPdf, type Vue } from '@/lib/export';
import { dateDuJour, debutSemaine, fmtDate, isoDate } from '@/lib/utils';
import type { RemplacementDetail } from '@/api/hooks';

/** Vue semaine partagée élève / enseignant (version publiée uniquement). */
export function SemaineView({ vue, remplacements, actions }: { vue: Vue; remplacements?: RemplacementDetail[]; actions?: ReactNode }) {
  const { data: ref } = useReferentiel();
  const { data } = useMesSeances();
  const [semaine, setSemaine] = useState(() => debutSemaine(new Date()));
  if (!ref || !data) return <Skeleton className="h-96" />;
  if (!data.version) return <EmptyState message="Aucun emploi du temps publié" />;
  return (
    <>
      <PageHeader title="Mon emploi du temps">
        {actions}
        <Button variant="outline" onClick={() => exportPdf('Mon emploi du temps', data.seances, ref, vue)}>Export PDF</Button>
        <Button variant="outline" onClick={() => exportIcs('Mon emploi du temps', data.seances, ref, vue)}>Ajouter à mon agenda (ICS)</Button>
      </PageHeader>
      <div className="mb-3 flex items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Semaine précédente" onClick={() => setSemaine(addWeeks(semaine, -1))}><ChevronLeft size={16} /></Button>
        <span className="text-sm">Semaine du {fmtDate(isoDate(semaine))}</span>
        <Button variant="outline" size="icon" aria-label="Semaine suivante" onClick={() => setSemaine(addWeeks(semaine, 1))}><ChevronRight size={16} /></Button>
      </div>
      <TimetableGrid creneaux={ref.creneaux} semaine={semaine} cell={(c) => {
        const date = isoDate(dateDuJour(semaine, c.jour));
        const s = data.seances.find((x) => x.creneau_id === c.id);
        const r = s && remplacements?.find((x) => x.seance_id === s.id && x.date_absence === date && x.statut !== 'annule');
        return s && <SeanceCard seance={s} refData={ref} vue={vue} note={r ? 'Absence signalée' : undefined} />;
      }} />
    </>
  );
}

