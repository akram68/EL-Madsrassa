import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { DndContext, KeyboardSensor, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { AlertTriangle, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useApi, useReferentiel, useSeances, useVersions } from '@/api/hooks';
import { SeanceCard, TimetableGrid } from '@/components/TimetableGrid';
import { Confirm, EmptyState, PageHeader } from '@/components/common';
import { Badge, Button, Card, Dialog, Menu, Select, Skeleton } from '@/components/ui';
import { avertissements, conflit, indisponible, libelleCreneau, volumeRequis, type Candidat } from '@/lib/edt';
import { exportExcel, exportIcs, exportPdf } from '@/lib/export';
import { matiereColor, VERSION_LABELS, VERSION_TONE } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { Creneau, Referentiel, Seance } from '@/types';

function Draggable({ id, disabled, children }: { id: string; disabled: boolean; children: ReactNode }) {
  const { setNodeRef, attributes, listeners, transform, isDragging } = useDraggable({ id, disabled });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn('touch-none', !disabled && 'cursor-grab', isDragging && 'relative z-50 opacity-80')}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}>
      {children}
    </div>
  );
}
function Droppable({ id, children }: { id: number; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <div ref={setNodeRef} className={cn('h-full min-h-[4.5rem] rounded-md', isOver && 'bg-primary/15 ring-2 ring-primary')}>{children}</div>;
}

/** Cherche un enseignant et une salle libres ; préfère l'enseignant déjà affecté à la matière. */
function proposer(r: Referentiel, seances: Seance[], versionId: number, classeId: number, matiereId: number, creneauId: number): Candidat | string {
  const deja = seances.find((s) => s.classe_id === classeId && s.matiere_id === matiereId)?.enseignant_id;
  const charge = (id: number) => seances.filter((s) => s.enseignant_id === id).length;
  const profs = r.enseignants.filter((e) => e.matiere_ids.includes(matiereId)).sort((a, b) =>
    Number(indisponible(r, a.id, creneauId)) - Number(indisponible(r, b.id, creneauId))
    || Number(b.id === deja) - Number(a.id === deja) || charge(a.id) - charge(b.id));
  const type = r.matieres.find((m) => m.id === matiereId)?.type_salle_requis;
  let raison = 'Aucun enseignant habilité ou aucune salle compatible';
  for (const e of profs)
    for (const salle of r.salles.filter((s) => s.type === type)) {
      const c = { version_id: versionId, classe_id: classeId, matiere_id: matiereId, enseignant_id: e.id, salle_id: salle.id, creneau_id: creneauId };
      const err = conflit(c, seances, r);
      if (!err) return c;
      raison = err;
    }
  return raison;
}

export default function Editeur() {
  const id = Number(useParams().versionId);
  const navigate = useNavigate();
  const { data: ref } = useReferentiel();
  const { data: versions } = useVersions();
  const { data: seances } = useSeances(id);
  const api = useApi();
  const [classe, setClasse] = useState<number>();
  const [selected, setSelected] = useState<Seance | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));

  if (!ref || !versions || !seances) return <Skeleton className="h-96" />;
  const version = versions.find((v) => v.id === id);
  if (!version) return <EmptyState message="Version introuvable" />;
  const classeId = classe ?? ref.classes[0]?.id;
  if (!classeId) return <EmptyState message="Créez d’abord une classe dans les référentiels" />;
  const editable = version.statut === 'brouillon';
  const warnings = avertissements(seances, ref);
  const classeNom = ref.classes.find((c) => c.id === classeId)!.nom;
  const deClasse = seances.filter((s) => s.classe_id === classeId);
  const titre = `Emploi du temps ${classeNom} v${version.numero}`;
  const restantes = ref.matieres
    .map((m) => ({ m, requis: volumeRequis(ref, classeId, m.id), place: deClasse.filter((s) => s.matiere_id === m.id).length }))
    .filter((x) => x.requis > 0);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return;
    const creneauId = Number(over.id);
    const [kind, key] = String(active.id).split(':');
    if (kind === 'matiere') {
      const c = proposer(ref, seances, id, classeId, Number(key), creneauId);
      if (typeof c === 'string') return void toast.error(c);
      api.mutate({ method: 'post', url: `/versions/${id}/seances`, data: c, succes: 'Séance placée' });
    } else {
      const s = seances.find((x) => x.id === Number(key))!;
      if (s.creneau_id === creneauId) return;
      const err = conflit({ ...s, creneau_id: creneauId }, seances, ref);
      if (err) return void toast.error(err);
      api.mutate({ method: 'put', url: `/seances/${s.id}`, data: { creneau_id: creneauId }, succes: 'Séance déplacée' });
    }
  };
  const modifier = (patch: Partial<Seance>) => {
    const next = { ...selected!, ...patch };
    const err = conflit(next, seances, ref);
    if (err) return void toast.error(err);
    api.mutate({ method: 'put', url: `/seances/${next.id}`, data: patch, succes: 'Séance modifiée' }, { onSuccess: () => setSelected(next) });
  };

  return (
    <>
      <PageHeader title={`Version ${version.numero}`}>
        <Badge tone={VERSION_TONE[version.statut]}>{VERSION_LABELS[version.statut]} · score {version.score_qualite ?? '—'}</Badge>
        <Select label="Classe" value={classeId} onChange={(v) => setClasse(Number(v))} options={ref.classes.map((c) => ({ value: c.id, label: `Classe ${c.nom}` }))} />
        <Select label="Comparer à une autre version" placeholder="Comparer à…" value="" onChange={(v) => navigate(`/administration/versions/comparer/${id}/${v}`)}
          options={versions.filter((v) => v.id !== id).map((v) => ({ value: v.id, label: `v${v.numero} · ${v.libelle ?? ''}` }))} />
        <Menu trigger={<Button variant="outline"><Download size={16} />Exporter</Button>} items={[
          { label: 'PDF (classe)', onSelect: () => exportPdf(titre, deClasse, ref, 'classe') },
          { label: 'Excel (classe)', onSelect: () => exportExcel(titre, deClasse, ref, 'classe') },
          { label: 'ICS (classe)', onSelect: () => exportIcs(titre, deClasse, ref, 'classe') },
          ...ref.enseignants.map((e) => ({ label: `PDF — ${e.prenom} ${e.nom}`, onSelect: () => exportPdf(`Emploi du temps ${e.nom} v${version.numero}`, seances.filter((s) => s.enseignant_id === e.id), ref, 'enseignant') })),
        ]} />
        {editable && (
          <Confirm title="Publier cette version ?" description="La version publiée actuelle sera archivée."
            onConfirm={() => api.mutate({ method: 'post', url: `/versions/${id}/publier`, succes: 'Version publiée' })}
            trigger={(o) => <Button onClick={o}>Publier cette version</Button>} />
        )}
      </PageHeader>

      {!editable && <p className="mb-3 text-sm text-muted">Lecture seule : dupliquez la version pour la modifier.</p>}
      {warnings.length > 0 && (
        <details className="mb-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm" open={warnings.some((w) => w.bloquant)}>
          <summary className="cursor-pointer font-medium"><AlertTriangle size={15} className="mr-2 inline" />{warnings.length} avertissement(s)</summary>
          <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-6">{warnings.map((w, i) => <li key={i} className={w.bloquant ? 'font-medium text-red-600' : ''}>{w.message}</li>)}</ul>
        </details>
      )}

      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragEnd={onDragEnd}>
        <div className="flex flex-col gap-4 xl:flex-row">
          <div className="min-w-0 flex-1">
            <TimetableGrid creneaux={ref.creneaux} cell={(c: Creneau) => {
              const s = deClasse.find((x) => x.creneau_id === c.id);
              return (
                <Droppable id={c.id}>
                  {s && (
                    <Draggable id={`seance:${s.id}`} disabled={!editable}>
                      <div onClick={() => editable && setSelected(s)}><SeanceCard seance={s} refData={ref} vue="classe" /></div>
                    </Draggable>
                  )}
                </Droppable>
              );
            }} />
          </div>
          <Card className="h-fit xl:w-60">
            <h2 className="mb-2 font-semibold">Séances à placer</h2>
            <ul className="space-y-2">
              {restantes.map(({ m, requis, place }) => {
                const reste = requis - place;
                return (
                  <li key={m.id}>
                    <Draggable id={`matiere:${m.id}`} disabled={!editable || reste <= 0}>
                      <div className={cn('rounded-md border border-l-4 bg-card p-2 text-sm', reste <= 0 && 'opacity-40')} style={{ borderLeftColor: matiereColor(m.id) }}>
                        <div className="font-medium">{m.nom}</div>
                        <div className="text-muted">{reste > 0 ? `${reste} h restante(s)` : 'Complet'} · {place}/{requis}</div>
                      </div>
                    </Draggable>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </DndContext>

      <Dialog open={!!selected} onOpenChange={() => setSelected(null)} title="Modifier la séance"
        description={selected ? libelleCreneau(ref.creneaux.find((c) => c.id === selected.creneau_id)) : undefined}>
        {selected && (
          <div className="space-y-3">
            <Select className="w-full" label="Enseignant" value={selected.enseignant_id} onChange={(v) => modifier({ enseignant_id: Number(v) })}
              options={ref.enseignants.filter((e) => e.matiere_ids.includes(selected.matiere_id)).map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom}` }))} />
            <Select className="w-full" label="Salle" value={selected.salle_id} onChange={(v) => modifier({ salle_id: Number(v) })}
              options={ref.salles.filter((x) => x.type === ref.matieres.find((m) => m.id === selected.matiere_id)?.type_salle_requis).map((x) => ({ value: x.id, label: x.nom }))} />
            <Confirm title="Retirer cette séance ?"
              onConfirm={() => api.mutate({ method: 'delete', url: `/seances/${selected.id}`, succes: 'Séance retirée' }, { onSuccess: () => setSelected(null) })}
              trigger={(o) => <Button variant="danger" className="w-full" onClick={o}>Retirer de la grille</Button>} />
          </div>
        )}
      </Dialog>
    </>
  );
}
