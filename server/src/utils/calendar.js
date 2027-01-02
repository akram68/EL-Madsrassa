const { HttpError } = require('./http-error');

// creneau.jour_semaine : 1 = lundi … 7 = dimanche
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

const slotLabel = (slot) => `${DAYS[slot.jour - 1]} ${slot.heure_debut}–${slot.heure_fin}`;

// L'année scolaire change en août : janvier 2027 appartient à 2026/2027
function currentSchoolYear(date = new Date()) {
    if (process.env.ANNEE_SCOLAIRE) return process.env.ANNEE_SCOLAIRE;
    const start = date.getMonth() >= 7 ? date.getFullYear() : date.getFullYear() - 1;
    return `${start}/${start + 1}`;
}

// « 2026-12-08 » -> { date: '2026-12-08', weekday: 2 }
function readDate(value) {
    const clean = String(value ?? '').trim();
    const date = new Date(`${clean}T00:00:00Z`);

    // La comparaison rejette aussi les dates inexistantes comme le 31 février
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean) || Number.isNaN(date.getTime())
        || date.toISOString().slice(0, 10) !== clean) {
        throw new HttpError(400, 'Date : format AAAA-MM-JJ attendu');
    }
    return { date: clean, weekday: date.getUTCDay() || 7 };
}

// « 2026-12-08 » -> « 08/12/2026 »
const frenchDate = (date) => date.split('-').reverse().join('/');

module.exports = { slotLabel, currentSchoolYear, readDate, frenchDate };
