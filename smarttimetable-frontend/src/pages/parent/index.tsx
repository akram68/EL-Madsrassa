import { useState } from 'react';
import { useEnfants } from '@/api/hooks';
import { SemaineView } from '@/components/SemaineView';
import { EmptyState } from '@/components/common';
import { Select, Skeleton } from '@/components/ui';

export default function EmploiDuTempsParent() {
  const { data: enfants } = useEnfants();
  const [choix, setChoix] = useState<number>();
  if (!enfants) return <Skeleton className="h-96" />;
  if (!enfants.length) return <EmptyState message="Aucun élève n’est rattaché à votre compte. Contactez l’administration." />;

  const enfant = enfants.find((e) => e.id === choix) ?? enfants[0];
  return (
    <SemaineView vue="classe" eleveId={enfant.id} titre={`Emploi du temps de ${enfant.prenom} (${enfant.classe})`}
      actions={enfants.length > 1 && (
        <Select label="Enfant" value={enfant.id} onChange={(v) => setChoix(Number(v))}
          options={enfants.map((e) => ({ value: e.id, label: `${e.prenom} · ${e.classe}` }))} />
      )} />
  );
}
