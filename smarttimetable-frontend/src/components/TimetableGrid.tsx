import type { ReactNode } from 'react';
import { format } from 'date-fns';
import type { Creneau, Referentiel, Seance } from '@/types';
import { JOURS, JOURS_ORDRE, matiereColor } from '@/lib/constants';
import { detail, type Vue } from '@/lib/export';
import { cn, dateDuJour } from '@/lib/utils';

/** Grille hebdomadaire : lignes = jours, colonnes = heures. */
export function TimetableGrid({ creneaux, cell, semaine }: { creneaux: Creneau[]; cell: (c: Creneau) => ReactNode; semaine?: Date }) {
  const heures = [...new Set(creneaux.map((c) => c.heure_debut))].sort();
  const jours = JOURS_ORDRE.filter((j) => creneaux.some((c) => c.jour === j));
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className="w-24 border p-2">Jour</th>
            {heures.map((h) => {
              const c = creneaux.find((x) => x.heure_debut === h)!;
              return <th key={h} className={cn('border p-2 font-medium', c.est_pause ? 'w-10 bg-subtle' : 'min-w-28')}>{h}<br /><span className="text-muted">{c.heure_fin}</span></th>;
            })}
          </tr>
        </thead>
        <tbody>
          {jours.map((j) => (
            <tr key={j}>
              <th className="border p-2 text-left">{JOURS[j]}{semaine && <div className="font-normal text-muted">{format(dateDuJour(semaine, j), 'dd/MM')}</div>}</th>
              {heures.map((h) => {
                const c = creneaux.find((x) => x.jour === j && x.heure_debut === h);
                return (
                  <td key={h} className={cn('h-20 border p-1 align-top', (!c || c.est_pause) && 'bg-subtle')}>
                    {c && !c.est_pause ? cell(c) : c ? <span className="block pt-6 text-center text-muted">Pause</span> : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SeanceCard({ seance, refData, vue, highlight, note }: { seance: Seance; refData: Referentiel; vue: Vue; highlight?: boolean; note?: string }) {
  const d = detail(seance, refData, vue);
  const color = matiereColor(seance.matiere_id);
  return (
    <div className={cn('rounded-md border-l-4 p-1.5 text-left', highlight && 'ring-2 ring-amber-500')} style={{ borderLeftColor: color, background: `${color}1f` }}>
      <div className="font-semibold">{d.matiere}</div>
      <div>{d.qui}</div>
      <div className="text-muted">{d.salle}</div>
      {note && <div className="font-medium text-amber-700 dark:text-amber-300">{note}</div>}
    </div>
  );
}
