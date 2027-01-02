// Exports générés côté navigateur (PDF, Excel, ICS). Bibliothèques chargées à la demande.
import type { Creneau, Referentiel, Seance } from '@/types';
import { JOURS, JOURS_ORDRE } from './constants';
import { dateDuJour, debutSemaine } from './utils';

export type Vue = 'classe' | 'enseignant';

export function detail(s: Seance, r: Referentiel, vue: Vue) {
  const e = r.enseignants.find((x) => x.id === s.enseignant_id);
  return {
    matiere: r.matieres.find((m) => m.id === s.matiere_id)?.nom ?? '',
    qui: vue === 'classe' ? `${e?.prenom} ${e?.nom}` : r.classes.find((c) => c.id === s.classe_id)?.nom ?? '',
    salle: r.salles.find((x) => x.id === s.salle_id)?.nom ?? '',
  };
}

function tableau(seances: Seance[], r: Referentiel, vue: Vue) {
  const heures = [...new Set(r.creneaux.map((c) => c.heure_debut))].sort();
  const jours = JOURS_ORDRE.filter((j) => r.creneaux.some((c) => c.jour === j));
  const rows = jours.map((j) => [JOURS[j], ...heures.map((h) => {
    const c = r.creneaux.find((x) => x.jour === j && x.heure_debut === h);
    if (c?.est_pause) return 'Pause';
    return seances.filter((s) => s.creneau_id === c?.id)
      .map((s) => { const d = detail(s, r, vue); return `${d.matiere}\n${d.qui}\n${d.salle}`; }).join('\n');
  })]);
  return { head: ['Jour', ...heures], rows };
}

function telecharger(blob: Blob, nom: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function creerPdf(titre: string, seances: Seance[], r: Referentiel, vue: Vue) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.text(titre, 14, 14);
  const t = tableau(seances, r, vue);
  autoTable(doc, { head: [t.head], body: t.rows, startY: 20, styles: { fontSize: 8, valign: 'middle' }, theme: 'grid' });
  return doc;
}

export const exportPdf = async (titre: string, seances: Seance[], r: Referentiel, vue: Vue) =>
  (await creerPdf(titre, seances, r, vue)).save(`${titre}.pdf`);

/** Ouvre la boîte d'impression du navigateur, sans quitter la page. */
export async function imprimer(titre: string, seances: Seance[], r: Referentiel, vue: Vue) {
  const doc = await creerPdf(titre, seances, r, vue);
  const url = URL.createObjectURL(doc.output('blob'));
  document.getElementById('impression')?.remove();
  const cadre = document.createElement('iframe');
  cadre.id = 'impression';
  cadre.style.display = 'none';
  cadre.onload = () => { cadre.contentWindow?.focus(); cadre.contentWindow?.print(); };
  cadre.src = url;
  document.body.append(cadre);
}

export async function exportExcel(titre: string, seances: Seance[], r: Referentiel, vue: Vue) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Emploi du temps');
  const t = tableau(seances, r, vue);
  ws.addRows([t.head, ...t.rows]);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => { c.width = 20; c.alignment = { wrapText: true, vertical: 'top' }; });
  telecharger(new Blob([await wb.xlsx.writeBuffer()]), `${titre}.xlsx`);
}

const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
const horodate = (d: Date, h: string) =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${h.replace(':', '').slice(0, 4)}00`;

/** Événements hebdomadaires (heure locale de l'établissement), 30 répétitions à partir de la semaine donnée. */
export function ics(seances: Seance[], r: Referentiel, vue: Vue, semaine = debutSemaine(new Date()), repetitions = 30) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const events = seances.flatMap((s) => {
    const c = r.creneaux.find((x) => x.id === s.creneau_id) as Creneau;
    const d = detail(s, r, vue);
    const date = dateDuJour(semaine, c.jour);
    return ['BEGIN:VEVENT', `UID:seance-${s.id}@smarttimetable`, `DTSTAMP:${stamp}`,
      `DTSTART:${horodate(date, c.heure_debut)}`, `DTEND:${horodate(date, c.heure_fin)}`,
      `RRULE:FREQ=WEEKLY;COUNT=${repetitions}`, `SUMMARY:${esc(`${d.matiere} – ${d.qui}`)}`,
      `LOCATION:${esc(d.salle)}`, 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SmartTimetable//FR', ...events, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

export const exportIcs = (titre: string, seances: Seance[], r: Referentiel, vue: Vue) =>
  telecharger(new Blob([ics(seances, r, vue)], { type: 'text/calendar' }), `${titre}.ics`);

export const EXPORTS = [
  { format: 'imprimer', label: 'Imprimer', action: imprimer },
  { format: 'pdf', label: 'PDF', action: exportPdf },
  { format: 'excel', label: 'Excel', action: exportExcel },
  { format: 'ics', label: 'Agenda (ICS)', action: exportIcs },
] as const;
