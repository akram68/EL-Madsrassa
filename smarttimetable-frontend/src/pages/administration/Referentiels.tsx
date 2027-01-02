/* eslint-disable @typescript-eslint/no-explicit-any */
import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { ZodTypeAny } from 'zod';
import { useApi, useGet, useReferentiel, useUtilisateurs } from '@/api/hooks';
import { DataTable, type Column } from '@/components/DataTable';
import { Confirm, Form, PageHeader, type Field } from '@/components/common';
import { TimetableGrid } from '@/components/TimetableGrid';
import { Badge, Button, Card, Dialog, Input, Select, Skeleton, Tabs, Table } from '@/components/ui';
import { classeSchema, creneauSchema, enseignantSchema, matiereSchema, niveauSchema, salleSchema } from '@/lib/schemas';
import { DEMI_JOURNEE_LABELS, JOURS, JOURS_ORDRE, TYPE_SALLE_LABELS, TYPE_SALLE_TONE } from '@/lib/constants';
import { parseCsv } from '@/lib/utils';
import type { Creneau, Eleve, Referentiel, TypeSalle } from '@/types';

const ONGLETS = [
  ['niveaux', 'Niveaux'], ['classes', 'Classes'], ['matieres', 'Matières'], ['programmes', 'Programmes'],
  ['enseignants', 'Enseignants'], ['salles', 'Salles'], ['creneaux', 'Créneaux'], ['eleves', 'Élèves'],
].map(([value, label]) => ({ value, label }));

const typesSalle = Object.entries(TYPE_SALLE_LABELS).map(([value, label]) => ({ value, label }));
const typeBadge = (t: TypeSalle) => <Badge tone={TYPE_SALLE_TONE[t]}>{TYPE_SALLE_LABELS[t]}</Badge>;

/** État d'édition + dialogue création/modification, commun à tous les CRUD. */
function useEditor(resource: string, nom: string, schema: ZodTypeAny, fields: Field[], defaults: object = {}) {
  const api = useApi();
  const [item, setItem] = useState<any>(null);
  const save = async (v: any) => {
    await api.mutateAsync({ method: item.id ? 'put' : 'post', url: item.id ? `/${resource}/${item.id}` : `/${resource}`, data: v, succes: 'Enregistré' });
    setItem(null);
  };
  const remove = (id: number) => api.mutate({ method: 'delete', url: `/${resource}/${id}`, succes: 'Supprimé' });
  return {
    open: (x?: object) => setItem(x ?? { ...defaults }),
    add: <Button onClick={() => setItem({ ...defaults })}><Plus size={16} />Ajouter {nom}</Button>,
    actions: (row: { id: number }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" aria-label="Modifier" onClick={() => setItem(row)}><Pencil size={15} /></Button>
        <Confirm title={`Supprimer ${nom} ?`} description="Cette action est définitive." onConfirm={() => remove(row.id)}
          trigger={(open) => <Button variant="ghost" size="icon" aria-label="Supprimer" onClick={open}><Trash2 size={15} /></Button>} />
      </div>
    ),
    dialog: (
      <Dialog open={!!item} onOpenChange={() => setItem(null)} title={`${item?.id ? 'Modifier' : 'Ajouter'} ${nom}`}>
        {item && <Form fields={fields} schema={schema} defaults={item} onSubmit={save} />}
      </Dialog>
    ),
  };
}

function Crud<T extends { id: number }>({ editor, rows, columns, toolbar }: { editor: ReturnType<typeof useEditor>; rows: T[]; columns: Column<T>[]; toolbar?: ReactNode }) {
  return (
    <>
      <div className="mb-3 flex justify-end">{editor.add}</div>
      <DataTable rows={rows} columns={[...columns, { header: 'Actions', cell: editor.actions }]} toolbar={toolbar} action={editor.add} />
      {editor.dialog}
    </>
  );
}

type P = { r: Referentiel };

function Niveaux({ r }: P) {
  const ed = useEditor('niveaux', 'un niveau', niveauSchema, [{ name: 'nom', label: 'Nom' }, { name: 'ordre', label: 'Ordre', type: 'number' }], { ordre: r.niveaux.length + 1 });
  return <Crud editor={ed} rows={r.niveaux} columns={[{ header: 'Nom', value: (n) => n.nom }, { header: 'Ordre', value: (n) => n.ordre }]} />;
}

function Classes({ r }: P) {
  const niveaux = r.niveaux.map((n) => ({ value: n.id, label: n.nom }));
  const [niveau, setNiveau] = useState('0');
  const ed = useEditor('classes', 'une classe', classeSchema, [{ name: 'nom', label: 'Nom' }, { name: 'niveau_id', label: 'Niveau', type: 'select', options: niveaux }, { name: 'effectif', label: 'Effectif', type: 'number' }]);
  return <Crud editor={ed} rows={r.classes.filter((c) => niveau === '0' || c.niveau_id === Number(niveau))}
    toolbar={<Select label="Filtre niveau" value={niveau} onChange={setNiveau} options={[{ value: 0, label: 'Tous les niveaux' }, ...niveaux]} />}
    columns={[{ header: 'Nom', value: (c) => c.nom }, { header: 'Niveau', value: (c) => r.niveaux.find((n) => n.id === c.niveau_id)?.nom ?? '' }, { header: 'Effectif', value: (c) => c.effectif }]} />;
}

function Matieres({ r }: P) {
  const ed = useEditor('matieres', 'une matière', matiereSchema, [
    { name: 'code', label: 'Code' }, { name: 'nom', label: 'Nom' }, { name: 'exigeante', label: 'Matière exigeante', type: 'checkbox' },
    { name: 'type_salle_requis', label: 'Type de salle requis', type: 'select', options: typesSalle },
  ], { type_salle_requis: 'classe' });
  return <Crud editor={ed} rows={r.matieres} columns={[
    { header: 'Code', value: (m) => m.code }, { header: 'Nom', value: (m) => m.nom },
    { header: 'Exigeante', value: (m) => (m.exigeante ? 'Oui' : 'Non') },
    { header: 'Salle requise', value: (m) => TYPE_SALLE_LABELS[m.type_salle_requis], cell: (m) => typeBadge(m.type_salle_requis) },
  ]} />;
}

function Salles({ r }: P) {
  const ed = useEditor('salles', 'une salle', salleSchema, [{ name: 'nom', label: 'Nom' }, { name: 'type', label: 'Type', type: 'select', options: typesSalle }, { name: 'capacite', label: 'Capacité', type: 'number' }]);
  return <Crud editor={ed} rows={r.salles} columns={[
    { header: 'Nom', value: (s) => s.nom }, { header: 'Type', value: (s) => TYPE_SALLE_LABELS[s.type], cell: (s) => typeBadge(s.type) }, { header: 'Capacité', value: (s) => s.capacite },
  ]} />;
}

function Enseignants({ r }: P) {
  const { data: users = [] } = useUtilisateurs();
  const ed = useEditor('enseignants', 'un enseignant', enseignantSchema, [
    { name: 'utilisateur_id', label: 'Utilisateur (rôle enseignant)', type: 'select', options: users.filter((u) => u.role === 'enseignant').map((u) => ({ value: u.id, label: `${u.prenom} ${u.nom} — ${u.email}` })) },
    { name: 'volume_service_hebdo', label: 'Volume de service hebdomadaire (h)', type: 'number' },
    { name: 'matiere_ids', label: 'Matières enseignées', type: 'multi', options: r.matieres.map((m) => ({ value: m.id, label: m.nom })) },
  ]);
  return <Crud editor={ed} rows={r.enseignants} columns={[
    { header: 'Nom', value: (e) => `${e.prenom} ${e.nom}` }, { header: 'Email', value: (e) => e.email },
    { header: 'Service (h)', value: (e) => e.volume_service_hebdo },
    { header: 'Matières', value: (e) => e.matiere_ids.map((i) => r.matieres.find((m) => m.id === i)?.nom).join(', ') },
  ]} />;
}

function Programmes({ r }: P) {
  const api = useApi();
  return (
    <Card>
      <p className="mb-2 text-sm text-muted">Heures par semaine. Modifiez une case puis quittez-la pour enregistrer (vide ou 0 = retirée).</p>
      <Table>
        <thead><tr><th>Niveau</th>{r.matieres.map((m) => <th key={m.id}>{m.nom}</th>)}<th>Total</th></tr></thead>
        <tbody>
          {r.niveaux.map((n) => (
            <tr key={n.id}>
              <td className="font-medium">{n.nom}</td>
              {r.matieres.map((m) => {
                const v = r.programmes.find((p) => p.niveau_id === n.id && p.matiere_id === m.id)?.volume_horaire ?? 0;
                return (
                  <td key={m.id}>
                    <Input key={v} type="number" min={0} max={40} defaultValue={v || ''} aria-label={`${n.nom}, ${m.nom}`} className="w-16"
                      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                      onBlur={(e) => {
                        const next = Number(e.target.value || 0);
                        if (!Number.isInteger(next) || next < 0 || next > 40) { toast.error('Volume entre 0 et 40'); e.target.value = String(v || ''); return; }
                        if (next !== v) api.mutate({ method: 'put', url: '/programmes', data: { niveau_id: n.id, matiere_id: m.id, volume_horaire: next }, succes: 'Programme mis à jour' });
                      }} />
                  </td>
                );
              })}
              <td className="font-semibold">{r.programmes.filter((p) => p.niveau_id === n.id).reduce((t, p) => t + p.volume_horaire, 0)} h</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}

function Creneaux({ r }: P) {
  const ed = useEditor('creneaux', 'un créneau', creneauSchema, [
    { name: 'jour', label: 'Jour', type: 'select', options: JOURS_ORDRE.map((j) => ({ value: j, label: JOURS[j] })) },
    { name: 'heure_debut', label: 'Début', type: 'time' }, { name: 'heure_fin', label: 'Fin', type: 'time' },
    { name: 'ordre', label: 'Ordre dans la journée', type: 'number' },
    { name: 'demi_journee', label: 'Demi-journée', type: 'select', options: Object.entries(DEMI_JOURNEE_LABELS).map(([value, label]) => ({ value, label })) },
    { name: 'est_pause', label: 'Pause', type: 'checkbox' },
  ], { demi_journee: 'matin' });
  const api = useApi();
  return (
    <>
      <div className="mb-3 flex justify-end">{ed.add}</div>
      <TimetableGrid creneaux={r.creneaux} cell={(c: Creneau) => (
        <div className="flex justify-center gap-1 pt-4">
          <Button variant="outline" size="sm" onClick={() => ed.open(c)}>#{c.ordre}</Button>
          <Confirm title="Supprimer ce créneau ?" onConfirm={() => api.mutate({ method: 'delete', url: `/creneaux/${c.id}`, succes: 'Créneau supprimé' })}
            trigger={(open) => <Button variant="ghost" size="icon" aria-label="Supprimer le créneau" onClick={open}><Trash2 size={13} /></Button>} />
        </div>
      )} />
      {/* Les pauses sont grisées dans la grille ; on les modifie ici. */}
      <div className="mt-3 flex flex-wrap gap-2">
        {r.creneaux.filter((c) => c.est_pause).map((c) => (
          <Button key={c.id} variant="outline" size="sm" onClick={() => ed.open(c)}>Pause {JOURS[c.jour]} {c.heure_debut}</Button>
        ))}
      </div>
      {ed.dialog}
    </>
  );
}

function Eleves({ r }: P) {
  const { data, isLoading } = useGet<(Eleve & { nom: string; prenom: string; email: string })[]>('/eleves');
  const api = useApi<{ crees: number; erreurs: string[] }>();
  const [classe, setClasse] = useState('0');
  const file = useRef<HTMLInputElement>(null);
  const classes = r.classes.map((c) => ({ value: c.id, label: c.nom }));
  const importer = async (f?: File) => {
    if (!f) return;
    const lignes = parseCsv(await f.text());
    if (!lignes.length) return toast.error('Fichier vide ou illisible');
    api.mutate({ method: 'post', url: '/eleves/import', data: { lignes } }, {
      onSuccess: (d) => { toast.success(`${d.crees} élève(s) importé(s)`); d.erreurs.slice(0, 5).forEach((e) => toast.error(e)); },
    });
  };
  return (
    <>
      <div className="mb-3 flex items-center justify-end gap-3">
        <span className="text-xs text-muted">Colonnes CSV : nom;prenom;email;classe</span>
        <input ref={file} type="file" accept=".csv" className="hidden" onChange={(e) => { importer(e.target.files?.[0]); e.target.value = ''; }} />
        <Button onClick={() => file.current?.click()}><Upload size={16} />Importer CSV</Button>
      </div>
      <DataTable loading={isLoading} rows={data?.filter((e) => classe === '0' || e.classe_id === Number(classe))}
        toolbar={<Select label="Filtre classe" value={classe} onChange={setClasse} options={[{ value: 0, label: 'Toutes les classes' }, ...classes]} />}
        columns={[
          { header: 'Nom', value: (e) => e.nom }, { header: 'Prénom', value: (e) => e.prenom }, { header: 'Email', value: (e) => e.email },
          { header: 'Classe', value: (e) => r.classes.find((c) => c.id === e.classe_id)?.nom ?? '', cell: (e) => (
            <Select label={`Classe de ${e.prenom}`} value={e.classe_id} options={classes}
              onChange={(v) => api.mutate({ method: 'patch', url: `/eleves/${e.id}`, data: { classe_id: Number(v) }, succes: 'Classe mise à jour' })} />
          ) },
        ]} />
    </>
  );
}

const VUES: Record<string, (p: P) => JSX.Element> = {
  niveaux: Niveaux, classes: Classes, matieres: Matieres, programmes: Programmes,
  enseignants: Enseignants, salles: Salles, creneaux: Creneaux, eleves: Eleves,
};

export default function Referentiels({ onglet }: { onglet: string }) {
  const navigate = useNavigate();
  const { data } = useReferentiel();
  const Vue = VUES[onglet];
  return (
    <>
      <PageHeader title="Référentiels" />
      <Tabs value={onglet} onChange={(v) => navigate(`/administration/${v}`)} tabs={ONGLETS} />
      {data ? <Vue key={onglet} r={data} /> : <Skeleton className="h-64" />}
    </>
  );
}
