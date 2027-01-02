import { useState, type ReactNode } from 'react';
import { addWeeks } from 'date-fns';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useMesSeances, useReferentiel } from '@/api/hooks';
import { SeanceCard, TimetableGrid } from './TimetableGrid';
import { EmptyState, PageHeader } from './common';
import { Button, Menu, Skeleton } from './ui';
import { EXPORTS, type Vue } from '@/lib/export';
import { dateDuJour, debutSemaine, fmtDate, isoDate } from '@/lib/utils';
import type { RemplacementDetail } from '@/api/hooks';

/** Vue semaine partagée élève / parent / enseignant (version publiée uniquement). */
export function SemaineView({ vue, remplacements, actions, eleveId, titre = 'Mon emploi du temps' }: {
  vue: Vue; remplacements?: RemplacementDetail[]; actions?: ReactNode; eleveId?: number; titre?: string;
}) {
  const { data: ref } = useReferentiel();
  const { data } = useMesSeances(eleveId);
  const [semaine, setSemaine] = useState(() => debutSemaine(new Date()));
  if (!ref || !data) return <Skeleton className="h-96" />;
  if (!data.version) return <EmptyState message="Aucun emploi du temps publié" />;
  return (
    <>
      <PageHeader title={titre}>
        {actions}
        <Menu trigger={<Button variant="outline"><Download size={16} />Imprimer ou exporter</Button>}
          items={EXPORTS.map((e) => ({ label: e.label, onSelect: () => e.action(titre, data.seances, ref, vue) }))} />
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

