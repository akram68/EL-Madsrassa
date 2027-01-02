import { useApi } from '@/api/hooks';
import { absenceSchema } from '@/lib/schemas';
import { libelleCreneau } from '@/lib/edt';
import { Form } from './common';
import type { Referentiel, Seance } from '@/types';

export function AbsenceForm({ refData: r, seances, onDone }: { refData: Referentiel; seances: Seance[]; onDone: () => void }) {
  const api = useApi();
  const options = seances.map((s) => {
    const c = r.creneaux.find((x) => x.id === s.creneau_id)!;
    const e = r.enseignants.find((x) => x.id === s.enseignant_id);
    return {
      value: s.id, tri: `${c.jour % 7}${c.heure_debut}`,
      label: `${libelleCreneau(c)} · ${r.matieres.find((m) => m.id === s.matiere_id)?.nom} · ${r.classes.find((x) => x.id === s.classe_id)?.nom} · ${e?.nom}`,
    };
  }).sort((a, b) => a.tri.localeCompare(b.tri));
  return (
    <Form schema={absenceSchema} submitLabel="Déclarer l’absence"
      fields={[{ name: 'seance_id', label: 'Séance', type: 'select', options }, { name: 'date_absence', label: 'Date', type: 'date' }, { name: 'motif', label: 'Motif (facultatif)' }]}
      onSubmit={async (v) => { await api.mutateAsync({ method: 'post', url: '/remplacements', data: v, succes: 'Absence déclarée' }); onDone(); }} />
  );
}
