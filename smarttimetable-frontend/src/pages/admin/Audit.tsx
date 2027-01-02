import { useState } from 'react';
import { useAudit } from '@/api/hooks';
import { DataTable } from '@/components/DataTable';
import { PageHeader } from '@/components/common';
import { Input, Select } from '@/components/ui';
import { fmtDate, isoDate } from '@/lib/utils';

export default function Audit() {
  const { data, isLoading } = useAudit();
  const [action, setAction] = useState('toutes');
  const [date, setDate] = useState('');
  const actions = [...new Set(data?.map((a) => a.action))];
  const rows = data?.filter((a) => (action === 'toutes' || a.action === action) && (!date || isoDate(new Date(a.date)) === date));
  return (
    <>
      <PageHeader title="Journal d’audit" />
      <DataTable rows={rows} loading={isLoading}
        toolbar={<>
          <Select label="Filtre action" value={action} onChange={setAction} options={[{ value: 'toutes', label: 'Toutes les actions' }, ...actions.map((a) => ({ value: a, label: a }))]} />
          <Input type="date" aria-label="Filtre date" className="w-40" value={date} onChange={(e) => setDate(e.target.value)} />
        </>}
        columns={[
          { header: 'Date', value: (a) => a.date, cell: (a) => fmtDate(a.date, 'd MMM yyyy HH:mm') },
          { header: 'Utilisateur', value: (a) => a.utilisateur }, { header: 'Action', value: (a) => a.action }, { header: 'Cible', value: (a) => a.cible },
        ]} />
    </>
  );
}
