import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { addDays, format, parseISO, startOfWeek } from 'date-fns';
import { fr } from 'date-fns/locale';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export const nomComplet = (u?: { nom: string; prenom: string }) => (u ? `${u.prenom} ${u.nom}` : '—');
export const initiales = (u: { nom: string; prenom: string }) => `${u.prenom[0] ?? ''}${u.nom[0] ?? ''}`.toUpperCase();
export const fmtDate = (d?: string | null, f = 'd MMM yyyy') => (d ? format(parseISO(d), f, { locale: fr }) : '—');
export const isoDate = (d: Date) => format(d, 'yyyy-MM-dd');
export const debutSemaine = (d: Date) => startOfWeek(d, { weekStartsOn: 0 }); // dimanche
export const dateDuJour = (semaine: Date, jour: number) => addDays(semaine, jour % 7);
export const jourIso = (date: string) => parseISO(date).getDay() || 7;

/** Lecture d'un CSV simple : en-tête sur la 1re ligne, séparateur ; ou , */
export function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const cells = (l: string) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
  const head = cells(lines[0]).map((h) => h.toLowerCase());
  return lines.slice(1).map((l) => {
    const c = cells(l);
    return Object.fromEntries(head.map((h, i) => [h, c[i] ?? '']));
  });
}
