import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { Button, Card, Input, Select, Skeleton, Table } from './ui';
import { EmptyState } from './common';

export interface Column<T> {
  header: string;
  /** Valeur utilisée pour le tri et la recherche. */
  value?: (row: T) => string | number | boolean | null;
  cell?: (row: T) => ReactNode;
}

export function DataTable<T extends { id: number }>({ rows, columns, loading, toolbar, empty = 'Aucun élément', action }: {
  rows?: T[]; columns: Column<T>[]; loading?: boolean; toolbar?: ReactNode; empty?: string; action?: ReactNode;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ i: number; dir: 1 | -1 } | null>(null);
  const [size, setSize] = useState(10);
  const [page, setPage] = useState(0);

  if (loading) return <Card className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</Card>;

  const needle = q.toLowerCase();
  let list = (rows ?? []).filter((r) => !needle || columns.some((c) => String(c.value?.(r) ?? '').toLowerCase().includes(needle)));
  const key = sort && columns[sort.i].value;
  if (sort && key) list = [...list].sort((a, b) => sort.dir * String(key(a) ?? '').localeCompare(String(key(b) ?? ''), 'fr', { numeric: true }));
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(page, pages - 1);

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-2 p-3">
        <div className="relative">
          <Search size={15} className="absolute left-2.5 top-2.5 text-muted" aria-hidden />
          <Input className="w-56 pl-8" placeholder="Rechercher…" aria-label="Rechercher" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </div>
        {toolbar}
      </div>
      {list.length === 0 ? <EmptyState message={empty} action={action} /> : (
        <Table>
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={c.header} aria-sort={sort?.i === i ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                  {c.value ? (
                    <button className="flex items-center gap-1" onClick={() => setSort({ i, dir: sort?.i === i && sort.dir === 1 ? -1 : 1 })}>
                      {c.header}
                      {sort?.i !== i ? <ArrowUpDown size={12} /> : sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.slice(current * size, (current + 1) * size).map((r) => (
              <tr key={r.id}>{columns.map((c) => <td key={c.header}>{c.cell ? c.cell(r) : String(c.value?.(r) ?? '—')}</td>)}</tr>
            ))}
          </tbody>
        </Table>
      )}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t p-3 text-sm text-muted">
        <span>{list.length} résultat(s)</span>
        <Select label="Lignes par page" value={size} onChange={(v) => { setSize(Number(v)); setPage(0); }} options={[10, 25, 50].map((n) => ({ value: n, label: `${n} / page` }))} />
        <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Précédent</Button>
        <span>{current + 1} / {pages}</span>
        <Button variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Suivant</Button>
      </div>
    </Card>
  );
}
