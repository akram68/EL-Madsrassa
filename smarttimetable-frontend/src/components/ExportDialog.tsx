import { useState } from 'react';
import { CalendarPlus, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { Button, Dialog, Select } from './ui';
import { EXPORTS, type Vue } from '@/lib/export';
import { nomComplet } from '@/lib/utils';
import type { Referentiel, Seance } from '@/types';

const ICONES = { imprimer: Printer, pdf: FileText, excel: FileSpreadsheet, ics: CalendarPlus };

/** Impression et exports d'une version, pour une classe ou un enseignant. */
export function ExportDialog({ open, onOpenChange, refData: r, seances, classeId, suffixe }: {
  open: boolean; onOpenChange: (o: boolean) => void; refData: Referentiel; seances: Seance[]; classeId: number; suffixe: string;
}) {
  const [choix, setChoix] = useState<string>();
  const cible = choix ?? `classe:${classeId}`;
  const [vue, id] = [cible.split(':')[0] as Vue, Number(cible.split(':')[1])];
  const nom = vue === 'classe' ? r.classes.find((c) => c.id === id)?.nom : nomComplet(r.enseignants.find((e) => e.id === id));
  const concernees = seances.filter((s) => (vue === 'classe' ? s.classe_id : s.enseignant_id) === id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Imprimer ou exporter" description="Choisissez une classe ou un enseignant.">
      <Select className="mb-4 w-full" label="Classe ou enseignant" value={cible} onChange={setChoix} options={[
        ...r.classes.map((c) => ({ value: `classe:${c.id}`, label: `Classe ${c.nom}` })),
        ...r.enseignants.map((e) => ({ value: `enseignant:${e.id}`, label: `Enseignant ${nomComplet(e)}` })),
      ]} />
      <div className="grid grid-cols-2 gap-2">
        {EXPORTS.map(({ format, label, action }) => {
          const Icone = ICONES[format];
          return (
            <Button key={format} variant="outline" disabled={!concernees.length} onClick={() => action(`Emploi du temps ${nom} ${suffixe}`, concernees, r, vue)}>
              <Icone size={16} />{label}
            </Button>
          );
        })}
      </div>
      {!concernees.length && <p className="mt-3 text-sm text-muted">Aucun cours à exporter.</p>}
    </Dialog>
  );
}
