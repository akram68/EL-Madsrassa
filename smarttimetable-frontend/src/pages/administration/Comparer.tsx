import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useReferentiel, useSeances, useVersions } from '@/api/hooks';
import { SeanceCard, TimetableGrid } from '@/components/TimetableGrid';
import { PageHeader } from '@/components/common';
import { Select, Skeleton } from '@/components/ui';
import type { Seance } from '@/types';

const cle = (s: Seance) => `${s.classe_id}|${s.creneau_id}|${s.matiere_id}|${s.enseignant_id}|${s.salle_id}`;

export default function Comparer() {
  const { v1, v2 } = useParams();
  const { data: ref } = useReferentiel();
  const { data: versions } = useVersions();
  const a = useSeances(v1).data;
  const b = useSeances(v2).data;
  const [classe, setClasse] = useState<number>();
  if (!ref || !versions || !a || !b) return <Skeleton className="h-96" />;
  const classeId = classe ?? ref.classes[0]?.id;
  const cote = (mine: Seance[], other: Seance[], id?: string) => {
    const autres = new Set(other.map(cle));
    const diff = mine.filter((s) => s.classe_id === classeId && !autres.has(cle(s))).length;
    return (
      <section className="min-w-0">
        <h2 className="mb-2 font-semibold">v{versions.find((v) => v.id === Number(id))?.numero} — {diff} différence(s)</h2>
        <TimetableGrid creneaux={ref.creneaux} cell={(c) => {
          const s = mine.find((x) => x.classe_id === classeId && x.creneau_id === c.id);
          return s && <SeanceCard seance={s} refData={ref} vue="classe" highlight={!autres.has(cle(s))} />;
        }} />
      </section>
    );
  };
  return (
    <>
      <PageHeader title="Comparaison de versions">
        <Select label="Classe" value={classeId} onChange={(v) => setClasse(Number(v))} options={ref.classes.map((c) => ({ value: c.id, label: `Classe ${c.nom}` }))} />
      </PageHeader>
      <p className="mb-3 text-sm text-muted">Les séances entourées en orange sont absentes, déplacées ou modifiées dans l’autre version.</p>
      <div className="grid gap-4 2xl:grid-cols-2">{cote(a, b, v1)}{cote(b, a, v2)}</div>
    </>
  );
}
